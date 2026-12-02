
// ==========================================
// WINEBERATER - ANNA
// Frontend connection to n8n AI Agent
// Three-state chat interface
// ==========================================


// ==========================================
// 1. N8N CONFIGURATION
// ==========================================

const WEBHOOK_URL =
    "https://unfeeling-ripening-dawdler.ngrok-free.dev/webhook/32f14e80-a613-42a0-960e-db2fe5c30377/chat";

const STORAGE_KEY = "weinberater_session_id";


// ==========================================
// 2. HTML ELEMENTS
// ==========================================

const messageInput = document.getElementById("messageInput");
const sendButton = document.getElementById("sendButton");
const messagesContainer = document.getElementById("messages");
const micButton = document.getElementById("micButton");
const voiceStatus = document.getElementById("voiceStatus");

const newChatButton = document.getElementById("newChatButton");

const suggestions = document.querySelector(".suggestions");
const welcomeSection = document.querySelector(".welcome-section");
const annaAvatar = document.getElementById("annaAvatar");

// Three-state interface elements
const annaLauncher = document.getElementById("annaLauncher");
const annaChatWindow = document.getElementById("annaChatWindow");
const chatBackdrop = document.getElementById("chatBackdrop");

const expandChatButton = document.getElementById("expandChatButton");
const minimizeChatButton = document.getElementById("minimizeChatButton");

let isSending = false;


// Browser-native on-device speech recognition (no API key or speech backend).
const SpeechRecognition =
    window.SpeechRecognition || window.webkitSpeechRecognition;

let speechRecognition = null;
let isListening = false;
let isPreparingVoice = false;
let voiceInputPrefix = "";
let voiceRecognitionFailed = false;

function setVoiceStatus(message) {

    if (!voiceStatus) return;

    voiceStatus.textContent = message;
    voiceStatus.hidden = !message;

}


function setListeningState(listening) {

    isListening = listening;

    if (!micButton) return;

    micButton.classList.toggle("is-listening", listening);
    micButton.setAttribute("aria-pressed", String(listening));
    micButton.title = listening
        ? "Spracheingabe beenden"
        : "Spracheingabe starten";
    micButton.setAttribute(
        "aria-label",
        listening ? "Spracheingabe beenden" : "Spracheingabe starten"
    );

}


