/* =====================================================
   AITHER — NEXORA ONE / OMNI V1 / OMNI V1.lite / NEXORA ONE+
   Application Engine
   Version 2.3.0

   Supabase Authentication
   Multi-Model Integration (ONE, ONE+, OMNI, OMNI Lite)
   Dynamic Model Welcome
   Supabase Storage Attachments
   Gemini Web Search Integration
   Nano Banana Image Generation
   Generated Image Rendering
   Generated Video Rendering (OMNI V1.lite)
   Source Rendering
   Settings & Subscription Integration
   UI Compatibility & Request Protection
===================================================== */

"use strict";


/* =====================================================
   1. CONFIGURATION GLOBALE
===================================================== */

const AITHER = window.AITHER = Object.assign(
    window.AITHER || {},
    {
        name: "AITHER",
        model: "NEXORA ONE",
        selectedModel: "nexora-one",

        api: {
            chat: "/api/chat",
            video: "/api/video" 
        },

        storage: {
            conversations: "aither_conversations_v1",
            activeConversation: "aither_active_conversation_v1",
            profile: "aither_profile_v1",
            bucket: "aither-attachments"
        },

        maxMessages: 100,
        maxAttachmentSize: 10 * 1024 * 1024,
        maxTotalAttachmentSize: 20 * 1024 * 1024,
        maxAttachments: 5,

        homeAfterBackgroundMs: 2 * 60 * 1000,

        isLoading: false,
        webSearchEnabled: false,
        attachments: [],
        activeConversationId: null,

        user: null,
        profile: null,
        session: null,

        welcomeCache: {},
        welcomeRequests: {},
        welcomeRequestVersion: {}
    }
);

let appInitializedForUserId = null;
let pendingUserId = null;
let interfaceListenersInitialized = false;

let conversations = [];
let activeConversation = null;
let recognition = null;
let toastTimeout = null;
let hiddenAt = null;

const pendingConversations = new Map();
const generationControllers = new Map();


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
    welcomeTitle: document.getElementById("welcomeTitle"),
    welcomeMessage: document.getElementById("welcomeMessage"),
    suggestions: document.getElementById("suggestions"),

    chatScreen: document.getElementById("chatScreen"),
    messagesContainer: document.getElementById("messagesContainer"),
    messagesList: document.getElementById("messagesList"),
    typingIndicator: document.getElementById("typingIndicator"),
    typingModelName: document.getElementById("typingModelName"),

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
   3. UTILITIES
===================================================== */

function generateId() {
    if (window.crypto?.randomUUID) {
        return window.crypto.randomUUID();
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
            "'": "&#39;"
        })[character]
    );
}


function showToast(message) {
    if (!DOM.toastMessage || !DOM.toastText) {
        console.log("[AITHER]", message);
        return;
    }

    DOM.toastText.textContent = String(message);
    DOM.toastMessage.classList.remove("hidden");

    clearTimeout(toastTimeout);

    toastTimeout = setTimeout(() => {
        DOM.toastMessage.classList.add("hidden");
    }, 3200);
}


function getSupabaseClient() {
    return AITHER.Auth?.getClient?.() || null;
}


function getProfile() {
    const profile = AITHER.profile || {};
    const user = AITHER.user || {};

    const name =
        profile.display_name ||
        user.user_metadata?.display_name ||
        user.email?.split("@")[0] ||
        "Utilisateur";

    const plan = String(profile.plan || "FREE").toUpperCase();

    return {
        name,
        email: profile.email || user.email || "",
        plan: "Forfait " + plan,
        avatar: profile.avatar_url || null
    };
}


function getUserPreferences() {
    try {
        return AITHER.Settings?.getPreferences?.() || {};
    } catch (error) {
        console.warn("[AITHER SETTINGS]", error);
        return {};
    }
}


function sanitizeFileName(name) {
    const cleaned = String(name || "attachment")
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-zA-Z0-9._-]/g, "_")
        .replace(/_+/g, "_")
        .slice(0, 120);

    return cleaned || "attachment";
}


function isValidHttpUrl(value) {
    try {
        const url = new URL(value);

        return (
            url.protocol === "https:" ||
            url.protocol === "http:"
        );
    } catch {
        return false;
    }
}


function safeClassToggle(element, className, enabled) {
    if (element) {
        element.classList.toggle(className, Boolean(enabled));
    }
}

/* =====================================================
   FIX 1.9.3 - GESTION DU RETOUR PAYPAL
===================================================== */
function checkPaymentStatus() {
    const urlParams = new URLSearchParams(window.location.search);
    const paymentStatus = urlParams.get('payment');
    
    if (paymentStatus === 'success') {
        showToast("✅ Paiement réussi ! Synchronisation de votre compte...");
        window.history.replaceState({}, document.title, "/");
        
        setTimeout(() => {
            if (window.AITHER?.Subscription?.refresh) {
                window.AITHER.Subscription.refresh().then(() => {
                    initializeProfile();
                    showToast("Plan mis à jour !");
                });
            } else if (window.AITHER?.Subscription?.refreshCurrentPlan) {
                window.AITHER.Subscription.refreshCurrentPlan().then(() => {
                    initializeProfile();
                    showToast("Plan mis à jour !");
                });
            }
        }, 5000);
        
    } else if (paymentStatus === 'cancel') {
        showToast("❌ Paiement annulé. Aucun montant n'a été débité.");
        window.history.replaceState({}, document.title, "/");
    }
}


/* =====================================================
   4. MODEL UTILITIES
===================================================== */

function getSelectedModelId() {
    let selected = null;

    try {
        selected =
            AITHER.ModelSelector?.getSelectedModel?.() ||
            null;

        if (selected && typeof selected === "object") {
            selected =
                selected.modelId ||
                selected.id ||
                selected.value ||
                null;
        }
    } catch (error) {
        console.warn("[AITHER MODEL SELECTOR]", error);
    }

    if (
        selected !== "nexora-one" &&
        selected !== "nexora-one-plus" &&
        selected !== "nexora-omni" &&
        selected !== "nexora-omni-lite"
    ) {
        try {
            selected = localStorage.getItem("aither_selected_model");
        } catch {
            selected = null;
        }
    }

    if (
        selected !== "nexora-one" &&
        selected !== "nexora-one-plus" &&
        selected !== "nexora-omni" &&
        selected !== "nexora-omni-lite"
    ) {
        selected = AITHER.selectedModel;
    }

    if (
        selected !== "nexora-one" &&
        selected !== "nexora-one-plus" &&
        selected !== "nexora-omni" &&
        selected !== "nexora-omni-lite"
    ) {
        selected = "nexora-one";
    }

    AITHER.selectedModel = selected;

    return selected;
}


function getModelName(modelId) {
    if (modelId === "nexora-omni") return "NEXORA OMNI V1";
    if (modelId === "nexora-omni-lite") return "OMNI V1.lite";
    if (modelId === "nexora-one-plus") return "NEXORA ONE+"; // NOUVEAU
    return "NEXORA ONE";
}


function getCurrentModelName() {
    return getModelName(getSelectedModelId());
}


function isOmniSelected() {
    return getSelectedModelId() === "nexora-omni";
}

function isLiteSelected() {
    return getSelectedModelId() === "nexora-omni-lite";
}

function isOnePlusSelected() {
    return getSelectedModelId() === "nexora-one-plus";
}


function syncModelCapabilities() {
    const modelId = getSelectedModelId();
    const omni = modelId === "nexora-omni";
    const lite = modelId === "nexora-omni-lite";
    const onePlus = modelId === "nexora-one-plus";

    if (!omni && AITHER.webSearchEnabled) {
        AITHER.webSearchEnabled = false;
    }

    if (DOM.webSearchButton) {
        DOM.webSearchButton.disabled = !omni;

        DOM.webSearchButton.classList.toggle(
            "active",
            omni && AITHER.webSearchEnabled
        );

        DOM.webSearchButton.title = omni
            ? "Activer ou désactiver la recherche Web"
            : "La recherche Web est disponible avec NEXORA OMNI V1";
    }

    if (DOM.attachmentButton) {
        // ONE+ peut recevoir des fichiers (code, pdf), tout comme OMNI V1
        DOM.attachmentButton.disabled = !omni && !onePlus;

        DOM.attachmentButton.title = (omni || onePlus)
            ? "Ajouter des fichiers"
            : "Les pièces jointes sont disponibles avec NEXORA OMNI V1 et NEXORA ONE+";
    }

    updateSendButton();
}


/* =====================================================
   5. IMAGE GENERATION DETECTION & VIDEO DETECTION
===================================================== */

function isImageGenerationRequest(prompt) {
    const text = String(prompt || "")
        .trim()
        .toLowerCase();

    if (!text) return false;

    const directVisualAction =
        /\b(dessine|dessiner|dessinez|dessin|draw|drawing|illustrer|illustre|illustrate|peins|peindre|painting|paint)\b/i;

    const creationAction =
        /\b(génère|générer|génération|génère[- ]moi|crée|créer|création|fabrique|produis|produire|generate|generating|create|creating|make|making|fais|faire|fais[- ]moi|réalise|réaliser|conçois|concevoir|haz|hazme|hacer|crea|crear|fè|fe|fè[- ]m|fèm|ban|afl|shoot|show me|give me)\b/i;

    const visualSubject =
        /\b(image|images|imaj|illustration|illustrations|ilustración|visuel|visuels|photo|photos|foto|fotos|picture|pictures|artwork|dessin|dessins|dibujo|dibujos|logo|logos|logotipo|icône|icônes|icon|icons|icono|avatar|avatars|affiche|affiches|poster|posters|cartel|bannière|bannières|banner|banners|baner|fond d'écran|wallpaper|portrait|portraits|retrato|dessin|drawing|shar|shè|senbòl|senbol|شعار|صورة|تصميم|منشور|شعار|رسالة|标识|标志|徽标|标志|图像|图标|海报|插画)\b/i;

    if (directVisualAction.test(text)) {
        return true;
    }

    return (
        creationAction.test(text) &&
        visualSubject.test(text)
    );
}

function isVideoGenerationRequest(prompt) {
    const text = String(prompt || "").toLowerCase();
    if (!text) return false;
    return /\b(vidéo|video|animation|anime|animé|clip|movie|film|vid)\b/i.test(text);
}


/* =====================================================
   6. PROFILE
===================================================== */

function initializeProfile() {
    const profile = getProfile();

    const name = profile.name || "Utilisateur";
    const initial = name.trim().charAt(0).toUpperCase() || "A";

    if (DOM.profileName) {
        DOM.profileName.textContent = name;
    }

    if (DOM.profilePlan) {
        DOM.profilePlan.textContent = profile.plan;
    }

    if (DOM.profileAvatar) {
        DOM.profileAvatar.textContent = initial;
    }

    if (DOM.menuProfileName) {
        DOM.menuProfileName.textContent = name;
    }

    if (DOM.menuProfileEmail) {
        DOM.menuProfileEmail.textContent =
            profile.email || "Compte AITHER";
    }

    document.title = "AITHER — " + getCurrentModelName();

    if (DOM.welcomeUser) {
        DOM.welcomeUser.textContent = "";
    }
}


/* =====================================================
   7. USER-SPECIFIC LOCAL STORAGE
===================================================== */

function configureUserStorage(userId) {
    const oldConversationsKey = "aither_conversations_v1";
    const oldActiveKey = "aither_active_conversation_v1";

    const userConversationsKey =
        "aither_conversations_v1_" + userId;

    const userActiveKey =
        "aither_active_conversation_v1_" + userId;

    try {
        if (localStorage.getItem(userConversationsKey) === null) {
            const oldHistory = localStorage.getItem(oldConversationsKey);

            if (oldHistory !== null) {
                localStorage.setItem(
                    userConversationsKey,
                    oldHistory
                );
            }
        }

        if (localStorage.getItem(userActiveKey) === null) {
            const oldActive = localStorage.getItem(oldActiveKey);

            if (oldActive !== null) {
                localStorage.setItem(userActiveKey, oldActive);
            }
        }
    } catch (error) {
        console.error("[AITHER STORAGE MIGRATION]", error);
    }

    AITHER.storage.conversations = userConversationsKey;
    AITHER.storage.activeConversation = userActiveKey;
}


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
        console.error("[AITHER HISTORY LOAD]", error);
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
        console.error("[AITHER HISTORY SAVE]", error);
        showToast("Impossible de sauvegarder l'historique.");
    }
}


