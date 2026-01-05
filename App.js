const themeToggle = document.querySelector(".theme-toggle");
const promptForm = document.querySelector(".prompt-form");
const promptInput = document.querySelector(".prompt-input");
const promptBtn = document.querySelector(".prompt-btn");
const generateBtn = document.querySelector(".generate-btn");
const modelSelect = document.getElementById("model-select");
const countSelect = document.querySelector("#count-select");
const ratioSelect = document.querySelector("#ratio-select");
const gridGallery = document.querySelector(".gallery-grid");

// IMPORTANT: Do NOT commit API keys to source control or client-side files.
// Use a backend or build-time environment variables to inject secrets, or
// for quick local development (not production) you can store a key in localStorage:
//   localStorage.setItem('HF_API_KEY', 'your_key_here');
const API_KEY = (function(){
    return localStorage.getItem('HF_API_KEY') || 'YOUR_API_KEY_HERE';
})();

const examplePrompts = [
    "A magic forest with glowing plants and fairy homes among giant mushrooms",
    "An old streampunk airship floating through golden clouds at sunset",
    "A future Mars colony with glass domes and gardens against red mountains",
    "A underwater kingdom with more people and glowing coral buildings",
    "A floating island with waterfalls pouring into clouds below",
    "A witch's cottage in fall with magic herbs in the garden",
    "A robot painting in a sunny studio with art supplies around it",
    "A magical library with floating glowing books and spiral staircases",
    "A Japanese shrine during cherry blossom season with lanterns and misty mountains",
];

// Set theme based on saved preference or system default
(() => {
    const savedTheme = localStorage.getItem("theme");
    const systemPrefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;

    const isDarkTheme = savedTheme === "dark" || (!savedTheme && systemPrefersDark);
    document.body.classList.toggle("dark-theme", isDarkTheme);
    themeToggle.querySelector("i").className = isDarkTheme ? "fa-solid fa-sun" : "fa-solid fa-moon";
})();

// Switch between light and dark themes
const toggleTheme = () =>{
    const isDarkTheme = document.body.classList.toggle("dark-theme");
    localStorage.setItem("theme", isDarkTheme ? "dark" : "light");
    themeToggle.querySelector("i").className = isDarkTheme ? "fa-solid fa-sun" : "fa-solid fa-moon";
};

// Calculate width/height based on chosen ratio
const getImageDimensions = (aspectRatio, baseSize = 512) =>{
    const [width, height] = aspectRatio.split("/").map(Number);
    const scaleFactor = baseSize/Math.sqrt(width*height);

    let calculateWidth = Math.round(width*scaleFactor);
    let calculateHeight = Math.round(height*scaleFactor);

    //Ensures dimensions are multiples of 16 (AI model requirements)
    calculateWidth = Math.floor(calculateWidth/16)*16;
    calculateHeight = Math.floor(calculateHeight/16)*16;

    return { width: calculateWidth, height: calculateHeight };
};

//Replace loading spinner with the actual image
const updateImageCard = (imgIndex, imgUrl) =>{
    const imgCard = document.getElementById(`img-card-${imgIndex}`);
    if(!imgCard) return;

    imgCard.classList.remove("loading");
    imgCard.innerHTML = `<img src="${imgUrl}" class="result-img"/>
        <div class="img-overlay">
            <a href="${imgUrl}" class="img-download-btn" download="${Date.now()}.png">
                <i class="fa-solid fa-download"></i>
            </a>
        </div>`;
}