function initializeVoiceInput() {

    if (!micButton) return;

    if (!SpeechRecognition) {

        micButton.disabled = true;
        micButton.title = "Spracheingabe wird von diesem Browser nicht unterstützt";
        micButton.setAttribute(
            "aria-label",
            "Spracheingabe wird von diesem Browser nicht unterstützt"
        );
        setVoiceStatus(
            "Spracheingabe wird von diesem Browser nicht unterstützt. Bitte nutze die Texteingabe."
        );
        return;

    }

    speechRecognition = new SpeechRecognition();
    speechRecognition.lang = "de-DE";
    // Keep listening across pauses; the customer stops capture with the mic button.
    speechRecognition.continuous = true;
    speechRecognition.interimResults = true;
    speechRecognition.maxAlternatives = 1;

    // Do not silently fall back to a remote speech service: local processing
    // is a requirement for this voice option.
    if (!("processLocally" in speechRecognition)) {
        speechRecognition = null;
        micButton.disabled = true;
        micButton.title = "Dieser Browser unterstützt keine lokale Spracherkennung";
        micButton.setAttribute(
            "aria-label",
            "Dieser Browser unterstützt keine lokale Spracherkennung"
        );
        setVoiceStatus(
            "Lokale Spracherkennung wird von diesem Browser nicht unterstützt. Bitte nutze die Texteingabe."
        );
        return;
    }

    speechRecognition.processLocally = true;

    speechRecognition.onstart = () => {

        voiceRecognitionFailed = false;
        setListeningState(true);
        setVoiceStatus("Ich höre zu … Sprich jetzt deine Nachricht.");

    };

    speechRecognition.onresult = event => {

        let transcript = "";

        for (let index = 0; index < event.results.length; index += 1) {
            transcript += event.results[index][0].transcript;
        }

        messageInput.value = [voiceInputPrefix, transcript.trim()]
            .filter(Boolean)
            .join(" ");

    };

    speechRecognition.onerror = event => {

        const messages = {
            "not-allowed": "Mikrofonzugriff verweigert. Erlaube den Zugriff in den Browser-Einstellungen.",
            "service-not-allowed": "Das deutsche Offline-Sprachpaket fehlt oder der Browser blockiert lokale Spracherkennung. Tippe erneut auf das Mikrofon, um die Einrichtung zu versuchen.",
            "language-not-supported": "Das deutsche Offline-Sprachpaket ist in deinem Browser nicht verfügbar.",
            "no-speech": "Ich habe nichts gehört. Tippe auf das Mikrofon und versuche es erneut.",
            "audio-capture": "Kein Mikrofon gefunden. Prüfe die Audio-Einstellungen deines Geräts.",
            "network": "Der Spracherkennungsdienst ist nicht erreichbar. Prüfe deine Verbindung."
        };

        voiceRecognitionFailed = true;
        setVoiceStatus(
            messages[event.error] || "Die Spracheingabe ist fehlgeschlagen. Bitte versuche es erneut."
        );

    };

    speechRecognition.onend = () => {

        setListeningState(false);

        if (voiceRecognitionFailed) return;

        if (messageInput.value.trim()) {
            setVoiceStatus("Text erkannt. Prüfe deine Nachricht und tippe auf Senden.");
        } else if (!voiceStatus.textContent || voiceStatus.textContent.includes("Ich höre zu")) {
            setVoiceStatus("Keine Sprache erkannt. Tippe auf das Mikrofon und versuche es erneut.");
        }

    };

    micButton.addEventListener("click", async () => {

        if (isListening) {
            speechRecognition.stop();
            return;
        }

        if (isSending || isPreparingVoice) return;

        // Speech recognition requires a secure context (HTTPS or localhost).
        if (!window.isSecureContext) {
            setVoiceStatus(
                "Für den Mikrofonzugriff benötigst du eine sichere Verbindung (HTTPS oder localhost)."
            );
            return;
        }

        voiceInputPrefix = messageInput.value.trim();
        setVoiceStatus("");

        if (
            typeof SpeechRecognition.available !== "function" ||
            typeof SpeechRecognition.install !== "function"
        ) {
            setVoiceStatus(
                "Dein Browser kann lokale Spracherkennung nutzen, aber die deutsche Sprachdatei muss separat installiert werden. Aktualisiere Chrome oder nutze einen Browser, der die Installation lokaler Sprachpakete unterstützt."
            );
            return;
        }

        isPreparingVoice = true;
        micButton.disabled = true;

        try {
            const options = {
                langs: ["de-DE"],
                processLocally: true,
                // Chat prompts are short voice commands; some devices don't
                // provide the heavier dictation model for German.
                quality: "command"
            };

            const availability = await SpeechRecognition.available(options);

            if (availability === "unavailable") {
                setVoiceStatus(
                    "Lokale deutsche Spracherkennung wird von diesem Browser oder Gerät nicht angeboten. Bitte nutze die Texteingabe."
                );
                return;
            }

            if (availability !== "available") {
                setVoiceStatus("Deutsches Offline-Sprachpaket wird eingerichtet …");

                const installed = await SpeechRecognition.install(options);

                if (!installed) {
                    setVoiceStatus(
                        "Das deutsche Offline-Sprachpaket konnte nicht installiert werden. Prüfe deine Verbindung und versuche es erneut."
                    );
                    return;
                }

                setVoiceStatus(
                    "Deutsches Offline-Sprachpaket installiert. Tippe erneut auf das Mikrofon, um zu sprechen."
                );
                return;
            }

            speechRecognition.start();
        } catch (error) {
            console.warn("Could not start speech recognition:", error);
            setVoiceStatus(
                error.name === "NotAllowedError"
                    ? "Der Browser blockiert die Installation lokaler Sprachpakete. Prüfe die Website- oder Browser-Einstellungen."
                    : "Die lokale Spracheingabe konnte nicht gestartet werden. Bitte versuche es erneut."
            );
        } finally {
            isPreparingVoice = false;
            micButton.disabled = false;
        }

    });

}


// ==========================================
// 3. CHAT STATE MANAGEMENT
// ==========================================

