
/* =====================================================
   AITHER — NEXORA ONE
   Application Engine
   Version 1.1.0
===================================================== */

"use strict";

/* =====================================================
   1. CONFIGURATION GLOBALE
===================================================== */

// Partage le même objet avec le module frontend models.js.
const AITHER = window.AITHER = Object.assign(
    window.AITHER || {},
    {
        name: "AITHER",
        model: "NEXORA ONE",

        api: {
            chat: "/api/chat"
        },

        storage: {
            conversations: "aither_conversations_v1",
            activeConversation: "aither_active_conversation_v1",
            profile: "aither_profile_v1"
        },

        maxMessages: 100,
        isLoading: false,
        webSearchEnabled: false,
        attachments: [],
        activeConversationId: null
    }
);

/* =====================================================
   2. DOM ELEMENTS
===================================================== */

const DOM = {
    sidebar: document.getElementById("sidebar"),
    sidebarOpen: document.getElementById("sidebarOpen"),
    sidebarClose: document.getElementById("sidebarClose"),
    sidebarOverlay: document.getElementById("sidebarOverlay"),

    newChatButton: document.getElementById("newChatButton"),
    newChatTopButton: document.getElementById("newChatTopButton"),

    searchHistoryButton: document.getElementById("searchHistoryButton"),
    searchModal: document.getElementById("searchModal"),
    closeSearchModal: document.getElementById("closeSearchModal"),
    historySearchInput: document.getElementById("historySearchInput"),
    searchResults: document.getElementById("searchResults"),

    historyList: document.getElementById("historyList"),
    historyEmpty: document.getElementById("historyEmpty"),

    welcomeScreen: document.getElementById("welcomeScreen"),
    welcomeUser: document.getElementById("welcomeUser"),
    welcomeMessage: document.getElementById("welcomeMessage"),

    chatScreen: document.getElementById("chatScreen"),
    messagesContainer: document.getElementById("messagesContainer"),
    messagesList: document.getElementById("messagesList"),
    typingIndicator: document.getElementById("typingIndicator"),

    promptInput: document.getElementById("promptInput"),
    sendButton: document.getElementById("sendButton"),

    attachmentButton: document.getElementById("attachmentButton"),
    fileInput: document.getElementById("fileInput"),
    attachmentPreview: document.getElementById("attachmentPreview"),

    webSearchButton: document.getElementById("webSearchButton"),
    microphoneButton: document.getElementById("microphoneButton"),

    profileButton: document.getElementById("profileButton"),
    profileMenu: document.getElementById("profileMenu"),
    profileName: document.getElementById("profileName"),
    profilePlan: document.getElementById("profilePlan"),
    profileAvatar: document.getElementById("profileAvatar"),

    menuProfileName: document.getElementById("menuProfileName"),
    menuProfileEmail: document.getElementById("menuProfileEmail"),

    upgradeButton: document.getElementById("upgradeButton"),
    accountButton: document.getElementById("accountButton"),
    subscriptionButton: document.getElementById("subscriptionButton"),
    settingsButton: document.getElementById("settingsButton"),
    helpButton: document.getElementById("helpButton"),
    logoutButton: document.getElementById("logoutButton"),

    toastContainer: document.getElementById("toastContainer"),
    toastMessage: document.getElementById("toastMessage"),
    toastText: document.getElementById("toastText")
};

/* =====================================================
   3. APPLICATION DATA
===================================================== */

let conversations = [];
let activeConversation = null;
let recognition = null;
let toastTimeout = null;

/* =====================================================
   4. UTILITIES
===================================================== */

function generateId() {
    if (window.crypto && crypto.randomUUID) {
        return crypto.randomUUID();
    }

    return "chat_" + Date.now() + "_" +
        Math.random().toString(36).slice(2);
}

