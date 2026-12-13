/* =====================================================
   AITHER — Accueil généré par l'IA
   - Nouveau à chaque ouverture de l'application
   - Suit l'heure et l'humeur (matin, après-midi, soirée, nuit)
   - Se souvient de la dernière conversation (bouton « Reprendre »)
   - Repli local si le serveur ne répond pas

   À placer dans le même dossier que index.html.
   Doit être chargé APRÈS app.js.
===================================================== */

"use strict";

(function () {

    /* Un accueil reste valable 5 minutes (changement de modèle, nouveau chat).
       Après, ou après rechargement de l'application, un nouveau est généré. */
    const WELCOME_TTL_MS = 5 * 60 * 1000;

    const inFlight = {};

    const SPARKLE_ICON =
        '<svg viewBox="0 0 24 24" fill="none">' +
        '<path d="M12 3L14.5 9.5L21 12L14.5 14.5L12 21L9.5 14.5L3 12L9.5 9.5L12 3Z" ' +
        'stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>';

    const RESUME_ICON =
        '<svg viewBox="0 0 24 24" fill="none">' +
        '<path d="M5 12H19M13 6L19 12L13 18" stroke="currentColor" ' +
        'stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

    function getTimeOfDay(hour) {
        if (hour >= 5 && hour < 12) return "matin";
        if (hour >= 12 && hour < 18) return "après-midi";
        if (hour >= 18 && hour < 22) return "soirée";
        return "nuit";
    }

    function getLanguageName() {
        const code = String(navigator.language || "fr").split("-")[0];

        try {
            return new Intl.DisplayNames([code], { type: "language" }).of(code) || "français";
        } catch {
            return "français";
        }
    }

    function getWeekday() {
        try {
            return new Date().toLocaleDateString(navigator.language || "fr", { weekday: "long" });
        } catch {
            return "";
        }
    }

    /* ---------- Affichage ---------- */

    function createCard(title, subtitle, prompt, icon, onClick) {
        const button = document.createElement("button");

        button.type = "button";
        button.className = "suggestion-card";

        /* Le gestionnaire commun d'app.js ne remplit le champ que si data-prompt existe */
        if (prompt) button.dataset.prompt = prompt;

        const iconWrapper = document.createElement("span");
        iconWrapper.className = "suggestion-icon";
        iconWrapper.innerHTML = icon;

        const text = document.createElement("span");
        text.className = "suggestion-text";

        const strong = document.createElement("strong");
        strong.textContent = title;
        text.appendChild(strong);

        if (subtitle) {
            const small = document.createElement("small");
            small.textContent = subtitle;
            text.appendChild(small);
        }

        button.appendChild(iconWrapper);
        button.appendChild(text);

        if (onClick) button.addEventListener("click", onClick);

        return button;
    }

    /* Remplace l'affichage des suggestions d'app.js : accepte des objets {title, prompt} */
    window.renderWelcomeSuggestions = function (suggestions, resume) {
        if (!DOM.suggestions) return;

        DOM.suggestions.innerHTML = "";

        const preferences = getUserPreferences();

        if (preferences.suggestions === false) {
            DOM.suggestions.classList.add("hidden");
            return;
        }

        DOM.suggestions.classList.remove("hidden");

        /* Carte « Reprendre » : ouvre la dernière conversation */
        if (resume && resume.id && resume.label) {
            DOM.suggestions.appendChild(
                createCard(resume.label, "", "", RESUME_ICON, () => {
                    if (getConversationById(resume.id)) {
                        openConversation(resume.id);
                    } else if (DOM.promptInput) {
                        DOM.promptInput.value = "Reprenons notre dernière conversation.";
                        autoResizeInput();
                        DOM.promptInput.focus();
                    }
                })
            );
        }

        if (!Array.isArray(suggestions)) return;

        suggestions.slice(0, 4).forEach(item => {
            const title = typeof item === "string" ? item : item?.title;
            const prompt = typeof item === "string" ? item : item?.prompt;

            if (!title || !prompt) return;

            DOM.suggestions.appendChild(
                createCard(
                    String(title),
                    typeof item === "string" ? "" : String(prompt).slice(0, 70),
                    String(prompt),
                    SPARKLE_ICON,
                    () => {
                        if (!DOM.promptInput) return;

                        DOM.promptInput.value = String(prompt);
                        autoResizeInput();
                        DOM.promptInput.focus();
                    }
                )
            );
        });
    };

    window.applyWelcomeContent = function (content) {
        if (!content) return;

        if (DOM.welcomeMessage) {
            DOM.welcomeMessage.textContent = content.welcomeMessage || "";
        }

        window.renderWelcomeSuggestions(content.suggestions, content.resume);
    };

    /* ---------- Repli local (si le serveur ne répond pas) ---------- */

    function buildLocalWelcome() {
        const hour = new Date().getHours();
        const timeOfDay = getTimeOfDay(hour);

        const greeting =
            timeOfDay === "matin" ? "Bonjour" :
            timeOfDay === "après-midi" ? "Bon après-midi" :
            timeOfDay === "soirée" ? "Bonsoir" :
            "Bonne nuit";

        const profileName = getProfile().name;
        const name = profileName && profileName !== "Utilisateur" ? " " + profileName : "";

        const last = Array.isArray(conversations)
            ? conversations.find(item => item.messages && item.messages.length > 0)
            : null;

        const lastTitle = last ? String(last.title || "").slice(0, 40) : "";

        return {
            welcomeMessage: last
                ? `${greeting}${name}. On reprend « ${lastTitle} » ou on part sur autre chose ?`
                : `${greeting}${name}. Que voulez-vous explorer maintenant ?`,
            resume: last ? { id: last.id, label: "Reprendre : " + lastTitle } : null,
            suggestions: [
                { title: "Apprendre", prompt: "Explique-moi un concept complexe de manière simple." },
                { title: "Créer", prompt: "Aide-moi à développer une idée de projet innovante." },
                { title: "Explorer", prompt: "Aide-moi à rechercher et analyser un sujet en profondeur." },
                { title: "Écrire", prompt: "Aide-moi à écrire ou améliorer un texte professionnel." }
            ]
        };
    }

    /* ---------- Requête au serveur ---------- */

    window.requestWelcomeContent = async function (modelId, forceRefresh = false) {
        if (!AITHER.user?.id) return null;

        if (!AITHER.ModelInfo || !AITHER.ModelInfo[modelId]) return null;

        const userId = AITHER.user.id;
        const cacheKey = userId + ":" + modelId;

        const cached = AITHER.welcomeCache[cacheKey];

        if (
            !forceRefresh &&
            cached &&
            Date.now() - (cached.at || 0) < WELCOME_TTL_MS
        ) {
            if (getSelectedModelId() === modelId) {
                window.applyWelcomeContent(cached);
            }

            return cached;
        }

        if (inFlight[cacheKey]) return inFlight[cacheKey];

        if (!getSupabaseClient()) return null;

        if (getSelectedModelId() === modelId && DOM.welcomeMessage) {
            DOM.welcomeMessage.textContent = "Préparation de votre espace...";
        }

        inFlight[cacheKey] = (async () => {
            try {
                const accessToken = await getAuthenticatedAccessToken();
                const now = new Date();

                const response = await fetch(AITHER.api.chat, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        "Authorization": "Bearer " + accessToken
                    },
                    credentials: "same-origin",
                    body: JSON.stringify({
                        action: "welcome",
                        modelId,
                        language: getLanguageName(),
                        timeOfDay: getTimeOfDay(now.getHours()),
                        localHour: now.getHours(),
                        weekday: getWeekday(),
                        userName: getProfile().name
                    })
                });

                let data;

                try {
                    data = await response.json();
                } catch {
                    throw new Error("Réponse du serveur invalide.");
                }

                if (data && typeof data.plan === "string") {
                    AITHER.ModelSelector?.setUserPlan?.(data.plan);
                }

                if (!response.ok || data.success === false) {
                    throw new Error(data.error || "Impossible de charger l'accueil.");
                }

                const welcome = data.welcome || {};

                if (
                    typeof welcome.welcomeMessage !== "string" ||
                    !welcome.welcomeMessage.trim()
                ) {
                    throw new Error("Message d'accueil manquant.");
                }

                const result = {
                    welcomeMessage: welcome.welcomeMessage.trim(),
                    suggestions: Array.isArray(welcome.suggestions)
                        ? welcome.suggestions.slice(0, 4)
                        : [],
                    resume:
                        data.lastConversation?.id && welcome.resumeLabel
                            ? { id: data.lastConversation.id, label: String(welcome.resumeLabel) }
                            : null,
                    at: Date.now()
                };

                if (AITHER.user?.id !== userId) return null;

                AITHER.welcomeCache[cacheKey] = result;

                if (
                    getSelectedModelId() === modelId &&
                    DOM.welcomeScreen &&
                    !DOM.welcomeScreen.classList.contains("hidden")
                ) {
                    window.applyWelcomeContent(result);
                }

                return result;

            } catch (error) {
                console.error("[AITHER WELCOME]", error);

                if (
                    AITHER.user?.id === userId &&
                    getSelectedModelId() === modelId &&
                    DOM.welcomeScreen &&
                    !DOM.welcomeScreen.classList.contains("hidden")
                ) {
                    window.applyWelcomeContent(buildLocalWelcome());
                }

                return null;

            } finally {
                delete inFlight[cacheKey];
            }
        })();

        return inFlight[cacheKey];
    };

})();