// Available states:
// minimized
// compact
// expanded

function setChatState(state, focusInput = false) {

    const validStates = ["minimized", "compact", "expanded"];

    if (!validStates.includes(state)) {
        return;
    }

    // Update the body state.
    document.body.dataset.chatState = state;

    // Update accessibility attributes.
    if (annaChatWindow) {

        annaChatWindow.setAttribute(
            "aria-hidden",
            state === "minimized" ? "true" : "false"
        );

        annaChatWindow.setAttribute(
            "aria-modal",
            state === "expanded" ? "true" : "false"
        );
    }

    if (annaLauncher) {

        annaLauncher.setAttribute(
            "aria-expanded",
            state !== "minimized" ? "true" : "false"
        );
    }

    // Update the minimize button according to current state.
    if (minimizeChatButton) {

        if (state === "expanded") {

            minimizeChatButton.title = "Zur kompakten Ansicht";
            minimizeChatButton.setAttribute(
                "aria-label",
                "Zur kompakten Ansicht"
            );

        } else {

            minimizeChatButton.title = "Chat minimieren";
            minimizeChatButton.setAttribute(
                "aria-label",
                "Chat minimieren"
            );
        }
    }

    // Update expand button visibility and accessibility.
    if (expandChatButton) {

        expandChatButton.title = "Chat vergrößern";

        expandChatButton.setAttribute(
            "aria-label",
            "Chat vergrößern"
        );
    }

    // Focus input only when explicitly requested.
    if (focusInput && state !== "minimized" && messageInput) {

        setTimeout(() => {
            messageInput.focus();
        }, 100);
    }

    console.log("Anna chat state:", state);
}


// ==========================================
// 4. CHAT STATE EVENT LISTENERS
// ==========================================

// Minimized -> Compact

if (annaLauncher) {

    annaLauncher.addEventListener("click", () => {

        setChatState("compact", true);

    });

}


// Compact -> Expanded

if (expandChatButton) {

    expandChatButton.addEventListener("click", () => {

        setChatState("expanded", true);

    });

}


// Expanded -> Compact
// Compact -> Minimized

if (minimizeChatButton) {

    minimizeChatButton.addEventListener("click", () => {

        const currentState = document.body.dataset.chatState;

        if (currentState === "expanded") {

            setChatState("compact");

        } else if (currentState === "compact") {

            setChatState("minimized");

        }

    });

}


// ==========================================
// 5. SESSION MANAGEMENT
// ==========================================

function createSessionId() {

    return "session_" +
        Date.now() + "_" +
        Math.random().toString(36).substring(2, 10);

}


function getSessionId() {

    let sessionId = sessionStorage.getItem(STORAGE_KEY);

    if (!sessionId) {

        sessionId = createSessionId();

        sessionStorage.setItem(STORAGE_KEY, sessionId);

    }

    return sessionId;

}


// ==========================================
// 6. RENDER MARKDOWN SAFELY
// ==========================================

function renderBotMessage(element, text) {

    if (
        typeof marked === "undefined" ||
        typeof DOMPurify === "undefined"
    ) {

        element.textContent = text;

        return;
    }

    const html = marked.parse(text, {
        breaks: true,
        gfm: true
    });

    element.innerHTML = DOMPurify.sanitize(html);

}


// ==========================================
// 7. DISPLAY MESSAGES
// ==========================================

function addMessage(text, sender) {

    const message = document.createElement("div");

    message.classList.add("message");

    if (sender === "user") {

        message.classList.add("user-message");

        message.textContent = text;

    } else {

        message.classList.add("bot-message");
        message.classList.add("markdown-content");

        renderBotMessage(message, text);

    }

    messagesContainer.appendChild(message);

    messagesContainer.scrollTop =
        messagesContainer.scrollHeight;

    return message;

}