function escapeHTML(value) {
    return String(value ?? "").replace(
        /[&<>"']/g,
        character => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[character]
    );
}

function showToast(message) {
    if (!DOM.toastMessage || !DOM.toastText) return;

    DOM.toastText.textContent = message;
    DOM.toastMessage.classList.remove("hidden");

    clearTimeout(toastTimeout);

    toastTimeout = setTimeout(() => {
        DOM.toastMessage.classList.add("hidden");
    }, 3200);
}

function getProfile() {
    try {
        const saved = localStorage.getItem(
            AITHER.storage.profile
        );

        return saved ? JSON.parse(saved) : {
            name: "Utilisateur",
            email: "",
            plan: "Forfait Free"
        };

    } catch (error) {
        console.error("Profile loading error:", error);

        return {
            name: "Utilisateur",
            email: "",
            plan: "Forfait Free"
        };
    }
}

/* =====================================================
   5. PROFILE
===================================================== */

function initializeProfile() {
    const profile = getProfile();

    const name = profile.name || "Utilisateur";
    const initial = name.trim().charAt(0).toUpperCase() || "A";

    if (DOM.profileName) DOM.profileName.textContent = name;
    if (DOM.profilePlan) {
        DOM.profilePlan.textContent = profile.plan || "Forfait Free";
    }

    if (DOM.profileAvatar) DOM.profileAvatar.textContent = initial;
    if (DOM.menuProfileName) DOM.menuProfileName.textContent = name;

    if (DOM.menuProfileEmail) {
        DOM.menuProfileEmail.textContent =
            profile.email || "Compte AITHER";
    }

    document.title = "AITHER — NEXORA ONE";

    if (DOM.welcomeUser) DOM.welcomeUser.textContent = "";
}

/* =====================================================
   6. LOCAL STORAGE
===================================================== */

function loadConversations() {
    try {
        const saved = localStorage.getItem(
            AITHER.storage.conversations
        );

        const parsed = saved ? JSON.parse(saved) : [];

        conversations = Array.isArray(parsed)
            ? parsed.filter(item =>
                item &&
                typeof item.id === "string" &&
                Array.isArray(item.messages)
            )
            : [];

    } catch (error) {
        console.error("History loading error:", error);
        conversations = [];
    }
}

function saveConversations() {
    try {
        localStorage.setItem(
            AITHER.storage.conversations,
            JSON.stringify(conversations)
        );
    } catch (error) {
        console.error("History saving error:", error);
        showToast("Impossible de sauvegarder l'historique.");
    }
}

function getConversationById(id) {
    return conversations.find(item => item.id === id) || null;
}

/* =====================================================
   7. CREATE CONVERSATION
===================================================== */

// Crée une conversation sans effacer la conversation active.
function createConversation() {
    const conversation = {
        id: generateId(),
        title: "Nouvelle conversation",
        createdAt: Date.now(),
        updatedAt: Date.now(),
        messages: []
    };

    conversations.unshift(conversation);

    activeConversation = conversation;
    AITHER.activeConversationId = conversation.id;

    localStorage.setItem(
        AITHER.storage.activeConversation,
        conversation.id
    );

    saveConversations();
    renderHistory();

    return conversation;
}

// Le bouton Nouvelle discussion revient simplement à l'accueil.
function startNewChat() {
    showWelcomeScreen();
    closeSidebar();
}

/* =====================================================
   8. LOAD CONVERSATION
===================================================== */

function openConversation(id) {
    const conversation = getConversationById(id);

    if (!conversation) return;

    activeConversation = conversation;
    AITHER.activeConversationId = id;

    localStorage.setItem(
        AITHER.storage.activeConversation,
        id
    );

    DOM.welcomeScreen.classList.add("hidden");
    DOM.chatScreen.classList.remove("hidden");

    DOM.messagesList.innerHTML = "";

    conversation.messages.forEach(message => {
        renderMessage(message, false);
    });

    renderHistory();
    closeSidebar();
    scrollToBottom();
}

/* =====================================================
   9. DELETE CONVERSATION
===================================================== */

function deleteConversation(id) {
    const index = conversations.findIndex(
        item => item.id === id
    );

    if (index === -1) return;

    conversations.splice(index, 1);

    saveConversations();

    if (activeConversation?.id === id) {
        showWelcomeScreen();
    }

    renderHistory();
    showToast("Conversation supprimée.");
}

/* =====================================================
   10. RENDER HISTORY
===================================================== */

function renderHistory() {
    DOM.historyList.innerHTML = "";

    if (conversations.length === 0) {
        DOM.historyEmpty.classList.remove("hidden");
        DOM.historyList.appendChild(DOM.historyEmpty);
        return;
    }

    DOM.historyEmpty.classList.add("hidden");

    conversations.forEach(conversation => {
        const button = document.createElement("button");

        button.className = "history-item";

        if (activeConversation?.id === conversation.id) {
            button.classList.add("active");
        }

        button.innerHTML = `
            <svg viewBox="0 0 24 24" fill="none">
                <path d="M20 11.5A8.5 8.5 0 0 1 7.5 19L3 20L4.5 15.5A8.5 8.5 0 1 1 20 11.5Z"
                    stroke="currentColor"
                    stroke-width="1.5"
                    stroke-linejoin="round"/>
            </svg>
            <span></span>
        `;

        button.querySelector("span").textContent =
            conversation.title || "Nouvelle conversation";

        button.addEventListener("click", () => {
            openConversation(conversation.id);
        });

        button.addEventListener("contextmenu", event => {
            event.preventDefault();

            if (confirm("Supprimer cette conversation ?")) {
                deleteConversation(conversation.id);
            }
        });

        DOM.historyList.appendChild(button);
    });
}

/* =====================================================
   11. WELCOME SCREEN
===================================================== */

function showWelcomeScreen() {
    activeConversation = null;

    AITHER.activeConversationId = null;

    localStorage.removeItem(
        AITHER.storage.activeConversation
    );

    DOM.welcomeScreen.classList.remove("hidden");
    DOM.chatScreen.classList.add("hidden");

    DOM.messagesList.innerHTML = "";
    DOM.typingIndicator.classList.add("hidden");

    DOM.promptInput.value = "";
    DOM.promptInput.style.height = "auto";

    AITHER.attachments = [];

    renderAttachments();
    updateSendButton();

    renderHistory();

    DOM.promptInput.focus();
}

/* =====================================================
   12. MESSAGE TITLE
===================================================== */

function updateConversationTitle(conversation) {
    if (conversation.title !== "Nouvelle conversation") {
        return;
    }

    const firstUserMessage = conversation.messages.find(
        message => message.role === "user"
    );

    if (!firstUserMessage) return;

    conversation.title = firstUserMessage.content
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 48);

    conversation.updatedAt = Date.now();

    saveConversations();
    renderHistory();
}

