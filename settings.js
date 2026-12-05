/* =====================================================
   AITHER — SETTINGS
   Account & Application Settings
   Version 2.0.0
===================================================== */

"use strict";

(function () {

    const AITHER = window.AITHER || (window.AITHER = {});


    /* =====================================================
       CONFIGURATION
    ===================================================== */

    const CONFIG = {

        company: "AITHER",
        assistant: "NEXORA ONE",

        // Version affichée si /version.json est introuvable.
        appVersion: "1.2.3",

        // Fichier qui contient la version publiée en ligne.
        versionUrl: "/version.json",

        // Vérification automatique des mises à jour (en millisecondes).
        checkEveryMs: 10 * 60 * 1000,

        // Laisse "" pour masquer la ligne correspondante.
        supportEmail: "",
        termsUrl: "",
        privacyUrl: "",

        // Nom de la fonction Supabase (RPC) qui supprime le compte.
        // Mets null pour masquer le bouton « Supprimer mon compte ».
        deleteAccountRpc: "delete_my_account"

    };

    const PREFS_KEY = "aither_settings_v1";

    const DEFAULT_PREFS = {
        textSize: "normal",
        enterToSend: true,
        showSuggestions: true,
        reduceMotion: Boolean(
            window.matchMedia &&
            window.matchMedia("(prefers-reduced-motion: reduce)").matches
        )
    };


    /* =====================================================
       OUTILS
    ===================================================== */

    function loadPrefs() {
        try {
            const saved = JSON.parse(
                localStorage.getItem(PREFS_KEY) || "{}"
            );

            return {
                ...DEFAULT_PREFS,
                ...(saved && typeof saved === "object" ? saved : {})
            };

        } catch (error) {
            return { ...DEFAULT_PREFS };
        }
    }

    function savePrefs(prefs) {
        try {
            localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
        } catch (error) {
            console.error("AITHER Settings Storage:", error);
        }
    }

    function setText(id, value) {
        const element = document.getElementById(id);

        if (element) {
            element.textContent = value;
        }
    }

    function getClient() {
        return AITHER.Auth?.getClient?.() || null;
    }


    /* =====================================================
       PARAMÈTRES
    ===================================================== */

    const Settings = {

        initialized: false,
        modal: null,
        prefs: loadPrefs(),

        installPrompt: null,

        ready: null,
        runningVersion: CONFIG.appVersion,
        availableVersion: null,
        availableNotes: "",
        bannerDismissed: false,
        lastCheck: null,
        checkTimer: null,


        /* -------------------------------------------------
           Initialisation
        ------------------------------------------------- */

        init() {
            if (this.initialized) return;

            this.initialized = true;

            this.createStyles();
            this.createModal();
            this.createBanner();
            this.renderHelpLinks();
            this.applyPreferences();
            this.bindEvents();
            this.initInstall();
            this.initUpdates();
        },


        /* -------------------------------------------------
           Styles
        ------------------------------------------------- */

        createStyles() {

            if (document.getElementById("aitherSettingsStyles")) return;

            const style = document.createElement("style");

            style.id = "aitherSettingsStyles";

            style.textContent = `
                .aither-settings-overlay {
                    position: fixed;
                    inset: 0;
                    z-index: 10000;
                    display: none;
                    align-items: center;
                    justify-content: center;
                    padding: 18px;
                    background: rgba(0,0,0,.72);
                    backdrop-filter: blur(8px);
                }

                .aither-settings-overlay.active {
                    display: flex;
                }

                .aither-settings-panel {
                    width: 100%;
                    max-width: 500px;
                    max-height: 90vh;
                    max-height: 90dvh;
                    overflow-y: auto;
                    overscroll-behavior: contain;
                    padding: 25px;
                    border: 1px solid rgba(255,255,255,.09);
                    border-radius: 20px;
                    background: #151519;
                    color: #f5f5f7;
                    box-shadow: 0 25px 80px rgba(0,0,0,.45);
                    font-family: inherit;
                }

                .aither-settings-header {
                    display: flex;
                    align-items: flex-start;
                    justify-content: space-between;
                    margin-bottom: 25px;
                }

                .aither-settings-label {
                    color: #a78bfa;
                    font-size: 11px;
                    font-weight: 800;
                    letter-spacing: 2px;
                }

                .aither-settings-header h2 {
                    margin: 6px 0 0;
                    font-size: 25px;
                }

                .aither-settings-close {
                    width: 36px;
                    height: 36px;
                    border: 0;
                    border-radius: 10px;
                    background: #25252b;
                    color: white;
                    font-size: 25px;
                    cursor: pointer;
                }

                .aither-settings-section {
                    padding: 18px 0;
                    border-top: 1px solid rgba(255,255,255,.08);
                }

                .aither-settings-section h3 {
                    margin: 0 0 15px;
                    font-size: 14px;
                    color: #c5c5ce;
                }

                .aither-settings-account {
                    display: flex;
                    align-items: center;
                    gap: 13px;
                }

                .aither-settings-avatar {
                    width: 45px;
                    height: 45px;
                    flex: 0 0 auto;
                    display: grid;
                    place-items: center;
                    border-radius: 14px;
                    background: #29233c;
                    color: #c4b5fd;
                    font-size: 19px;
                    font-weight: 700;
                }

                .aither-settings-account-info {
                    display: flex;
                    flex-direction: column;
                    gap: 5px;
                    min-width: 0;
                }

                .aither-settings-account-info strong {
                    font-size: 14px;
                }

                .aither-settings-account-info span {
                    color: #9999a5;
                    font-size: 12px;
                    overflow-wrap: anywhere;
                }

                .aither-settings-field-label {
                    display: block;
                    margin-top: 16px;
                    color: #9999a5;
                    font-size: 12px;
                }

                .aither-settings-field {
                    display: flex;
                    gap: 8px;
                    margin-top: 8px;
                }

                .aither-settings-input {
                    flex: 1;
                    min-width: 0;
                    padding: 10px 12px;
                    border: 1px solid rgba(255,255,255,.1);
                    border-radius: 10px;
                    background: #1c1c22;
                    color: #f5f5f7;
                    font: inherit;
                    font-size: 16px;
                }

                .aither-settings-input:focus {
                    outline: none;
                    border-color: #8b5cf6;
                }

                .aither-settings-small-button {
                    flex: 0 0 auto;
                    padding: 10px 14px;
                    border: 0;
                    border-radius: 10px;
                    background: #8b5cf6;
                    color: white;
                    font-size: 12px;
                    font-weight: 700;
                    cursor: pointer;
                }

                .aither-settings-plan {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 12px;
                    padding: 15px;
                    border: 1px solid rgba(255,255,255,.08);
                    border-radius: 13px;
                    background: #1c1c22;
                }

                .aither-settings-plan > div {
                    display: flex;
                    flex-direction: column;
                    gap: 6px;
                }

                .aither-settings-muted {
                    color: #9999a5;
                    font-size: 12px;
                }

                .aither-settings-plan strong {
                    color: #c4b5fd;
                    font-size: 17px;
                }

                .aither-settings-plan button {
                    padding: 10px 13px;
                    border: 0;
                    border-radius: 9px;
                    background: #8b5cf6;
                    color: white;
                    font-size: 12px;
                    font-weight: 700;
                    cursor: pointer;
                }

                .aither-settings-block-label {
                    display: block;
                    margin-bottom: 9px;
                    color: #ededf2;
                    font-size: 13px;
                }

                .aither-segmented {
                    display: flex;
                    gap: 4px;
                    padding: 4px;
                    border-radius: 11px;
                    background: #1c1c22;
                }

                .aither-segmented button {
                    flex: 1;
                    padding: 9px 6px;
                    border: 0;
                    border-radius: 8px;
                    background: transparent;
                    color: #aaaab5;
                    font-size: 12px;
                    font-weight: 600;
                    cursor: pointer;
                }

                .aither-segmented button.active {
                    background: #8b5cf6;
                    color: white;
                }

                .aither-settings-toggle-row {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 14px;
                    padding: 12px 0 0;
                }

                .aither-settings-toggle-row > div {
                    display: flex;
                    flex-direction: column;
                    gap: 3px;
                    min-width: 0;
                }

                .aither-settings-toggle-row span {
                    color: #ededf2;
                    font-size: 13px;
                }

                .aither-settings-toggle-row small {
                    color: #8f8f9b;
                    font-size: 11.5px;
                    line-height: 1.4;
                }

                .aither-switch {
                    position: relative;
                    flex: 0 0 auto;
                    width: 44px;
                    height: 26px;
                    border: 0;
                    border-radius: 13px;
                    background: #3a3a44;
                    cursor: pointer;
                    transition: background .2s;
                }

                .aither-switch::after {
                    content: "";
                    position: absolute;
                    top: 3px;
                    left: 3px;
                    width: 20px;
                    height: 20px;
                    border-radius: 50%;
                    background: white;
                    transition: transform .2s;
                }

                .aither-switch[aria-checked="true"] {
                    background: #8b5cf6;
                }

                .aither-switch[aria-checked="true"]::after {
                    transform: translateX(18px);
                }

                .aither-settings-action {
                    width: 100%;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    padding: 13px 0;
                    border: 0;
                    background: transparent;
                    color: #ededf2;
                    font: inherit;
                    font-size: 13px;
                    text-align: left;
                    text-decoration: none;
                    cursor: pointer;
                }

                .aither-settings-action span:last-child {
                    color: #9999a5;
                    font-size: 20px;
                }

                .aither-settings-feedback {
                    min-height: 0;
                    margin: 8px 0 0;
                    color: #b7a1ff;
                    font-size: 12px;
                    line-height: 1.5;
                }

                .aither-settings-feedback:empty {
                    display: none;
                }

                .aither-settings-hint {
                    margin: 10px 0 0;
                    color: #8f8f9b;
                    font-size: 11.5px;
                    line-height: 1.5;
                }

                .aither-settings-row {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 12px;
                    padding: 7px 0;
                    color: #aaaab5;
                    font-size: 13px;
                }

                .aither-settings-row span:last-child {
                    color: #f0f0f4;
                }

                .aither-settings-row-action {
                    padding-bottom: 12px;
                }

                .aither-settings-row-action span:first-child {
                    color: #ededf2;
                }

                .aither-settings-update {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 12px;
                    margin: 4px 0 10px;
                    padding: 14px;
                    border: 1px solid rgba(255,255,255,.08);
                    border-radius: 13px;
                    background: #1c1c22;
                }

                .aither-settings-update.available {
                    border-color: rgba(139,92,246,.55);
                    background: #1b1830;
                }

                .aither-settings-update > div {
                    display: flex;
                    flex-direction: column;
                    gap: 4px;
                    min-width: 0;
                }

                .aither-settings-update strong {
                    font-size: 13px;
                }

                .aither-settings-update span {
                    color: #9999a5;
                    font-size: 12px;
                    line-height: 1.4;
                    overflow-wrap: anywhere;
                }

                .aither-settings-danger-button {
                    width: 100%;
                    padding: 12px;
                    border: 1px solid rgba(255,100,100,.25);
                    border-radius: 11px;
                    background: transparent;
                    color: #ff8585;
                    font: inherit;
                    font-size: 13px;
                    font-weight: 700;
                    cursor: pointer;
                }

                .aither-settings-logout {
                    width: 100%;
                    margin-top: 10px;
                    padding: 13px;
                    border: 1px solid rgba(255,100,100,.25);
                    border-radius: 11px;
                    background: rgba(255,70,70,.07);
                    color: #ff8585;
                    font-weight: 700;
                    cursor: pointer;
                }

                .aither-settings-footer {
                    padding-top: 20px;
                    color: #777782;
                    font-size: 11px;
                    line-height: 1.7;
                    text-align: center;
                }

                .aither-update-banner {
                    position: fixed;
                    left: 50%;
                    top: calc(env(safe-area-inset-top, 0px) + 12px);
                    z-index: 10001;
                    width: calc(100% - 24px);
                    max-width: 460px;
                    display: none;
                    align-items: center;
                    justify-content: space-between;
                    gap: 12px;
                    padding: 13px 14px;
                    border: 1px solid rgba(139,92,246,.45);
                    border-radius: 14px;
                    background: #1b1830;
                    color: #f5f5f7;
                    box-shadow: 0 12px 40px rgba(0,0,0,.5);
                    transform: translateX(-50%);
                }

                .aither-update-banner.visible {
                    display: flex;
                }

                .aither-update-text {
                    display: flex;
                    flex-direction: column;
                    gap: 3px;
                    min-width: 0;
                }

                .aither-update-text strong {
                    font-size: 13px;
                }

                .aither-update-text span {
                    color: #b9b9c6;
                    font-size: 12px;
                    line-height: 1.4;
                    overflow-wrap: anywhere;
                }

                .aither-update-buttons {
                    display: flex;
                    flex: 0 0 auto;
                    gap: 6px;
                }

                .aither-update-buttons button {
                    padding: 9px 11px;
                    border: 0;
                    border-radius: 9px;
                    font-size: 12px;
                    font-weight: 700;
                    cursor: pointer;
                }

                .aither-update-later {
                    background: #2a2a33;
                    color: #d5d5de;
                }

                .aither-update-now {
                    background: #8b5cf6;
                    color: white;
                }

                body.aither-update-available #profileButton {
                    position: relative;
                }

                body.aither-update-available #profileButton::after {
                    content: "";
                    position: absolute;
                    top: 10px;
                    right: 12px;
                    width: 9px;
                    height: 9px;
                    border-radius: 50%;
                    background: #8b5cf6;
                    box-shadow: 0 0 0 3px rgba(139,92,246,.25);
                }

                body[data-aither-text-size="small"] .message-content,
                body[data-aither-text-size="small"] .prompt-input {
                    font-size: 14px !important;
                }

                body[data-aither-text-size="large"] .message-content,
                body[data-aither-text-size="large"] .prompt-input {
                    font-size: 18px !important;
                }

                body.aither-hide-suggestions .suggestions {
                    display: none !important;
                }

                body.aither-reduce-motion *,
                body.aither-reduce-motion *::before,
                body.aither-reduce-motion *::after {
                    animation-duration: .001ms !important;
                    animation-iteration-count: 1 !important;
                    transition-duration: .001ms !important;
                    scroll-behavior: auto !important;
                }

                @media (max-width: 480px) {
                    .aither-settings-panel {
                        padding: 20px;
                    }

                    .aither-settings-plan,
                    .aither-settings-update {
                        align-items: flex-start;
                        flex-direction: column;
                    }

                    .aither-update-banner {
                        flex-direction: column;
                        align-items: stretch;
                    }

                    .aither-update-buttons {
                        justify-content: flex-end;
                    }
                }
            `;

            document.head.appendChild(style);
        },


        /* -------------------------------------------------
           Fenêtre des paramètres
        ------------------------------------------------- */

        createModal() {

            if (document.getElementById("aitherSettingsModal")) {
                this.modal = document.getElementById("aitherSettingsModal");
                return;
            }

            const modal = document.createElement("div");

            modal.id = "aitherSettingsModal";
            modal.className = "aither-settings-overlay";

            modal.innerHTML = `
                <div class="aither-settings-panel"
                     role="dialog"
                     aria-modal="true"
                     aria-labelledby="aitherSettingsTitle">

                    <div class="aither-settings-header">
                        <div>
                            <span class="aither-settings-label">
                                ${CONFIG.company}
                            </span>
                            <h2 id="aitherSettingsTitle">Paramètres</h2>
                        </div>

                        <button
                            type="button"
                            class="aither-settings-close"
                            data-aither-action="close"
                            aria-label="Fermer"
                        >×</button>
                    </div>


                    <section class="aither-settings-section">
                        <h3>Mon compte</h3>

                        <div class="aither-settings-account">
                            <div class="aither-settings-avatar"
                                 id="aitherSettingsAvatar">A</div>

                            <div class="aither-settings-account-info">
                                <strong id="aitherSettingsName">
                                    Utilisateur
                                </strong>

                                <span id="aitherSettingsEmail">
                                    Adresse e-mail non disponible
                                </span>
                            </div>
                        </div>

                        <label class="aither-settings-field-label"
                               for="aitherSettingsNameInput">
                            Nom affiché
                        </label>

                        <div class="aither-settings-field">
                            <input
                                type="text"
                                id="aitherSettingsNameInput"
                                class="aither-settings-input"
                                maxlength="40"
                                autocomplete="nickname"
                                placeholder="Votre nom"
                            >

                            <button
                                type="button"
                                class="aither-settings-small-button"
                                data-aither-action="save-name"
                            >Enregistrer</button>
                        </div>

                        <p class="aither-settings-feedback"
                           id="aitherSettingsFeedback-account"></p>
                    </section>


                    <section class="aither-settings-section">
                        <h3>Abonnement</h3>

                        <div class="aither-settings-plan">
                            <div>
                                <span class="aither-settings-muted">
                                    Plan actuel
                                </span>
                                <strong id="aitherSettingsPlan">
                                    FREE
                                </strong>
                            </div>

                            <button
                                type="button"
                                data-aither-action="subscription"
                            >
                                Découvrir les offres
                            </button>
                        </div>
                    </section>


                    <section class="aither-settings-section">
                        <h3>Préférences</h3>

                        <span class="aither-settings-block-label">
                            Taille du texte
                        </span>

                        <div class="aither-segmented"
                             role="group"
                             aria-label="Taille du texte">
                            <button type="button"
                                    data-aither-size="small">Petite</button>
                            <button type="button"
                                    data-aither-size="normal">Normale</button>
                            <button type="button"
                                    data-aither-size="large">Grande</button>
                        </div>

                        <div class="aither-settings-toggle-row">
                            <div>
                                <span>Envoyer avec Entrée</span>
                                <small>
                                    Désactivé : Entrée ajoute une ligne,
                                    Ctrl + Entrée envoie le message.
                                </small>
                            </div>

                            <button type="button"
                                    class="aither-switch"
                                    role="switch"
                                    aria-label="Envoyer avec Entrée"
                                    data-aither-pref="enterToSend"></button>
                        </div>

                        <div class="aither-settings-toggle-row">
                            <div>
                                <span>Suggestions sur l'accueil</span>
                                <small>
                                    Affiche les cartes de suggestions
                                    sur l'écran d'accueil.
                                </small>
                            </div>

                            <button type="button"
                                    class="aither-switch"
                                    role="switch"
                                    aria-label="Suggestions sur l'accueil"
                                    data-aither-pref="showSuggestions"></button>
                        </div>

                        <div class="aither-settings-toggle-row">
                            <div>
                                <span>Réduire les animations</span>
                                <small>
                                    Limite les mouvements de l'interface.
                                </small>
                            </div>

                            <button type="button"
                                    class="aither-switch"
                                    role="switch"
                                    aria-label="Réduire les animations"
                                    data-aither-pref="reduceMotion"></button>
                        </div>
                    </section>


                    <section class="aither-settings-section">
                        <h3>Données et confidentialité</h3>

                        <button
                            type="button"
                            class="aither-settings-action"
                            data-aither-action="export-data"
                        >
                            <span>Exporter mes conversations</span>
                            <span>›</span>
                        </button>

                        <button
                            type="button"
                            class="aither-settings-action"
                            data-aither-action="clear-history"
                        >
                            <span>Effacer l'historique de cet appareil</span>
                            <span>›</span>
                        </button>

                        <p class="aither-settings-feedback"
                           id="aitherSettingsFeedback-data"></p>
                    </section>


                    <section class="aither-settings-section">
                        <h3>Sécurité</h3>

                        <button
                            type="button"
                            class="aither-settings-action"
                            data-aither-action="reset-password"
                        >
                            <span>Réinitialiser mon mot de passe</span>
                            <span>›</span>
                        </button>

                        <button
                            type="button"
                            class="aither-settings-action"
                            data-aither-action="sign-out-all"
                        >
                            <span>Me déconnecter de tous les appareils</span>
                            <span>›</span>
                        </button>

                        <p class="aither-settings-feedback"
                           id="aitherSettingsFeedback-security"></p>
                    </section>


                    <section class="aither-settings-section">
                        <h3>Application</h3>

                        <div class="aither-settings-row aither-settings-row-action"
                             id="aitherSettingsInstallRow">
                            <span id="aitherSettingsInstallLabel">
                                Installer AITHER sur cet appareil
                            </span>

                            <button
                                type="button"
                                class="aither-settings-small-button"
                                id="aitherSettingsInstallButton"
                                data-aither-action="install-app"
                            >Installer</button>
                        </div>

                        <div class="aither-settings-update"
                             id="aitherSettingsUpdateBox">
                            <div>
                                <strong id="aitherSettingsUpdateTitle">
                                    Application à jour
                                </strong>
                                <span id="aitherSettingsUpdateText">
                                    Vérifiez si une nouvelle version
                                    est disponible.
                                </span>
                            </div>

                            <button
                                type="button"
                                class="aither-settings-small-button"
                                id="aitherSettingsUpdateButton"
                                data-aither-action="check-update"
                            >Rechercher</button>
                        </div>

                        <div class="aither-settings-row">
                            <span>Version</span>
                            <span id="aitherSettingsVersion">
                                v${CONFIG.appVersion}
                            </span>
                        </div>

                        <div class="aither-settings-row">
                            <span>Entreprise</span>
                            <span>${CONFIG.company}</span>
                        </div>

                        <div class="aither-settings-row">
                            <span>Assistant</span>
                            <span>${CONFIG.assistant}</span>
                        </div>

                        <p class="aither-settings-feedback"
                           id="aitherSettingsFeedback-app"></p>
                    </section>


                    <section class="aither-settings-section"
                             id="aitherSettingsHelpSection"
                             hidden>
                        <h3>Aide et informations</h3>

                        <div id="aitherSettingsHelpLinks"></div>
                    </section>


                    <section class="aither-settings-section"
                             id="aitherSettingsDangerSection"
                             ${CONFIG.deleteAccountRpc ? "" : "hidden"}>
                        <h3>Zone sensible</h3>

                        <button
                            type="button"
                            class="aither-settings-danger-button"
                            data-aither-action="delete-account"
                        >
                            Supprimer mon compte
                        </button>

                        <p class="aither-settings-hint">
                            Cette action supprime définitivement votre
                            compte et vos données.
                        </p>

                        <p class="aither-settings-feedback"
                           id="aitherSettingsFeedback-danger"></p>
                    </section>


                    <button
                        type="button"
                        class="aither-settings-logout"
                        data-aither-action="logout"
                    >
                        Se déconnecter
                    </button>

                    <div class="aither-settings-footer">
                        <div id="aitherSettingsCopyright"></div>
                        <div id="aitherSettingsFooterVersion"></div>
                    </div>

                </div>
            `;

            document.body.appendChild(modal);

            this.modal = modal;

            setText(
                "aitherSettingsCopyright",
                "© " + new Date().getFullYear() + " " +
                CONFIG.company + ". Tous droits réservés."
            );
        },


        /* -------------------------------------------------
           Bandeau de mise à jour
        ------------------------------------------------- */

        createBanner() {

            if (document.getElementById("aitherUpdateBanner")) return;

            const banner = document.createElement("div");

            banner.id = "aitherUpdateBanner";
            banner.className = "aither-update-banner";
            banner.setAttribute("role", "status");

            banner.innerHTML = `
                <div class="aither-update-text">
                    <strong>Nouvelle version disponible</strong>
                    <span id="aitherUpdateBannerText"></span>
                </div>

                <div class="aither-update-buttons">
                    <button type="button"
                            class="aither-update-later"
                            data-aither-action="dismiss-update">
                        Plus tard
                    </button>

                    <button type="button"
                            class="aither-update-now"
                            data-aither-action="apply-update">
                        Mettre à jour
                    </button>
                </div>
            `;

            document.body.appendChild(banner);
        },


        /* -------------------------------------------------
           Liens d'aide (affichés seulement s'ils existent)
        ------------------------------------------------- */

        renderHelpLinks() {

            const container = document.getElementById(
                "aitherSettingsHelpLinks"
            );

            const section = document.getElementById(
                "aitherSettingsHelpSection"
            );

            if (!container || !section) return;

            const items = [];

            if (CONFIG.supportEmail) {
                items.push({
                    label: "Contacter le support",
                    href: "mailto:" + CONFIG.supportEmail,
                    external: false
                });
            }

            if (CONFIG.termsUrl) {
                items.push({
                    label: "Conditions d'utilisation",
                    href: CONFIG.termsUrl,
                    external: true
                });
            }

            if (CONFIG.privacyUrl) {
                items.push({
                    label: "Politique de confidentialité",
                    href: CONFIG.privacyUrl,
                    external: true
                });
            }

            container.innerHTML = "";

            items.forEach((item) => {
                const link = document.createElement("a");

                link.className = "aither-settings-action";
                link.href = item.href;

                if (item.external) {
                    link.target = "_blank";
                    link.rel = "noopener";
                }

                const label = document.createElement("span");
                label.textContent = item.label;

                const arrow = document.createElement("span");
                arrow.textContent = "›";

                link.append(label, arrow);
                container.appendChild(link);
            });

            section.hidden = items.length === 0;
        },


        /* -------------------------------------------------
           Préférences
        ------------------------------------------------- */

        applyPreferences() {

            const prefs = this.prefs;

            document.body.dataset.aitherTextSize = prefs.textSize;

            document.body.classList.toggle(
                "aither-hide-suggestions",
                !prefs.showSuggestions
            );

            document.body.classList.toggle(
                "aither-reduce-motion",
                Boolean(prefs.reduceMotion)
            );
        },

        renderPrefs() {

            document.querySelectorAll("[data-aither-pref]").forEach(
                (element) => {
                    element.setAttribute(
                        "aria-checked",
                        String(Boolean(this.prefs[element.dataset.aitherPref]))
                    );
                }
            );

            document.querySelectorAll("[data-aither-size]").forEach(
                (element) => {
                    element.classList.toggle(
                        "active",
                        element.dataset.aitherSize === this.prefs.textSize
                    );
                }
            );
        },

        togglePref(name) {

            if (!(name in DEFAULT_PREFS)) return;

            this.prefs[name] = !this.prefs[name];

            savePrefs(this.prefs);
            this.applyPreferences();
            this.renderPrefs();
        },

        setTextSize(size) {

            if (!["small", "normal", "large"].includes(size)) return;

            this.prefs.textSize = size;

            savePrefs(this.prefs);
            this.applyPreferences();
            this.renderPrefs();
        },


        /* -------------------------------------------------
           Évènements
        ------------------------------------------------- */

        bindEvents() {

            const actions = {
                "close": () => this.close(),
                "subscription": () => this.openSubscriptions(),
                "save-name": () => this.saveName(),
                "reset-password": () => this.resetPassword(),
                "sign-out-all": () => this.signOutEverywhere(),
                "export-data": () => this.exportConversations(),
                "clear-history": () => this.clearHistory(),
                "install-app": () => this.installApp(),
                "check-update": () => this.checkForUpdates(true),
                "apply-update": () => this.applyUpdate(),
                "dismiss-update": () => this.dismissBanner(),
                "delete-account": () => this.deleteAccount(),
                "logout": () => this.logout()
            };

            document.addEventListener("click", (event) => {

                const opener = event.target.closest(
                    "#settingsButton, #accountButton"
                );

                if (opener) {
                    event.preventDefault();
                    event.stopImmediatePropagation();
                    this.open();
                    return;
                }

                if (event.target === this.modal) {
                    this.close();
                    return;
                }

                const preference = event.target.closest("[data-aither-pref]");

                if (preference) {
                    this.togglePref(preference.dataset.aitherPref);
                    return;
                }

                const size = event.target.closest("[data-aither-size]");

                if (size) {
                    this.setTextSize(size.dataset.aitherSize);
                    return;
                }

                const actionElement = event.target.closest(
                    "[data-aither-action]"
                );

                if (actionElement) {
                    const action = actions[actionElement.dataset.aitherAction];

                    if (action) action();
                }

            }, true);


            document.addEventListener("keydown", (event) => {

                if (
                    event.key === "Escape" &&
                    this.modal?.classList.contains("active")
                ) {
                    this.close();
                    return;
                }

                if (event.target?.id !== "promptInput") return;
                if (event.key !== "Enter") return;
                if (event.shiftKey || event.isComposing) return;

                // Réglage par défaut : Entrée envoie le message.
                if (this.prefs.enterToSend) return;

                if (event.ctrlKey || event.metaKey) {
                    event.preventDefault();
                    event.stopPropagation();

                    document.getElementById("sendButton")?.click();
                    return;
                }

                // Entrée seule = nouvelle ligne.
                event.stopPropagation();

            }, true);
        },


        /* -------------------------------------------------
           Ouverture et fermeture
        ------------------------------------------------- */

        open() {

            if (!this.modal) return;

            document.getElementById("profileMenu")?.classList.add("hidden");

            ["account", "data", "security", "app", "danger"].forEach(
                (area) => this.say(area, "")
            );

            this.updateAccount();
            this.renderPrefs();
            this.renderApplication();

            this.modal.classList.add("active");
            document.body.style.overflow = "hidden";

            this.checkForUpdates(false);
        },

        close() {

            if (this.modal) {
                this.modal.classList.remove("active");
            }

            document.body.style.overflow = "";
        },

        say(area, message) {
            setText("aitherSettingsFeedback-" + area, message);
        },

        openSubscriptions() {
            this.close();

            window.dispatchEvent(
                new CustomEvent("aither:open-subscriptions")
            );
        },


        /* -------------------------------------------------
           Compte
        ------------------------------------------------- */

        updateAccount() {

            const profile = AITHER.profile || {};
            const user = AITHER.user || {};

            const name =
                profile.display_name ||
                user.user_metadata?.display_name ||
                "Utilisateur";

            const email =
                profile.email ||
                user.email ||
                "Adresse e-mail non disponible";

            const plan = String(profile.plan || "FREE").toUpperCase();

            setText("aitherSettingsName", name);
            setText("aitherSettingsEmail", email);
            setText("aitherSettingsPlan", plan);
            setText(
                "aitherSettingsAvatar",
                name.charAt(0).toUpperCase() || "A"
            );

            const input = document.getElementById("aitherSettingsNameInput");

            if (input) {
                input.value = name === "Utilisateur" ? "" : name;
            }
        },

        syncProfileUI(name) {

            const initial = name.charAt(0).toUpperCase() || "A";

            setText("profileName", name);
            setText("menuProfileName", name);
            setText("profileAvatar", initial);
            setText("aitherSettingsName", name);
            setText("aitherSettingsAvatar", initial);
        },

        async saveName() {

            const input = document.getElementById("aitherSettingsNameInput");

            const name = (input?.value || "")
                .replace(/\s+/g, " ")
                .trim()
                .slice(0, 40);

            if (name.length < 2) {
                this.say(
                    "account",
                    "Le nom doit contenir au moins 2 caractères."
                );
                return;
            }

            const user = AITHER.user || {};
            const client = getClient();

            if (!user.id || !client) {
                this.say(
                    "account",
                    "Impossible de contacter le service de compte."
                );
                return;
            }

            this.say("account", "Enregistrement...");

            try {

                const { data, error } = await client
                    .from("profiles")
                    .update({ display_name: name })
                    .eq("id", user.id)
                    .select("id");

                if (error) throw error;

                if (!data || data.length === 0) {
                    throw new Error(
                        "Modification refusée par la base de données."
                    );
                }

                try {
                    await client.auth.updateUser({
                        data: { display_name: name }
                    });
                } catch (metadataError) {
                    console.warn(
                        "AITHER Settings Metadata:",
                        metadataError
                    );
                }

                AITHER.profile = {
                    ...(AITHER.profile || {}),
                    display_name: name
                };

                this.syncProfileUI(name);
                this.say("account", "Nom mis à jour.");

            } catch (error) {

                console.error("AITHER Settings Name:", error);

                this.say(
                    "account",
                    error.message || "Une erreur est survenue."
                );
            }
        },

        async resetPassword() {

            const user = AITHER.user || {};
            const client = getClient();

            if (!user.email || !client) {
                this.say(
                    "security",
                    "Impossible de contacter le service de sécurité."
                );
                return;
            }

            this.say("security", "Envoi du lien de réinitialisation...");

            try {

                const { error } = await client.auth.resetPasswordForEmail(
                    user.email,
                    {
                        redirectTo: window.location.origin
                    }
                );

                if (error) throw error;

                this.say(
                    "security",
                    "Un lien de réinitialisation a été envoyé à votre adresse e-mail."
                );

            } catch (error) {

                console.error("AITHER Settings Password:", error);

                this.say(
                    "security",
                    error.message || "Une erreur est survenue."
                );
            }
        },

        async signOutEverywhere() {

            const client = getClient();

            if (!client) {
                this.say(
                    "security",
                    "Impossible de contacter le service de sécurité."
                );
                return;
            }

            const confirmed = window.confirm(
                "Voulez-vous vraiment vous déconnecter de tous vos appareils ?"
            );

            if (!confirmed) return;

            try {

                const { error } = await client.auth.signOut({
                    scope: "global"
                });

                if (error) throw error;

                this.close();

            } catch (error) {

                console.error("AITHER Settings Global Logout:", error);

                this.say(
                    "security",
                    error.message || "Une erreur est survenue."
                );
            }
        },

        async logout() {

            const auth = AITHER.Auth;

            if (!auth || typeof auth.signOut !== "function") {
                return;
            }

            const confirmed = window.confirm(
                "Voulez-vous vraiment vous déconnecter de votre compte AITHER ?"
            );

            if (!confirmed) return;

            try {
                await auth.signOut();
                this.close();
            } catch (error) {
                console.error("AITHER Settings Logout:", error);
            }
        },

        async deleteAccount() {

            const rpc = CONFIG.deleteAccountRpc;
            const client = getClient();

            if (!rpc || !client) return;

            const answer = window.prompt(
                "Cette action est définitive : votre compte et vos données seront supprimés.\n\n" +
                "Tapez SUPPRIMER pour confirmer."
            );

            if (
                answer === null ||
                answer.trim().toUpperCase() !== "SUPPRIMER"
            ) {
                this.say("danger", "Suppression annulée.");
                return;
            }

            this.say("danger", "Suppression en cours...");

            try {

                const { error } = await client.rpc(rpc);

                if (error) throw error;

                try {
                    if (AITHER.storage?.conversations) {
                        localStorage.removeItem(AITHER.storage.conversations);
                    }

                    if (AITHER.storage?.activeConversation) {
                        localStorage.removeItem(
                            AITHER.storage.activeConversation
                        );
                    }
                } catch (storageError) {
                    console.warn("AITHER Settings Storage:", storageError);
                }

                try {
                    await client.auth.signOut();
                } catch (signOutError) {
                    console.warn("AITHER Settings SignOut:", signOutError);
                }

                window.location.reload();

            } catch (error) {

                console.error("AITHER Settings Delete Account:", error);

                this.say(
                    "danger",
                    error.code === "PGRST202"
                        ? "La suppression du compte n'est pas disponible pour le moment."
                        : (error.message || "Une erreur est survenue.")
                );
            }
        },


        /* -------------------------------------------------
           Données locales
        ------------------------------------------------- */

        exportConversations() {

            const key = AITHER.storage?.conversations;

            let conversations = [];

            try {
                conversations = key
                    ? JSON.parse(localStorage.getItem(key) || "[]")
                    : [];
            } catch (error) {
                conversations = [];
            }

            if (!Array.isArray(conversations) || conversations.length === 0) {
                this.say("data", "Aucune conversation à exporter.");
                return;
            }

            const payload = {
                app: CONFIG.company,
                assistant: CONFIG.assistant,
                version: this.runningVersion,
                exportedAt: new Date().toISOString(),
                conversations
            };

            const blob = new Blob(
                [JSON.stringify(payload, null, 2)],
                { type: "application/json" }
            );

            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");

            link.href = url;
            link.download =
                "aither-conversations-" +
                new Date().toISOString().slice(0, 10) +
                ".json";

            document.body.appendChild(link);
            link.click();
            link.remove();

            setTimeout(() => URL.revokeObjectURL(url), 2000);

            this.say(
                "data",
                conversations.length + " conversation(s) exportée(s)."
            );
        },

        clearHistory() {

            const key = AITHER.storage?.conversations;
            const activeKey = AITHER.storage?.activeConversation;

            if (!key) {
                this.say("data", "Aucun historique à effacer.");
                return;
            }

            const confirmed = window.confirm(
                "Effacer toutes les conversations enregistrées sur cet appareil ? Cette action est définitive."
            );

            if (!confirmed) return;

            try {
                localStorage.removeItem(key);

                if (activeKey) {
                    localStorage.removeItem(activeKey);
                }

            } catch (error) {
                console.error("AITHER Settings History:", error);
                this.say("data", "Impossible d'effacer l'historique.");
                return;
            }

            window.location.reload();
        },


        /* -------------------------------------------------
           Installation de l'application (PWA)
        ------------------------------------------------- */

        initInstall() {

            window.addEventListener("beforeinstallprompt", (event) => {
                event.preventDefault();
                this.installPrompt = event;
                this.renderApplication();
            });

            window.addEventListener("appinstalled", () => {
                this.installPrompt = null;
                this.renderApplication();
            });
        },

        isInstalled() {
            return Boolean(
                (window.matchMedia &&
                    window.matchMedia("(display-mode: standalone)").matches) ||
                window.navigator.standalone === true
            );
        },

        async installApp() {

            if (!this.installPrompt) {
                this.say(
                    "app",
                    "Dans Chrome : ouvrez le menu ⋮ puis « Installer l'application »."
                );
                return;
            }

            const promptEvent = this.installPrompt;

            this.installPrompt = null;

            try {
                promptEvent.prompt();
                await promptEvent.userChoice;
            } catch (error) {
                console.warn("AITHER Settings Install:", error);
            }

            this.renderApplication();
        },


        /* -------------------------------------------------
           Mises à jour
        ------------------------------------------------- */

        initUpdates() {

            this.ready = this.fetchRemoteVersion().then((remote) => {

                // La version en ligne au chargement sert de référence.
                if (remote) {
                    this.runningVersion = remote.version;
                }

                this.renderApplication();
            });

            document.addEventListener("visibilitychange", () => {
                if (document.visibilityState === "visible") {
                    this.checkForUpdates(false);
                }
            });

            window.addEventListener("online", () => {
                this.checkForUpdates(false);
            });

            this.checkTimer = setInterval(() => {
                if (document.visibilityState === "visible") {
                    this.checkForUpdates(false);
                }
            }, CONFIG.checkEveryMs);
        },

        async fetchRemoteVersion() {

            try {

                const response = await fetch(CONFIG.versionUrl, {
                    cache: "no-store"
                });

                if (!response.ok) return null;

                const data = await response.json();

                if (
                    !data ||
                    typeof data.version !== "string" ||
                    !data.version.trim()
                ) {
                    return null;
                }

                return {
                    version: data.version.trim().replace(/^v/i, ""),
                    notes: typeof data.notes === "string"
                        ? data.notes.trim()
                        : ""
                };

            } catch (error) {
                return null;
            }
        },

        async checkForUpdates(manual) {

            await this.ready;

            const remote = await this.fetchRemoteVersion();

            this.lastCheck = new Date();

            if (!remote) {
                if (manual) {
                    this.say(
                        "app",
                        "Impossible de vérifier les mises à jour. Vérifiez votre connexion."
                    );
                }

                this.renderApplication();
                return false;
            }

            if (remote.version !== this.runningVersion) {

                if (this.availableVersion !== remote.version) {
                    this.bannerDismissed = false;
                }

                this.availableVersion = remote.version;
                this.availableNotes = remote.notes;

                this.renderApplication();
                this.updateBanner();

                return true;
            }

            this.availableVersion = null;
            this.availableNotes = "";

            this.renderApplication();
            this.updateBanner();

            if (manual) {
                this.say("app", "Vous utilisez la dernière version.");
            }

            return false;
        },

        updateBanner() {

            const banner = document.getElementById("aitherUpdateBanner");

            document.body.classList.toggle(
                "aither-update-available",
                Boolean(this.availableVersion)
            );

            if (!banner) return;

            if (this.availableVersion && !this.bannerDismissed) {

                let text =
                    CONFIG.company + " v" + this.availableVersion +
                    " est prête.";

                if (this.availableNotes) {
                    text += " " + this.availableNotes;
                }

                setText("aitherUpdateBannerText", text);
                banner.classList.add("visible");

            } else {
                banner.classList.remove("visible");
            }
        },

        dismissBanner() {
            this.bannerDismissed = true;
            this.updateBanner();
        },

        async applyUpdate() {

            this.say("app", "Mise à jour en cours...");
            setText("aitherUpdateBannerText", "Mise à jour en cours...");

            try {

                if ("caches" in window) {
                    const keys = await caches.keys();

                    await Promise.all(
                        keys.map((key) => caches.delete(key))
                    );
                }

                if ("serviceWorker" in navigator) {
                    const registration =
                        await navigator.serviceWorker.getRegistration();

                    if (registration) {
                        await registration.update();
                    }
                }

            } catch (error) {
                console.error("AITHER Settings Update:", error);
            }

            window.location.reload();
        },


        /* -------------------------------------------------
           Affichage de la section « Application »
        ------------------------------------------------- */

        renderApplication() {

            const displayed = "v" + this.runningVersion;

            setText("aitherSettingsVersion", displayed);

            setText(
                "aitherSettingsFooterVersion",
                CONFIG.company + " · " + CONFIG.assistant + " · " + displayed
            );

            // Installation

            const installLabel = document.getElementById(
                "aitherSettingsInstallLabel"
            );

            const installButton = document.getElementById(
                "aitherSettingsInstallButton"
            );

            if (installLabel && installButton) {

                if (this.isInstalled()) {
                    installLabel.textContent =
                        "AITHER est installée sur cet appareil";
                    installButton.hidden = true;

                } else {
                    installLabel.textContent =
                        "Installer AITHER sur cet appareil";
                    installButton.hidden = false;
                }
            }

            // Mise à jour

            const box = document.getElementById("aitherSettingsUpdateBox");
            const button = document.getElementById(
                "aitherSettingsUpdateButton"
            );

            if (!box || !button) return;

            if (this.availableVersion) {

                box.classList.add("available");

                setText("aitherSettingsUpdateTitle", "Mise à jour disponible");

                setText(
                    "aitherSettingsUpdateText",
                    "Version v" + this.availableVersion +
                    (this.availableNotes ? " · " + this.availableNotes : "")
                );

                button.textContent = "Mettre à jour";
                button.dataset.aitherAction = "apply-update";

            } else {

                box.classList.remove("available");

                setText("aitherSettingsUpdateTitle", "Application à jour");

                setText(
                    "aitherSettingsUpdateText",
                    this.lastCheck
                        ? "Dernière vérification à " +
                          this.lastCheck.toLocaleTimeString("fr-FR", {
                              hour: "2-digit",
                              minute: "2-digit"
                          })
                        : "Vérifiez si une nouvelle version est disponible."
                );

                button.textContent = "Rechercher";
                button.dataset.aitherAction = "check-update";
            }
        }

    };

    AITHER.Settings = Settings;

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", () => {
            Settings.init();
        });
    } else {
        Settings.init();
    }

})();
