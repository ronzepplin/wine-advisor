
// ==========================================
// WINEBERATER - ANNA
// Frontend connection to n8n AI Agent
// Three-state chat interface
// ==========================================


// ==========================================
// 1. N8N CONFIGURATION
// ==========================================

const WEBHOOK_URL =
    "http://localhost:5678/webhook/32f14e80-a613-42a0-960e-db2fe5c30377/chat";

const STORAGE_KEY = "weinberater_session_id";


// ==========================================
// 2. HTML ELEMENTS
// ==========================================

const messageInput = document.getElementById("messageInput");
const sendButton = document.getElementById("sendButton");
const messagesContainer = document.getElementById("messages");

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

    heading.textContent = "Anna's wine recommendations";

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


        // Product characteristic tags

        const tags = [

            product.wine_type,
            product.vintage,
            product.grape_varieties,
            product.body,
            product.sweetness

        ].filter(Boolean);

        if (tags.length > 0) {

            const tagContainer = document.createElement("div");

            tagContainer.className = "product-tags";

            tags.forEach(tag => {

                addText(
                    tagContainer,
                    "span",
                    "product-tag",
                    tag
                );

            });

            card.appendChild(tagContainer);

        }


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
        "denke nach...",
        "bot"
    );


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

        addMessage(reply, "bot");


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


        // Return to compact view after starting a new chat.

        setChatState("compact", true);


        console.log("New chat started:", newSessionId);

    });

}


// ==========================================
// 19. INITIALIZE CHAT INTERFACE
// ==========================================

// Start minimized as agreed.

setChatState("minimized");


// Restore previous conversation from n8n.

loadPreviousSession();


console.log("Weinberater frontend initialized.");
console.log("Three-state chat interface ready.");
