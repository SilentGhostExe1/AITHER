
/* =====================================================
   AITHER — SETTINGS
   Version 2.3.0

   Account Management
   Preferences
   Subscription
   Data Management
   Security
   Account Deletion
   PWA Installation
   Update Management
   Support / Legal

   Dynamic Settings Interface
   No additional HTML required
   ===================================================== */

"use strict";

window.AITHER = window.AITHER || {};

window.AITHER.Settings = (() => {

    const CONFIG = {
        company: "AITHER",
        assistant: "NEXORA ONE",
        appVersion: "1.2.3",
        versionUrl: "/version.json",
        checkEveryMs: 10 * 60 * 1000,
        supportEmail: "",
        termsUrl: "",
        privacyUrl: "",
        deleteAccountRpc: "delete_my_account"
    };

    const PREFS_KEY = "aither_settings_v1";

    const DEFAULT_PREFS = {
        fontSize: "medium",
        enterToSend: true,
        suggestions: true,
        reduceMotion: false
    };

    let prefs = { ...DEFAULT_PREFS };
    let deferredInstallPrompt = null;
    let updateTimer = null;
    let runningVersion = CONFIG.appVersion;
    let remoteVersion = null;
    let currentDisplayName = null;
    let initialized = false;

    const $ = (selector, root = document) =>
        root.querySelector(selector);

    const $$ = (selector, root = document) =>
        [...root.querySelectorAll(selector)];

    function getClient() {
        return window.AITHER?.Auth?.getClient?.() || null;
    }

    function getUser() {
        return window.AITHER?.Auth?.getUser?.() || null;
    }

    function safeText(value) {
        return String(value ?? "")
            .replace(/[&<>"']/g, char => ({
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#039;"
            })[char]);
    }

    function notify(message, type = "info") {
        if (typeof window.showToast === "function") {
            window.showToast(message, type);
            return;
        }

        if (typeof window.AITHER?.Toast?.show === "function") {
            window.AITHER.Toast.show(message, type);
            return;
        }

        console.log(`[AITHER Settings] ${message}`);
    }

    /* =====================================================
       PREFERENCES
       ===================================================== */

    function loadPrefs() {
        try {
            const saved = JSON.parse(
                localStorage.getItem(PREFS_KEY) || "{}"
            );

            prefs = {
                ...DEFAULT_PREFS,
                ...saved
            };

            if (!["small", "medium", "large"].includes(prefs.fontSize)) {
                prefs.fontSize = "medium";
            }

        } catch {
            prefs = { ...DEFAULT_PREFS };
        }

        return prefs;
    }

    function savePrefs() {
        localStorage.setItem(
            PREFS_KEY,
            JSON.stringify(prefs)
        );

        applyPrefs();

        window.dispatchEvent(
            new CustomEvent("aither:preferences-change", {
                detail: { ...prefs }
            })
        );
    }

    function applyPrefs() {
        document.documentElement.dataset.fontSize =
            prefs.fontSize;

        document.documentElement.classList.toggle(
            "reduce-motion",
            Boolean(prefs.reduceMotion)
        );

        document.documentElement.classList.toggle(
            "hide-suggestions",
            !prefs.suggestions
        );
    }

    function setPreference(key, value) {
        if (!(key in DEFAULT_PREFS)) return;

        prefs[key] = value;
        savePrefs();
        renderSettings();
    }

    function getPreferences() {
        return { ...prefs };
    }

    /* =====================================================
       MODEL
       ===================================================== */

    function getAssistantName() {
        const modelId =
            window.AITHER?.ModelSelector?.getSelectedModel?.()
            || localStorage.getItem("aither_selected_model")
            || "nexora-one";

        return modelId === "nexora-omni"
            ? "NEXORA OMNI V1"
            : "NEXORA ONE";
    }

    /* =====================================================
       DYNAMIC SETTINGS INTERFACE
       ===================================================== */

    function injectStyles() {
        if ($("#aitherSettingsStyles")) return;

        const style = document.createElement("style");
        style.id = "aitherSettingsStyles";

        style.textContent = `
            #settingsModal {
                position: fixed;
                inset: 0;
                z-index: 9999;
                display: none;
                align-items: center;
                justify-content: center;
                padding: 18px;
                background: rgba(0,0,0,.72);
                backdrop-filter: blur(12px);
                -webkit-backdrop-filter: blur(12px);
            }

            #settingsModal.active {
                display: flex;
            }

            .aither-settings-window {
                width: min(760px, 100%);
                max-height: min(850px, 92vh);
                overflow: hidden;
                display: flex;
                flex-direction: column;
                background: #111217;
                color: #f4f4f6;
                border: 1px solid rgba(255,255,255,.09);
                border-radius: 20px;
                box-shadow: 0 25px 90px rgba(0,0,0,.5);
                font-family: inherit;
            }

            .aither-settings-header {
                display: flex;
                align-items: center;
                justify-content: space-between;
                padding: 22px 24px;
                border-bottom: 1px solid rgba(255,255,255,.08);
            }

            .aither-settings-heading {
                font-size: 20px;
                font-weight: 700;
                margin: 0;
            }

            .aither-settings-subheading {
                margin-top: 5px;
                color: #92939d;
                font-size: 12px;
            }

            .aither-settings-close {
                width: 36px;
                height: 36px;
                border: 0;
                border-radius: 10px;
                background: rgba(255,255,255,.07);
                color: #fff;
                font-size: 21px;
                cursor: pointer;
            }

            .aither-settings-body {
                overflow-y: auto;
                padding: 22px 24px 28px;
            }

            .aither-settings-section {
                margin-bottom: 27px;
            }

            .aither-settings-section h3 {
                margin: 0 0 13px;
                font-size: 13px;
                color: #a9aab5;
                text-transform: uppercase;
                letter-spacing: .09em;
            }

            .aither-settings-card {
                padding: 16px;
                margin-bottom: 10px;
                border: 1px solid rgba(255,255,255,.08);
                border-radius: 13px;
                background: rgba(255,255,255,.025);
            }

            .aither-settings-row {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 16px;
            }

            .aither-settings-info {
                min-width: 0;
                flex: 1;
            }

            .aither-settings-label {
                display: block;
                font-size: 14px;
                font-weight: 600;
                color: #f2f2f5;
            }

            .aither-settings-description {
                display: block;
                margin-top: 5px;
                color: #92939d;
                font-size: 12px;
                line-height: 1.5;
            }

            .aither-settings-button {
                border: 1px solid rgba(255,255,255,.12);
                border-radius: 9px;
                padding: 9px 13px;
                background: rgba(255,255,255,.07);
                color: #fff;
                font: inherit;
                font-size: 12px;
                font-weight: 600;
                cursor: pointer;
                white-space: nowrap;
            }

            .aither-settings-button:hover {
                background: rgba(255,255,255,.13);
            }

            .aither-settings-button.primary {
                background: #7555e8;
                border-color: #7555e8;
            }

            .aither-settings-button.danger {
                color: #ff7777;
                border-color: rgba(255,90,90,.25);
                background: rgba(255,70,70,.07);
            }

            .aither-settings-input,
            .aither-settings-select {
                width: 100%;
                margin-top: 10px;
                padding: 11px 12px;
                border-radius: 9px;
                border: 1px solid rgba(255,255,255,.12);
                background: #191a21;
                color: #fff;
                font: inherit;
                font-size: 13px;
                outline: none;
            }

            .aither-settings-input:focus,
            .aither-settings-select:focus {
                border-color: #8063ed;
            }

            .aither-settings-toggle {
                width: 42px;
                height: 23px;
                appearance: none;
                -webkit-appearance: none;
                flex-shrink: 0;
                border-radius: 20px;
                background: #41424b;
                position: relative;
                cursor: pointer;
                transition: background .2s;
            }

            .aither-settings-toggle::after {
                content: "";
                position: absolute;
                top: 3px;
                left: 3px;
                width: 17px;
                height: 17px;
                border-radius: 50%;
                background: white;
                transition: transform .2s;
            }

            .aither-settings-toggle:checked {
                background: #7959e8;
            }

            .aither-settings-toggle:checked::after {
                transform: translateX(19px);
            }

            .aither-settings-danger {
                border-color: rgba(255,90,90,.18);
            }

            .aither-settings-footer {
                padding: 14px 24px;
                border-top: 1px solid rgba(255,255,255,.08);
                color: #777984;
                font-size: 11px;
                text-align: center;
            }

            .aither-settings-badge {
                display: inline-block;
                padding: 5px 9px;
                border-radius: 20px;
                background: rgba(125,95,235,.14);
                color: #b5a2ff;
                font-size: 11px;
                font-weight: 700;
            }

            .aither-settings-muted {
                color: #92939d;
                font-size: 12px;
            }

            #aitherUpdateBanner {
                display: none;
                position: fixed;
                z-index: 9998;
                top: 15px;
                left: 50%;
                transform: translateX(-50%);
                width: min(460px, calc(100% - 30px));
                padding: 13px 15px;
                border-radius: 12px;
                background: #25202f;
                border: 1px solid rgba(150,120,255,.35);
                color: white;
                align-items: center;
                justify-content: space-between;
                gap: 12px;
            }

            #aitherUpdateBanner.visible {
                display: flex;
            }

            @media(max-width:600px) {
                #settingsModal {
                    padding: 0;
                    align-items: flex-end;
                }

                .aither-settings-window {
                    width: 100%;
                    max-height: 94vh;
                    border-radius: 20px 20px 0 0;
                }

                .aither-settings-header {
                    padding: 19px;
                }

                .aither-settings-body {
                    padding: 18px;
                }

                .aither-settings-footer {
                    padding: 12px;
                }

                .aither-settings-row {
                    align-items: flex-start;
                }

                .aither-settings-button {
                    white-space: normal;
                }
            }
        `;

        document.head.appendChild(style);
    }

    function ensureModal() {
        if ($("#settingsModal")) return;

        const modal = document.createElement("div");

        modal.id = "settingsModal";
        modal.setAttribute("aria-hidden", "true");
        modal.setAttribute("role", "dialog");
        modal.setAttribute("aria-modal", "true");
        modal.setAttribute("aria-label", "Paramètres AITHER");

        modal.innerHTML = `
            <div class="aither-settings-window">

                <div class="aither-settings-header">
                    <div>
                        <h2 class="aither-settings-heading">
                            Paramètres
                        </h2>
                        <div class="aither-settings-subheading">
                            Personnalise ton expérience AITHER
                        </div>
                    </div>

                    <button
                        type="button"
                        class="aither-settings-close"
                        data-settings-action="close"
                        aria-label="Fermer"
                    >×</button>
                </div>

                <div class="aither-settings-body">

                    <section class="aither-settings-section">
                        <h3>Compte</h3>

                        <div class="aither-settings-card">
                            <div class="aither-settings-row">
                                <div class="aither-settings-info">
                                    <span class="aither-settings-label">
                                        Nom du profil
                                    </span>
                                    <span
                                        class="aither-settings-description"
                                        id="settingsDisplayName"
                                    >Utilisateur</span>
                                </div>
                                <span class="aither-settings-badge">
                                    AITHER
                                </span>
                            </div>

                            <input
                                id="editDisplayName"
                                class="aither-settings-input"
                                type="text"
                                maxlength="60"
                                placeholder="Ton nom d'affichage"
                                autocomplete="name"
                            >

                            <button
                                id="saveDisplayName"
                                class="aither-settings-button primary"
                                type="button"
                                style="margin-top:10px"
                            >
                                Enregistrer le nom
                            </button>

                            <span
                                class="aither-settings-description"
                                id="settingsEmail"
                            ></span>
                        </div>
                    </section>

                    <section class="aither-settings-section">
                        <h3>Intelligence artificielle</h3>

                        <div class="aither-settings-card">
                            <div class="aither-settings-row">
                                <div class="aither-settings-info">
                                    <span class="aither-settings-label">
                                        Modèle sélectionné
                                    </span>
                                    <span class="aither-settings-description">
                                        Modèle actuellement utilisé dans tes conversations
                                    </span>
                                </div>
                                <span
                                    class="aither-settings-badge"
                                    id="settingsAssistant"
                                >NEXORA ONE</span>
                            </div>
                        </div>
                    </section>

                    <section class="aither-settings-section">
                        <h3>Préférences</h3>

                        <div class="aither-settings-card">
                            <div class="aither-settings-label">
                                Taille du texte
                            </div>
                            <select
                                id="settingFontSize"
                                class="aither-settings-select"
                            >
                                <option value="small">Petite</option>
                                <option value="medium">Normale</option>
                                <option value="large">Grande</option>
                            </select>
                        </div>

                        <div class="aither-settings-card">
                            <div class="aither-settings-row">
                                <div class="aither-settings-info">
                                    <span class="aither-settings-label">
                                        Envoyer avec Entrée
                                    </span>
                                    <span class="aither-settings-description">
                                        Appuyer sur Entrée pour envoyer un message
                                    </span>
                                </div>
                                <input
                                    id="settingEnterToSend"
                                    class="aither-settings-toggle"
                                    type="checkbox"
                                >
                            </div>
                        </div>

                        <div class="aither-settings-card">
                            <div class="aither-settings-row">
                                <div class="aither-settings-info">
                                    <span class="aither-settings-label">
                                        Suggestions de conversation
                                    </span>
                                    <span class="aither-settings-description">
                                        Afficher des suggestions sur l'écran d'accueil
                                    </span>
                                </div>
                                <input
                                    id="settingSuggestions"
                                    class="aither-settings-toggle"
                                    type="checkbox"
                                >
                            </div>
                        </div>

                        <div class="aither-settings-card">
                            <div class="aither-settings-row">
                                <div class="aither-settings-info">
                                    <span class="aither-settings-label">
                                        Réduire les animations
                                    </span>
                                    <span class="aither-settings-description">
                                        Limiter les animations de l'interface
                                    </span>
                                </div>
                                <input
                                    id="settingReduceMotion"
                                    class="aither-settings-toggle"
                                    type="checkbox"
                                >
                            </div>
                        </div>
                    </section>

                    <section class="aither-settings-section">
                        <h3>Abonnement et crédits</h3>

                        <div class="aither-settings-card">
                            <div class="aither-settings-row">
                                <div class="aither-settings-info">
                                    <span class="aither-settings-label">
                                        Ton abonnement
                                    </span>
                                    <span class="aither-settings-description">
                                        Consulte les informations de ton offre et de tes crédits
                                    </span>
                                </div>

                                <button
                                    class="aither-settings-button"
                                    type="button"
                                    data-settings-action="refresh-subscription"
                                >
                                    Actualiser
                                </button>
                            </div>

                            <p
                                id="settingsSubscriptionStatus"
                                class="aither-settings-muted"
                            >
                                Les informations seront chargées depuis ton compte.
                            </p>

                            <button
                                class="aither-settings-button primary"
                                type="button"
                                data-settings-action="subscription"
                            >
                                Gérer mon abonnement
                            </button>
                        </div>
                    </section>

                    <section class="aither-settings-section">
                        <h3>Données et historique</h3>

                        <div class="aither-settings-card">
                            <div class="aither-settings-row">
                                <div class="aither-settings-info">
                                    <span class="aither-settings-label">
                                        Exporter mes conversations
                                    </span>
                                    <span class="aither-settings-description">
                                        Télécharger une copie JSON de l'historique local
                                    </span>
                                </div>

                                <button
                                    class="aither-settings-button"
                                    type="button"
                                    data-settings-action="export"
                                >
                                    Exporter
                                </button>
                            </div>
                        </div>

                        <div class="aither-settings-card">
                            <div class="aither-settings-row">
                                <div class="aither-settings-info">
                                    <span class="aither-settings-label">
                                        Effacer l'historique local
                                    </span>
                                    <span class="aither-settings-description">
                                        Supprimer les conversations enregistrées sur cet appareil
                                    </span>
                                </div>

                                <button
                                    class="aither-settings-button danger"
                                    type="button"
                                    data-settings-action="clear-history"
                                >
                                    Effacer
                                </button>
                            </div>
                        </div>
                    </section>

                    <section class="aither-settings-section">
                        <h3>Sécurité</h3>

                        <div class="aither-settings-card">
                            <div class="aither-settings-row">
                                <div class="aither-settings-info">
                                    <span class="aither-settings-label">
                                        Réinitialiser le mot de passe
                                    </span>
                                    <span class="aither-settings-description">
                                        Recevoir un lien de réinitialisation par e-mail
                                    </span>
                                </div>

                                <button
                                    class="aither-settings-button"
                                    type="button"
                                    data-settings-action="reset-password"
                                >
                                    Réinitialiser
                                </button>
                            </div>
                        </div>

                        <div class="aither-settings-card">
                            <div class="aither-settings-row">
                                <div class="aither-settings-info">
                                    <span class="aither-settings-label">
                                        Déconnecter toutes les sessions
                                    </span>
                                    <span class="aither-settings-description">
                                        Fermer les sessions actives de ton compte
                                    </span>
                                </div>

                                <button
                                    class="aither-settings-button"
                                    type="button"
                                    data-settings-action="sign-out-all"
                                >
                                    Déconnecter
                                </button>
                            </div>
                        </div>

                        <div class="aither-settings-card aither-settings-danger">
                            <div class="aither-settings-row">
                                <div class="aither-settings-info">
                                    <span class="aither-settings-label">
                                        Supprimer définitivement mon compte
                                    </span>
                                    <span class="aither-settings-description">
                                        Cette opération est irréversible
                                    </span>
                                </div>

                                <button
                                    class="aither-settings-button danger"
                                    type="button"
                                    data-settings-action="delete-account"
                                >
                                    Supprimer
                                </button>
                            </div>
                        </div>
                    </section>

                    <section class="aither-settings-section">
                        <h3>Application</h3>

                        <div class="aither-settings-card">
                            <div class="aither-settings-row">
                                <div class="aither-settings-info">
                                    <span class="aither-settings-label">
                                        Installer AITHER
                                    </span>
                                    <span class="aither-settings-description">
                                        Installer l'application sur ton appareil si disponible
                                    </span>
                                </div>

                                <button
                                    id="installAppButton"
                                    class="aither-settings-button"
                                    type="button"
                                    data-settings-action="install"
                                    hidden
                                >
                                    Installer
                                </button>
                            </div>
                        </div>

                        <div class="aither-settings-card">
                            <div class="aither-settings-row">
                                <div class="aither-settings-info">
                                    <span class="aither-settings-label">
                                        Version de l'application
                                    </span>
                                    <span
                                        class="aither-settings-description"
                                        id="settingsVersion"
                                    >${safeText(CONFIG.appVersion)}</span>
                                </div>

                                <button
                                    class="aither-settings-button"
                                    type="button"
                                    data-settings-action="check-updates"
                                >
                                    Vérifier
                                </button>
                            </div>
                        </div>
                    </section>

                    <section class="aither-settings-section">
                        <h3>Assistance et informations</h3>

                        <div class="aither-settings-card">
                            <div class="aither-settings-row">
                                <div class="aither-settings-info">
                                    <span class="aither-settings-label">
                                        Centre d'assistance
                                    </span>
                                    <span class="aither-settings-description">
                                        Contacter l'équipe AITHER
                                    </span>
                                </div>

                                <button
                                    class="aither-settings-button"
                                    type="button"
                                    data-settings-action="support"
                                >
                                    Assistance
                                </button>
                            </div>
                        </div>

                        <div class="aither-settings-card">
                            <div class="aither-settings-row">
                                <span class="aither-settings-label">
                                    Conditions d'utilisation
                                </span>
                                <button
                                    class="aither-settings-button"
                                    type="button"
                                    data-settings-action="terms"
                                >
                                    Consulter
                                </button>
                            </div>
                        </div>

                        <div class="aither-settings-card">
                            <div class="aither-settings-row">
                                <span class="aither-settings-label">
                                    Politique de confidentialité
                                </span>
                                <button
                                    class="aither-settings-button"
                                    type="button"
                                    data-settings-action="privacy"
                                >
                                    Consulter
                                </button>
                            </div>
                        </div>
                    </section>

                </div>

                <div class="aither-settings-footer">
                    AITHER · ${safeText(CONFIG.appVersion)}
                </div>

            </div>
        `;

        document.body.appendChild(modal);
    }

    /* =====================================================
       MODAL
       ===================================================== */

    function open() {
        ensureModal();
        renderSettings();

        const modal = $("#settingsModal");

        if (!modal) {
            notify("Impossible d'ouvrir les paramètres.", "error");
            return;
        }

        modal.classList.add("active");
        modal.setAttribute("aria-hidden", "false");

        refreshSubscription();
    }

    function close() {
        const modal = $("#settingsModal");

        if (!modal) return;

        modal.classList.remove("active");
        modal.setAttribute("aria-hidden", "true");
    }

    function renderSettings() {
        const user = getUser();

        const name =
            currentDisplayName
            || user?.user_metadata?.display_name
            || user?.user_metadata?.name
            || "";

        const email = user?.email || "";

        const nameElement = $("#settingsDisplayName");
        const emailElement = $("#settingsEmail");
        const versionElement = $("#settingsVersion");
        const assistantElement = $("#settingsAssistant");
        const editName = $("#editDisplayName");

        if (nameElement) {
            nameElement.textContent = name || "Nom non défini";
        }

        if (emailElement) {
            emailElement.textContent = email;
        }

        if (editName && document.activeElement !== editName) {
            editName.value = name;
        }

        if (versionElement) {
            versionElement.textContent = CONFIG.appVersion;
        }

        if (assistantElement) {
            assistantElement.textContent = getAssistantName();
        }

        const fontSize = $("#settingFontSize");
        const enter = $("#settingEnterToSend");
        const suggestions = $("#settingSuggestions");
        const motion = $("#settingReduceMotion");

        if (fontSize) fontSize.value = prefs.fontSize;
        if (enter) enter.checked = prefs.enterToSend;
        if (suggestions) suggestions.checked = prefs.suggestions;
        if (motion) motion.checked = prefs.reduceMotion;
    }

    /* =====================================================
       ACCOUNT
       ===================================================== */

    async function saveName(name) {
        const client = getClient();
        const user = getUser();

        if (!client || !user) {
            notify("Connecte-toi pour modifier ton profil.", "error");
            return false;
        }

        const displayName = String(name || "").trim();

        if (!displayName || displayName.length > 60) {
            notify("Nom invalide.", "error");
            return false;
        }

        const { error } = await client
            .from("profiles")
            .update({
                display_name: displayName
            })
            .eq("id", user.id);

        if (error) {
            notify("Impossible de modifier le nom.", "error");
            console.error(error);
            return false;
        }

        const { error: metadataError } =
            await client.auth.updateUser({
                data: {
                    display_name: displayName
                }
            });

        if (metadataError) {
            console.error(metadataError);
        }

        currentDisplayName = displayName;

        notify("Nom mis à jour.", "success");
        renderSettings();

        window.dispatchEvent(
            new CustomEvent("aither:profile-updated", {
                detail: {
                    displayName
                }
            })
        );

        return true;
    }

    async function refreshProfile() {
        const client = getClient();
        const user = getUser();

        if (!client || !user) return null;

        const { data, error } = await client
            .from("profiles")
            .select("*")
            .eq("id", user.id)
            .maybeSingle();

        if (error) {
            console.error(error);
            return null;
        }

        if (data?.display_name) {
            currentDisplayName = data.display_name;
        }

        renderSettings();

        return data;
    }

    /* =====================================================
       SUBSCRIPTION
       ===================================================== */

    async function refreshSubscription() {
        const status = $("#settingsSubscriptionStatus");

        try {
            let result = null;

            if (window.AITHER?.Subscription?.refresh) {
                result = await window.AITHER.Subscription.refresh();
            } else if (window.AITHER?.Subscription?.load) {
                result = await window.AITHER.Subscription.load();
            }

            if (status) {
                status.textContent = result
                    ? "Informations d'abonnement actualisées."
                    : "Les informations d'abonnement ne sont pas disponibles.";
            }

            return result;

        } catch (error) {
            console.error(error);

            if (status) {
                status.textContent =
                    "Impossible de charger les informations d'abonnement.";
            }

            return null;
        }
    }

    /* =====================================================
       DATA MANAGEMENT
       ===================================================== */

    function getConversationStorageKeys() {
        const keys = [];

        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);

            if (
                key &&
                (
                    key.includes("aither_conversations") ||
                    key.includes("aither_history") ||
                    key.includes("aither_messages")
                )
            ) {
                keys.push(key);
            }
        }

        return keys;
    }

    function exportConversations() {
        const data = {
            company: CONFIG.company,
            exportedAt: new Date().toISOString(),
            conversations: {}
        };

        for (const key of getConversationStorageKeys()) {
            try {
                data.conversations[key] = JSON.parse(
                    localStorage.getItem(key)
                );
            } catch {
                data.conversations[key] =
                    localStorage.getItem(key);
            }
        }

        const blob = new Blob(
            [JSON.stringify(data, null, 2)],
            { type: "application/json" }
        );

        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;
        link.download =
            `aither-conversations-${Date.now()}.json`;

        document.body.appendChild(link);
        link.click();
        link.remove();

        URL.revokeObjectURL(url);

        notify("Exportation terminée.", "success");
    }

    function clearLocalHistory() {
        const confirmed = window.confirm(
            "Supprimer l'historique local de cet appareil ? Cette action est irréversible."
        );

        if (!confirmed) return false;

        const keys = getConversationStorageKeys();

        keys.forEach(key => {
            localStorage.removeItem(key);
        });

        notify("Historique local supprimé.", "success");

        window.dispatchEvent(
            new CustomEvent("aither:history-cleared")
        );

        window.location.reload();

        return true;
    }

    /* =====================================================
       SECURITY
       ===================================================== */

    async function resetPassword() {
        const client = getClient();
        const user = getUser();

        if (!client || !user?.email) {
            notify("Adresse e-mail indisponible.", "error");
            return false;
        }

        const { error } = await client.auth.resetPasswordForEmail(
            user.email,
            {
                redirectTo: window.location.origin
            }
        );

        if (error) {
            console.error(error);
            notify("Impossible d'envoyer le lien.", "error");
            return false;
        }

        notify("Lien de réinitialisation envoyé.", "success");
        return true;
    }

    async function signOutAll() {
        const client = getClient();

        if (!client) return false;

        const confirmed = window.confirm(
            "Déconnecter toutes les sessions de ce compte ?"
        );

        if (!confirmed) return false;

        const { error } = await client.auth.signOut({
            scope: "global"
        });

        if (error) {
            console.error(error);
            notify("La déconnexion a échoué.", "error");
            return false;
        }

        window.location.reload();
        return true;
    }

    /* =====================================================
       ACCOUNT DELETION
       ===================================================== */

    async function deleteAccount() {
        const client = getClient();
        const user = getUser();

        if (!client || !user) {
            notify("Session utilisateur introuvable.", "error");
            return false;
        }

        const confirmed = window.confirm(
            "Supprimer définitivement ton compte AITHER et les données associées ? Cette action est irréversible."
        );

        if (!confirmed) return false;

        const confirmation = window.prompt(
            "Pour confirmer, écris SUPPRIMER."
        );

        if (confirmation !== "SUPPRIMER") {
            notify("Suppression annulée.");
            return false;
        }

        try {
            const { error } = await client.rpc(
                CONFIG.deleteAccountRpc
            );

            if (error) {
                console.error(error);
                notify(
                    "La suppression du compte a échoué.",
                    "error"
                );
                return false;
            }

            const userId = user.id;
            const keysToRemove = [];

            for (let i = 0; i < localStorage.length; i++) {
                const key = localStorage.key(i);

                if (
                    key &&
                    (
                        key.includes(userId) ||
                        key.startsWith("aither_")
                    )
                ) {
                    keysToRemove.push(key);
                }
            }

            keysToRemove.forEach(key => {
                localStorage.removeItem(key);
            });

            await client.auth.signOut();

            notify("Compte supprimé.", "success");

            window.location.href = "/";

            return true;

        } catch (error) {
            console.error(error);
            notify("Erreur pendant la suppression.", "error");
            return false;
        }
    }

    /* =====================================================
       PWA INSTALLATION
       ===================================================== */

    function captureInstallPrompt(event) {
        event.preventDefault();
        deferredInstallPrompt = event;

        const installButton = $("#installAppButton");

        if (installButton) {
            installButton.hidden = false;
        }
    }

    async function installApp() {
        if (!deferredInstallPrompt) {
            notify(
                "Installation non disponible sur cet appareil."
            );
            return false;
        }

        deferredInstallPrompt.prompt();

        const choice =
            await deferredInstallPrompt.userChoice;

        deferredInstallPrompt = null;

        if (choice?.outcome === "accepted") {
            notify("Installation lancée.", "success");
            return true;
        }

        return false;
    }

    /* =====================================================
       VERSION MANAGEMENT
       ===================================================== */

    function compareVersions(a, b) {
        const first = String(a || "0")
            .split(".")
            .map(Number);

        const second = String(b || "0")
            .split(".")
            .map(Number);

        const length = Math.max(
            first.length,
            second.length
        );

        for (let i = 0; i < length; i++) {
            const x = first[i] || 0;
            const y = second[i] || 0;

            if (x > y) return 1;
            if (x < y) return -1;
        }

        return 0;
    }

    async function fetchRemoteVersion() {
        try {
            const response = await fetch(
                `${CONFIG.versionUrl}?t=${Date.now()}`,
                {
                    cache: "no-store"
                }
            );

            if (!response.ok) return null;

            const data = await response.json();

            if (!data?.version) return null;

            remoteVersion = String(data.version);

            return data;

        } catch (error) {
            console.warn(
                "[AITHER] Version check failed:",
                error
            );

            return null;
        }
    }

    function ensureUpdateBanner() {
        if ($("#aitherUpdateBanner")) return;

        const banner = document.createElement("div");

        banner.id = "aitherUpdateBanner";

        banner.innerHTML = `
            <div>
                <strong>Nouvelle version disponible</strong>
                <div class="aither-settings-muted">
                    Version <span id="aitherUpdateVersion"></span>
                </div>
            </div>

            <button
                type="button"
                class="aither-settings-button primary"
                data-settings-action="apply-update"
            >
                Mettre à jour
            </button>
        `;

        document.body.appendChild(banner);
    }

    function showUpdateBanner(version) {
        ensureUpdateBanner();

        const banner = $("#aitherUpdateBanner");
        const versionText = $("#aitherUpdateVersion");

        if (versionText) {
            versionText.textContent = version;
        }

        banner?.classList.add("visible");
    }

    function hideUpdateBanner() {
        const banner = $("#aitherUpdateBanner");

        if (banner) {
            banner.classList.remove("visible");
        }
    }

    async function checkForUpdates() {
        const data = await fetchRemoteVersion();

        if (!data) return false;

        if (
            compareVersions(
                data.version,
                runningVersion
            ) > 0
        ) {
            showUpdateBanner(data.version);
            notify(
                `Une nouvelle version (${data.version}) est disponible.`
            );
            return true;
        }

        hideUpdateBanner();
        notify("Aucune mise à jour disponible.");
        return false;
    }

    async function applyUpdate() {
        try {
            const registration =
                await navigator.serviceWorker?.getRegistration();

            if (registration) {
                await registration.update();

                if (registration.waiting) {
                    registration.waiting.postMessage({
                        type: "SKIP_WAITING"
                    });
                }
            }

            window.location.reload();

        } catch (error) {
            console.error(error);
            window.location.reload();
        }
    }

    function initUpdates() {
        checkForUpdates();

        if (updateTimer) {
            clearInterval(updateTimer);
        }

        updateTimer = setInterval(
            checkForUpdates,
            CONFIG.checkEveryMs
        );
    }

    /* =====================================================
       SUPPORT / LEGAL
       ===================================================== */

    function openSupport() {
        if (CONFIG.supportEmail) {
            window.location.href =
                `mailto:${CONFIG.supportEmail}`;
            return;
        }

        notify("Adresse de support non configurée.");
    }

    function openTerms() {
        if (CONFIG.termsUrl) {
            window.open(
                CONFIG.termsUrl,
                "_blank",
                "noopener,noreferrer"
            );
        } else {
            notify("Conditions d'utilisation indisponibles.");
        }
    }

    function openPrivacy() {
        if (CONFIG.privacyUrl) {
            window.open(
                CONFIG.privacyUrl,
                "_blank",
                "noopener,noreferrer"
            );
        } else {
            notify("Politique de confidentialité indisponible.");
        }
    }

    /* =====================================================
       EVENT BINDINGS
       ===================================================== */

    function bindEvents() {

        document.addEventListener("click", event => {

            const target = event.target.closest(
                "[data-settings-action]"
            );

            if (!target) return;

            const action = target.dataset.settingsAction;

            switch (action) {

                case "open":
                    open();
                    break;

                case "close":
                    close();
                    break;

                case "export":
                    exportConversations();
                    break;

                case "clear-history":
                    clearLocalHistory();
                    break;

                case "reset-password":
                    resetPassword();
                    break;

                case "sign-out-all":
                    signOutAll();
                    break;

                case "delete-account":
                    deleteAccount();
                    break;

                case "install":
                    installApp();
                    break;

                case "check-updates":
                    checkForUpdates();
                    break;

                case "apply-update":
                    applyUpdate();
                    break;

                case "support":
                    openSupport();
                    break;

                case "terms":
                    openTerms();
                    break;

                case "privacy":
                    openPrivacy();
                    break;

                case "refresh-subscription":
                    refreshSubscription();
                    break;

                case "subscription":
                    if (window.AITHER?.Subscription?.open) {
                        window.AITHER.Subscription.open();
                    } else {
                        notify(
                            "Gestion de l'abonnement indisponible."
                        );
                    }
                    break;
            }
        });

        document.addEventListener("change", event => {

            const target = event.target;

            if (target.matches("#settingFontSize")) {
                setPreference("fontSize", target.value);
            }

            if (target.matches("#settingEnterToSend")) {
                setPreference("enterToSend", target.checked);
            }

            if (target.matches("#settingSuggestions")) {
                setPreference("suggestions", target.checked);
            }

            if (target.matches("#settingReduceMotion")) {
                setPreference("reduceMotion", target.checked);
            }
        });

        document.addEventListener("click", event => {

            if (event.target.matches("#saveDisplayName")) {
                const input = $("#editDisplayName");

                if (input) {
                    saveName(input.value);
                }
            }

            if (
                event.target.matches("#settingsModal") &&
                event.target.classList.contains("active")
            ) {
                close();
            }
        });

        document.addEventListener("click", event => {

            const settingsButton = event.target.closest(
                "#settingsButton"
            );

            if (settingsButton) {
                event.preventDefault();
                open();
            }
        });

        document.addEventListener("keydown", event => {
            if (event.key === "Escape") {
                close();
            }
        });

        window.addEventListener(
            "beforeinstallprompt",
            captureInstallPrompt
        );

        window.addEventListener(
            "aither:model-change",
            () => {
                const element = $("#settingsAssistant");

                if (element) {
                    element.textContent = getAssistantName();
                }
            }
        );
    }

    /* =====================================================
       INITIALIZATION
       ===================================================== */

    function init() {
        if (initialized) return;

        initialized = true;

        loadPrefs();
        applyPrefs();

        injectStyles();
        ensureModal();
        ensureUpdateBanner();

        bindEvents();
        initUpdates();

        console.log(
            `[${CONFIG.company}] Settings ${CONFIG.appVersion} initialized.`
        );
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init, {
            once: true
        });
    } else {
        init();
    }

    return {
        init,
        open,
        close,
        renderSettings,
        getPreferences,
        setPreference,
        saveName,
        refreshProfile,
        refreshSubscription,
        exportConversations,
        clearLocalHistory,
        resetPassword,
        signOutAll,
        deleteAccount,
        installApp,
        checkForUpdates,
        applyUpdate,
        getAssistantName,
        getVersion: () => CONFIG.appVersion
    };

})();