// Reveal a complete reply over a short, bounded animation while preserving Markdown.
function revealBotMessage(text) {

    const prefersReducedMotion = window.matchMedia &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReducedMotion || !text) {
        return Promise.resolve(addMessage(text, "bot"));
    }

    const message = addMessage("", "bot");
    const characters = Array.from(text);
    const duration = Math.min(2800, Math.max(800, characters.length * 5));
    const interval = 30;
    const steps = Math.max(1, Math.ceil(duration / interval));
    const charactersPerStep = Math.max(1, Math.ceil(characters.length / steps));

    return new Promise(resolve => {

        let visibleCharacters = 0;

        const timer = setInterval(() => {

            visibleCharacters = Math.min(
                characters.length,
                visibleCharacters + charactersPerStep
            );

            renderBotMessage(
                message,
                characters.slice(0, visibleCharacters).join("")
            );

            messagesContainer.scrollTop = messagesContainer.scrollHeight;

            if (visibleCharacters >= characters.length) {
                clearInterval(timer);
                resolve(message);
            }

        }, interval);

    });

}


// ==========================================
// 8. EXTRACT TEXT FROM N8N RESPONSE
// ==========================================

function extractText(value) {

    if (typeof value === "string") {

        return value;

    }

    if (Array.isArray(value)) {

        return value.map(extractText).filter(Boolean).join("\n");

    }

    if (value && typeof value === "object") {

        if (typeof value.text === "string") {

            return value.text;

        }

        if (typeof value.content === "string") {

            return value.content;

        }

    }

    return "";

}


// ==========================================
// 9. EXTRACT ANNA'S CONVERSATIONAL RESPONSE
// ==========================================

function extractReply(data) {

    const result = Array.isArray(data) ? data[0] : data;

    if (!result || typeof result !== "object") {

        return extractText(result);

    }

    const output = result.output;

    // Structured response from n8n

    if (output && typeof output === "object") {

        return extractText(
            output.answer ??
            output.text ??
            output.response
        );

    }

    // Backward compatibility

    return extractText(
        output ??
        result.text ??
        result.response ??
        result.data?.output ??
        result.data?.text
    );

}


// ==========================================
// 10. EXTRACT STRUCTURED PRODUCTS FROM N8N
// ==========================================

function extractProducts(data) {

    const result = Array.isArray(data) ? data[0] : data;

    if (!result || typeof result !== "object") {

        return [];

    }

    const output = result.output;

    // Structured response

    if (
        output &&
        typeof output === "object" &&
        Array.isArray(output.products)
    ) {

        return output.products;

    }

    // Alternative response locations

    if (Array.isArray(result.products)) {

        return result.products;

    }

    if (Array.isArray(result.data?.output?.products)) {

        return result.data.output.products;

    }

    return [];

}


// ==========================================
// 11. PRODUCT CARD GENERATOR
// ==========================================