async function syncConversationsFromCloud(options = {}) {
    const client = getSupabaseClient();
    const userId = AITHER.user?.id;
    if (!client || !userId) return false;

    try {
        const rows = [];
        const conversationPageSize = 500;
        const maxSyncConversations = 5000;
        for (let offset = 0; offset < maxSyncConversations; offset += conversationPageSize) {
            const { data: page, error: conversationsError } = await client
                .from("conversations")
                .select("id,title,model_id,created_at,updated_at")
                .eq("user_id", userId)
                .order("updated_at", { ascending: false })
                .order("id", { ascending: true })
                .range(offset, offset + conversationPageSize - 1);
            if (conversationsError) throw conversationsError;
            const safePage = Array.isArray(page) ? page : [];
            rows.push(...safePage);
            if (safePage.length < conversationPageSize) break;
        }

        // An empty result can also mean a temporary visibility/RLS issue.
        // Never erase the local cache solely because the cloud query returned no rows.
        if (!rows.length) return true;

        const conversationLimitReached = rows.length >= maxSyncConversations;
        if (conversationLimitReached) {
            console.warn("[AITHER CLOUD HISTORY] Synchronisation plafonnée à", maxSyncConversations, "conversations.");
        }

        const ids = rows.map(row => row.id).filter(Boolean);
        // Supabase may cap a response at 1,000 rows. Fetch message pages in
        // bounded conversation batches to avoid oversized PostgREST URLs.
        const cloudMessages = [];
        const messagePageSize = 500;
        const maxSyncMessages = 10000;
        const conversationBatchSize = 100;
        for (let idOffset = 0; idOffset < ids.length && cloudMessages.length < maxSyncMessages; idOffset += conversationBatchSize) {
            const idBatch = ids.slice(idOffset, idOffset + conversationBatchSize);
            for (let offset = 0; offset < maxSyncMessages && cloudMessages.length < maxSyncMessages; offset += messagePageSize) {
                const { data: page, error: messagesError } = await client
                    .from("messages")
                    .select("id,conversation_id,role,content,created_at")
                    .eq("user_id", userId)
                    .in("conversation_id", idBatch)
                    .order("created_at", { ascending: true })
                    .order("id", { ascending: true })
                    .range(offset, offset + messagePageSize - 1);
                if (messagesError) throw messagesError;
                const safePage = Array.isArray(page) ? page : [];
                cloudMessages.push(...safePage);
                if (safePage.length < messagePageSize) break;
            }
        }
        if (cloudMessages.length >= maxSyncMessages) {
            console.warn("[AITHER CLOUD HISTORY] Synchronisation plafonnée à", maxSyncMessages, "messages.");
        }

        const messagesByConversation = new Map();
        for (const row of (Array.isArray(cloudMessages) ? cloudMessages : [])) {
            if (!messagesByConversation.has(row.conversation_id)) {
                messagesByConversation.set(row.conversation_id, []);
            }
            messagesByConversation.get(row.conversation_id).push(row);
        }

        const localById = new Map(conversations.map(item => [item.id, item]));
        const cloudIds = new Set();
        const merged = rows.map(row => {
            cloudIds.add(row.id);
            const local = localById.get(row.id) || {
                id: row.id,
                title: row.title || "Nouvelle conversation",
                createdAt: Date.parse(row.created_at) || Date.now(),
                updatedAt: Date.parse(row.updated_at) || Date.now(),
                messages: []
            };
            const unmatchedLocal = [...(Array.isArray(local.messages) ? local.messages : [])];
            const cloudConversationMessages = messagesByConversation.get(row.id) || [];

            const syncedMessages = cloudConversationMessages.map(cloudMessage => {
                const cloudContent = String(cloudMessage.content || "");
                let matchIndex = unmatchedLocal.findIndex(message =>
                    message.role === cloudMessage.role &&
                    String(message.content || "") === cloudContent
                );
                if (matchIndex < 0 && cloudMessage.role === "user") {
                    matchIndex = unmatchedLocal.findIndex(message =>
                        message.role === "user" &&
                        Array.isArray(message.attachments) &&
                        message.attachments.length > 0 &&
                        /^\[Pièce\(s\) jointe\(s\) envoyée\(s\)\]$/.test(cloudContent)
                    );
                }

                const previous = matchIndex >= 0
                    ? unmatchedLocal.splice(matchIndex, 1)[0]
                    : null;
                const timestamp = Date.parse(cloudMessage.created_at);

                return {
                    ...(previous || {}),
                    id: previous?.id || cloudMessage.id,
                    cloudId: cloudMessage.id,
                    role: cloudMessage.role,
                    content: cloudContent,
                    createdAt: Number.isFinite(timestamp)
                        ? timestamp
                        : (previous?.createdAt || Date.now()),
                    ...(cloudMessage.role === "assistant" && !previous?.modelId && row.model_id
                        ? { modelId: row.model_id, modelName: getModelName(row.model_id) }
                        : {})
                };
            });

            // Keep local-only turns (for example a request interrupted before the server saved it).
            const combinedMessages = [...syncedMessages, ...unmatchedLocal]
                .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));

            return {
                ...local,
                id: row.id,
                title: row.title || local.title || "Nouvelle conversation",
                modelId: row.model_id || local.modelId || null,
                cloudSynced: true,
                createdAt: Date.parse(row.created_at) || local.createdAt || Date.now(),
                updatedAt: Date.parse(row.updated_at) || local.updatedAt || Date.now(),
                messages: combinedMessages
            };
        });

        // Retain conversations that have not reached the backend yet.
        for (const local of conversations) {
            const hasCloudMessage = Array.isArray(local.messages) && local.messages.some(message => message.cloudId);
            if (!cloudIds.has(local.id) && (conversationLimitReached || (local.cloudSynced !== true && !hasCloudMessage))) merged.push(local);
        }

        merged.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
        const activeId = activeConversation?.id || AITHER.activeConversationId;
        conversations = merged;
        activeConversation = activeId ? getConversationById(activeId) : null;
        saveConversations();
        renderHistory();
        if (activeId && !activeConversation) showWelcomeScreen();

        if (activeConversation && DOM.messagesList && !DOM.chatScreen?.classList.contains("hidden")) {
            DOM.messagesList.innerHTML = "";
            activeConversation.messages.forEach(message => renderMessage(message, false));
        }

        return true;
    } catch (error) {
        console.warn("[AITHER CLOUD HISTORY SYNC]", error);
        if (!options.silent) showToast("Historique cloud indisponible : la copie locale reste accessible.");
        return false;
    }
}

function getConversationById(id) {
    return conversations.find(item => item.id === id) || null;
}


/* =====================================================
   8. CREATE / OPEN / DELETE CONVERSATIONS
===================================================== */

function createConversation() {
    const conversation = {
        id: generateId(),
        title: "Nouvelle conversation",
        modelId: getSelectedModelId(),
        createdAt: Date.now(),
        updatedAt: Date.now(),
        messages: []
    };

    conversations.unshift(conversation);

    activeConversation = conversation;
    AITHER.activeConversationId = conversation.id;

    try {
        localStorage.setItem(
            AITHER.storage.activeConversation,
            conversation.id
        );
    } catch (error) {
        console.error("[AITHER ACTIVE CONVERSATION]", error);
    }

    saveConversations();
    renderHistory();

    return conversation;
}


function startNewChat() {
    AITHER.attachments = [];

    if (DOM.fileInput) {
        DOM.fileInput.value = "";
    }

    renderAttachments();
    showWelcomeScreen();
    closeSidebar();
}


function openConversation(id) {
    const conversation = getConversationById(id);

    if (!conversation) return;

    activeConversation = conversation;
    AITHER.activeConversationId = id;

    try {
        localStorage.setItem(
            AITHER.storage.activeConversation,
            id
        );
    } catch (error) {
        console.error("[AITHER ACTIVE CONVERSATION]", error);
    }

    safeClassToggle(DOM.welcomeScreen, "hidden", true);
    safeClassToggle(DOM.chatScreen, "hidden", false);

    if (DOM.messagesList) {
        DOM.messagesList.innerHTML = "";

        conversation.messages.forEach(message => {
            renderMessage(message, false);
        });
    }

    refreshLoadingState();

    renderHistory();
    closeSidebar();
    scrollToBottom();
}


async function deleteConversation(id) {
    const index = conversations.findIndex(item => item.id === id);
    if (index === -1) return;

    const client = getSupabaseClient();
    if (client && AITHER.user?.id) {
        const { error } = await client
            .from("conversations")
            .delete()
            .eq("id", id)
            .eq("user_id", AITHER.user.id);
        if (error) {
            console.error("[AITHER CLOUD HISTORY DELETE]", error);
            showToast("Suppression cloud impossible. Réessayez.");
            return;
        }
    }

    conversations.splice(index, 1);
    saveConversations();
    if (activeConversation?.id === id) showWelcomeScreen();
    renderHistory();
    showToast("Conversation supprimée.");
}


/* =====================================================
   9. RENDER HISTORY
===================================================== */