// Send requests of Hugging Face API to create images
const generateImages = async (selectedModel, imageCount, aspectRatio, promptText) => {
    const MODEL_URL = `https://api-inference.huggingface.co/models/${selectedModel}`;
    const {width, height} = getImageDimensions(aspectRatio);
    generateBtn.setAttribute("disabled", "true");

    //Create an array of image generation promises
    const imagePromises = Array.from({length: imageCount}, async(_, i) => {

        try{
            // Make API request to Hugging Face
            // Note: Some browsers may block this due to CORS. If so, use a backend proxy.
            let response = await fetch(MODEL_URL, {
                headers: {
                    Authorization: `Bearer ${API_KEY}`,
                    "Content-Type": "application/json",
                },
                method: "POST",
                body: JSON.stringify({
                    inputs: promptText,
                    parameters: {
                        width: width,
                        height: height,
                    },
                    options: {
                        wait_for_model: true,
                        use_cache: false,
                    },
                }),
            });

            // Handle different response types
            const contentType = response.headers.get("content-type");
            
            if(!response.ok) {
                let errorMessage = `HTTP ${response.status}: ${response.statusText}`;
                try {
                    const errorData = await response.json();
                    errorMessage = errorData.error || errorData.message || errorMessage;
                    
                    // Handle model loading status
                    if(errorData.estimated_time) {
                        const waitTime = Math.ceil(errorData.estimated_time);
                        errorMessage = `Model is loading. Please wait ${waitTime} seconds and try again.`;
                    }
                } catch(e) {
                    const errorText = await response.text().catch(() => "");
                    if(errorText) errorMessage = errorText.substring(0, 100);
                }
                throw new Error(errorMessage);
            }

            // Check if response is an image blob
            if(contentType && contentType.startsWith("image/")) {
                const result = await response.blob();
                updateImageCard(i, URL.createObjectURL(result));
            } else {
                // Try to parse as JSON (some APIs return base64 encoded images)
                const data = await response.json();
                if(data.generated_image || data.image) {
                    // Handle base64 image
                    const imageData = data.generated_image || data.image;
                    const imageUrl = imageData.startsWith("data:") ? imageData : `data:image/png;base64,${imageData}`;
                    updateImageCard(i, imageUrl);
                } else {
                    throw new Error("Unexpected response format from API");
                }
            }
        }catch(error) {
            console.error("Image generation error:", error);
            const imgCard = document.getElementById(`img-card-${i}`);
            if(imgCard) {
                imgCard.classList.replace("loading", "error");
                const statusText = imgCard.querySelector(".status-text");
                if(statusText) {
                    let errorMsg = "Generation failed!";
                    if(error.message) {
                        if(error.message.includes("401") || error.message.includes("Unauthorized")) {
                            errorMsg = "Invalid API key. Get a free key from huggingface.co/settings/tokens";
                        } else if(error.message.includes("403") || error.message.includes("Forbidden")) {
                            errorMsg = "API access forbidden. Check API key permissions.";
                        } else if(error.message.includes("429") || error.message.includes("rate limit")) {
                            errorMsg = "Rate limit exceeded. Please try again later.";
                        } else if(error.message.includes("loading") || error.message.includes("estimated_time")) {
                            errorMsg = error.message;
                        } else if(error.message.includes("CORS") || error.message.includes("Failed to fetch")) {
                            errorMsg = "CORS error: Use a backend proxy or enable CORS. Check console for details.";
                        } else {
                            errorMsg = `Error: ${error.message.substring(0, 80)}`;
                        }
                    }
                    statusText.textContent = errorMsg;
                }
            }
        }
    })
    await Promise.allSettled(imagePromises);
    generateBtn.removeAttribute("disabled");
};

// Create placeholder cards with loading spinners
const createImageCards = (selectedModel, imageCount, aspectRatio, promptText) => {
    gridGallery.innerHTML = "";
    for(let i=0; i< imageCount; i++){
        gridGallery.innerHTML += `<div class="img-card loading" id="img-card-${i}" style="aspect-ratio: ${aspectRatio}">
            <div class="status-container">
                <div class="spinner"></div>
                <i class="fa-solid fa-triangle-exclamation"></i>
                <p class="status-text">Generating...</p>
            </div>
        </div>`;
    }

    generateImages(selectedModel, imageCount, aspectRatio, promptText);
};

// Handle from submission
const handleFormSubmit = (e) => {
    e.preventDefault();

    // Validate API key
    if(!API_KEY || API_KEY.trim() === "" || API_KEY === "YOUR_API_KEY_HERE") {
        alert("Please set your Hugging Face API key in App.js\nGet a free key from: https://huggingface.co/settings/tokens");
        return;
    }

    // Get from values
    const selectedModel = modelSelect.value;
    const imageCount = parseInt(countSelect.value) || 1;
    const aspectRatio = ratioSelect.value || "1/1";
    const promptText = promptInput.value.trim();

    // Validate inputs
    if(!selectedModel) {
        alert("Please select a model");
        return;
    }

    if(!promptText) {
        alert("Please enter a prompt");
        return;
    }

    createImageCards(selectedModel, imageCount, aspectRatio, promptText);
};

// Fill prompt input with random example
promptBtn.addEventListener("click", () => {
    const prompt = examplePrompts[Math.floor(Math.random() * examplePrompts.length)];
    promptInput.value = prompt;
    promptInput.focus();
});

promptForm.addEventListener("submit", handleFormSubmit);
themeToggle.addEventListener("click", toggleTheme);