function addProductCards(products) {

    if (!Array.isArray(products) || products.length === 0) {

        return;

    }

    const container = document.createElement("div");

    container.className = "product-recommendations";

    const heading = document.createElement("h3");

    heading.className = "product-recommendations-heading";

    heading.textContent = "Weinempfehlungen";

    container.appendChild(heading);


    // Format product values safely

    function formatValue(value) {

        if (value === undefined || value === null) {

            return "";

        }

        if (Array.isArray(value)) {

            return value.map(formatValue).filter(Boolean).join(", ");

        }

        if (typeof value === "object") {

            return "";

        }

        return String(value);

    }


    // Create text elements

    function addText(parent, tag, className, value) {

        const text = formatValue(value);

        if (!text) return;

        const element = document.createElement(tag);

        element.className = className;

        element.textContent = text;

        parent.appendChild(element);

        return element;

    }


    // Create product detail rows

    function addDetail(card, label, value) {

        const text = formatValue(value);

        if (!text) return;

        const detail = document.createElement("p");

        detail.className = "product-detail";

        const strong = document.createElement("strong");

        strong.textContent = label + ": ";

        detail.appendChild(strong);

        detail.appendChild(document.createTextNode(text));

        card.appendChild(detail);

    }


    // Generate individual product cards

    products.forEach(product => {

        if (
            !product ||
            typeof product !== "object" ||
            !product.product_name
        ) {

            return;

        }

        const card = document.createElement("div");

        card.className = "product-card";


        // Product name

        addText(
            card,
            "h3",
            "product-name",
            product.product_name
        );


        // Price

        const priceValue = Number(product.price_eur);

        if (
            product.price_eur !== undefined &&
            product.price_eur !== null &&
            product.price_eur !== "" &&
            Number.isFinite(priceValue)
        ) {

            const price = new Intl.NumberFormat("de-DE", {

                style: "currency",
                currency: "EUR"

            }).format(priceValue);

            addText(card, "div", "product-price", price);

        }


        // Producer and origin

        const origin = [

            product.producer,
            product.region,
            product.country

        ].filter(Boolean).join(" · ");

        addText(
            card,
            "p",
            "product-origin",
            origin
        );


  


        // Availability indicator

        const availability = formatValue(product.availability);

        if (availability) {

            const availabilityBadge = document.createElement("span");

            availabilityBadge.className = "availability-badge";

            const normalized = availability.toLowerCase();

            if (
                normalized.includes("verfügbar") ||
                normalized.includes("available") ||
                normalized.includes("in stock") ||
                normalized.includes("lagernd")
            ) {

                availabilityBadge.classList.add("available");

            } else if (
                normalized.includes("nicht verfügbar") ||
                normalized.includes("ausverkauft") ||
                normalized.includes("out of stock")
            ) {

                availabilityBadge.classList.add("unavailable");

            }

            availabilityBadge.textContent = availability;

            card.appendChild(availabilityBadge);

        }


        // Product details

        addDetail(card, "Tasting notes", product.tasting_notes);

        addDetail(card, "Food pairing", product.food_pairing);

        addDetail(card, "Occasions", product.occasions);

        addDetail(card, "Acidity", product.acidity);

        addDetail(
            card,
            "Alcohol",
            product.alcohol_percentage !== undefined &&
            product.alcohol_percentage !== null
                ? product.alcohol_percentage + "%"
                : null
        );

        addDetail(card, "Allergens", product.allergens);


        // Ask Anna button

        const askButton = document.createElement("button");

        askButton.className = "ask-wine-button";

        askButton.type = "button";

        askButton.textContent = "Frag Anna nach diesem Wein";

        askButton.addEventListener("click", () => {

            const question =
                "Tell me more about " +
                product.product_name +
                ". What makes this wine special, and who would you recommend it for?";

            sendMessage(question);

        });

        card.appendChild(askButton);


        // Add card

        container.appendChild(card);

    });


    // Display recommendations

    if (container.querySelector(".product-card")) {

        messagesContainer.appendChild(container);

        messagesContainer.scrollTop =
            messagesContainer.scrollHeight;

    }

}


// ==========================================
// 12. SEND REQUEST TO N8N
// ==========================================

async function sendToN8n(action, chatInput = "") {

    const response = await fetch(WEBHOOK_URL, {

        method: "POST",

        headers: {

            "Content-Type": "application/json"

        },

        body: JSON.stringify({

            action: action,

            sessionId: getSessionId(),

            chatInput: chatInput

        })

    });


    const responseText = await response.text();

    let data;

    try {

        data = JSON.parse(responseText);

    } catch {

        throw new Error(
            "n8n returned an invalid response: " +
            responseText.substring(0, 200)
        );

    }


    if (!response.ok) {

        throw new Error(
            "n8n error (" + response.status + "): " +
            (data.message || responseText.substring(0, 200))
        );

    }

    return data;

}


// ==========================================
// 13. SEND CUSTOMER MESSAGE
// ==========================================