/* =====================================================
   13. MARKDOWN RENDERING
===================================================== */

function renderMarkdown(text) {
    let html = escapeHTML(text);

    // Code blocks
    html = html.replace(
        /```([\w-]*)\n?([\s\S]*?)```/g,
        (match, language, code) => {
            return `<pre><code>${code.trim()}</code></pre>`;
        }
    );

    // Inline code
    html = html.replace(
        /`([^`\n]+)`/g,
        "<code>$1</code>"
    );

    // Headings
    html = html.replace(/^### (.+)$/gm, "<h3>$1</h3>");
    html = html.replace(/^## (.+)$/gm, "<h2>$1</h2>");
    html = html.replace(/^# (.+)$/gm, "<h1>$1</h1>");

    // Bold and italic
    html = html.replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>");
    html = html.replace(/\*(.*?)\*/g, "<em>$1</em>");

    // Lists
    html = html.replace(
        /(?:^|\n)((?:\s*[-*] .+(?:\n|$))+)/g,
        (match, block) => {
            const items = block
                .trim()
                .split("\n")
                .map(line => `<li>${line.replace(/^\s*[-*] /, "")}</li>`)
                .join("");

            return `\n<ul>${items}</ul>\n`;
        }
    );

    // Paragraphs
    html = html
        .split(/\n{2,}/)
        .map(block => {
            block = block.trim();

            if (!block) return "";

            if (/^<(h[1-3]|pre|ul|ol)/.test(block)) {
                return block;
            }

            return `<p>${block.replace(/\n/g, "<br>")}</p>`;
        })
        .join("");

    return html;
}

/* =====================================================
   14. RENDER MESSAGE
===================================================== */

function renderMessage(message, animate = true) {
    const isUser = message.role === "user";

    const wrapper = document.createElement("article");

    wrapper.className = isUser
        ? "message message-user"
        : "message message-assistant";

    if (!animate) wrapper.style.animation = "none";

    const header = document.createElement("div");
    header.className = "message-header";

    header.innerHTML = `
        <div class="message-avatar">${isUser ? "U" : "N"}</div>
        <span>${isUser ? "Vous" : "NEXORA ONE"}</span>
    `;

    const content = document.createElement("div");
    content.className = "message-content";
    content.innerHTML = renderMarkdown(message.content);

    wrapper.appendChild(header);
    wrapper.appendChild(content);

    if (!isUser) {
        const actions = document.createElement("div");
        actions.className = "message-actions";

        actions.innerHTML = `
            <button class="message-action copy-message"
                    title="Copier la réponse"
                    aria-label="Copier">
                <svg viewBox="0 0 24 24" fill="none">
                    <rect x="8" y="8" width="12" height="12" rx="2"
                        stroke="currentColor" stroke-width="1.6"/>
                    <path d="M16 8V5A2 2 0 0 0 14 3H5A2 2 0 0 0 3 5V14A2 2 0 0 0 5 16H8"
                        stroke="currentColor" stroke-width="1.6"/>
                </svg>
            </button>
        `;

        actions.querySelector(".copy-message").addEventListener(
            "click",
            () => {
                if (!navigator.clipboard) {
                    showToast("Copie indisponible.");
                    return;
                }

                navigator.clipboard.writeText(message.content)
                    .then(() => showToast("Réponse copiée."))
                    .catch(() => showToast("Copie indisponible."));
            }
        );

        wrapper.appendChild(actions);
    }

    DOM.messagesList.appendChild(wrapper);

    if (animate) scrollToBottom();

    return wrapper;
}

/* =====================================================
   15. ADD MESSAGE
===================================================== */

function addMessage(role, content) {
    if (!activeConversation) {
        throw new Error("Aucune conversation active.");
    }

    const message = {
        id: generateId(),
        role,
        content,
        createdAt: Date.now()
    };

    activeConversation.messages.push(message);
    activeConversation.updatedAt = Date.now();

    if (activeConversation.messages.length > AITHER.maxMessages) {
        activeConversation.messages.shift();
    }

    saveConversations();
    updateConversationTitle(activeConversation);
    renderMessage(message);

    return message;
}

/* =====================================================
   16. SCROLL
===================================================== */

function scrollToBottom() {
    requestAnimationFrame(() => {
        DOM.chatScreen.scrollTo({
            top: DOM.chatScreen.scrollHeight,
            behavior: "smooth"
        });
    });
}

/* =====================================================
   17. TYPING INDICATOR
===================================================== */

function setLoading(value) {
    AITHER.isLoading = value;

    DOM.typingIndicator.classList.toggle("hidden", !value);

    DOM.sendButton.disabled =
        value || !DOM.promptInput.value.trim();

    if (value) scrollToBottom();
}

/* =====================================================
   18. SEND BUTTON
===================================================== */

function updateSendButton() {
    const hasText = DOM.promptInput.value.trim().length > 0;

    DOM.sendButton.disabled = !hasText || AITHER.isLoading;
}

/* =====================================================
   19. MODEL SELECTION
===================================================== */

function getSelectedModelId() {
    // Valeur définie par models.js.
    return AITHER.selectedModel || "nexora-one";
}

// Écoute les changements du sélecteur de modèles.
window.addEventListener("aither:model-change", event => {
    const modelId = event.detail?.modelId;

    if (modelId) {
        AITHER.selectedModel = modelId;
        console.log("Modèle AITHER sélectionné :", modelId);
    }
});

/* =====================================================
   20. GROQ BACKEND REQUEST
===================================================== */

async function requestAIResponse(conversation) {
    const messages = conversation.messages.map(message => ({
        role: message.role,
        content: message.content
    }));

    const response = await fetch(AITHER.api.chat, {
        method: "POST",

        headers: {
            "Content-Type": "application/json"
        },

        credentials: "same-origin",

        body: JSON.stringify({
            conversationId: conversation.id,

            // Identifiant public AITHER, jamais le nom du modèle Groq.
            modelId: getSelectedModelId(),

            messages,

            webSearch: AITHER.webSearchEnabled
        })
    });

    let data;

    try {
        data = await response.json();
    } catch (error) {
        throw new Error(
            "Le serveur a renvoyé une réponse invalide."
        );
    }

    if (!response.ok) {
        throw new Error(
            data.error ||
            data.message ||
            `Erreur serveur (${response.status}).`
        );
    }

    if (data.success === false) {
        throw new Error(
            data.error ||
            data.message ||
            "La génération a échoué."
        );
    }

    const reply = data.reply || data.content || data.message;

    if (typeof reply !== "string" || !reply.trim()) {
        throw new Error(
            "Le serveur n'a pas renvoyé de réponse IA."
        );
    }

    return reply.trim();
}

/* =====================================================
   21. SEND MESSAGE
===================================================== */

async function sendMessage() {
    if (AITHER.isLoading) return;

    const text = DOM.promptInput.value.trim();

    if (!text) return;

    if (AITHER.attachments.length > 0) {
        showToast(
            "L'envoi des pièces jointes sera activé avec leur backend."
        );
        return;
    }

    // Créer une seule conversation si nécessaire.
    if (!activeConversation) {
        createConversation();
    }

    // Basculer automatiquement vers l'écran de discussion.
    DOM.welcomeScreen.classList.add("hidden");
    DOM.chatScreen.classList.remove("hidden");

    DOM.promptInput.value = "";
    DOM.promptInput.style.height = "auto";

    updateSendButton();

    // Ajouter le message utilisateur avant l'appel API.
    addMessage("user", text);

    setLoading(true);

    try {
        const reply = await requestAIResponse(activeConversation);

        addMessage("assistant", reply);

    } catch (error) {
        console.error("[AITHER CHAT]", error);

        showToast(
            error.message || "Impossible de contacter NEXORA ONE."
        );

    } finally {
        setLoading(false);
        updateSendButton();

        DOM.promptInput.focus();
        scrollToBottom();
    }
}

/* =====================================================
   22. ATTACHMENTS
===================================================== */

function renderAttachments() {
    DOM.attachmentPreview.innerHTML = "";

    if (AITHER.attachments.length === 0) {
        DOM.attachmentPreview.classList.add("hidden");
        return;
    }

    DOM.attachmentPreview.classList.remove("hidden");

    AITHER.attachments.forEach((file, index) => {
        const item = document.createElement("div");
        item.className = "attachment-item";

        const name = document.createElement("span");
        name.textContent = file.name;

        const remove = document.createElement("button");
        remove.className = "attachment-remove";
        remove.textContent = "×";
        remove.setAttribute("aria-label", "Retirer " + file.name);

        remove.addEventListener("click", () => {
            AITHER.attachments.splice(index, 1);
            renderAttachments();
        });

        item.appendChild(name);
        item.appendChild(remove);

        DOM.attachmentPreview.appendChild(item);
    });
}

function initializeAttachments() {
    DOM.attachmentButton.addEventListener("click", () => {
        DOM.fileInput.click();
    });

    DOM.fileInput.addEventListener("change", event => {
        const files = Array.from(event.target.files || []);

        files.forEach(file => {
            if (file.size > 10 * 1024 * 1024) {
                showToast(file.name + " dépasse 10 Mo.");
                return;
            }

            if (AITHER.attachments.length >= 5) {
                showToast("Maximum 5 fichiers.");
                return;
            }

            AITHER.attachments.push(file);
        });

        renderAttachments();
        DOM.fileInput.value = "";
    });
}

/* =====================================================
   23. WEB SEARCH CONTROL
===================================================== */

function initializeWebSearch() {
    DOM.webSearchButton.addEventListener("click", () => {
        AITHER.webSearchEnabled = !AITHER.webSearchEnabled;

        DOM.webSearchButton.classList.toggle(
            "active",
            AITHER.webSearchEnabled
        );

        showToast(
            AITHER.webSearchEnabled
                ? "Recherche activée dans l'interface. Le moteur doit encore être connecté."
                : "Recherche désactivée."
        );
    });
}

/* =====================================================
   24. VOICE INPUT
===================================================== */

function initializeVoiceInput() {
    const SpeechRecognition =
        window.SpeechRecognition ||
        window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
        DOM.microphoneButton.addEventListener("click", () => {
            showToast("La dictée vocale n'est pas disponible.");
        });

        return;
    }

    recognition = new SpeechRecognition();

    recognition.lang = "fr-FR";
    recognition.continuous = false;
    recognition.interimResults = true;

    recognition.onresult = event => {
        let transcript = "";

        for (
            let i = event.resultIndex;
            i < event.results.length;
            i++
        ) {
            transcript += event.results[i][0].transcript;
        }

        DOM.promptInput.value = transcript;

        autoResizeInput();
        updateSendButton();
    };

    recognition.onerror = () => {
        showToast("Impossible d'utiliser le microphone.");
    };

    recognition.onend = () => {
        DOM.microphoneButton.classList.remove("active");
    };

    DOM.microphoneButton.addEventListener("click", () => {
        try {
            recognition.start();
            DOM.microphoneButton.classList.add("active");
        } catch (error) {
            showToast("La dictée vocale est déjà active.");
        }
    });
}

/* =====================================================
   25. INPUT RESIZE
===================================================== */

function autoResizeInput() {
    DOM.promptInput.style.height = "auto";

    DOM.promptInput.style.height =
        Math.min(DOM.promptInput.scrollHeight, 180) + "px";

    updateSendButton();
}

function initializeInput() {
    DOM.promptInput.addEventListener("input", autoResizeInput);

    DOM.promptInput.addEventListener("keydown", event => {
        if (
            event.key === "Enter" &&
            !event.shiftKey &&
            !event.isComposing
        ) {
            event.preventDefault();
            sendMessage();
        }
    });

    DOM.sendButton.addEventListener("click", sendMessage);
}

/* =====================================================
   26. SUGGESTIONS
===================================================== */

function initializeSuggestions() {
    document.querySelectorAll(".suggestion-card").forEach(button => {
        button.addEventListener("click", () => {
            const prompt = button.dataset.prompt;

            if (!prompt) return;

            DOM.promptInput.value = prompt;

            autoResizeInput();
            DOM.promptInput.focus();
        });
    });
}

/* =====================================================
   27. SIDEBAR
===================================================== */

function openSidebar() {
    DOM.sidebar.classList.add("open");
    DOM.sidebarOverlay.classList.add("visible");
}

function closeSidebar() {
    DOM.sidebar.classList.remove("open");
    DOM.sidebarOverlay.classList.remove("visible");
}

function initializeSidebar() {
    DOM.sidebarOpen.addEventListener("click", openSidebar);
    DOM.sidebarClose.addEventListener("click", closeSidebar);
    DOM.sidebarOverlay.addEventListener("click", closeSidebar);
}

/* =====================================================
   28. NEW CHAT
===================================================== */

function initializeNewChat() {
    DOM.newChatButton.addEventListener("click", startNewChat);
    DOM.newChatTopButton.addEventListener("click", startNewChat);
}

/* =====================================================
   29. PROFILE MENU
===================================================== */

function initializeProfileMenu() {
    DOM.profileButton.addEventListener("click", event => {
        event.stopPropagation();
        DOM.profileMenu.classList.toggle("hidden");
    });

    document.addEventListener("click", event => {
        if (
            !DOM.profileMenu.contains(event.target) &&
            !DOM.profileButton.contains(event.target)
        ) {
            DOM.profileMenu.classList.add("hidden");
        }
    });

    DOM.upgradeButton.addEventListener("click", () => {
        showToast("Les abonnements AITHER seront bientôt disponibles.");
        closeSidebar();
    });

    DOM.subscriptionButton.addEventListener("click", () => {
        showToast("La gestion des abonnements sera bientôt disponible.");
        DOM.profileMenu.classList.add("hidden");
    });

    DOM.accountButton.addEventListener("click", () => {
        showToast("La gestion du compte sera bientôt disponible.");
        DOM.profileMenu.classList.add("hidden");
    });

    DOM.settingsButton.addEventListener("click", () => {
        showToast("Les paramètres seront bientôt disponibles.");
        DOM.profileMenu.classList.add("hidden");
    });

    DOM.helpButton.addEventListener("click", () => {
        showToast("Le centre d'assistance sera bientôt disponible.");
        DOM.profileMenu.classList.add("hidden");
    });

    DOM.logoutButton.addEventListener("click", () => {
        showToast("La déconnexion sera activée avec l'authentification.");
        DOM.profileMenu.classList.add("hidden");
    });
}

/* =====================================================
   30. SEARCH HISTORY
===================================================== */

function initializeHistorySearch() {
    DOM.searchHistoryButton.addEventListener("click", () => {
        DOM.searchModal.classList.remove("hidden");
        DOM.historySearchInput.value = "";
        DOM.searchResults.innerHTML = "";

        DOM.historySearchInput.focus();
        closeSidebar();
    });

    DOM.closeSearchModal.addEventListener("click", () => {
        DOM.searchModal.classList.add("hidden");
    });

    DOM.searchModal.addEventListener("click", event => {
        if (event.target === DOM.searchModal) {
            DOM.searchModal.classList.add("hidden");
        }
    });

    DOM.historySearchInput.addEventListener("input", () => {
        const query = DOM.historySearchInput.value
            .trim()
            .toLowerCase();

        DOM.searchResults.innerHTML = "";

        if (!query) return;

        const results = conversations.filter(conversation => {
            const titleMatches = conversation.title
                .toLowerCase()
                .includes(query);

            const messageMatches = conversation.messages.some(message =>
                message.content.toLowerCase().includes(query)
            );

            return titleMatches || messageMatches;
        });

        if (results.length === 0) {
            const empty = document.createElement("p");

            empty.className = "history-empty";
            empty.textContent = "Aucun résultat trouvé.";

            DOM.searchResults.appendChild(empty);
            return;
        }

        results.forEach(conversation => {
            const button = document.createElement("button");

            button.className = "search-result-item";
            button.textContent = conversation.title;

            button.addEventListener("click", () => {
                DOM.searchModal.classList.add("hidden");
                openConversation(conversation.id);
            });

            DOM.searchResults.appendChild(button);
        });
    });
}

/* =====================================================
   31. RESTORE LAST CONVERSATION
===================================================== */

function restoreLastConversation() {
    const savedId = localStorage.getItem(
        AITHER.storage.activeConversation
    );

    if (savedId && getConversationById(savedId)) {
        openConversation(savedId);
    } else {
        showWelcomeScreen();
    }
}

/* =====================================================
   32. KEYBOARD SHORTCUTS
===================================================== */

function initializeKeyboardShortcuts() {
    document.addEventListener("keydown", event => {
        if (
            (event.ctrlKey || event.metaKey) &&
            event.key.toLowerCase() === "k"
        ) {
            event.preventDefault();

            DOM.searchModal.classList.remove("hidden");
            DOM.historySearchInput.focus();
        }

        if (event.key === "Escape") {
            closeSidebar();

            DOM.searchModal.classList.add("hidden");
            DOM.profileMenu.classList.add("hidden");
        }
    });
}

/* =====================================================
   33. APPLICATION INITIALIZATION
===================================================== */

function initializeAITHER() {
    console.log("--------------------------------");
    console.log("AITHER INITIALIZING");
    console.log("Product:", AITHER.name);
    console.log("Assistant:", AITHER.model);
    console.log("--------------------------------");

    loadConversations();

    initializeProfile();
    renderHistory();

    initializeSidebar();
    initializeNewChat();
    initializeProfileMenu();
    initializeHistorySearch();

    initializeInput();
    initializeSuggestions();
    initializeAttachments();
    initializeWebSearch();
    initializeVoiceInput();
    initializeKeyboardShortcuts();

    restoreLastConversation();

    console.log("AITHER interface initialized.");
}

document.addEventListener(
    "DOMContentLoaded",
    initializeAITHER
);
