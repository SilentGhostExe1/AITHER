
/* =====================================================
   AITHER — Modèles ONE+ et OMNI V1.LITE
   Extension de app.js

   Version 1.1.0 — Correctif génération vidéo

   - NEXORA ONE+ : fichiers, photos, PDF, voix.
   - NEXORA OMNI V1.LITE : génération vidéo.
   - Confirmation contextuelle des demandes vidéo.
   - Idempotency key obligatoire.
   - Suivi sécurisé des générations vidéo.

   Nécessite models.js version 1.3.0.
   À charger après app.js.
===================================================== */

"use strict";

(function () {

    const VIDEO_API = "/api/video";
    const VIDEO_POLL_MS = 4000;
    const VIDEO_TIMEOUT_MS = 6 * 60 * 1000;

    function infoMap() {
        return window.AITHER.ModelInfo || {};
    }

    function isKnown(modelId) {
        return Boolean(infoMap()[modelId]);
    }

    function info(modelId) {
        const map = infoMap();
        return map[modelId] || map["nexora-one"] || {};
    }

    /* ---------- Modèle sélectionné ---------- */

    window.getSelectedModelId = function () {
        let selected = null;

        try {
            selected =
                window.AITHER.ModelSelector?.getSelectedModel?.() || null;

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

        if (!isKnown(selected)) {
            try {
                selected = localStorage.getItem("aither_selected_model");
            } catch {
                selected = null;
            }
        }

        if (!isKnown(selected)) {
            selected = window.AITHER.selectedModel;
        }

        if (!isKnown(selected)) {
            selected = "nexora-one";
        }

        window.AITHER.selectedModel = selected;

        return selected;
    };

    window.getModelName = function (modelId) {
        return info(modelId).name || "NEXORA ONE";
    };

    window.getCurrentModelName = function () {
        return window.getModelName(window.getSelectedModelId());
    };

    window.isOmniSelected = function () {
        return Boolean(info(window.getSelectedModelId()).attachments);
    };

    window.syncModelCapabilities = function () {
        const caps = info(window.getSelectedModelId());

        if (!caps.webSearch && window.AITHER.webSearchEnabled) {
            window.AITHER.webSearchEnabled = false;
        }

        if (DOM.webSearchButton) {
            DOM.webSearchButton.disabled = !caps.webSearch;

            DOM.webSearchButton.classList.toggle(
                "active",
                Boolean(caps.webSearch && window.AITHER.webSearchEnabled)
            );

            DOM.webSearchButton.title = caps.webSearch
                ? "Activer ou désactiver la recherche Web"
                : "La recherche Web est disponible avec NEXORA OMNI V1";
        }

        if (DOM.attachmentButton) {
            DOM.attachmentButton.disabled = !caps.attachments;

            DOM.attachmentButton.title = caps.attachments
                ? "Ajouter des fichiers"
                : "Les pièces jointes sont disponibles avec NEXORA ONE+ et NEXORA OMNI V1";
        }

        updateSendButton();
    };

    window.initializeWebSearch = function () {
        if (!DOM.webSearchButton) return;

        DOM.webSearchButton.addEventListener("click", () => {
            if (!info(window.getSelectedModelId()).webSearch) {
                showToast(
                    "La recherche Web est réservée à NEXORA OMNI V1."
                );
                return;
            }

            window.AITHER.webSearchEnabled =
                !window.AITHER.webSearchEnabled;

            DOM.webSearchButton.classList.toggle(
                "active",
                window.AITHER.webSearchEnabled
            );

            showToast(
                window.AITHER.webSearchEnabled
                    ? "Recherche Web activée."
                    : "Recherche Web désactivée."
            );
        });

        window.syncModelCapabilities();
    };

    /* ---------- Changement de modèle ---------- */

    window.addEventListener("aither:model-change", event => {
        const modelId =
            event.detail?.modelId ||
            event.detail?.id ||
            event.detail;

        if (!isKnown(modelId)) return;

        window.AITHER.selectedModel = modelId;
        window.AITHER.model = window.getModelName(modelId);

        document.title = "AITHER — " + window.AITHER.model;

        window.syncModelCapabilities();

        if (
            !info(modelId).attachments &&
            window.AITHER.attachments.length > 0
        ) {
            showToast(
                "Les fichiers sélectionnés nécessitent NEXORA ONE+ ou NEXORA OMNI V1."
            );
        }

        if (
            DOM.welcomeScreen &&
            !DOM.welcomeScreen.classList.contains("hidden")
        ) {
            requestWelcomeContent(modelId);
        }
    });

    /* ---------- Stockage des messages ---------- */

    window.addMessageTo = function (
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
            message.modelName = window.getModelName(modelId);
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
            typeof options.videoUrl === "string" &&
            /^https?:\/\//i.test(options.videoUrl)
        ) {
            message.videoUrl = options.videoUrl;

            if (typeof options.videoCaption === "string") {
                message.videoCaption =
                    options.videoCaption.slice(0, 200);
            }
        }

        conversation.messages.push(message);
        conversation.updatedAt = Date.now();

        if (
            conversation.messages.length >
            window.AITHER.maxMessages
        ) {
            conversation.messages.shift();
        }

        saveConversations();
        updateConversationTitle(conversation);

        if (
            activeConversation &&
            activeConversation.id === conversation.id
        ) {
            renderMessage(message);
        }

        return message;
    };

    /* ---------- Affichage des vidéos ---------- */

    const previousRenderMessage = window.renderMessage;

    window.renderMessage = function (message, animate = true) {
        const wrapper = previousRenderMessage(message, animate);

        if (!wrapper || !message || message.role !== "assistant") {
            return wrapper;
        }

        const avatar = wrapper.querySelector(".message-avatar");

        if (avatar && isKnown(message.modelId)) {
            avatar.textContent =
                info(message.modelId).avatar || avatar.textContent;
        }

        if (
            typeof message.videoUrl !== "string" ||
            !/^https?:\/\//i.test(message.videoUrl)
        ) {
            return wrapper;
        }

        const url = message.videoUrl;

        const box = document.createElement("div");
        box.className = "message-generated-video";

        const video = document.createElement("video");

        video.src = url;
        video.controls = true;
        video.playsInline = true;
        video.preload = "metadata";

        video.style.cssText =
            "display:block;width:100%;max-width:360px;" +
            "max-height:70vh;margin-top:12px;" +
            "border-radius:14px;background:#000;";

        video.addEventListener("error", () => {
            box.textContent = "Cette vidéo n'est plus disponible.";

            box.style.cssText =
                "margin-top:12px;color:#9a9aa8;font-size:13px;";
        });

        box.appendChild(video);

        if (message.videoCaption) {
            const caption = document.createElement("div");

            caption.textContent = message.videoCaption;

            caption.style.cssText =
                "margin-top:8px;color:#9a9aa8;font-size:12px;";

            box.appendChild(caption);
        }

        const actions = wrapper.querySelector(".message-actions");

        wrapper.insertBefore(box, actions || null);

        if (actions && !actions.querySelector(".video-action")) {
            const open = document.createElement("button");

            open.type = "button";
            open.className = "message-action video-action";
            open.title = "Ouvrir ou télécharger la vidéo";

            open.setAttribute(
                "aria-label",
                "Télécharger la vidéo"
            );

            open.innerHTML =
                '<svg viewBox="0 0 24 24" fill="none">' +
                '<path d="M12 4V15M7 10L12 15L17 10M5 20H19" ' +
                'stroke="currentColor" stroke-width="1.6" ' +
                'stroke-linecap="round" stroke-linejoin="round"/>' +
                '</svg>';

            open.addEventListener("click", () => {
                window.open(url, "_blank", "noopener");
            });

            actions.appendChild(open);
        }

        return wrapper;
    };

    /* ---------- Requête de conversation ---------- */

    window.requestAIResponse = async function (
        conversation,
        modelId,
        uploadedAttachments = []
    ) {
        const accessToken = await getAuthenticatedAccessToken();

        const messages = conversation.messages.map(message => ({
            role: message.role,
            content: message.content
        }));

        const caps = info(modelId);

        const response = await fetch(window.AITHER.api.chat, {
            method: "POST",

            headers: {
                "Content-Type": "application/json",
                "Authorization": "Bearer " + accessToken
            },

            credentials: "same-origin",

            body: JSON.stringify({
                conversationId: conversation.id,
                modelId,
                messages,

                attachments: caps.attachments
                    ? uploadedAttachments
                    : [],

                webSearch: Boolean(
                    caps.webSearch &&
                    window.AITHER.webSearchEnabled
                )
            })
        });

        let data;

        try {
            data = await response.json();
        } catch {
            throw new Error(
                "Le serveur a renvoyé une réponse invalide."
            );
        }

        if (response.status === 401) {
            throw new Error(
                "Session invalide. Veuillez vous reconnecter."
            );
        }

        if (data && typeof data.plan === "string") {
            window.AITHER.ModelSelector?.setUserPlan?.(data.plan);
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
                "data:" + image.mimeType +
                ";base64," + image.base64;
        }

        const hasValidImage =
            typeof imageDataUrl === "string" &&
            /^data:image\/(png|jpeg|webp);base64,/i.test(imageDataUrl);

        return {
            reply: reply.trim(),
            groundingMetadata: data.groundingMetadata || null,
            imageDataUrl: hasValidImage ? imageDataUrl : null,
            imageType: data.imageType || null
        };
    };

    /* ---------- Détection des demandes vidéo ---------- */

    function isVideoGenerationRequest(text) {
        const value = String(text || "").toLowerCase().trim();

        if (!value) return false;

        const noun =
            /(vid[ée]o|videyo|clip|animation|\bfilm\b|\breel\b|\bshort\b)/i;

        const verb =
            /(g[ée]n[èe]re|g[ée]n[ée]rer|cr[ée]e|cr[ée]er|\bfais\b|faire|fabrique|produis|r[ée]alise|\banime\b|animer|\bmake\b|create|generate|produce|animate|\bf[eè]\b|\bhaz\b|hazme|\bcrea\b|genera|je veux|j'aimerais|je voudrais|i want|i would like|can you make)/i;

        const notCreation =
            /(r[ée]sum|explique|analyse|transcri|traduis|summar|explain|analy[sz]e|translate|sous-titr)/i;

        return (
            noun.test(value) &&
            verb.test(value) &&
            !notCreation.test(value)
        );
    }

    /* ---------- Confirmation contextuelle ---------- */

    function isVideoConfirmation(text) {
        const value = String(text || "").toLowerCase().trim();

        return /^(oui|oui oui|ok|okay|d'accord|c'est ok|c'est bon|vas-y|allez|go|go ahead|tu peux|fais-le|fais la|fais ça|génère-le|génère-la|tu peux le générer|tu peux la générer|c'est parti|parfait)([\s!.?,]*)$/i.test(value);
    }

    function findPreviousVideoPrompt(conversation) {
        const messages = conversation?.messages || [];

        for (let i = messages.length - 1; i >= 0; i--) {
            const message = messages[i];

            if (
                message.role === "user" &&
                isVideoGenerationRequest(message.content)
            ) {
                return String(message.content).trim();
            }
        }

        return null;
    }

    /* ---------- Identifiant unique vidéo ---------- */

    function createVideoIdempotencyKey() {
        if (window.crypto?.randomUUID) {
            return window.crypto.randomUUID().replace(/-/g, "_");
        }

        return (
            "video_" +
            Date.now() +
            "_" +
            Math.random().toString(36).slice(2, 15)
        );
    }

    /* ---------- API vidéo ---------- */

    async function postVideo(payload) {
        const accessToken = await getAuthenticatedAccessToken();

        const response = await fetch(VIDEO_API, {
            method: "POST",

            headers: {
                "Content-Type": "application/json",
                "Authorization": "Bearer " + accessToken
            },

            credentials: "same-origin",

            body: JSON.stringify(payload)
        });

        let data;

        try {
            data = await response.json();
        } catch {
            throw new Error(
                "Le serveur a renvoyé une réponse invalide."
            );
        }

        if (response.status === 401) {
            throw new Error(
                "Session invalide. Veuillez vous reconnecter."
            );
        }

        if (!response.ok || data.success === false) {
            throw new Error(
                data.error ||
                data.message ||
                "La génération de la vidéo a échoué."
            );
        }

        return data;
    }

    /* ---------- Lancement et suivi vidéo ---------- */

    window.requestAIVideo = async function (prompt) {
        const started = await postVideo({
            action: "start",
            prompt: String(prompt || "").trim(),
            idempotencyKey: createVideoIdempotencyKey()
        });

        let result = started;

        if (started.status !== "succeeded") {

            if (
                typeof started.jobId !== "string" ||
                typeof started.rowId !== "string" ||
                typeof started.provider !== "string"
            ) {
                throw new Error(
                    "Le serveur n'a pas fourni les identifiants nécessaires au suivi vidéo."
                );
            }

            const deadline = Date.now() + VIDEO_TIMEOUT_MS;

            while (true) {
                if (Date.now() > deadline) {
                    throw new Error(
                        "La vidéo prend trop de temps. Réessaie."
                    );
                }

                await new Promise(resolve =>
                    setTimeout(resolve, VIDEO_POLL_MS)
                );

                const status = await postVideo({
                    action: "status",
                    jobId: started.jobId,
                    rowId: started.rowId,
                    provider: started.provider
                });

                if (status.status === "succeeded") {
                    result = {
                        ...started,
                        ...status
                    };

                    break;
                }

                if (status.status === "failed") {
                    throw new Error(
                        "La création de la vidéo a échoué. Réessaie."
                    );
                }

                if (status.status !== "processing") {
                    throw new Error(
                        "Le serveur a renvoyé un statut vidéo inconnu."
                    );
                }
            }
        }

        if (
            typeof result.videoUrl !== "string" ||
            !/^https?:\/\//i.test(result.videoUrl)
        ) {
            throw new Error(
                "Le serveur n'a pas renvoyé de vidéo valide."
            );
        }

        return {
            videoUrl: result.videoUrl,

            captionAbove:
                result.captionAbove ||
                "Voilà ta vidéo générée 🎬",

            captionBelow:
                result.captionBelow || ""
        };
    };

    /* ---------- Envoi d'un message ---------- */

    window.sendMessage = async function () {
        if (window.AITHER.isLoading) return;

        if (!DOM.promptInput) return;

        const text = DOM.promptInput.value.trim();

        const selectedModelId = window.getSelectedModelId();
        const selectedModelName = window.getModelName(selectedModelId);
        const caps = info(selectedModelId);

        const selectedFiles = [
            ...window.AITHER.attachments
        ];

        if (!text && selectedFiles.length === 0) {
            return;
        }

        if (!window.AITHER.user) {
            showToast(
                "Connectez-vous pour utiliser " +
                selectedModelName + "."
            );
            return;
        }

        if (selectedFiles.length > 0 && !caps.attachments) {
            showToast(
                "Les pièces jointes sont disponibles avec NEXORA ONE+ et NEXORA OMNI V1."
            );
            return;
        }

        if (
            selectedFiles.length >
            window.AITHER.maxAttachments
        ) {
            showToast("Maximum 5 fichiers.");
            return;
        }

        const previousVideoPrompt = caps.video
            ? findPreviousVideoPrompt(activeConversation)
            : null;

        const directVideoRequest =
            Boolean(caps.video) &&
            isVideoGenerationRequest(text);

        const confirmedVideoRequest =
            Boolean(caps.video) &&
            !directVideoRequest &&
            isVideoConfirmation(text) &&
            Boolean(previousVideoPrompt);

        const videoRequested =
            directVideoRequest || confirmedVideoRequest;

        const videoPrompt = directVideoRequest
            ? text
            : confirmedVideoRequest
                ? previousVideoPrompt
                : text;

        const imageGenerationRequested =
            !videoRequested &&
            isImageGenerationRequest(text);

        if (
            imageGenerationRequested &&
            !caps.images
        ) {
            showToast(
                "La génération d'images nécessite NEXORA OMNI V1. Sélectionnez ce modèle pour continuer."
            );
            return;
        }

        if (!activeConversation) {
            createConversation();
        }

        const conversation = activeConversation;

        safeClassToggle(DOM.welcomeScreen, "hidden", true);
        safeClassToggle(DOM.chatScreen, "hidden", false);

        pendingConversations.set(
            conversation.id,
            selectedModelName
        );

        refreshLoadingState();

        try {
            let uploadedAttachments = [];

            if (selectedFiles.length > 0) {
                showToast("Téléversement des fichiers...");

                uploadedAttachments = await uploadAttachments(
                    selectedFiles,
                    conversation.id
                );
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

            if (
                activeConversation?.id === conversation.id
            ) {
                DOM.promptInput.value = "";
                DOM.promptInput.style.height = "auto";
            }

            consumeSentAttachments(selectedFiles);

            if (videoRequested) {

                /* ----- Vidéo ----- */

                showToast(
                    selectedModelName +
                    " prépare votre vidéo. Cela peut prendre 1 à 2 minutes."
                );

                const video = await window.requestAIVideo(
                    videoPrompt
                );

                if (!getConversationById(conversation.id)) {
                    return;
                }

                addMessageTo(
                    conversation,
                    "assistant",
                    video.captionAbove,
                    selectedModelId,
                    {
                        videoUrl: video.videoUrl,
                        videoCaption: video.captionBelow
                    }
                );

            } else if (imageGenerationRequested) {

                /* ----- Image ----- */

                showToast(
                    "NEXORA OMNI prépare votre image..."
                );

                const imageResult = await requestAIImage(
                    conversation,
                    text,
                    uploadedAttachments
                );

                if (!getConversationById(conversation.id)) {
                    return;
                }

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

                /* ----- Conversation ----- */

                const result = await window.requestAIResponse(
                    conversation,
                    selectedModelId,
                    uploadedAttachments
                );

                if (!getConversationById(conversation.id)) {
                    return;
                }

                const sources = normalizeGroundingSources(
                    result.groundingMetadata
                );

                addMessageTo(
                    conversation,
                    "assistant",
                    result.reply,
                    selectedModelId,
                    {
                        sources,
                        imageDataUrl:
                            result.imageDataUrl || undefined
                    }
                );

                if (result.imageDataUrl) {
                    showToast(
                        "Image générée par NEXORA OMNI V1."
                    );
                }
            }

            if (
                activeConversation?.id !== conversation.id
            ) {
                showToast(
                    "Nouvelle réponse dans « " +
                    (conversation.title || "Nouvelle conversation") +
                    " »."
                );
            }

        } catch (error) {
            console.error(
                "[AITHER CHAT - " + selectedModelName + "]",
                error
            );

            if (
                activeConversation?.id === conversation.id
            ) {
                showToast(
                    error.message ||
                    "Impossible de contacter " +
                    selectedModelName + "."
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

            refreshLoadingState();

            if (
                activeConversation?.id === conversation.id
            ) {
                DOM.promptInput.focus();
                scrollToBottom();
            }
        }
    };

    /* ---------- API publique ---------- */

    if (window.AITHER.App) {
        window.AITHER.App.sendMessage = window.sendMessage;

        window.AITHER.App.getSelectedModelId =
            window.getSelectedModelId;

        window.AITHER.App.getCurrentModelName =
            window.getCurrentModelName;
    }

})();