async function sendMessage(customMessage) {

    const message = (
        customMessage || messageInput.value
    ).trim();

    if (!message || isSending) return;

    isSending = true;


    // Ensure Anna is visible when a message is sent.

    if (document.body.dataset.chatState === "minimized") {

        setChatState("compact");

    }


    // Hide welcome screen after conversation starts

    if (welcomeSection) {

        welcomeSection.style.display = "none";

    }

    if (suggestions) {

        suggestions.style.display = "none";

    }


    // Display customer message

    addMessage(message, "user");

    messageInput.value = "";


    // Loading indicator

    const loadingMessage = addMessage(
        "Einen Moment bitte, ich überlege",
        "bot"
    );
    loadingMessage.classList.add("typing-indicator");
    loadingMessage.appendChild(document.createTextNode(" "));

    for (let index = 0; index < 3; index += 1) {
        const dot = document.createElement("span");
        dot.className = "typing-dot";
        dot.setAttribute("aria-hidden", "true");
        loadingMessage.appendChild(dot);
    }


    sendButton.disabled = true;

    messageInput.disabled = true;


    if (annaAvatar) {

        annaAvatar.parentElement.classList.add("speaking");

    }


    try {

        // Send message to n8n

        const data = await sendToN8n(
            "sendMessage",
            message
        );


        // Extract conversational answer

        const reply = extractReply(data);

        if (!reply) {

            throw new Error(
                "No reply found in n8n response. Check the AI Agent output."
            );

        }


        loadingMessage.remove();


        // Display Anna's answer

        await revealBotMessage(reply);


        // Extract structured product information

        const products = extractProducts(data);


        // Display product recommendation cards

        addProductCards(products);


    } catch (error) {

        loadingMessage.remove();

        console.error("WineShop connection error:", error);

        addMessage(
            "I'm sorry, I couldn't connect to my assistant. Please try again.",
            "bot"
        );

        console.error(error);

    } finally {

        isSending = false;

        sendButton.disabled = false;

        messageInput.disabled = false;

        if (document.body.dataset.chatState !== "minimized") {

            messageInput.focus();

        }

        if (annaAvatar) {

            annaAvatar.parentElement.classList.remove("speaking");

        }

    }

}


// ==========================================
// 14. RESTORE PREVIOUS CONVERSATION
// ==========================================

async function loadPreviousSession() {

    try {

        const data = await sendToN8n(
            "loadPreviousSession"
        );


        const result = Array.isArray(data) ? data[0] : data;

        const history = result?.data;

        if (!Array.isArray(history) || history.length === 0) {

            return;

        }


        for (const item of history) {

            const type = item.type || item.data?.type;

            const content =
                item.data?.content ??
                item.content;

            const text = extractText(content);

            if (!text) continue;


            if (type === "human" || type === "user") {

                addMessage(text, "user");

            }

            if (type === "ai" || type === "assistant") {

                addMessage(text, "bot");

            }

        }


        // Hide welcome screen if previous conversation exists

        if (messagesContainer.children.length > 0) {

            if (welcomeSection) {

                welcomeSection.style.display = "none";

            }

            if (suggestions) {

                suggestions.style.display = "none";

            }

        }


    } catch (error) {

        console.warn(
            "Could not restore previous conversation:",
            error
        );

    }

}


// ==========================================
// 15. SEND BUTTON
// ==========================================

if (sendButton) {

    sendButton.addEventListener("click", () => {

        sendMessage();

    });

}


// ==========================================
// 16. ENTER KEY
// ==========================================

if (messageInput) {

    messageInput.addEventListener("keydown", (event) => {

        if (event.key === "Enter" && !event.shiftKey) {

            event.preventDefault();

            sendMessage();

        }

    });

}


// ==========================================
// 17. SUGGESTED QUESTIONS
// ==========================================

document.querySelectorAll(".suggestion").forEach(button => {

    button.addEventListener("click", () => {

        sendMessage(button.textContent.trim());

    });

});


// ==========================================
// 18. NEW CHAT BUTTON
// ==========================================

if (newChatButton) {

    newChatButton.addEventListener("click", () => {

        // Do not reset the session while a request is running.

        if (isSending) return;

        const currentChatState = document.body.dataset.chatState;


        // Create a completely new session

        const newSessionId = createSessionId();

        sessionStorage.setItem(
            STORAGE_KEY,
            newSessionId
        );


        // Clear conversation

        messagesContainer.innerHTML = "";


        // Reset input

        messageInput.value = "";


        // Restore welcome screen

        if (welcomeSection) {

            welcomeSection.style.display = "";

        }

        if (suggestions) {

            suggestions.style.display = "";

        }


        // Keep the current chat size when starting a new conversation.

        setChatState(
            currentChatState === "expanded" ? "expanded" : "compact",
            true
        );


        console.log("New chat started:", newSessionId);

    });

}


// ==========================================
// 19. INITIALIZE CHAT INTERFACE
// ==========================================

initializeVoiceInput();

// Start minimized as agreed.

setChatState("minimized");


// Restore previous conversation from n8n.

loadPreviousSession();


console.log("Weinberater frontend initialized.");
console.log("Three-state chat interface ready.");