function renderHistory() {
    if (!DOM.historyList) return;

    DOM.historyList.innerHTML = "";

    if (conversations.length === 0) {
        if (DOM.historyEmpty) {
            DOM.historyEmpty.classList.remove("hidden");
            DOM.historyList.appendChild(DOM.historyEmpty);
        }

        return;
    }

    if (DOM.historyEmpty) {
        DOM.historyEmpty.classList.add("hidden");
    }

    conversations.forEach(conversation => {
        const button = document.createElement("button");

        button.type = "button";
        button.className = "history-item";

        if (activeConversation?.id === conversation.id) {
            button.classList.add("active");
        }

        button.innerHTML = `
            <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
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
   10. DYNAMIC MODEL WELCOME
===================================================== */

function renderWelcomeSuggestions(suggestions) {
    if (!DOM.suggestions) return;

    DOM.suggestions.innerHTML = "";

    const preferences = getUserPreferences();

    if (preferences.suggestions === false) {
        DOM.suggestions.classList.add("hidden");
        return;
    }

    DOM.suggestions.classList.remove("hidden");

    if (!Array.isArray(suggestions)) return;

    suggestions
        .filter(item => typeof item === "string" && item.trim())
        .slice(0, 4)
        .forEach(prompt => {
            const button = document.createElement("button");

            button.type = "button";
            button.className = "suggestion-card";
            button.dataset.prompt = prompt;
            button.textContent = prompt;

            button.addEventListener("click", () => {
                if (!DOM.promptInput) return;

                DOM.promptInput.value = prompt;
                autoResizeInput();
                DOM.promptInput.focus();
            });

            DOM.suggestions.appendChild(button);
        });
}


async function requestWelcomeContent(modelId, forceRefresh = false) {
    if (!AITHER.user?.id) return null;

    if (
        modelId !== "nexora-one" &&
        modelId !== "nexora-one-plus" &&
        modelId !== "nexora-omni" &&
        modelId !== "nexora-omni-lite"
    ) {
        return null;
    }

    const userId = AITHER.user.id;
    const cacheKey = userId + ":" + modelId;

    if (!forceRefresh && AITHER.welcomeCache[cacheKey]) {
        if (getSelectedModelId() === modelId) {
            applyWelcomeContent(AITHER.welcomeCache[cacheKey]);
        }

        return AITHER.welcomeCache[cacheKey];
    }

    if (AITHER.welcomeRequests[cacheKey]) {
        if (!forceRefresh) {
            return AITHER.welcomeRequests[cacheKey];
        }

        AITHER.welcomeRequestVersion[cacheKey] =
            (AITHER.welcomeRequestVersion[cacheKey] || 0) + 1;
    }

    const requestVersion =
        (AITHER.welcomeRequestVersion[cacheKey] || 0) + 1;

    AITHER.welcomeRequestVersion[cacheKey] = requestVersion;

    const client = getSupabaseClient();

    if (!client) return null;

    const previousMessage =
        DOM.welcomeMessage?.textContent || "";

    if (
        getSelectedModelId() === modelId &&
        DOM.welcomeMessage
    ) {
        DOM.welcomeMessage.textContent =
            "Préparation de votre espace...";
    }

    const request = (async () => {
        try {
            const { data: sessionData, error: sessionError } =
                await client.auth.getSession();

            if (
                sessionError ||
                !sessionData?.session?.access_token
            ) {
                throw new Error("Session indisponible.");
            }

            const response = await fetch(AITHER.api.chat, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization":
                        "Bearer " + sessionData.session.access_token
                },
                credentials: "same-origin",
                body: JSON.stringify({
                    action: "welcome",
                    modelId
                })
            });

            let data;

            try {
                data = await response.json();
            } catch {
                throw new Error("Réponse du serveur invalide.");
            }

            if (!response.ok || data.success === false) {
                throw new Error(
                    data.error ||
                    data.message ||
                    "Impossible de charger l'accueil."
                );
            }

            const welcome = data.welcome || data;

            const welcomeMessage =
                welcome.welcomeMessage ||
                welcome.message ||
                welcome.greeting ||
                welcome.welcome ||
                "";

            const suggestions =
                welcome.suggestions ||
                welcome.prompts ||
                [];

            if (
                typeof welcomeMessage !== "string" ||
                !welcomeMessage.trim()
            ) {
                throw new Error("Message d'accueil manquant.");
            }

            const result = {
                welcomeMessage: welcomeMessage.trim(),
                suggestions: Array.isArray(suggestions)
                    ? suggestions
                        .filter(item =>
                            typeof item === "string" && item.trim()
                        )
                        .slice(0, 4)
                    : []
            };

            if (
                AITHER.user?.id !== userId ||
                AITHER.welcomeRequestVersion[cacheKey] !== requestVersion
            ) {
                return null;
            }

            AITHER.welcomeCache[cacheKey] = result;

            if (
                getSelectedModelId() === modelId &&
                DOM.welcomeScreen &&
                !DOM.welcomeScreen.classList.contains("hidden")
            ) {
                applyWelcomeContent(result);
            }

            return result;

        } catch (error) {
            console.error("[AITHER WELCOME]", error);

            if (
                AITHER.user?.id === userId &&
                AITHER.welcomeRequestVersion[cacheKey] === requestVersion &&
                getSelectedModelId() === modelId &&
                DOM.welcomeMessage
            ) {
                DOM.welcomeMessage.textContent =
                    previousMessage &&
                    previousMessage !== "Préparation de votre espace..."
                        ? previousMessage
                        : "Comment puis-je vous aider aujourd'hui ?";
            }

            return null;

        } finally {
            if (
                AITHER.welcomeRequestVersion[cacheKey] === requestVersion
            ) {
                delete AITHER.welcomeRequests[cacheKey];
            }
        }
    })();

    AITHER.welcomeRequests[cacheKey] = request;

    return request;
}


function applyWelcomeContent(content) {
    if (!content) return;

    if (DOM.welcomeMessage) {
        DOM.welcomeMessage.textContent =
            content.welcomeMessage || "";
    }

    renderWelcomeSuggestions(content.suggestions);
}


function refreshWelcomeForSelectedModel(forceRefresh = false) {
    if (
        !DOM.welcomeScreen ||
        DOM.welcomeScreen.classList.contains("hidden")
    ) {
        return;
    }

    requestWelcomeContent(
        getSelectedModelId(),
        forceRefresh
    );
}


/* =====================================================
   11. WELCOME SCREEN
===================================================== */

function showWelcomeScreen(focusInput = true) {
    activeConversation = null;
    AITHER.activeConversationId = null;

    try {
        localStorage.removeItem(
            AITHER.storage.activeConversation
        );
    } catch (error) {
        console.warn("[AITHER STORAGE]", error);
    }

    safeClassToggle(DOM.welcomeScreen, "hidden", false);
    safeClassToggle(DOM.chatScreen, "hidden", true);
    safeClassToggle(DOM.typingIndicator, "hidden", true);

    if (DOM.messagesList) {
        DOM.messagesList.innerHTML = "";
    }

    if (DOM.promptInput) {
        DOM.promptInput.value = "";
        DOM.promptInput.style.height = "auto";
    }

    AITHER.attachments = [];

    if (DOM.fileInput) {
        DOM.fileInput.value = "";
    }

    renderAttachments();

    refreshLoadingState();

    renderHistory();

    if (focusInput) {
        DOM.promptInput?.focus();
    }

    requestWelcomeContent(getSelectedModelId());
}


/* =====================================================
   12. MESSAGE TITLE
===================================================== */

function updateConversationTitle(conversation) {
    if (!conversation || conversation.title !== "Nouvelle conversation") {
        return;
    }

    const firstUserMessage = conversation.messages.find(
        message => message.role === "user"
    );

    if (!firstUserMessage) return;

    conversation.title = String(firstUserMessage.content || "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 48) || "Fichiers joints";

    conversation.updatedAt = Date.now();

    saveConversations();
    renderHistory();
}


/* =====================================================
   13. MARKDOWN RENDERING
===================================================== */

/* =====================================================
   AITHER — COLORATION SYNTAXIQUE DES BLOCS DE CODE
   Colorateur léger, sans bibliothèque. Le texte du code
   reste identique (copie et téléchargement inchangés) :
   seuls des <span class="tok-…"> sont ajoutés.
   ===================================================== */

const SYNTAX_MAX_CHARS = 60000;

const SYNTAX_PALETTE = {
    comment: "#7f8798",
    kw: "#c3a6ff",
    str: "#98e1a3",
    num: "#ffb86b",
    fn: "#7fbfff",
    cls: "#ffd479",
    prop: "#7fdbe6",
    tag: "#ff8fa3",
    attr: "#ffb86b",
    "var": "#ff9e7a"
};

(function installSyntaxStyles() {
    if (typeof document === "undefined" || document.getElementById("aitherSyntaxStyles")) return;

    const roots = [".aither-code-pre code", ".aither-code-viewer-pre code"];

    const rules = Object.entries(SYNTAX_PALETTE).map(([name, color]) => {
        const selector = roots.map(root => root + " .tok-" + name).join(", ");
        return selector + "{color:" + color + (name === "comment" ? ";font-style:italic" : "") + "}";
    }).join("\n");

    const style = document.createElement("style");
    style.id = "aitherSyntaxStyles";
    style.textContent = rules;
    document.head.appendChild(style);
})();

const syntaxWords = list => new Set(list.split(/\s+/).filter(Boolean));

const SYNTAX_KEYWORDS = {
    js: syntaxWords("async await break case catch class const continue debugger default delete do else export extends finally for from function if import in instanceof let new of return static super switch throw try typeof var void while with yield as interface enum implements public private protected readonly abstract namespace declare"),
    clike: syntaxWords("abstract as async await break case catch char class const continue default defer delete do double else enum export extends extern final finally float fn for foreach func function go goto if impl implements import in include instanceof int interface internal let long loop match mod mut namespace new operator override package private protected pub public readonly ref return sealed short signed sizeof static string struct super switch synchronized template this throw throws trait try type typedef typeof union unsafe unsigned use using var virtual void volatile where while yield val fun when object data lateinit open suspend echo require"),
    py: syntaxWords("and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield end elsif unless puts"),
    sql: syntaxWords("select from where and or not null insert into values update set delete create table alter drop index view join inner left right outer full on as group by order having limit offset distinct union all case when then else end primary key foreign references default unique check constraint if exists is in like between asc desc begin commit rollback grant revoke"),
    sh: syntaxWords("if then else elif fi for while until do done case esac in function return exit export local readonly source alias unset shift trap select"),
    shCmd: syntaxWords("echo cd ls mkdir rm cp mv cat grep sed awk npm npx yarn pnpm node git curl wget sudo pip pip3 python python3 docker kubectl vercel supabase chmod chown touch tar unzip zip ssh scp apt apt-get brew make go cargo java mvn gradle")
};

const SYNTAX_CONSTANTS = syntaxWords("true false null undefined NaN Infinity this self None True False nil NULL");

const SYNTAX_ALIASES = {
    js: "js", javascript: "js", jsx: "js", mjs: "js", cjs: "js", ts: "js", typescript: "js", tsx: "js", node: "js", nodejs: "js",
    json: "json", jsonc: "json", json5: "json",
    html: "html", htm: "html", xml: "html", svg: "html", xhtml: "html", vue: "html", markup: "html",
    css: "css", scss: "css", sass: "css", less: "css",
    py: "py", python: "py", python3: "py", rb: "py", ruby: "py",
    sh: "sh", bash: "sh", shell: "sh", zsh: "sh", console: "sh", terminal: "sh", cmd: "sh",
    sql: "sql", mysql: "sql", postgres: "sql", postgresql: "sql", plsql: "sql",
    yaml: "yaml", yml: "yaml", toml: "yaml", ini: "yaml", env: "yaml", dotenv: "yaml",
    java: "clike", c: "clike", cpp: "clike", "c++": "clike", cs: "clike", "c#": "clike", csharp: "clike",
    go: "clike", golang: "clike", rust: "clike", rs: "clike", php: "clike", swift: "clike", kotlin: "clike", kt: "clike", dart: "clike", scala: "clike"
};

function syntaxEscape(text) {
    return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function syntaxWrap(cls, text) {
    return cls ? "<span class=\"tok-" + cls + "\">" + syntaxEscape(text) + "</span>" : syntaxEscape(text);
}

function syntaxRun(code, re, classify) {
    const regex = new RegExp(re.source, "g");
    let out = "";
    let last = 0;
    let match;

    while ((match = regex.exec(code)) !== null) {
        if (match[0] === "") {
            regex.lastIndex += 1;
            continue;
        }

        if (match.index > last) out += syntaxEscape(code.slice(last, match.index));
        out += classify(match, code);
        last = match.index + match[0].length;
    }

    return out + syntaxEscape(code.slice(last));
}

const SYNTAX_RE_CLIKE = /(\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$))|("(?:\\[\s\S]|[^"\\\n])*"?|'(?:\\[\s\S]|[^'\\\n])*'?|`(?:\\[\s\S]|[^`\\])*`?)|(\b0[xX][\da-fA-F_]+\b|\b\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?\b)|([A-Za-z_$][\w$]*)/;

function syntaxHighlightClike(code, keywords, json) {
    const colonAhead = /\s*:/y;
    const callAhead = /\s*\(/y;

    return syntaxRun(code, SYNTAX_RE_CLIKE, (m, src) => {
        const end = m.index + m[0].length;

        if (m[1] !== undefined) return syntaxWrap("comment", m[0]);

        if (m[2] !== undefined) {
            colonAhead.lastIndex = end;
            return syntaxWrap(json && colonAhead.test(src) ? "prop" : "str", m[0]);
        }

        if (m[3] !== undefined) return syntaxWrap("num", m[0]);

        const word = m[4];

        if (keywords.has(word)) return syntaxWrap("kw", word);
        if (SYNTAX_CONSTANTS.has(word)) return syntaxWrap("num", word);

        callAhead.lastIndex = end;
        if (callAhead.test(src)) return syntaxWrap("fn", word);
        if (src[m.index - 1] === ".") return syntaxWrap("prop", word);
        if (/^[A-Z][A-Z0-9_]+$/.test(word)) return syntaxWrap("num", word);
        if (/^[A-Z]/.test(word)) return syntaxWrap("cls", word);

        return syntaxEscape(word);
    });
}

const SYNTAX_RE_PY = /(#[^\n]*)|((?:\b[rRbBfFuU]{1,2})?(?:"""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$)|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?))|(@[A-Za-z_][\w.]*)|(\b0[xX][\da-fA-F_]+\b|\b\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?j?\b)|([A-Za-z_]\w*)/;

function syntaxHighlightPython(code) {
    const callAhead = /\s*\(/y;

    return syntaxRun(code, SYNTAX_RE_PY, (m, src) => {
        if (m[1] !== undefined) return syntaxWrap("comment", m[0]);
        if (m[2] !== undefined) return syntaxWrap("str", m[0]);
        if (m[3] !== undefined) return syntaxWrap("attr", m[0]);
        if (m[4] !== undefined) return syntaxWrap("num", m[0]);

        const word = m[5];

        if (SYNTAX_KEYWORDS.py.has(word)) return syntaxWrap("kw", word);
        if (SYNTAX_CONSTANTS.has(word)) return syntaxWrap("num", word);

        const before = src.slice(Math.max(0, m.index - 10), m.index);
        if (/\bdef\s+$/.test(before)) return syntaxWrap("fn", word);
        if (/\bclass\s+$/.test(before)) return syntaxWrap("cls", word);

        callAhead.lastIndex = m.index + word.length;
        if (callAhead.test(src)) return syntaxWrap("fn", word);
        if (/^[A-Z]/.test(word)) return syntaxWrap("cls", word);

        return syntaxEscape(word);
    });
}

const SYNTAX_RE_SH = /(#[^\n]*)|("(?:\\[\s\S]|[^"\\])*"?|'[^']*'?)|(\$(?:\{[^}\n]*\}?|\([^)\n]*\)?|[A-Za-z_]\w*|[0-9@#?*$!-]))|(\s--?[A-Za-z][\w-]*)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_][\w.-]*)/;

function syntaxShellString(text) {
    if (text[0] !== "\"") return syntaxWrap("str", text);

    const variable = /(\$(?:\{[^}\n]*\}?|\([^)\n]*\)?|[A-Za-z_]\w*|[0-9@#?*$!-]))/;

    return text.split(variable).map((part, index) =>
        part ? syntaxWrap(index % 2 ? "var" : "str", part) : ""
    ).join("");
}

function syntaxHighlightShell(code) {
    return syntaxRun(code, SYNTAX_RE_SH, m => {
        if (m[1] !== undefined) return syntaxWrap("comment", m[0]);
        if (m[2] !== undefined) return syntaxShellString(m[0]);
        if (m[3] !== undefined) return syntaxWrap("var", m[0]);
        if (m[4] !== undefined) return syntaxEscape(m[4][0]) + syntaxWrap("attr", m[4].slice(1));
        if (m[5] !== undefined) return syntaxWrap("num", m[0]);

        const word = m[6];

        if (SYNTAX_KEYWORDS.sh.has(word)) return syntaxWrap("kw", word);
        if (SYNTAX_KEYWORDS.shCmd.has(word)) return syntaxWrap("fn", word);

        return syntaxEscape(word);
    });
}

const SYNTAX_RE_SQL = /(--[^\n]*|\/\*[\s\S]*?(?:\*\/|$))|('(?:''|[^'])*'?|"[^"\n]*"?)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_][\w$]*)/;

function syntaxHighlightSql(code) {
    const callAhead = /\s*\(/y;

    return syntaxRun(code, SYNTAX_RE_SQL, m => {
        if (m[1] !== undefined) return syntaxWrap("comment", m[0]);
        if (m[2] !== undefined) return syntaxWrap("str", m[0]);
        if (m[3] !== undefined) return syntaxWrap("num", m[0]);

        const word = m[4];

        if (SYNTAX_KEYWORDS.sql.has(word.toLowerCase())) return syntaxWrap("kw", word);

        callAhead.lastIndex = m.index + word.length;
        return callAhead.test(m.input) ? syntaxWrap("fn", word) : syntaxEscape(word);
    });
}

const SYNTAX_RE_CSS = /(\/\*[\s\S]*?(?:\*\/|$))|("(?:\\[\s\S]|[^"\\\n])*"?|'(?:\\[\s\S]|[^'\\\n])*'?)|(@[\w-]+)|(#[0-9a-fA-F]{3,8}\b)|(-?(?:\d+\.?\d*|\.\d+)(?:px|rem|em|%|vh|vw|vmin|vmax|dvh|svh|ms|s|deg|fr|ch|ex|pt|cm|mm|in)?)|([.#][A-Za-z_-][\w-]*)|(--[\w-]+|[A-Za-z_-][\w-]*)|([{}])/;

function syntaxHighlightCss(code) {
    let depth = 0;
    const colonAhead = /\s*:/y;
    const callAhead = /\s*\(/y;

    return syntaxRun(code, SYNTAX_RE_CSS, (m, src) => {
        if (m[1] !== undefined) return syntaxWrap("comment", m[0]);
        if (m[2] !== undefined) return syntaxWrap("str", m[0]);
        if (m[3] !== undefined) return syntaxWrap("kw", m[0]);
        if (m[4] !== undefined) return syntaxWrap(depth > 0 ? "num" : "cls", m[0]);
        if (m[5] !== undefined) return syntaxWrap("num", m[0]);
        if (m[6] !== undefined) return syntaxWrap("cls", m[0]);

        if (m[8] !== undefined) {
            depth = m[8] === "{" ? depth + 1 : Math.max(0, depth - 1);
            return syntaxEscape(m[8]);
        }

        const word = m[7];
        const end = m.index + word.length;

        if (word.startsWith("--")) return syntaxWrap("prop", word);

        if (depth > 0) {
            colonAhead.lastIndex = end;
            if (colonAhead.test(src)) return syntaxWrap("prop", word);

            callAhead.lastIndex = end;
            return callAhead.test(src) ? syntaxWrap("fn", word) : syntaxEscape(word);
        }

        const lineStart = src.lastIndexOf("\n", m.index) + 1;
        if (/@[\w-]+/.test(src.slice(lineStart, m.index))) return syntaxEscape(word);
        if (src[m.index - 1] === ":") return syntaxWrap("attr", word);

        return syntaxWrap("tag", word);
    });
}

const SYNTAX_RE_HTML = /(<!--[\s\S]*?(?:-->|$))|(<![A-Za-z][^>]*>?)|(<\/?)([A-Za-z][\w:.-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)(>?)/;
const SYNTAX_RE_ATTR = /([^\s=\/"'<>]+)(\s*=\s*)?("[^"]*"|'[^']*'|[^\s"'>]+)?/;

function syntaxHighlightAttributes(text) {
    return syntaxRun(text, SYNTAX_RE_ATTR, m => {
        let html = syntaxWrap("attr", m[1]);

        if (m[2]) html += syntaxEscape(m[2]);
        if (m[3]) html += syntaxWrap("str", m[3]);

        return html;
    });
}

function syntaxHighlightHtml(code) {
    const regex = new RegExp(SYNTAX_RE_HTML.source, "g");
    const lower = code.toLowerCase();
    let out = "";
    let last = 0;
    let match;

    while ((match = regex.exec(code)) !== null) {
        if (match[0] === "") {
            regex.lastIndex += 1;
            continue;
        }

        if (match.index > last) out += syntaxEscape(code.slice(last, match.index));
        last = match.index + match[0].length;

        if (match[1] !== undefined) {
            out += syntaxWrap("comment", match[0]);
            continue;
        }

        if (match[2] !== undefined) {
            out += syntaxWrap("kw", match[0]);
            continue;
        }

        out += syntaxWrap("tag", match[3] + match[4]) +
            syntaxHighlightAttributes(match[5]) +
            syntaxWrap("tag", match[6]);

        const name = match[4].toLowerCase();
        const opening = match[3] === "<" && match[6] === ">" && !/\/\s*$/.test(match[5]);

        if (opening && (name === "script" || name === "style")) {
            const close = lower.indexOf("</" + name, last);
            const end = close === -1 ? code.length : close;
            const inner = code.slice(last, end);
            const isJson = /type\s*=\s*["']?(?:application\/(?:ld\+)?json|importmap)/i.test(match[5]);

            out += name === "style"
                ? syntaxHighlightCss(inner)
                : syntaxHighlightClike(inner, isJson ? new Set() : SYNTAX_KEYWORDS.js, isJson);

            last = end;
            regex.lastIndex = end;
        }
    }

    return out + syntaxEscape(code.slice(last));
}

function syntaxHighlightYamlValue(text) {
    return syntaxRun(text, /(\s#.*$)|("(?:\\.|[^"\\])*"?|'[^']*'?)|(\b(?:true|false|null|yes|no|on|off)\b)|(-?\b\d+(?:\.\d+)?\b)/, m => {
        if (m[1] !== undefined) return syntaxEscape(m[1][0]) + syntaxWrap("comment", m[1].slice(1));
        if (m[2] !== undefined) return syntaxWrap("str", m[0]);

        return syntaxWrap("num", m[0]);
    });
}

function syntaxHighlightYaml(code) {
    return code.split("\n").map(line => {
        const comment = line.match(/^(\s*)(#.*)$/);
        if (comment) return syntaxEscape(comment[1]) + syntaxWrap("comment", comment[2]);

        const pair = line.match(/^(\s*(?:-\s+)?)([A-Za-z0-9_.\-\/"']+)(\s*[:=])(.*)$/);
        if (pair) {
            return syntaxEscape(pair[1]) + syntaxWrap("prop", pair[2]) +
                syntaxEscape(pair[3]) + syntaxHighlightYamlValue(pair[4]);
        }

        return syntaxHighlightYamlValue(line);
    }).join("\n");
}

function syntaxDetectFamily(text) {
    const head = text.slice(0, 2000);

    if (/^\s*<(!doctype|html|head|body|div|section|svg|\?xml)/i.test(head)) return "html";
    if (/^\s*[{\[][\s\S]*[}\]]\s*$/.test(text) && /"\s*:/.test(head)) return "json";
    if (/^\s*(def |class \w+(\(.*\))?:|import \w+|from \w+ import|print\()/m.test(head)) return "py";
    if (/^\s*(\$ |npm |npx |git |cd |sudo |pip |echo |curl |mkdir )/m.test(head)) return "sh";
    if (/\b(SELECT|INSERT INTO|CREATE TABLE|UPDATE)\b/.test(head)) return "sql";
    if (/\b(function|const|let|var)\b|=>|console\.log|require\(|import .* from/.test(head)) return "js";

    return "plain";
}

function highlightCode(code, language) {
    const text = String(code == null ? "" : code);

    if (!text || text.length > SYNTAX_MAX_CHARS) return syntaxEscape(text);

    try {
        const key = String(language || "").trim().split(/\s+/)[0].toLowerCase().replace(/[^a-z0-9+#]/g, "");
        const family = SYNTAX_ALIASES[key] || syntaxDetectFamily(text);

        switch (family) {
            case "js": return syntaxHighlightClike(text, SYNTAX_KEYWORDS.js, false);
            case "json": return syntaxHighlightClike(text, new Set(), true);
            case "clike": return syntaxHighlightClike(text, SYNTAX_KEYWORDS.clike, false);
            case "html": return syntaxHighlightHtml(text);
            case "css": return syntaxHighlightCss(text);
            case "py": return syntaxHighlightPython(text);
            case "sh": return syntaxHighlightShell(text);
            case "sql": return syntaxHighlightSql(text);
            case "yaml": return syntaxHighlightYaml(text);
            default: return syntaxEscape(text);
        }
    } catch (error) {
        return syntaxEscape(text);
    }
}

function renderMarkdown(text) {
    const source = String(text ?? "");
    const codeBlocks = [];

    // Extract fenced code before escaping/formatting the surrounding Markdown.
    // The placeholder prevents Markdown rules from changing code contents.
    let working = source.replace(
        /```([^\r\n`]*)\r?\n?([\s\S]*?)```/g,
        (match, language, code) => {
            const id = codeBlocks.length;
            const lang = String(language || "code").trim().slice(0, 32) || "code";
            codeBlocks.push({ language: lang, code });
            return `\n\nAITHER_CODE_BLOCK_${id}_TOKEN\n\n`;
        }
    );

    let html = escapeHTML(working);

    html = html.replace(
        /`([^`\n]+)`/g,
        "<code>$1</code>"
    );

    html = html.replace(/^### (.+)$/gm, "<h3>$1</h3>");
    html = html.replace(/^## (.+)$/gm, "<h2>$1</h2>");
    html = html.replace(/^# (.+)$/gm, "<h1>$1</h1>");
    html = html.replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>");
    html = html.replace(/\*(.*?)\*/g, "<em>$1</em>");

    html = html.replace(
        /(?:^|\n)((?:\s*[-*] .+(?:\n|$))+)/g,
        (match, block) => {
            const items = block.trim().split("\n").map(line =>
                `<li>${line.replace(/^\s*[-*] /, "")}</li>`
            ).join("");
            return `\n<ul>${items}</ul>\n`;
        }
    );

    html = html.split(/\n{2,}/).map(block => {
        block = block.trim();
        if (!block) return "";
        if (/^<(h[1-3]|pre|ul|ol)/.test(block)) return block;
        const tokenMatch = block.match(/^AITHER_CODE_BLOCK_(\d+)_TOKEN$/);
        if (tokenMatch) {
            const item = codeBlocks[Number(tokenMatch[1])];
            if (!item) return "";
            const lang = escapeHTML(item.language);
            const code = highlightCode(item.code, item.language);
            const lineCount = item.code.split("\n").length;
            const compact = item.code.length > 900 || lineCount > 18;
            return `
                <section class="aither-code-block${compact ? " is-collapsed" : ""}">
                    <div class="aither-code-toolbar">
                        <span class="aither-code-language">${lang}</span>
                        <div class="aither-code-tools">
                            <button type="button" class="aither-code-button" data-code-action="copy" aria-label="Copier le code" title="Copier le code">⧉</button>
                            <button type="button" class="aither-code-button" data-code-action="expand" aria-label="Agrandir le code" title="Agrandir le code">⛶</button>
                            <button type="button" class="aither-code-button" data-code-action="menu" aria-label="Plus d'options" title="Plus d'options">⋮</button>
                        </div>
                    </div>
                    <pre class="aither-code-pre"><code class="language-${lang}">${code}</code></pre>
                    ${compact ? `<button type="button" class="aither-code-show-more" data-code-action="expand">Afficher le code complet</button>` : ""}
                    <div class="aither-code-menu hidden">
                        <button type="button" data-code-action="copy">Copier le code</button>
                        <button type="button" data-code-action="download">Télécharger le fichier</button>
                    </div>
                </section>`;
        }
        return `<p>${block.replace(/\n/g, "<br>")}</p>`;
    }).join("");

    return html;
}

/* =====================================================
   CODE BLOCK ACTIONS
===================================================== */

function getCodeBlockText(block) {
    return block?.querySelector(".aither-code-pre code")?.textContent ?? "";
}

async function copyCodeBlock(block) {
    const code = getCodeBlockText(block);
    try {
        if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(code);
        } else {
            const area = document.createElement("textarea");
            area.value = code;
            area.style.position = "fixed";
            area.style.opacity = "0";
            document.body.appendChild(area);
            area.select();
            const copied = document.execCommand("copy");
            area.remove();
            if (!copied) throw new Error("Copy failed");
        }
        showToast("Code copié.");
    } catch {
        showToast("Impossible de copier le code.");
    }
}

function downloadCodeBlock(block) {
    const code = getCodeBlockText(block);
    const language = block?.querySelector(".aither-code-language")?.textContent || "txt";
    const extensions = {
        javascript: "js", js: "js", typescript: "ts", ts: "ts",
        html: "html", css: "css", python: "py", py: "py",
        json: "json", sql: "sql", bash: "sh", shell: "sh",
        java: "java", c: "c", cpp: "cpp", csharp: "cs",
        php: "php", ruby: "rb", go: "go", rust: "rs",
        markdown: "md", yaml: "yml", xml: "xml"
    };
    const ext = extensions[language.toLowerCase()] || "txt";
    const blob = new Blob([code], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `aither-code.${ext}`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    block.querySelector(".aither-code-menu")?.classList.add("hidden");
    showToast("Téléchargement du code lancé.");
}

function openCodeBlockViewer(block) {
    document.getElementById("aitherCodeViewer")?.remove();

    const language = block?.querySelector(".aither-code-language")?.textContent || "Code";
    const code = getCodeBlockText(block);
    const overlay = document.createElement("div");
    overlay.id = "aitherCodeViewer";
    overlay.className = "aither-code-viewer";
    overlay.innerHTML = `
        <section class="aither-code-viewer-panel" role="dialog" aria-modal="true" aria-label="Code complet" tabindex="-1">
            <header class="aither-code-viewer-header">
                <span class="aither-code-language"></span>
                <div>
                    <button type="button" data-viewer-action="copy">Copier</button>
                    <button type="button" data-viewer-action="download">Télécharger</button>
                    <button type="button" data-viewer-action="close" aria-label="Fermer">✕</button>
                </div>
            </header>
            <pre class="aither-code-viewer-pre"><code></code></pre>
        </section>`;

    overlay.querySelector(".aither-code-language").textContent = language;
    overlay.querySelector("pre code").innerHTML = highlightCode(code, language);

    const panel = overlay.querySelector(".aither-code-viewer-panel");
    const closeViewer = () => {
        overlay.remove();
        document.removeEventListener("keydown", onKeyDown);
    };
    const onKeyDown = event => {
        if (event.key === "Escape" && document.getElementById("aitherCodeViewer") === overlay) {
            closeViewer();
        }
    };

    overlay.addEventListener("click", event => {
        const action = event.target.closest("[data-viewer-action]")?.dataset.viewerAction;
        if (action === "close" || event.target === overlay) {
            closeViewer();
            return;
        }
        if (action === "copy") copyCodeBlock(block);
        if (action === "download") downloadCodeBlock(block);
    });

    document.addEventListener("keydown", onKeyDown);
    document.body.appendChild(overlay);
    panel.focus();
}

function initializeCodeBlockControls(root) {
    root.querySelectorAll(".aither-code-block").forEach(block => {
        if (block.dataset.controlsReady === "true") return;
        block.dataset.controlsReady = "true";
        block.addEventListener("click", event => {
            const button = event.target.closest("[data-code-action]");
            if (!button) return;
            const action = button.dataset.codeAction;
            if (action === "copy") copyCodeBlock(block);
            if (action === "expand") openCodeBlockViewer(block);
            if (action === "menu") {
                const menu = block.querySelector(".aither-code-menu");
                menu?.classList.toggle("hidden");
            }
            if (action === "download") downloadCodeBlock(block);
        });
    });

    if (!root.dataset.codeMenuOutsideReady) {
        root.dataset.codeMenuOutsideReady = "true";
        root.addEventListener("click", event => {
            if (event.target.closest(".aither-code-block")) return;
            root.querySelectorAll(".aither-code-menu").forEach(menu => menu.classList.add("hidden"));
        });
    }
}


/* =====================================================
   14. RENDER MESSAGE ATTACHMENTS
===================================================== */

function renderMessageAttachments(wrapper, attachments) {
    if (!Array.isArray(attachments) || attachments.length === 0) {
        return;
    }

    const container = document.createElement("div");
    container.className = "message-attachments";

    attachments.forEach(file => {
        const item = document.createElement("div");
        item.className = "message-attachment";

        const name = document.createElement("span");
        name.textContent = file.name || "Fichier joint";

        item.appendChild(name);
        container.appendChild(item);
    });

    wrapper.appendChild(container);
}


/* =====================================================
   15. GENERATED IMAGE & VIDEO RENDERING
===================================================== */

function renderGeneratedImage(wrapper, imageData) {
    if (
        !imageData ||
        typeof imageData !== "string" ||
        !/^data:image\/(png|jpeg|webp);base64,/i.test(imageData)
    ) {
        return;
    }

    const container = document.createElement("div");
    container.className = "message-generated-image";

    const image = document.createElement("img");

    image.src = imageData;
    image.alt = "Image générée par NEXORA OMNI V1";
    image.loading = "lazy";
    image.decoding = "async";

    image.style.display = "block";
    image.style.width = "100%";
    image.style.maxWidth = "640px";
    image.style.height = "auto";
    image.style.borderRadius = "14px";
    image.style.objectFit = "contain";
    image.style.marginTop = "12px";
    image.style.cursor = "zoom-in";

    image.addEventListener("error", () => {
        container.remove();
        showToast("Impossible d'afficher l'image générée.");
    });

    image.addEventListener("click", () => {
        const viewer = window.open("", "_blank");
        if (!viewer) {
            showToast("Autorisez l'ouverture de la fenêtre pour agrandir l'image.");
            return;
        }

        // Build the viewer with DOM APIs instead of interpolating data into HTML.
        viewer.opener = null;
        viewer.document.title = "AITHER — Image générée";
        viewer.document.body.style.cssText =
            "margin:0;background:#0a0a12;display:flex;align-items:center;" +
            "justify-content:center;min-height:100vh;";

        const enlargedImage = viewer.document.createElement("img");
        enlargedImage.src = imageData;
        enlargedImage.alt = "Image générée par AITHER";
        enlargedImage.style.cssText = "max-width:100%;max-height:100vh;object-fit:contain;";
        viewer.document.body.appendChild(enlargedImage);
    });

    container.appendChild(image);
    wrapper.appendChild(container);
}

function renderGeneratedVideo(wrapper, videoUrl) {
    if (typeof videoUrl !== "string" || !isValidHttpUrl(videoUrl)) return;

    try {
        if (new URL(videoUrl).protocol !== "https:") return;
    } catch {
        return;
    }

    const container = document.createElement("div");
    container.className = "message-generated-video";

    const video = document.createElement("video");
    video.src = videoUrl;
    video.controls = true;
    video.autoplay = false;
    video.preload = "metadata";
    video.playsInline = true;
    video.style.display = "block";
    video.style.width = "100%";
    video.style.maxWidth = "640px";
    video.style.height = "auto";
    video.style.borderRadius = "14px";
    video.style.marginTop = "12px";
    video.style.backgroundColor = "#000";

    video.addEventListener("error", () => {
        container.remove();
        showToast("Impossible de lire la vidéo générée.");
    });

    container.appendChild(video);
    wrapper.appendChild(container);
}


/* =====================================================
   16. WEB SOURCES
===================================================== */

function normalizeGroundingSources(metadata) {
    if (!metadata || typeof metadata !== "object") {
        return [];
    }

    const chunks = Array.isArray(metadata.groundingChunks)
        ? metadata.groundingChunks
        : [];

    const sources = [];

    chunks.forEach(chunk => {
        const web = chunk?.web;

        if (!web || !isValidHttpUrl(web.uri)) {
            return;
        }

        if (sources.some(source => source.url === web.uri)) {
            return;
        }

        sources.push({
            title: String(web.title || "Source Web"),
            url: web.uri
        });
    });

    return sources;
}


function renderMessageSources(wrapper, sources) {
    if (!Array.isArray(sources) || sources.length === 0) {
        return;
    }

    const section = document.createElement("div");
    section.className = "message-sources";

    const heading = document.createElement("div");
    heading.className = "message-sources-title";
    heading.textContent = "Sources";

    section.appendChild(heading);

    sources.forEach(source => {
        if (!isValidHttpUrl(source.url)) return;

        const link = document.createElement("a");

        link.href = source.url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = source.title || "Ouvrir la source";
        link.className = "message-source-link";

        section.appendChild(link);
    });

    if (section.children.length > 1) {
        wrapper.appendChild(section);
    }
}


/* =====================================================
   17. RENDER MESSAGE
===================================================== */

function renderMessage(message, animate = true) {
    if (!DOM.messagesList || !message) return null;

    const isUser = message.role === "user";

    const wrapper = document.createElement("article");

    wrapper.className = isUser
        ? "message message-user"
        : "message message-assistant";
    wrapper.dataset.messageId = message.id || "";

    if (!animate) {
        wrapper.style.animation = "none";
    }

    const header = document.createElement("div");
    header.className = "message-header";

    const modelName = isUser
        ? "Vous"
        : (
            message.modelName ||
            getModelName(message.modelId || "nexora-one")
        );

    let avatar = "N";
    if (isUser) avatar = "U";
    else if (message.modelId === "nexora-omni") avatar = "O";
    else if (message.modelId === "nexora-omni-lite") avatar = "L";
    else if (message.modelId === "nexora-one-plus") avatar = "+"; // NOUVEAU

    header.innerHTML = `
        <div class="message-avatar">${avatar}</div>
        <span>${escapeHTML(modelName)}</span>
    `;

    const content = document.createElement("div");
    content.className = "message-content";
    content.innerHTML = renderMarkdown(message.content || "");
    initializeCodeBlockControls(content);

    wrapper.appendChild(header);
    wrapper.appendChild(content);

    if (isUser) {
        renderMessageAttachments(wrapper, message.attachments);
    } else {
        if (message.imageDataUrl) {
            renderGeneratedImage(wrapper, message.imageDataUrl);
        }
        
        // models-plus.js v1.1.0 ajoute son lecteur vidéo après le rendu natif.
        // Quand cette extension est chargée, on lui laisse le rendu vidéo
        // afin d'éviter d'insérer deux lecteurs pour le même message.
        if (message.videoUrl && typeof window.requestAIVideo !== "function") {
            renderGeneratedVideo(wrapper, message.videoUrl);
        }

        renderMessageSources(wrapper, message.sources);

        const actions = document.createElement("div");
        actions.className = "message-actions";

        const isLastAssistant = activeConversation?.messages?.at(-1)?.id === message.id;
        actions.innerHTML = `
            <button class="message-action copy-message" type="button" title="Copier la réponse" aria-label="Copier">
                <svg viewBox="0 0 24 24" fill="none">
                    <rect x="8" y="8" width="12" height="12" rx="2" stroke="currentColor" stroke-width="1.6"/>
                    <path d="M16 8V5A2 2 0 0 0 14 3H5A2 2 0 0 0 3 5V14A2 2 0 0 0 5 16H8" stroke="currentColor" stroke-width="1.6"/>
                </svg>
            </button>
            ${isLastAssistant ? '<button class="message-action regenerate-message" type="button" title="Régénérer la réponse" aria-label="Régénérer">↻</button>' : ""}
        `;
        actions.querySelector(".regenerate-message")?.addEventListener("click", () => {
            regenerateLastResponse(activeConversation?.id, message.id);
        });

        actions.querySelector(".copy-message")?.addEventListener(
            "click",
            async () => {
                try {
                    if (!navigator.clipboard?.writeText) {
                        throw new Error("Copie indisponible.");
                    }

                    await navigator.clipboard.writeText(
                        String(message.content || "")
                    );

                    showToast("Réponse copiée.");
                } catch {
                    showToast("Copie indisponible.");
                }
            }
        );

        wrapper.appendChild(actions);
    }

    DOM.messagesList.appendChild(wrapper);

    if (animate) {
        scrollToBottom();
    }

    return wrapper;
}


/* =====================================================
   18. ADD MESSAGE
===================================================== */

function addMessageTo(
    conversation,
    role,
    content,
    modelId = null,
    options = {}
) {
    if (!conversation) {
        throw new Error("Conversation introuvable.");
    }

    const message = {
        id: generateId(),
        role,
        content: String(content ?? ""),
        createdAt: Date.now()
    };

    if (role === "assistant" && modelId) {
        message.modelId = modelId;
        message.modelName = getModelName(modelId);
    }

    if (Array.isArray(options.attachments)) {
        message.attachments = options.attachments.map(file => ({
            name: file.name,
            mimeType: file.mimeType
        }));
    }

    if (Array.isArray(options.sources)) {
        message.sources = options.sources;
    }

    if (
        role === "assistant" &&
        typeof options.imageDataUrl === "string" &&
        /^data:image\/(png|jpeg|webp);base64,/i.test(options.imageDataUrl)
    ) {
        message.imageDataUrl = options.imageDataUrl;
    }

    if (
        role === "assistant" &&
        typeof options.videoUrl === "string"
    ) {
        message.videoUrl = options.videoUrl;
    }

    conversation.messages.push(message);
    conversation.updatedAt = Date.now();

    if (conversation.messages.length > AITHER.maxMessages) {
        conversation.messages.shift();
    }

    saveConversations();
    updateConversationTitle(conversation);

    if (activeConversation && activeConversation.id === conversation.id) {
        renderMessage(message);
    }

    return message;
}


function addMessage(role, content, modelId = null, options = {}) {
    if (!activeConversation) {
        throw new Error("Aucune conversation active.");
    }

    return addMessageTo(
        activeConversation,
        role,
        content,
        modelId,
        options
    );
}


/* =====================================================
   19. SCROLL & LOADING
===================================================== */

function scrollToBottom() {
    requestAnimationFrame(() => {
        if (!DOM.chatScreen) return;

        DOM.chatScreen.scrollTo({
            top: DOM.chatScreen.scrollHeight,
            behavior: "smooth"
        });
    });
}


function ensureStopGenerationButton() {
    if (!DOM.sendButton || DOM.stopButton) return DOM.stopButton;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "stop-generation-button hidden";
    button.setAttribute("aria-label", "Arrêter la génération");
    button.title = "Arrêter la génération";
    button.innerHTML = '<span aria-hidden="true">■</span>';
    button.addEventListener("click", stopActiveGeneration);
    DOM.sendButton.insertAdjacentElement("afterend", button);
    DOM.stopButton = button;
    return button;
}

function stopActiveGeneration() {
    const activeId = activeConversation?.id;
    const id = activeId && generationControllers.has(activeId)
        ? activeId
        : Array.from(generationControllers.keys()).at(-1);
    const controller = id ? generationControllers.get(id) : null;
    if (!controller) return;
    controller.abort();
    showToast("Arrêt de la génération demandé.");
}

function renderStreamingMarkdown(value) {
    const text = String(value || "");
    const fenceCount = (text.match(/```/g) || []).length;
    return renderMarkdown(fenceCount % 2 ? text + "\n```" : text);
}

function updateStreamingMessage(conversation, message, fullText, persist = false) {
    message.content = String(fullText || "");
    conversation.updatedAt = Date.now();
    if (activeConversation?.id === conversation.id) {
        const wrapper = DOM.messagesList?.querySelector(`[data-message-id="${message.id}"]`);
        const content = wrapper?.querySelector(".message-content");
        if (content) {
            content.innerHTML = renderStreamingMarkdown(message.content);
            initializeCodeBlockControls(content);
        }
        scrollToBottom();
    }
    if (persist) saveConversations();
}

function refreshLoadingState() {
    const activePendingModelName = activeConversation
        ? pendingConversations.get(activeConversation.id)
        : null;
    const anyPending = pendingConversations.size > 0;

    AITHER.isLoading = anyPending;
    safeClassToggle(DOM.typingIndicator, "hidden", !activePendingModelName);

    if (DOM.typingModelName && activePendingModelName) {
        DOM.typingModelName.textContent = activePendingModelName;
    }

    ensureStopGenerationButton();
    if (DOM.stopButton) DOM.stopButton.classList.toggle("hidden", !anyPending);
    if (DOM.sendButton) DOM.sendButton.classList.toggle("hidden", anyPending);
    updateSendButton();

    if (activePendingModelName) scrollToBottom();
}


function updateSendButton() {
    if (!DOM.sendButton || !DOM.promptInput) return;

    const hasText = DOM.promptInput.value.trim().length > 0;
    const hasAttachments = AITHER.attachments.length > 0;

    const canSendAttachments =
        (isOmniSelected() || isOnePlusSelected()) && hasAttachments;

    const canSend = hasText || canSendAttachments;

    DOM.sendButton.disabled =
        !canSend || AITHER.isLoading;
}


/* =====================================================
   20. MODEL SELECTION
===================================================== */

window.addEventListener("aither:model-change", event => {
    const modelId =
        event.detail?.modelId ||
        event.detail?.id ||
        event.detail;

    if (
        modelId !== "nexora-one" &&
        modelId !== "nexora-one-plus" &&
        modelId !== "nexora-omni" &&
        modelId !== "nexora-omni-lite"
    ) {
        return;
    }

    AITHER.selectedModel = modelId;
    AITHER.model = getModelName(modelId);

    if (modelId !== "nexora-omni" && modelId !== "nexora-one-plus" && AITHER.attachments.length > 0) {
        AITHER.attachments = [];
        if (DOM.fileInput) DOM.fileInput.value = "";
        renderAttachments();
        showToast("Les fichiers joints ont été retirés : ce modèle ne prend pas en charge les pièces jointes.");
    }

    document.title = "AITHER — " + AITHER.model;

    syncModelCapabilities();

    if (
        (modelId === "nexora-one" || modelId === "nexora-one-plus") && 
        AITHER.attachments.length > 0 && 
        modelId === "nexora-one"
    ) {
        showToast(
            "Les fichiers sélectionnés nécessitent NEXORA OMNI V1 ou NEXORA ONE+."
        );
    }

    if (
        DOM.welcomeScreen &&
        !DOM.welcomeScreen.classList.contains("hidden")
    ) {
        requestWelcomeContent(modelId);
    }

    console.log("Modèle AITHER sélectionné :", modelId);
});


/* =====================================================
   21. VALIDATE ATTACHMENT
===================================================== */

function validateAttachment(file) {
    if (!file || typeof file.size !== "number") {
        throw new Error("Fichier invalide.");
    }

    if (file.size <= 0) {
        throw new Error("Le fichier est vide.");
    }

    if (file.size > AITHER.maxAttachmentSize) {
        throw new Error("Chaque fichier doit faire 10 Mo maximum.");
    }

    const mimeType = String(file.type || "").toLowerCase();
    const allowedTypes = new Set([
        "image/jpeg", "image/png", "image/webp", "image/gif",
        "application/pdf", "application/json",
        "text/plain", "text/csv", "text/markdown", "text/html", "text/css",
        "text/javascript", "application/javascript",
        "audio/webm", "audio/mp4", "audio/mpeg", "audio/mp3",
        "audio/wav", "audio/x-wav", "audio/ogg", "audio/flac", "audio/aac",
        "video/mp4", "video/webm", "video/quicktime"
    ]);

    if (!allowedTypes.has(mimeType)) {
        throw new Error(
            "Format non pris en charge : " + (mimeType || "type MIME inconnu") + "."
        );
    }

    return mimeType;
}

/* =====================================================
   22. SUPABASE STORAGE UPLOAD
===================================================== */

async function uploadAttachments(files, conversationId) {
    const client = getSupabaseClient();

    if (!client) {
        throw new Error("Service Supabase indisponible.");
    }

    if (!AITHER.user?.id) {
        throw new Error("Utilisateur non authentifié.");
    }

    if (!isOmniSelected() && !isOnePlusSelected()) {
        throw new Error(
            "Les pièces jointes sont réservées à NEXORA OMNI V1 et NEXORA ONE+."
        );
    }

    if (!Array.isArray(files) || files.length === 0) {
        return [];
    }

    if (files.length > AITHER.maxAttachments) {
        throw new Error("Maximum 5 fichiers par message.");
    }

    const uploaded = [];

    try {
        for (const file of files) {
            const mimeType = validateAttachment(file);
            const safeName = sanitizeFileName(file.name);

            const uniqueName = generateId() + "-" + safeName;

            const path =
                AITHER.user.id +
                "/" +
                conversationId +
                "/" +
                uniqueName;

            const { data, error } = await client.storage
                .from(AITHER.storage.bucket)
                .upload(path, file, {
                    cacheControl: "3600",
                    contentType: mimeType,
                    upsert: false
                });

            if (error) {
                throw new Error(
                    "Échec du téléversement de " +
                    file.name +
                    " : " +
                    error.message
                );
            }

            uploaded.push({
                name: file.name,
                mimeType,
                path: data?.path || path
            });
        }

        return uploaded;

    } catch (error) {
        if (uploaded.length > 0) {
            try {
                await client.storage
                    .from(AITHER.storage.bucket)
                    .remove(uploaded.map(file => file.path));
            } catch (cleanupError) {
                console.error(
                    "[AITHER STORAGE CLEANUP]",
                    cleanupError
                );
            }
        }

        throw error;
    }
}


/* =====================================================
   23. AUTHENTICATED AI BACKEND REQUEST
===================================================== */

async function getAuthenticatedAccessToken() {
    const client = getSupabaseClient();

    if (!client) {
        throw new Error("Service d'authentification indisponible.");
    }

    const { data: sessionData, error: sessionError } =
        await client.auth.getSession();

    if (sessionError || !sessionData?.session?.access_token) {
        throw new Error(
            "Votre session a expiré. Veuillez vous reconnecter."
        );
    }

    return sessionData.session.access_token;
}


async function requestAIResponse(
    conversation,
    modelId,
    uploadedAttachments = [],
    options = {}
) {
    const accessToken = await getAuthenticatedAccessToken();

    const messages = conversation.messages.map(message => ({
        role: message.role,
        content: message.content
    }));

    const isOmni = modelId === "nexora-omni";
    const isOnePlus = modelId === "nexora-one-plus";

    const response = await fetch(AITHER.api.chat, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Authorization": "Bearer " + accessToken,
            "Accept": "text/event-stream, application/json"
        },
        credentials: "same-origin",
        signal: options.signal,
        body: JSON.stringify({
            conversationId: conversation.id,
            modelId,
            messages,
            stream: true,

            attachments: (isOmni || isOnePlus)
                ? uploadedAttachments
                : [],

            webSearch:
                isOmni && AITHER.webSearchEnabled
        })
    });

    let data;
    let streamedReply = "";
    const contentType = response.headers.get("content-type") || "";

    if (response.ok && contentType.includes("text/event-stream") && response.body?.getReader) {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let completedPayload = null;
        const consumeEvent = rawEvent => {
            const dataLine = rawEvent.split(/\r?\n/).find(line => line.startsWith("data:"));
            if (!dataLine) return;
            const raw = dataLine.slice(5).trim();
            if (!raw || raw === "[DONE]") return;
            let event;
            try { event = JSON.parse(raw); } catch { event = { type: "delta", text: raw }; }
            if (event.type === "delta" || event.type === "token" || event.type === "chunk") {
                const chunk = String(event.text ?? event.delta ?? event.content ?? "");
                if (chunk) {
                    streamedReply += chunk;
                    options.onChunk?.(streamedReply);
                }
            } else if (event.type === "done" || event.type === "complete") {
                completedPayload = event;
            } else if (event.error) {
                throw new Error(event.error);
            } else if (event.choices?.[0]?.delta?.content) {
                streamedReply += event.choices[0].delta.content;
                options.onChunk?.(streamedReply);
            }
        };

        try {
            while (true) {
                const { value, done } = await reader.read();
                if (done) break;
                buffer += decoder.decode(value, { stream: true });
                const events = buffer.split(/\r?\n\r?\n/);
                buffer = events.pop() || "";
                events.forEach(consumeEvent);
            }
            buffer += decoder.decode();
            if (buffer.trim()) consumeEvent(buffer);
        } catch (error) {
            try { await reader.cancel(); } catch {}
            throw error;
        }
        data = completedPayload || {};
        if (!data.reply && !data.content && streamedReply) data.reply = streamedReply;
    } else {
        try {
            data = await response.json();
        } catch {
            throw new Error("Le serveur a renvoyé une réponse invalide.");
        }
    }

    if (response.status === 401) {
        throw new Error(
            "Session invalide. Veuillez vous reconnecter."
        );
    }

    if (response.status === 429) {
        throw new Error(
            data.error ||
            "Limite de requêtes atteinte. Réessayez plus tard."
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

    const image = data.image || {};
    let imageDataUrl = null;

    if (typeof image.dataUrl === "string") {
        imageDataUrl = image.dataUrl;
    } else if (
        typeof image.base64 === "string" &&
        typeof image.mimeType === "string"
    ) {
        imageDataUrl =
            "data:" + image.mimeType + ";base64," + image.base64;
    }

    const hasValidImage =
        typeof imageDataUrl === "string" &&
        /^data:image\/(png|jpeg|webp);base64,/i.test(imageDataUrl);

    if (hasValidImage) {
        console.log(
            "[AITHER IMAGE] Image reçue depuis le backend (auto) :",
            data.imageType || "unknown",
            data.imageModel || "unknown"
        );
    }

    return {
        reply: reply.trim(),
        groundingMetadata: data.groundingMetadata || null,
        imageDataUrl: hasValidImage ? imageDataUrl : null,
        imageType: data.imageType || null
    };
}


/* =====================================================
   24. NANO BANANA IMAGE GENERATION REQUEST
===================================================== */

async function requestAIImage(
    conversation,
    prompt,
    uploadedAttachments = [],
    signal
) {
    if (!conversation?.id) {
        throw new Error("Conversation introuvable.");
    }

    if (!String(prompt || "").trim()) {
        throw new Error("La description de l'image est vide.");
    }

    if (String(prompt).length > 5000) {
        throw new Error(
            "La description de l'image dépasse la limite autorisée."
        );
    }

    const accessToken = await getAuthenticatedAccessToken();

    const imageAttachments = Array.isArray(uploadedAttachments)
        ? uploadedAttachments.filter(file =>
            String(file.mimeType || "").startsWith("image/")
        )
        : [];

    const response = await fetch(AITHER.api.chat, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Authorization": "Bearer " + accessToken
        },
        credentials: "same-origin",
        signal,
        body: JSON.stringify({
            action: "generate-image",
            modelId: "nexora-omni",
            conversationId: conversation.id,
            prompt: String(prompt).trim(),
            attachments: imageAttachments
        })
    });

    let data;

    try {
        data = await response.json();
    } catch {
        throw new Error(
            "Le serveur a renvoyé une réponse de génération invalide."
        );
    }

    if (response.status === 401) {
        throw new Error(
            "Session invalide. Veuillez vous reconnecter."
        );
    }

    if (response.status === 429) {
        throw new Error(
            data.error ||
            "Limite de génération atteinte. Réessayez plus tard."
        );
    }

    if (!response.ok || data.success === false) {
        throw new Error(
            data.error ||
            data.message ||
            "La génération de l'image a échoué."
        );
    }

    const image = data.image || {};

    const dataUrl =
        image.dataUrl ||
        (
            image.base64 && image.mimeType
                ? "data:" + image.mimeType + ";base64," + image.base64
                : null
        );

    if (
        typeof dataUrl !== "string" ||
        !/^data:image\/(png|jpeg|webp);base64,/i.test(dataUrl)
    ) {
        throw new Error(
            "Le serveur n'a pas renvoyé une image valide."
        );
    }

    return {
        imageDataUrl: dataUrl,
        text: typeof data.text === "string"
            ? data.text.trim()
            : "Image générée par NEXORA OMNI V1."
    };
}

/* =====================================================
   24B. OMNI V1.LITE VIDEO GENERATION REQUEST
===================================================== */

async function requestAIVideo(conversation, prompt, signal) {
    const accessToken = await getAuthenticatedAccessToken();
    
    const response = await fetch(AITHER.api.video, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Authorization": "Bearer " + accessToken
        },
        credentials: "same-origin",
        signal,
        body: JSON.stringify({
            action: "start",
            prompt: prompt,
            // Required by /api/video.js to safely identify this generation.
            // A fresh key is created for every intentional start request.
            idempotencyKey: generateId()
        })
    });

    let data;
    try {
        data = await response.json();
    } catch {
        throw new Error("Le serveur a renvoyé une réponse vidéo invalide.");
    }

    if (!response.ok || data.success === false) {
        throw new Error(data.error || "Impossible de lancer la génération vidéo.");
    }

    if (data.status === "succeeded" && data.videoUrl) {
        if (!isValidHttpUrl(data.videoUrl) || new URL(data.videoUrl).protocol !== "https:") {
            throw new Error("Le serveur a renvoyé une adresse vidéo non sécurisée.");
        }
        return { videoUrl: data.videoUrl, text: data.captionAbove || "Voici ta vidéo générée 🎬" };
    }

    // The video API can route to several providers. Poll every valid
    // asynchronous job instead of assuming only Fal/Replicate providers.
    if (
        data.status === "processing" &&
        typeof data.jobId === "string" && data.jobId &&
        typeof data.rowId === "string" && data.rowId &&
        typeof data.provider === "string" && data.provider
    ) {
        return await pollVideoStatus(conversation, data, signal);
    }

    throw new Error(
        data.status === "processing"
            ? "Le serveur a lancé la vidéo, mais les informations de suivi sont incomplètes."
            : "Statut de génération vidéo inconnu."
    );
}

async function pollVideoStatus(conversation, initialData, signal) {
    let attempts = 0;
    const maxAttempts = 30;

    while (attempts < maxAttempts) {
        await new Promise((resolve, reject) => {
            const timer = setTimeout(resolve, 5000);
            if (signal?.aborted) {
                clearTimeout(timer);
                reject(new DOMException("Aborted", "AbortError"));
                return;
            }
            signal?.addEventListener("abort", () => {
                clearTimeout(timer);
                reject(new DOMException("Aborted", "AbortError"));
            }, { once: true });
        });
        attempts++;

        if (DOM.typingModelName) {
            DOM.typingModelName.textContent = `OMNI V1.lite (Vidéo: ${attempts * 5}s)...`;
        }

        let data;
        try {
            const accessToken = await getAuthenticatedAccessToken();
            const response = await fetch(AITHER.api.video, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": "Bearer " + accessToken
                },
                credentials: "same-origin",
                signal,
                body: JSON.stringify({
                    action: "status",
                    jobId: initialData.jobId,
                    rowId: initialData.rowId,
                    provider: initialData.provider,
                    falModel: initialData.falModel
                })
            });

            data = await response.json();
            if (!response.ok || data.success === false) {
                throw new Error(data.error || `Erreur de suivi vidéo (${response.status}).`);
            }
        } catch (error) {
            if (error?.name === "AbortError") throw error;
            console.warn("[VIDEO POLLING NETWORK]", error);
            continue;
        }

        // A definitive provider failure must stop polling immediately.
        if (data.status === "failed") {
            throw new Error(data.error || "La génération de la vidéo a échoué sur le serveur.");
        }

        if (data.status === "succeeded" && data.videoUrl) {
            if (!isValidHttpUrl(data.videoUrl) || new URL(data.videoUrl).protocol !== "https:") {
                throw new Error("Le serveur a renvoyé une adresse vidéo non sécurisée.");
            }
            return {
                videoUrl: data.videoUrl,
                text: data.captionAbove || "Voici ta vidéo générée 🎬"
            };
        }
    }

    throw new Error("La génération de la vidéo a pris trop de temps. Réessayez plus tard.");
}

/* =====================================================
   25. SEND MESSAGE
===================================================== */

function consumeSentAttachments(sentFiles) {
    const sameFiles =
        AITHER.attachments.length === sentFiles.length &&
        AITHER.attachments.every((file, index) =>
            file === sentFiles[index]
        );

    if (!sameFiles) return;

    AITHER.attachments = [];

    if (DOM.fileInput) {
        DOM.fileInput.value = "";
    }

    renderAttachments();
}


async function sendMessage(options = {}) {
    if (AITHER.isLoading) return;

    if (!DOM.promptInput) return;

    const text = typeof options.textOverride === "string"
        ? options.textOverride.trim()
        : DOM.promptInput.value.trim();
    const selectedModelId = options.modelOverride || getSelectedModelId();
    const selectedModelName = getModelName(selectedModelId);

    const selectedFiles = options.ignoreAttachments
        ? []
        : [...AITHER.attachments];

    if (!text && selectedFiles.length === 0) {
        return;
    }

    if (!AITHER.user) {
        showToast(
            "Connectez-vous pour utiliser " +
            selectedModelName + "."
        );
        return;
    }

    if (
        selectedFiles.length > 0 &&
        selectedModelId !== "nexora-omni" &&
        selectedModelId !== "nexora-one-plus"
    ) {
        showToast(
            "Les pièces jointes sont disponibles uniquement avec NEXORA OMNI V1 et NEXORA ONE+."
        );
        return;
    }

    if (selectedFiles.length > AITHER.maxAttachments) {
        showToast("Maximum 5 fichiers.");
        return;
    }

    try {
        let totalAttachmentSize = 0;
        selectedFiles.forEach(file => {
            validateAttachment(file);
            totalAttachmentSize += file.size;
        });
        if (totalAttachmentSize > AITHER.maxTotalAttachmentSize) {
            throw new Error("La taille totale des fichiers ne doit pas dépasser 20 Mo.");
        }
    } catch (error) {
        showToast(error.message || "Une pièce jointe n'est pas valide.");
        return;
    }

    const imageGenerationRequested = isImageGenerationRequest(text);
    const videoGenerationRequested = isVideoGenerationRequest(text);

    if (imageGenerationRequested && selectedModelId !== "nexora-omni") {
        showToast(
            "La génération d'images nécessite NEXORA OMNI V1. Sélectionnez ce modèle pour continuer."
        );
        return;
    }

    if (videoGenerationRequested && selectedModelId !== "nexora-omni-lite") {
        showToast(
            "La génération de vidéos nécessite OMNI V1.lite. Sélectionnez ce modèle pour continuer."
        );
        return;
    }

    if (!activeConversation) {
        createConversation();
    }

    const conversation = activeConversation;

    safeClassToggle(DOM.welcomeScreen, "hidden", true);
    safeClassToggle(DOM.chatScreen, "hidden", false);

    pendingConversations.set(conversation.id, selectedModelName);
    const generationController = new AbortController();
    generationControllers.set(conversation.id, generationController);
    refreshLoadingState();

    let activeStreamingMessage = null;

    try {
        let uploadedAttachments = [];

        if (selectedFiles.length > 0) {
            showToast("Téléversement des fichiers...");

            uploadedAttachments = await uploadAttachments(
                selectedFiles,
                conversation.id
            );
            if (generationController.signal.aborted) {
                throw new DOMException("Aborted", "AbortError");
            }
        }

        const userContent = text ||
            (
                uploadedAttachments.length === 1
                    ? "Veuillez analyser le fichier joint."
                    : "Veuillez analyser les fichiers joints."
            );

        addMessageTo(
            conversation,
            "user",
            userContent,
            null,
            {
                attachments: uploadedAttachments
            }
        );

        if (activeConversation?.id === conversation.id) {
            DOM.promptInput.value = "";
            DOM.promptInput.style.height = "auto";
        }

        consumeSentAttachments(selectedFiles);

        /* =====================================================
           BRANCHE A — Détection VIDÉO réussie
        ===================================================== */

        if (videoGenerationRequested) {
            showToast("OMNI V1.lite prépare votre vidéo (cela peut prendre 1 à 2 minutes)...");

            const videoResult = await requestAIVideo(
                conversation,
                text,
                generationController.signal
            );

            if (!getConversationById(conversation.id)) return;

            addMessageTo(
                conversation,
                "assistant",
                videoResult.text || "Voici ta vidéo générée 🎬",
                "nexora-omni-lite",
                {
                    videoUrl: videoResult.videoUrl
                }
            );

        }
        /* =====================================================
           BRANCHE B — Détection IMAGE réussie
        ===================================================== */
        else if (imageGenerationRequested) {
            showToast("NEXORA OMNI prépare votre image...");

            const imageResult = await requestAIImage(
                conversation,
                text,
                uploadedAttachments,
                generationController.signal
            );

            if (!getConversationById(conversation.id)) return;

            addMessageTo(
                conversation,
                "assistant",
                imageResult.text ||
                    "Image générée par NEXORA OMNI V1.",
                "nexora-omni",
                {
                    imageDataUrl: imageResult.imageDataUrl
                }
            );

        } else {

            /* =====================================================
               BRANCHE C — Chat normal (inclut NEXORA ONE et NEXORA ONE+)
            ===================================================== */

            let streamingMessage = null;
            const result = await requestAIResponse(
                conversation,
                selectedModelId,
                uploadedAttachments,
                {
                    signal: generationController.signal,
                    onChunk: fullText => {
                        if (!streamingMessage) {
                            streamingMessage = addMessageTo(
                                conversation,
                                "assistant",
                                "",
                                selectedModelId
                            );
                            activeStreamingMessage = streamingMessage;
                        }
                        updateStreamingMessage(conversation, streamingMessage, fullText);
                    }
                }
            );

            if (!getConversationById(conversation.id)) return;

            const sources = normalizeGroundingSources(result.groundingMetadata);
            if (streamingMessage) {
                updateStreamingMessage(conversation, streamingMessage, result.reply, true);
                streamingMessage.sources = sources;
                if (result.imageDataUrl) streamingMessage.imageDataUrl = result.imageDataUrl;
                // Refresh the final Markdown and message actions after the stream completes.
                if (activeConversation?.id === conversation.id) {
                    const oldNode = DOM.messagesList?.querySelector(`[data-message-id="${streamingMessage.id}"]`);
                    if (oldNode) oldNode.remove();
                    renderMessage(streamingMessage, false);
                }
            } else {
                addMessageTo(conversation, "assistant", result.reply, selectedModelId, {
                    sources,
                    imageDataUrl: result.imageDataUrl || undefined
                });
            }

            if (result.imageDataUrl) {
                showToast("Image générée par NEXORA OMNI V1.");
            }

            if (sources.length > 0) {
                console.log("[AITHER WEB SEARCH SOURCES]", sources);
            }
        }

        if (activeConversation?.id !== conversation.id) {
            showToast(
                "Nouvelle réponse dans « " +
                (conversation.title || "Nouvelle conversation") +
                " »."
            );
        }

    } catch (error) {
        if (error?.name === "AbortError") {
            if (activeConversation?.id === conversation.id) {
                const partial = activeStreamingMessage && conversation.messages.includes(activeStreamingMessage)
                    ? activeStreamingMessage
                    : null;
                if (partial) {
                    partial.content += "\n\n[Réponse interrompue]";
                    saveConversations();
                    if (DOM.messagesList) {
                        DOM.messagesList.innerHTML = "";
                        conversation.messages.forEach(message => renderMessage(message, false));
                    }
                }
            }
            showToast("Génération arrêtée.");
            return;
        }

        console.error("[AITHER CHAT - " + selectedModelName + "]", error);

        if (activeStreamingMessage && conversation.messages.includes(activeStreamingMessage)) {
            const interrupted = "\n\n[Réponse interrompue suite à une erreur]";
            if (!activeStreamingMessage.content.includes(interrupted.trim())) {
                updateStreamingMessage(conversation, activeStreamingMessage, activeStreamingMessage.content + interrupted, true);
                if (activeConversation?.id === conversation.id) {
                    const oldNode = DOM.messagesList?.querySelector(`[data-message-id="${activeStreamingMessage.id}"]`);
                    if (oldNode) oldNode.remove();
                    renderMessage(activeStreamingMessage, false);
                }
            }
        }

        if (activeConversation?.id === conversation.id) {
            showToast(
                error.message ||
                "Impossible de contacter " + selectedModelName + "."
            );
        } else {
            showToast(
                "La réponse de « " +
                (conversation.title || "Nouvelle conversation") +
                " » n'a pas pu être générée."
            );
        }

    } finally {
        pendingConversations.delete(conversation.id);
        generationControllers.delete(conversation.id);
        refreshLoadingState();
        if (conversation.messages.some(message => message.role === "assistant")) {
            await syncConversationsFromCloud({ silent: true });
        }

        if (activeConversation?.id === conversation.id) {
            DOM.promptInput.focus();
            scrollToBottom();
        }
    }
}


async function regenerateLastResponse(conversationId, assistantMessageId) {
    if (!conversationId || pendingConversations.has(conversationId)) return;

    const client = getSupabaseClient();
    const userId = AITHER.user?.id;
    if (!client || !userId) {
        showToast("Connectez-vous pour régénérer cette réponse.");
        return;
    }

    // Capture the exact turn before syncing. A cloud refresh may replace local
    // message IDs, so cloudId must never be treated as the source of truth.
    const beforeSync = getConversationById(conversationId);
    const beforeAssistant = beforeSync?.messages?.at(-1);
    const beforeUser = beforeSync?.messages?.at(-2);
    if (!beforeSync || !beforeAssistant || beforeAssistant.id !== assistantMessageId) {
        showToast("Seule la dernière réponse peut être régénérée.");
        return;
    }
    if (beforeUser?.role !== "user" || beforeAssistant.role !== "assistant") {
        showToast("Cette réponse ne peut pas être régénérée.");
        return;
    }
    if (beforeUser.attachments?.length) {
        showToast("La régénération des messages avec pièces jointes n'est pas encore disponible.");
        return;
    }

    const prompt = String(beforeUser.content || "").trim();
    const oldAnswer = String(beforeAssistant.content || "");
    if (!prompt) return;

    try {
        // Best-effort refresh. The authoritative check below is performed
        // directly against this user's rows in Supabase.
        await syncConversationsFromCloud({ silent: true });

        const conversation = getConversationById(conversationId);
        const lastAssistant = conversation?.messages?.at(-1);
        const lastUser = conversation?.messages?.at(-2);
        if (
            !conversation ||
            lastUser?.role !== "user" ||
            lastAssistant?.role !== "assistant" ||
            String(lastUser.content || "").trim() !== prompt ||
            String(lastAssistant.content || "") !== oldAnswer
        ) {
            showToast("La conversation a changé. Actualisez-la puis réessayez.");
            return;
        }

        // Resolve the last two persisted messages from the database. This fixes
        // cases where local messages have no cloudId despite existing in cloud.
        const { data: cloudRows, error: lookupError } = await client
            .from("messages")
            .select("id,conversation_id,user_id,role,content,created_at")
            .eq("conversation_id", conversationId)
            .eq("user_id", userId)
            .order("created_at", { ascending: false })
            .order("id", { ascending: false })
            .limit(2);

        if (lookupError) throw lookupError;
        const latest = Array.isArray(cloudRows) ? cloudRows : [];
        const cloudAssistant = latest[0];
        const cloudUser = latest[1];
        if (
            latest.length !== 2 ||
            cloudUser?.role !== "user" ||
            cloudAssistant?.role !== "assistant" ||
            String(cloudUser.content || "").trim() !== prompt ||
            String(cloudAssistant.content || "") !== oldAnswer
        ) {
            showToast("Les deux derniers messages ne correspondent pas à cette réponse dans le cloud. Actualisez l'historique puis réessayez.");
            return;
        }

        const cloudIds = [cloudUser.id, cloudAssistant.id];
        const { data: deletedRows, error: deleteError } = await client
            .from("messages")
            .delete()
            .in("id", cloudIds)
            .eq("conversation_id", conversationId)
            .eq("user_id", userId)
            .select("id");

        if (deleteError || !Array.isArray(deletedRows) || deletedRows.length !== 2) {
            console.error(
                "[AITHER REGENERATE DELETE]",
                deleteError || "Deux messages attendus, suppression confirmée : " + (deletedRows?.length ?? 0)
            );
            showToast("Impossible de préparer une nouvelle réponse. Aucun changement local n'a été effectué.");
            return;
        }

        const modelId = lastAssistant.modelId || conversation.modelId || getSelectedModelId();
        conversation.messages.splice(-2, 2);
        conversation.updatedAt = Date.now();
        saveConversations();

        activeConversation = conversation;
        AITHER.activeConversationId = conversationId;
        openConversation(conversationId);
        if (DOM.promptInput) DOM.promptInput.value = prompt;

        // The standard send pipeline recreates the user and assistant rows,
        // applies normal plan/rate-limit checks, and persists the replacement.
        await sendMessage({
            textOverride: prompt,
            modelOverride: modelId,
            ignoreAttachments: true
        });
    } catch (error) {
        console.error("[AITHER REGENERATE]", error);
        showToast(error?.message || "La régénération a échoué. Réessayez après avoir actualisé l'historique.");
    }
}

/* =====================================================
   26. ATTACHMENTS PREVIEW
===================================================== */

function renderAttachments() {
    if (!DOM.attachmentPreview) {
        updateSendButton();
        return;
    }

    DOM.attachmentPreview.innerHTML = "";

    if (AITHER.attachments.length === 0) {
        DOM.attachmentPreview.classList.add("hidden");
        updateSendButton();
        return;
    }

    DOM.attachmentPreview.classList.remove("hidden");

    AITHER.attachments.forEach((file, index) => {
        const item = document.createElement("div");
        item.className = "attachment-item";

        const name = document.createElement("span");
        name.textContent = file.name;

        const remove = document.createElement("button");
        remove.type = "button";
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

    updateSendButton();
}


/* =====================================================
   27. INITIALIZE ATTACHMENTS
===================================================== */

function initializeAttachments() {
    if (!DOM.attachmentButton || !DOM.fileInput) return;

    DOM.fileInput.multiple = true;

    DOM.fileInput.accept = [
        "image/jpeg", "image/png", "image/webp", "image/gif",
        "application/pdf", "application/json",
        "text/plain", "text/csv", "text/markdown", "text/html", "text/css",
        "text/javascript", "application/javascript",
        "audio/webm", "audio/mp4", "audio/mpeg", "audio/mp3",
        "audio/wav", "audio/x-wav", "audio/ogg", "audio/flac", "audio/aac",
        "video/mp4", "video/webm", "video/quicktime"
    ].join(",");

    DOM.attachmentButton.addEventListener("click", () => {
        if (!isOmniSelected() && !isOnePlusSelected()) {
            showToast(
                "Les pièces jointes nécessitent NEXORA OMNI V1 ou NEXORA ONE+."
            );
            return;
        }

        DOM.fileInput.click();
    });

    DOM.fileInput.addEventListener("change", event => {
        const files = Array.from(event.target.files || []);

        if (!isOmniSelected() && !isOnePlusSelected()) {
            showToast(
                "Les pièces jointes nécessitent NEXORA OMNI V1 ou NEXORA ONE+."
            );

            DOM.fileInput.value = "";
            return;
        }

        files.forEach(file => {
            if (AITHER.attachments.length >= AITHER.maxAttachments) {
                showToast("Maximum 5 fichiers.");
                return;
            }

            try {
                validateAttachment(file);

                const duplicate = AITHER.attachments.some(
                    existing =>
                        existing.name === file.name &&
                        existing.size === file.size &&
                        existing.lastModified === file.lastModified
                );

                if (!duplicate) {
                    const currentTotal = AITHER.attachments.reduce(
                        (total, item) => total + item.size,
                        0
                    );
                    if (currentTotal + file.size > AITHER.maxTotalAttachmentSize) {
                        throw new Error("La taille totale des fichiers ne doit pas dépasser 20 Mo.");
                    }
                    AITHER.attachments.push(file);
                }
            } catch (error) {
                showToast(error.message);
            }
        });

        renderAttachments();
        DOM.fileInput.value = "";
    });
}


/* =====================================================
   28. WEB SEARCH CONTROL
===================================================== */

function initializeWebSearch() {
    if (!DOM.webSearchButton) return;

    DOM.webSearchButton.addEventListener("click", () => {
        if (!isOmniSelected()) {
            showToast(
                "La recherche Web est réservée à NEXORA OMNI V1."
            );
            return;
        }

        AITHER.webSearchEnabled = !AITHER.webSearchEnabled;

        DOM.webSearchButton.classList.toggle(
            "active",
            AITHER.webSearchEnabled
        );

        showToast(
            AITHER.webSearchEnabled
                ? "Recherche Web activée."
                : "Recherche Web désactivée."
        );
    });

    syncModelCapabilities();
}


/* =====================================================
   29. VOICE INPUT - ENVOI VOCAL VRAI - FIX COUPE
===================================================== */

let mediaRecorder = null;
let audioChunks = [];
let isRecordingVoice = false;
let recordingStartTime = 0;

function initializeVoiceInput() {
    if (!DOM.microphoneButton) return;

    DOM.microphoneButton.addEventListener("click", async () => {
        if (isRecordingVoice) {
            await stopAndSendVoice();
            return;
        }
        await startVoiceRecording();
    });
}

async function startVoiceRecording() {
    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

        mediaRecorder = new MediaRecorder(stream, { mimeType: "audio/webm" });
        audioChunks = [];
        isRecordingVoice = true;
        recordingStartTime = Date.now();

        mediaRecorder.ondataavailable = (e) => {
            if (e.data && e.data.size > 0) {
                audioChunks.push(e.data);
            }
        };

        mediaRecorder.start(250);
        DOM.microphoneButton?.classList.add("active", "recording");
        showToast("🎤 Enregistrement... Parle maintenant, re-clique pour envoyer.");
    } catch (error) {
        console.error("[AITHER VOICE]", error);
        isRecordingVoice = false;
        showToast("Impossible d'accéder au microphone.");
    }
}

async function stopAndSendVoice() {
    if (!mediaRecorder || !isRecordingVoice) return;

    const duration = Date.now() - recordingStartTime;
    isRecordingVoice = false;
    DOM.microphoneButton?.classList.remove("active", "recording");

    const recorderToStop = mediaRecorder;
    const streamToStop = mediaRecorder.stream;

    if (duration < 1000) {
        showToast("Parle plus longtemps, au moins 1 seconde.");
    }

    recorderToStop.onstop = async () => {
        try {
            await new Promise(r => setTimeout(r, 200));

            const audioBlob = new Blob(audioChunks, { type: "audio/webm" });
            console.log("[AITHER VOICE] Taille:", audioBlob.size, "Durée:", duration + "ms");

            if (audioBlob.size < 2000) {
                showToast("Vocal trop court ou vide. Recommence en parlant plus fort et plus longtemps.");
                return;
            }

            const voiceFile = new File(
                [audioBlob],
                `vocal-${Date.now()}.webm`,
                { type: "audio/webm" }
            );

            AITHER.attachments.push(voiceFile);

            if (DOM.promptInput && !DOM.promptInput.value.trim()) {
                DOM.promptInput.value = "Écoute ce vocal et réponds à ma question.";
            }

            await sendMessage();

        } catch (error) {
            console.error("[AITHER VOICE SEND]", error);
            showToast(error.message || "Impossible d'envoyer le vocal.");
        } finally {
            audioChunks = [];
            mediaRecorder = null;
            if (streamToStop) {
                streamToStop.getTracks().forEach((t) => t.stop());
            }
        }
    };

    try {
        if (recorderToStop.state !== "inactive") {
            recorderToStop.requestData();
            recorderToStop.stop();
        }
    } catch (error) {
        console.error("[AITHER VOICE STOP]", error);
        mediaRecorder = null;
        if (streamToStop) {
            streamToStop.getTracks().forEach((t) => t.stop());
        }
    }
}


/* =====================================================
   30. INPUT & KEYBOARD
===================================================== */

function autoResizeInput() {
    if (!DOM.promptInput) return;

    DOM.promptInput.style.height = "auto";

    DOM.promptInput.style.height =
        Math.min(DOM.promptInput.scrollHeight, 180) + "px";

    updateSendButton();
}


function initializeInput() {
    if (!DOM.promptInput || !DOM.sendButton) return;
    ensureStopGenerationButton();

    DOM.promptInput.addEventListener("input", autoResizeInput);

    DOM.promptInput.addEventListener("keydown", event => {
        const preferences = getUserPreferences();

        const enterToSend =
            preferences.enterToSend !== false;

        if (
            event.key === "Enter" &&
            !event.shiftKey &&
            !event.isComposing &&
            enterToSend
        ) {
            event.preventDefault();
            sendMessage();
        }
    });

    DOM.sendButton.addEventListener("click", sendMessage);
}


/* =====================================================
   31. SUGGESTIONS
===================================================== */

function initializeSuggestions() {
    if (!DOM.suggestions) return;

    DOM.suggestions.addEventListener("click", event => {
        const button = event.target.closest(".suggestion-card");

        if (!button) return;

        const prompt = button.dataset.prompt;

        if (!prompt || !DOM.promptInput) return;

        DOM.promptInput.value = prompt;

        autoResizeInput();
        DOM.promptInput.focus();
    });
}


/* =====================================================
   32. SIDEBAR
===================================================== */

function openSidebar() {
    DOM.sidebar?.classList.add("open");
    DOM.sidebarOverlay?.classList.add("visible");
}


function closeSidebar() {
    DOM.sidebar?.classList.remove("open");
    DOM.sidebarOverlay?.classList.remove("visible");
}


function initializeSidebar() {
    DOM.sidebarOpen?.addEventListener("click", openSidebar);
    DOM.sidebarClose?.addEventListener("click", closeSidebar);
    DOM.sidebarOverlay?.addEventListener("click", closeSidebar);
}


/* =====================================================
   33. NEW CHAT
===================================================== */

function initializeNewChat() {
    DOM.newChatButton?.addEventListener("click", startNewChat);
    DOM.newChatTopButton?.addEventListener("click", startNewChat);
}


/* =====================================================
   34. PROFILE MENU
===================================================== */

function initializeProfileMenu() {
    DOM.profileButton?.addEventListener("click", event => {
        event.stopPropagation();

        DOM.profileMenu?.classList.toggle("hidden");
    });

    document.addEventListener("click", event => {
        if (
            DOM.profileMenu &&
            DOM.profileButton &&
            !DOM.profileMenu.contains(event.target) &&
            !DOM.profileButton.contains(event.target)
        ) {
            DOM.profileMenu.classList.add("hidden");
        }
    });

    DOM.helpButton?.addEventListener("click", () => {
        DOM.profileMenu?.classList.add("hidden");

        showToast(
            "Le centre d'assistance sera bientôt disponible."
        );
    });

    DOM.logoutButton?.addEventListener("click", async () => {
        DOM.profileMenu?.classList.add("hidden");

        const auth = AITHER.Auth;

        if (!auth?.signOut) {
            showToast("Service de déconnexion indisponible.");
            return;
        }

        DOM.logoutButton.disabled = true;

        try {
            const result = await auth.signOut();

            if (result?.error) {
                throw result.error;
            }

            showToast("Déconnexion effectuée.");

        } catch (error) {
            console.error("[AITHER LOGOUT]", error);
            showToast("Impossible de vous déconnecter.");

        } finally {
            DOM.logoutButton.disabled = false;
        }
    });
}


/* =====================================================
   35. SETTINGS & SUBSCRIPTION INTEGRATION
===================================================== */

function initializeAccountActions() {
    DOM.settingsButton?.addEventListener("click", () => {
        DOM.profileMenu?.classList.add("hidden");

        if (typeof AITHER.Settings?.open === "function") {
            AITHER.Settings.open();
        } else {
            showToast("Les paramètres ne sont pas disponibles.");
        }
    });

    DOM.accountButton?.addEventListener("click", () => {
        DOM.profileMenu?.classList.add("hidden");

        if (typeof AITHER.Settings?.open === "function") {
            AITHER.Settings.open("account");
        } else {
            showToast("La gestion du compte n'est pas disponible.");
        }
    });

    const openSubscription = () => {
        DOM.profileMenu?.classList.add("hidden");

        const subscription = AITHER.Subscription;

        if (typeof subscription?.open === "function") {
            subscription.open();
        } else if (typeof subscription?.show === "function") {
            subscription.show();
        } else {
            showToast("Les abonnements ne sont pas disponibles.");
        }
    };

    DOM.subscriptionButton?.addEventListener(
        "click",
        openSubscription
    );

    DOM.upgradeButton?.addEventListener(
        "click",
        openSubscription
    );
}


/* =====================================================
   36. SEARCH HISTORY
===================================================== */

function initializeHistorySearch() {
    if (
        !DOM.searchHistoryButton ||
        !DOM.searchModal ||
        !DOM.historySearchInput ||
        !DOM.searchResults
    ) {
        return;
    }

    DOM.searchHistoryButton.addEventListener("click", () => {
        DOM.searchModal.classList.remove("hidden");

        DOM.historySearchInput.value = "";
        DOM.searchResults.innerHTML = "";

        DOM.historySearchInput.focus();

        closeSidebar();
    });

    DOM.closeSearchModal?.addEventListener("click", () => {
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
            const titleMatches = String(conversation.title || "")
                .toLowerCase()
                .includes(query);

            const messageMatches = conversation.messages.some(message =>
                String(message.content || "").toLowerCase().includes(query)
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

            button.type = "button";
            button.className = "search-result-item";
            button.textContent =
                conversation.title || "Nouvelle conversation";

            button.addEventListener("click", () => {
                DOM.searchModal.classList.add("hidden");
                openConversation(conversation.id);
            });

            DOM.searchResults.appendChild(button);
        });
    });
}


/* =====================================================
   37. RESTORE LAST CONVERSATION
===================================================== */

function restoreLastConversation() {
    let savedId = null;

    try {
        savedId = localStorage.getItem(
            AITHER.storage.activeConversation
        );
    } catch (error) {
        console.warn("[AITHER HISTORY RESTORE]", error);
    }

    if (savedId && getConversationById(savedId)) {
        openConversation(savedId);
    } else {
        showWelcomeScreen();
    }
}


/* =====================================================
   37B. RETURN TO WELCOME SCREEN AFTER BACKGROUND
===================================================== */

function initializeBackgroundReturn() {
    document.addEventListener("visibilitychange", () => {

        if (document.visibilityState === "hidden") {
            hiddenAt = Date.now();
            return;
        }

        const away = hiddenAt ? Date.now() - hiddenAt : 0;

        hiddenAt = null;

        if (
            away > AITHER.homeAfterBackgroundMs &&
            appInitializedForUserId &&
            activeConversation &&
            !AITHER.isLoading &&
            AITHER.attachments.length === 0 &&
            !DOM.promptInput?.value.trim()
        ) {
            showWelcomeScreen(false);
        }
    });
}


/* =====================================================
   38. KEYBOARD SHORTCUTS
===================================================== */

function initializeKeyboardShortcuts() {
    document.addEventListener("keydown", event => {
        if (
            (event.ctrlKey || event.metaKey) &&
            event.key.toLowerCase() === "k"
        ) {
            if (
                DOM.searchModal &&
                DOM.historySearchInput
            ) {
                event.preventDefault();

                DOM.searchModal.classList.remove("hidden");
                DOM.historySearchInput.focus();
            }
        }

        if (event.key === "Escape") {
            closeSidebar();

            DOM.searchModal?.classList.add("hidden");
            DOM.profileMenu?.classList.add("hidden");
        }
    });
}


/* =====================================================
   39. INITIALIZE INTERFACE
===================================================== */

function initializeInterfaceListeners() {
    if (interfaceListenersInitialized) return;

    initializeSidebar();
    initializeNewChat();
    initializeProfileMenu();
    initializeAccountActions();
    initializeHistorySearch();

    initializeInput();
    initializeSuggestions();
    initializeAttachments();
    initializeWebSearch();
    initializeVoiceInput();
    initializeKeyboardShortcuts();
    initializeBackgroundReturn();

    interfaceListenersInitialized = true;
}


/* =====================================================
   40. LOAD AUTHENTICATED PROFILE
===================================================== */

async function loadAuthenticatedProfile(user) {
    const client = getSupabaseClient();

    if (!client || !user) {
        throw new Error(
            "Utilisateur ou client Supabase introuvable."
        );
    }

    const { data, error } = await client
        .from("profiles")
        .select("id, display_name, email, avatar_url, plan, created_at")
        .eq("id", user.id)
        .maybeSingle();

    if (error) {
        console.error("[AITHER PROFILE]", error);
    }

    AITHER.user = user;

    AITHER.profile = data || {
        id: user.id,
        display_name:
            user.user_metadata?.display_name ||
            user.email?.split("@")[0] ||
            "Utilisateur",
        email: user.email || "",
        avatar_url: null,
        plan: "FREE"
    };

    AITHER.profile.plan = "FREE";

    // Le rôle app_metadata est géré par Supabase Auth et n'est pas modifiable
    // par l'utilisateur. Il sert de fallback UI si /api/subscription est
    // momentanément indisponible ou si une ancienne version ne renvoie pas
    // encore le champ fullAccess. Les API serveur continuent de revérifier
    // le rôle indépendamment à chaque requête.
    const sessionRole = String(user.app_metadata?.role || "USER").trim().toUpperCase();
    const trustedSessionRole = ["OWNER", "ADMIN"].includes(sessionRole)
        ? sessionRole
        : "USER";
    AITHER.role = trustedSessionRole;
    AITHER.hasFullAccess = ["OWNER", "ADMIN"].includes(trustedSessionRole);

    try {
        const { data: sessionData } =
            await client.auth.getSession();

        if (sessionData?.session?.access_token) {
            const res = await fetch("/api/subscription", {
                method: "GET",
                headers: {
                    "Authorization":
                        `Bearer ${sessionData.session.access_token}`
                },
                credentials: "same-origin"
            });

            if (res.ok) {
                const planData = await res.json();

                if (
                    planData.success === true &&
                    ["FREE", "PRO", "ULTRA", "PREMIUM", "STUDIO"].includes(
                        String(planData.plan || "").toUpperCase()
                    )
                ) {
                    AITHER.profile.plan =
                        String(planData.plan).toUpperCase();
                    // Si l'API fournit explicitement un rôle, il prévaut.
                    // Sinon, on conserve le rôle app_metadata du user Supabase.
                    const apiRoleProvided = typeof planData.role === "string";
                    const verifiedRole = String(
                        apiRoleProvided ? planData.role : trustedSessionRole
                    ).trim().toUpperCase();
                    AITHER.role = ["OWNER", "ADMIN"].includes(verifiedRole)
                        ? verifiedRole
                        : "USER";

                    // Respecter un booléen explicitement renvoyé par l'API.
                    // Si le champ n'existe pas (ancienne API), fallback sur
                    // le rôle signé fourni par Supabase Auth.
                    const apiAccessProvided = typeof planData.fullAccess === "boolean";
                    AITHER.hasFullAccess = apiAccessProvided
                        ? planData.fullAccess && ["OWNER", "ADMIN"].includes(AITHER.role)
                        : ["OWNER", "ADMIN"].includes(AITHER.role);
                }
            }
        }
    } catch (error) {
        console.error("[AITHER PLAN FETCH]", error);
        AITHER.profile.plan = "FREE";
        // Ne pas effacer un rôle privilégié déjà lu depuis app_metadata.
        AITHER.role = trustedSessionRole;
        AITHER.hasFullAccess = ["OWNER", "ADMIN"].includes(trustedSessionRole);
    }

    AITHER.ModelSelector?.setUserPlan?.(
        AITHER.profile.plan || "FREE"
    );
    AITHER.ModelSelector?.setAccessContext?.(
        AITHER.role,
        AITHER.hasFullAccess === true
    );

    return AITHER.profile;
}

/* =====================================================
   41. START APPLICATION FOR USER
===================================================== */

async function startAppForSession(session) {
    const user = session?.user;

    if (!user) return;

    if (appInitializedForUserId === user.id) {
        AITHER.session = session;
        AITHER.user = user;
        return;
    }

    if (pendingUserId === user.id) return;

    pendingUserId = user.id;

    try {
        AITHER.session = session;

        await loadAuthenticatedProfile(user);

        if (AITHER.user?.id !== user.id) return;

        configureUserStorage(user.id);
        loadConversations();
        await syncConversationsFromCloud({ silent: true });

        initializeProfile();
        renderHistory();

        initializeInterfaceListeners();
        syncModelCapabilities();

        showWelcomeScreen(false);

        appInitializedForUserId = user.id;

        console.log("--------------------------------");
        console.log("AITHER INITIALIZED");
        console.log("Product:", AITHER.name);
        console.log("Selected model:", getCurrentModelName());
        console.log("Authenticated user:", user.id);
        console.log("Storage bucket:", AITHER.storage.bucket);
        console.log("--------------------------------");

    } catch (error) {
        console.error("[AITHER INITIALIZATION]", error);

        showToast(
            "Impossible de charger votre espace AITHER."
        );

    } finally {
        if (pendingUserId === user.id) {
            pendingUserId = null;
        }
    }
}


window.addEventListener("focus", () => {
    if (AITHER.user?.id) syncConversationsFromCloud({ silent: true });
});

document.addEventListener("visibilitychange", () => {
    if (!document.hidden && AITHER.user?.id) {
        syncConversationsFromCloud({ silent: true });
    }
});

/* =====================================================
   42. AUTHENTICATION LISTENER
===================================================== */

async function initializeAITHER() {
    console.log("AITHER: waiting for authentication...");

    checkPaymentStatus();

    const client = getSupabaseClient();

    if (!client) {
        console.error(
            "AITHER Auth client unavailable. Vérifie auth.js."
        );

        showToast(
            "Le service d'authentification est indisponible."
        );

        return;
    }

    client.auth.onAuthStateChange((event, session) => {
        if (event === "SIGNED_OUT") {
            AITHER.user = null;
            AITHER.profile = null;
            AITHER.session = null;

            AITHER.welcomeCache = {};
            AITHER.welcomeRequests = {};
            AITHER.welcomeRequestVersion = {};

            appInitializedForUserId = null;
            pendingUserId = null;

            conversations = [];
            activeConversation = null;

            AITHER.attachments = [];
            AITHER.activeConversationId = null;
            AITHER.isLoading = false;
            AITHER.webSearchEnabled = false;

            renderAttachments();

            generationControllers.forEach(controller => controller.abort());
            generationControllers.clear();
            pendingConversations.clear();
            refreshLoadingState();

            return;
        }

        if (
            session?.user &&
            [
                "SIGNED_IN",
                "INITIAL_SESSION",
                "TOKEN_REFRESHED",
                "USER_UPDATED"
            ].includes(event)
        ) {
            setTimeout(() => {
                startAppForSession(session);
            }, 0);
        }
    });

    try {
        const { data, error } = await client.auth.getSession();

        if (error) throw error;

        if (data?.session?.user) {
            await startAppForSession(data.session);
        }
    } catch (error) {
        console.error("[AITHER SESSION]", error);

        showToast(
            "Impossible de vérifier votre session."
        );
    }
}


/* =====================================================
   43. PUBLIC APPLICATION API
===================================================== */

AITHER.App = {
    sendMessage,
    startNewChat,
    openConversation,
    deleteConversation,

    getConversations() {
        return conversations;
    },

    getActiveConversation() {
        return activeConversation;
    },

    getSelectedModelId,
    getCurrentModelName,

    refreshWelcome(forceRefresh = false) {
        return refreshWelcomeForSelectedModel(forceRefresh);
    },

    refreshProfile() {
        initializeProfile();
        return AITHER.profile;
    },

    renderHistory,
    showToast
};


/* =====================================================
   44. APPLICATION START
===================================================== */

if (document.readyState === "loading") {
    document.addEventListener(
        "DOMContentLoaded",
        initializeAITHER,
        { once: true }
    );
} else {
    initializeAITHER();
}


/* =====================================================
   AITHER — TITRE D'ACCUEIL SELON L'HEURE ET LA LANGUE
   ===================================================== */

const WELCOME_GREETINGS = {
    fr: ["Bonjour", "Bon après-midi", "Bonsoir"],
    en: ["Good morning", "Good afternoon", "Good evening"],
    es: ["Buenos días", "Buenas tardes", "Buenas noches"],
    pt: ["Bom dia", "Boa tarde", "Boa noite"],
    ht: ["Bonjou", "Bon apremidi", "Bonswa"],
    de: ["Guten Morgen", "Guten Tag", "Guten Abend"],
    it: ["Buongiorno", "Buon pomeriggio", "Buonasera"],
    zh: ["早上好", "下午好", "晚上好"]
};

function getWelcomeGreeting() {
    const language = (window.AITHER && window.AITHER.I18n && window.AITHER.I18n.getLanguage()) || "fr";
    const set = WELCOME_GREETINGS[language] || WELCOME_GREETINGS.fr;
    const hour = new Date().getHours();

    if (hour >= 5 && hour < 12) return set[0];
    if (hour >= 12 && hour < 18) return set[1];
    return set[2];
}

function applyWelcomeGreeting() {
    const heading = DOM.welcomeUser && DOM.welcomeUser.closest("h1");
    if (!heading) return;

    const node = [...heading.childNodes].find(item => item.nodeType === 3 && item.nodeValue.trim());
    if (!node) return;

    const next = node.nodeValue.match(/^\s*/)[0] + getWelcomeGreeting();
    if (node.nodeValue !== next) node.nodeValue = next;
}

(function initWelcomeGreeting() {
    const run = () => applyWelcomeGreeting();

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", run, { once: true });
    } else {
        run();
    }

    window.addEventListener("aither:language-change", run);
    document.addEventListener("visibilitychange", () => {
        if (!document.hidden) run();
    });
    setInterval(run, 10 * 60 * 1000);
})();

/* Lien profond : app.html?view=settings ouvre les paramètres */
window.addEventListener("load", () => {
    const view = new URLSearchParams(window.location.search).get("view");
    if (view !== "settings") return;
    let tries = 0;
    const timer = setInterval(() => {
        tries++;
        if (typeof window.AITHER?.Settings?.open === "function") {
            clearInterval(timer);
            window.AITHER.Settings.open();
            window.history.replaceState({}, document.title, window.location.pathname);
        } else if (tries > 20) {
            clearInterval(timer);
        }
    }, 250);
});
