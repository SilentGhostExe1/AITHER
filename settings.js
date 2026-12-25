/* =====================================================
   AITHER — SETTINGS
   Version 2.5.0

   Account • Preferences • Subscription • Data
   Security • Account deletion • PWA • Updates • Legal
   ===================================================== */
"use strict";

window.AITHER = window.AITHER || {};

window.AITHER.Settings = (() => {
    const CONFIG = {
        company: "AITHER",
        appVersion: "4.0.0",
        versionUrl: "/version.json",
        checkEveryMs: 5 * 60 * 1000,
        supportEmail: "hello.aithergroup@gmail.com",
        supportUrl: "./help.html",
        termsUrl: "./terms.html",
        privacyUrl: "./privacy.html",
        whatsappNumber: "18096941434",
        deleteAccountRpc: "delete_my_account",
        attachmentBucket: "aither-attachments"
    };

    const PREFS_KEY = "aither_settings_v1";
    const DEFAULT_PREFS = {
        fontSize: "medium",
        enterToSend: true,
        suggestions: true,
        reduceMotion: false
    };
    const VALID_PLANS = ["FREE", "PRO", "ULTRA", "PREMIUM", "STUDIO"];

    let prefs = { ...DEFAULT_PREFS };
    let deferredInstallPrompt = null;
    let updateTimer = null;
    let runningVersion = CONFIG.appVersion;
    let remoteVersion = null;
    let currentDisplayName = null;
    let currentPlan = "FREE";
    let initialized = false;
    let updateAvailable = false;
    let waitingServiceWorker = null;
    let deletingAccount = false;

    const $ = (selector, root = document) => root.querySelector(selector);

    function getClient() {
        return window.AITHER?.Auth?.getClient?.() || null;
    }

    function getUser() {
        return window.AITHER?.Auth?.getUser?.() || null;
    }

    function notify(message, type = "info") {
        if (typeof window.showToast === "function") {
            window.showToast(message, type);
        } else if (typeof window.AITHER?.Toast?.show === "function") {
            window.AITHER.Toast.show(message, type);
        } else {
            console.log(`[AITHER Settings] ${message}`);
        }
    }

    /* =====================================================
       PREFERENCES
       ===================================================== */

    function loadPrefs() {
        try {
            const saved = JSON.parse(localStorage.getItem(PREFS_KEY) || "{}");
            prefs = { ...DEFAULT_PREFS, ...saved };

            if (!["small", "medium", "large"].includes(prefs.fontSize)) {
                prefs.fontSize = "medium";
            }

            for (const key of ["enterToSend", "suggestions", "reduceMotion"]) {
                prefs[key] = Boolean(prefs[key]);
            }
        } catch {
            prefs = { ...DEFAULT_PREFS };
        }

        return prefs;
    }

    function savePrefs() {
        try {
            localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
        } catch (error) {
            console.warn("[AITHER] Preferences could not be saved:", error);
            notify("Impossible d'enregistrer les préférences sur cet appareil.", "error");
            return false;
        }

        applyPrefs();

        window.dispatchEvent(new CustomEvent("aither:preferences-change", {
            detail: { ...prefs }
        }));

        return true;
    }

    function applyPrefs() {
        document.documentElement.dataset.fontSize = prefs.fontSize;

        document.documentElement.classList.toggle(
            "reduce-motion",
            prefs.reduceMotion
        );

        document.documentElement.classList.toggle(
            "hide-suggestions",
            !prefs.suggestions
        );
    }

    function setPreference(key, value) {
        if (!Object.prototype.hasOwnProperty.call(DEFAULT_PREFS, key)) return;

        if (
            key === "fontSize" &&
            !["small", "medium", "large"].includes(value)
        ) return;

        prefs[key] = key === "fontSize" ? value : Boolean(value);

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
            window.AITHER?.ModelSelector?.getSelectedModel?.() ||
            localStorage.getItem("aither_selected_model") ||
            "nexora-one";

        const names = {
            "nexora-one": "NEXORA ONE",
            "nexora-one-plus": "NEXORA ONE+",
            "nexora-omni": "NEXORA OMNI V1",
            "nexora-omni-lite": "OMNI V1.lite"
        };

        return names[modelId] || "NEXORA ONE";
    }

    /* =====================================================
       STYLES
       ===================================================== */

    function injectStyles() {
        if ($("#aitherSettingsStyles")) return;

        const style = document.createElement("style");
        style.id = "aitherSettingsStyles";

        style.textContent = `
            #settingsModal{position:fixed;inset:0;z-index:9999;display:none;align-items:center;justify-content:center;padding:18px;background:rgba(0,0,0,.72);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px)}
            #settingsModal.active{display:flex}
            .aither-settings-window{width:min(760px,100%);max-height:min(850px,92vh);overflow:hidden;display:flex;flex-direction:column;background:#111217;color:#f4f4f6;border:1px solid rgba(255,255,255,.09);border-radius:20px;box-shadow:0 25px 90px rgba(0,0,0,.5);font-family:inherit}
            .aither-settings-header{display:flex;align-items:center;justify-content:space-between;padding:22px 24px;border-bottom:1px solid rgba(255,255,255,.08)}
            .aither-settings-heading{font-size:20px;font-weight:700;margin:0}
            .aither-settings-subheading{margin-top:5px;color:#92939d;font-size:12px}
            .aither-settings-close{width:36px;height:36px;border:0;border-radius:10px;background:rgba(255,255,255,.07);color:#fff;font-size:21px;cursor:pointer}
            .aither-settings-body{overflow-y:auto;padding:22px 24px 28px}
            .aither-settings-section{margin-bottom:27px}
            .aither-settings-section h3{margin:0 0 13px;font-size:13px;color:#a9aab5;text-transform:uppercase;letter-spacing:.09em}
            .aither-settings-card{padding:16px;margin-bottom:10px;border:1px solid rgba(255,255,255,.08);border-radius:13px;background:rgba(255,255,255,.025)}
            .aither-settings-row{display:flex;align-items:center;justify-content:space-between;gap:16px}
            .aither-settings-info{min-width:0;flex:1}
            .aither-settings-label{display:block;font-size:14px;font-weight:600;color:#f2f2f5}
            .aither-settings-description{display:block;margin-top:5px;color:#92939d;font-size:12px;line-height:1.5}
            .aither-fontsize-options{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px;margin-top:14px}
            .aither-fontsize-option{position:relative;display:flex;min-width:0;min-height:76px;flex-direction:column;align-items:center;justify-content:center;gap:7px;padding:11px 8px;border:1px solid rgba(255,255,255,.1);border-radius:12px;background:rgba(255,255,255,.035);color:#b9bac4;font:inherit;cursor:pointer;transition:background .18s ease,border-color .18s ease,transform .18s ease,box-shadow .18s ease}
            .aither-fontsize-option:hover{background:rgba(125,95,235,.1);border-color:rgba(160,137,255,.5);transform:translateY(-1px)}
            .aither-fontsize-option:focus-visible{outline:2px solid #a995ff;outline-offset:3px}
            .aither-fontsize-option.is-active{background:linear-gradient(145deg,rgba(117,85,232,.22),rgba(117,85,232,.09));border-color:#8668f0;color:#fff;box-shadow:inset 0 0 0 1px rgba(166,143,255,.12),0 5px 18px rgba(74,47,165,.15)}
            .aither-fontsize-preview{display:block;font-weight:700;line-height:1;color:#f4f4f6;letter-spacing:-.06em}
            .aither-fontsize-option[data-font-size-choice="small"] .aither-fontsize-preview{font-size:17px}
            .aither-fontsize-option[data-font-size-choice="medium"] .aither-fontsize-preview{font-size:21px}
            .aither-fontsize-option[data-font-size-choice="large"] .aither-fontsize-preview{font-size:25px}
            .aither-fontsize-name{font-size:11px;font-weight:650;line-height:1.2}
            .aither-fontsize-option.is-active .aither-fontsize-name{color:#d9ceff}
            @media(max-width:380px){.aither-fontsize-options{gap:6px}.aither-fontsize-option{min-height:70px;padding:9px 5px}.aither-fontsize-name{font-size:10px}}
            .aither-settings-button{border:1px solid rgba(255,255,255,.12);border-radius:9px;padding:9px 13px;background:rgba(255,255,255,.07);color:#fff;font:inherit;font-size:12px;font-weight:600;cursor:pointer;white-space:nowrap;transition:all .2s}
            .aither-settings-button:hover{background:rgba(255,255,255,.13)}
            .aither-settings-button.primary{background:#7555e8;border-color:#7555e8}
            .aither-settings-button.primary:hover{background:#6343d6}
            .aither-settings-button.success{background:#10b981;border-color:#10b981;color:#fff}
            .aither-settings-button.danger{color:#ff7777;border-color:rgba(255,90,90,.25);background:rgba(255,70,70,.07)}
            .aither-settings-button:disabled{opacity:.5;cursor:not-allowed}
            .aither-settings-input,.aither-settings-select{width:100%;margin-top:10px;padding:11px 12px;border-radius:9px;border:1px solid rgba(255,255,255,.12);background:#191a21;color:#fff;font:inherit;font-size:13px;outline:none}
            .aither-settings-input:focus,.aither-settings-select:focus{border-color:#8063ed}
            .aither-settings-toggle{width:42px;height:23px;appearance:none;-webkit-appearance:none;flex-shrink:0;border-radius:20px;background:#41424b;position:relative;cursor:pointer;transition:background .2s}
            .aither-settings-toggle:after{content:"";position:absolute;top:3px;left:3px;width:17px;height:17px;border-radius:50%;background:white;transition:transform .2s}
            .aither-settings-toggle:checked{background:#7959e8}
            .aither-settings-toggle:checked:after{transform:translateX(19px)}
            .aither-settings-footer{padding:14px 24px;border-top:1px solid rgba(255,255,255,.08);color:#777984;font-size:11px;text-align:center}
            .aither-settings-badge{display:inline-block;padding:5px 9px;border-radius:20px;background:rgba(125,95,235,.14);color:#b5a2ff;font-size:11px;font-weight:700}
            .aither-settings-badge.new-update{background:rgba(16,185,129,.15);color:#34d399;border:1px solid rgba(16,185,129,.3)}
            .aither-settings-muted{color:#92939d;font-size:12px}
            #aitherUpdateBanner{display:none;position:fixed;z-index:9998;top:15px;left:50%;transform:translateX(-50%);width:min(460px,calc(100% - 30px));padding:13px 15px;border-radius:12px;background:#1b1b21;border:1px solid #7555e8;box-shadow:0 10px 30px rgba(0,0,0,.5);color:white;align-items:center;justify-content:space-between;gap:12px}
            #aitherUpdateBanner.visible{display:flex}
            @media(max-width:600px){#settingsModal{padding:0;align-items:flex-end}.aither-settings-window{width:100%;max-height:94vh;border-radius:20px 20px 0 0}.aither-settings-header{padding:19px}.aither-settings-body{padding:18px}.aither-settings-footer{padding:12px}.aither-settings-row{align-items:flex-start}.aither-settings-button{white-space:normal}}
        `;

        document.head.appendChild(style);
    }

    /* =====================================================
       SETTINGS MODAL
       ===================================================== */

    function ensureModal() {
        if ($("#settingsModal")) return;

        const modal = document.createElement("div");

        modal.id = "settingsModal";
        modal.setAttribute("aria-hidden", "true");
        modal.setAttribute("role", "dialog");
        modal.setAttribute("aria-modal", "true");

        modal.innerHTML = `
          <div class="aither-settings-window">

            <div class="aither-settings-header">
              <div>
                <h2 class="aither-settings-heading">Paramètres</h2>
                <div class="aither-settings-subheading">
                  Personnalise ton expérience AITHER
                </div>
              </div>
              <button type="button"
                class="aither-settings-close"
                data-settings-action="close"
                aria-label="Fermer">×</button>
            </div>

            <div class="aither-settings-body">

              <section class="aither-settings-section">
                <h3>Compte</h3>
                <div class="aither-settings-card">
                  <div class="aither-settings-row">
                    <div class="aither-settings-info">
                      <span class="aither-settings-label">Nom du profil</span>
                      <span class="aither-settings-description" id="settingsDisplayName">Utilisateur</span>
                    </div>
                    <span class="aither-settings-badge">AITHER</span>
                  </div>

                  <input id="editDisplayName"
                    class="aither-settings-input"
                    type="text"
                    maxlength="60"
                    placeholder="Ton nom d'affichage"
                    autocomplete="name">

                  <button id="saveDisplayName"
                    class="aither-settings-button primary"
                    type="button"
                    style="margin-top:10px">
                    Enregistrer le nom
                  </button>

                  <span class="aither-settings-description" id="settingsEmail"></span>
                </div>
              </section>

              <section class="aither-settings-section">
                <h3>Intelligence artificielle</h3>
                <div class="aither-settings-card">
                  <div class="aither-settings-row">
                    <div class="aither-settings-info">
                      <span class="aither-settings-label">Modèle sélectionné</span>
                      <span class="aither-settings-description">
                        Modèle actuellement utilisé dans tes conversations
                      </span>
                    </div>
                    <span class="aither-settings-badge" id="settingsAssistant">
                      NEXORA ONE
                    </span>
                  </div>
                </div>
              </section>

              <section class="aither-settings-section">
                <h3>Préférences</h3>

                <div class="aither-settings-card">
                  <button type="button" id="settingLanguageButton" class="aither-lang-trigger" aria-haspopup="dialog">
                    <span class="aither-settings-info">
                      <span class="aither-settings-label">Langue</span>
                      <span class="aither-settings-description">Langue de l'interface</span>
                    </span>
                    <span class="aither-lang-current" translate="no">
                      <span id="settingLanguageName">Français</span>
                      <svg viewBox="0 0 20 20" width="16" height="16" fill="none" aria-hidden="true"><path d="M7.5 4.5 13 10l-5.5 5.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
                    </span>
                  </button>
                </div>

                <div class="aither-settings-card">
                  <div class="aither-settings-label">Taille du texte</div>
                  <div class="aither-fontsize-options" role="group" aria-label="Taille du texte">
                    <button type="button" class="aither-fontsize-option" data-font-size-choice="small" aria-pressed="false">
                      <span class="aither-fontsize-preview" aria-hidden="true">Aa</span>
                      <span class="aither-fontsize-name">Petite</span>
                    </button>
                    <button type="button" class="aither-fontsize-option" data-font-size-choice="medium" aria-pressed="true">
                      <span class="aither-fontsize-preview" aria-hidden="true">Aa</span>
                      <span class="aither-fontsize-name">Normale</span>
                    </button>
                    <button type="button" class="aither-fontsize-option" data-font-size-choice="large" aria-pressed="false">
                      <span class="aither-fontsize-preview" aria-hidden="true">Aa</span>
                      <span class="aither-fontsize-name">Grande</span>
                    </button>
                  </div>
                </div>

                <div class="aither-settings-card">
                  <div class="aither-settings-row">
                    <div class="aither-settings-info">
                      <span class="aither-settings-label">Envoyer avec Entrée</span>
                      <span class="aither-settings-description">
                        Appuyer sur Entrée pour envoyer un message
                      </span>
                    </div>
                    <input id="settingEnterToSend"
                      class="aither-settings-toggle" type="checkbox">
                  </div>
                </div>

                <div class="aither-settings-card">
                  <div class="aither-settings-row">
                    <div class="aither-settings-info">
                      <span class="aither-settings-label">Suggestions de conversation</span>
                      <span class="aither-settings-description">
                        Afficher des suggestions sur l'écran d'accueil
                      </span>
                    </div>
                    <input id="settingSuggestions"
                      class="aither-settings-toggle" type="checkbox">
                  </div>
                </div>

                <div class="aither-settings-card">
                  <div class="aither-settings-row">
                    <div class="aither-settings-info">
                      <span class="aither-settings-label">Réduire les animations</span>
                      <span class="aither-settings-description">
                        Limiter les animations de l'interface
                      </span>
                    </div>
                    <input id="settingReduceMotion"
                      class="aither-settings-toggle" type="checkbox">
                  </div>
                </div>
              </section>

              <section class="aither-settings-section">
                <h3>Abonnement et crédits</h3>
                <div class="aither-settings-card">
                  <div class="aither-settings-row">
                    <div class="aither-settings-info">
                      <span class="aither-settings-label">Ton abonnement</span>
                      <span class="aither-settings-description">
                        Consulte ton offre et tes crédits
                      </span>
                    </div>
                    <button class="aither-settings-button"
                      type="button"
                      data-settings-action="refresh-subscription">
                      Actualiser
                    </button>
                  </div>

                  <p id="settingsSubscriptionStatus" class="aither-settings-muted">
                    Chargement des informations du compte...
                  </p>

                  <button class="aither-settings-button primary"
                    type="button"
                    data-settings-action="subscription">
                    Gérer mon abonnement
                  </button>
                </div>
              </section>

              <section class="aither-settings-section">
                <h3>Données et historique</h3>

                <div class="aither-settings-card">
                  <div class="aither-settings-row">
                    <div class="aither-settings-info">
                      <span class="aither-settings-label">Exporter mes conversations</span>
                      <span class="aither-settings-description">
                        Télécharger une copie JSON de l'historique local
                      </span>
                    </div>
                    <button class="aither-settings-button"
                      type="button"
                      data-settings-action="export">Exporter</button>
                  </div>
                </div>

                <div class="aither-settings-card">
                  <div class="aither-settings-row">
                    <div class="aither-settings-info">
                      <span class="aither-settings-label">Effacer l'historique local</span>
                      <span class="aither-settings-description">
                        Supprimer les conversations enregistrées sur cet appareil
                      </span>
                    </div>
                    <button class="aither-settings-button danger"
                      type="button"
                      data-settings-action="clear-history">Effacer</button>
                  </div>
                </div>
              </section>

              <section class="aither-settings-section">
                <h3>Sécurité</h3>

                <div class="aither-settings-card">
                  <div class="aither-settings-row">
                    <div class="aither-settings-info">
                      <span class="aither-settings-label">Réinitialiser le mot de passe</span>
                      <span class="aither-settings-description">
                        Recevoir un lien de réinitialisation par e-mail
                      </span>
                    </div>
                    <button class="aither-settings-button"
                      type="button"
                      data-settings-action="reset-password">Réinitialiser</button>
                  </div>
                </div>

                <div class="aither-settings-card">
                  <div class="aither-settings-row">
                    <div class="aither-settings-info">
                      <span class="aither-settings-label">Déconnecter toutes les sessions</span>
                      <span class="aither-settings-description">
                        Fermer les sessions actives de ton compte
                      </span>
                    </div>
                    <button class="aither-settings-button"
                      type="button"
                      data-settings-action="sign-out-all">Déconnecter</button>
                  </div>
                </div>

                <div class="aither-settings-card">
                  <div class="aither-settings-row">
                    <div class="aither-settings-info">
                      <span class="aither-settings-label">
                        Supprimer définitivement mon compte
                      </span>
                      <span class="aither-settings-description">
                        Cette opération est irréversible
                      </span>
                    </div>
                    <button class="aither-settings-button danger"
                      type="button"
                      data-settings-action="delete-account">Supprimer</button>
                  </div>
                </div>
              </section>

              <section class="aither-settings-section">
                <h3>Application</h3>

                <div class="aither-settings-card">
                  <div class="aither-settings-row">
                    <div class="aither-settings-info">
                      <span class="aither-settings-label">Installer AITHER</span>
                      <span class="aither-settings-description">
                        Installer l'application sur ton appareil si disponible
                      </span>
                    </div>
                    <button id="installAppButton"
                      class="aither-settings-button"
                      type="button"
                      data-settings-action="install"
                      hidden>Installer</button>
                  </div>
                </div>

                <div class="aither-settings-card">
                  <div class="aither-settings-row">
                    <div class="aither-settings-info">
                      <span class="aither-settings-label">Version de l'application</span>
                      <span class="aither-settings-description" id="settingsVersionText"></span>
                    </div>
                    <button id="settingsUpdateBtn"
                      class="aither-settings-button"
                      type="button"
                      data-settings-action="check-updates">Vérifier</button>
                  </div>
                </div>
              </section>

              <section class="aither-settings-section">
                <h3>Assistance et informations</h3>

                <div class="aither-settings-card">
                  <div class="aither-settings-row">
                    <div class="aither-settings-info">
                      <span class="aither-settings-label">Centre d'assistance</span>
                      <span class="aither-settings-description">
                        Contacter l'équipe AITHER par e-mail ou WhatsApp
                      </span>
                    </div>
                    <button class="aither-settings-button"
                      type="button"
                      data-settings-action="support">Assistance</button>
                  </div>
                </div>

                <div class="aither-settings-card">
                  <div class="aither-settings-row">
                    <span class="aither-settings-label">Conditions d'utilisation</span>
                    <button class="aither-settings-button"
                      type="button"
                      data-settings-action="terms">Consulter</button>
                  </div>
                </div>

                <div class="aither-settings-card">
                  <div class="aither-settings-row">
                    <span class="aither-settings-label">Politique de confidentialité</span>
                    <button class="aither-settings-button"
                      type="button"
                      data-settings-action="privacy">Consulter</button>
                  </div>
                </div>
              </section>

            </div>

            <div class="aither-settings-footer">
              AITHER · <span id="settingsFooterVersion">${CONFIG.appVersion}</span>
            </div>
          </div>`;

        document.body.appendChild(modal);
    }

    /* =====================================================
       MODAL
       ===================================================== */

    function open() {
        ensureModal();
        renderSettings();

        const modal = $("#settingsModal");
        if (!modal) return;

        modal.classList.add("active");
        modal.setAttribute("aria-hidden", "false");

        refreshProfile();
        refreshSubscription();
    }

    function close() {
        const modal = $("#settingsModal");

        if (modal) {
            modal.classList.remove("active");
            modal.setAttribute("aria-hidden", "true");
        }
    }

    function renderSettings() {
        const user = getUser();

        const name = currentDisplayName ||
            user?.user_metadata?.display_name ||
            user?.user_metadata?.name || "";

        const nameEl = $("#settingsDisplayName");
        const emailEl = $("#settingsEmail");
        const editName = $("#editDisplayName");

        if (nameEl) nameEl.textContent = name || "Nom non défini";
        if (emailEl) emailEl.textContent = user?.email || "";

        if (editName && document.activeElement !== editName) {
            editName.value = name;
        }

        const assistant = $("#settingsAssistant");
        if (assistant) assistant.textContent = getAssistantName();

        const planEl = $("#settingsPlan");
        if (planEl) planEl.textContent = currentPlan;

        const fontChoices = document.querySelectorAll("[data-font-size-choice]");
        const enter = $("#settingEnterToSend");
        const suggestions = $("#settingSuggestions");
        const motion = $("#settingReduceMotion");

        fontChoices.forEach(button => {
            const selected = button.dataset.fontSizeChoice === prefs.fontSize;
            button.classList.toggle("is-active", selected);
            button.setAttribute("aria-pressed", String(selected));
        });

        if (enter) enter.checked = prefs.enterToSend;
        if (suggestions) suggestions.checked = prefs.suggestions;
        if (motion) motion.checked = prefs.reduceMotion;

        updateUpdateUI();
    }

    /* =====================================================
       ACCOUNT / PROFILE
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

        const { error } = await client.from("profiles")
            .update({ display_name: displayName })
            .eq("id", user.id);

        if (error) {
            console.error(error);
            notify("Impossible de modifier le nom.", "error");
            return false;
        }

        const authResult = await client.auth.updateUser({
            data: { display_name: displayName }
        });

        if (authResult?.error) {
            console.warn("[AITHER] Auth metadata update failed:", authResult.error);
        }

        currentDisplayName = displayName;

        notify("Nom mis à jour.", "success");
        renderSettings();

        window.dispatchEvent(new CustomEvent("aither:profile-updated", {
            detail: { displayName }
        }));

        return true;
    }

    async function refreshProfile() {
        const client = getClient();
        const user = getUser();

        if (!client || !user) return null;

        const { data, error } = await client.from("profiles")
            .select("display_name,plan")
            .eq("id", user.id)
            .maybeSingle();

        if (error) {
            console.error("[AITHER] Profile refresh failed:", error);
            return null;
        }

        if (data?.display_name) {
            currentDisplayName = data.display_name;
        }

        const plan = String(data?.plan || "FREE").toUpperCase();

        currentPlan = VALID_PLANS.includes(plan) ? plan : "FREE";

        renderSettings();

        return data;
    }

    /* =====================================================
       SUBSCRIPTION
       ===================================================== */

    async function refreshSubscription() {
        const status = $("#settingsSubscriptionStatus");

        try {
            await refreshProfile();

            let result = null;

            if (window.AITHER?.Subscription?.refresh) {
                result = await window.AITHER.Subscription.refresh();
            } else if (window.AITHER?.Subscription?.load) {
                result = await window.AITHER.Subscription.load();
            }

            if (status) {
                status.textContent = result
                    ? `Offre du compte : ${currentPlan}. Informations actualisées.`
                    : `Offre du compte : ${currentPlan}. Détails des crédits indisponibles.`;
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

            if (key && (
                key.includes("aither_conversations") ||
                key.includes("aither_history") ||
                key.includes("aither_messages")
            )) {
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
            const value = localStorage.getItem(key);

            try {
                data.conversations[key] = JSON.parse(value);
            } catch {
                data.conversations[key] = value;
            }
        }

        const blob = new Blob([JSON.stringify(data, null, 2)], {
            type: "application/json"
        });

        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;
        link.download = `aither-conversations-${Date.now()}.json`;

        document.body.appendChild(link);
        link.click();
        link.remove();

        setTimeout(() => URL.revokeObjectURL(url), 1000);

        notify("Exportation terminée.", "success");
    }

    function clearLocalHistory() {
        if (!window.confirm(
            "Supprimer l'historique local de cet appareil ? Cette action est irréversible."
        )) {
            return false;
        }

        getConversationStorageKeys().forEach(key => {
            localStorage.removeItem(key);
        });

        notify("Historique local supprimé.", "success");

        window.dispatchEvent(new CustomEvent("aither:history-cleared"));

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

        if (!window.confirm(
            "Déconnecter toutes les sessions de ce compte ?"
        )) {
            return false;
        }

        const { error } = await client.auth.signOut({
            scope: "global"
        });

        if (error) {
            console.error(error);
            notify("La déconnexion a échoué.", "error");
            return false;
        }

        // Après déconnexion, revenir à la landing page AITHER.
        window.location.replace("/");

        return true;
    }

    /* =====================================================
       STORAGE CLEANUP BEFORE ACCOUNT DELETION
       ===================================================== */

    async function removeUserAttachments(client, userId) {
        const bucket = client.storage?.from?.(CONFIG.attachmentBucket);

        if (!bucket) {
            throw new Error("Supabase Storage indisponible.");
        }

        const pendingFolders = [String(userId)];
        const filePaths = [];
        const PAGE_SIZE = 100;

        while (pendingFolders.length) {
            const folder = pendingFolders.pop();
            let offset = 0;

            while (true) {
                const { data, error } = await bucket.list(folder, {
                    limit: PAGE_SIZE,
                    offset,
                    sortBy: {
                        column: "name",
                        order: "asc"
                    }
                });

                if (error) throw error;

                const entries = Array.isArray(data) ? data : [];

                for (const entry of entries) {
                    if (
                        !entry?.name ||
                        entry.name === "." ||
                        entry.name === ".."
                    ) {
                        continue;
                    }

                    const path = `${folder}/${entry.name}`;

                    if (entry.id === null || entry.metadata === null) {
                        pendingFolders.push(path);
                    } else {
                        filePaths.push(path);
                    }
                }

                if (entries.length < PAGE_SIZE) break;

                offset += entries.length;
            }
        }

        for (let i = 0; i < filePaths.length; i += 100) {
            const batch = filePaths.slice(i, i + 100);

            const { error } = await bucket.remove(batch);

            if (error) throw error;
        }

        return filePaths.length;
    }

    /* =====================================================
       ACCOUNT DELETION
       ===================================================== */

    async function deleteAccount() {
        const client = getClient();
        const user = getUser();

        if (!client || !user?.id) {
            notify("Session utilisateur introuvable.", "error");
            return false;
        }

        if (deletingAccount) return false;

        if (!window.confirm(
            "Supprimer définitivement ton compte AITHER et les données associées ? Cette action est irréversible."
        )) {
            return false;
        }

        if (window.prompt(
            "Pour confirmer, écris SUPPRIMER."
        ) !== "SUPPRIMER") {
            notify("Suppression annulée.");
            return false;
        }

        deletingAccount = true;

        const button = $('[data-settings-action="delete-account"]');

        if (button) {
            button.disabled = true;
            button.textContent = "Suppression...";
        }

        try {
            await removeUserAttachments(client, user.id);

            const { error } = await client.rpc(
                CONFIG.deleteAccountRpc
            );

            if (error) throw error;

            const keysToRemove = [];

            for (let i = 0; i < localStorage.length; i++) {
                const key = localStorage.key(i);

                if (key && (
                    key.includes(user.id) ||
                    key.startsWith("aither_")
                )) {
                    keysToRemove.push(key);
                }
            }

            keysToRemove.forEach(key => {
                localStorage.removeItem(key);
            });

            try {
                await client.auth.signOut();
            } catch (signOutError) {
                console.warn(
                    "[AITHER] Sign-out after deletion:",
                    signOutError
                );
            }

            notify("Compte supprimé.", "success");

            window.location.replace("/");

            return true;

        } catch (error) {
            console.error("[AITHER] Account deletion failed:", error);

            notify(
                error?.message
                    ? `Suppression interrompue : ${error.message}`
                    : "Suppression interrompue. Aucune confirmation de suppression n'a été reçue.",
                "error"
            );

            return false;

        } finally {
            deletingAccount = false;

            if (button) {
                button.disabled = false;
                button.textContent = "Supprimer";
            }
        }
    }

    /* =====================================================
       PWA INSTALLATION
       ===================================================== */

    function captureInstallPrompt(event) {
        event.preventDefault();

        deferredInstallPrompt = event;

        const button = $("#installAppButton");

        if (button) button.hidden = false;
    }

    async function installApp() {
        if (!deferredInstallPrompt) {
            notify("Installation non disponible sur cet appareil.");
            return false;
        }

        deferredInstallPrompt.prompt();

        const choice = await deferredInstallPrompt.userChoice;

        deferredInstallPrompt = null;

        const button = $("#installAppButton");

        if (button) button.hidden = true;

        if (choice?.outcome === "accepted") {
            notify("Installation lancée.", "success");
            return true;
        }

        return false;
    }

    /* =====================================================
       UPDATE MANAGEMENT
       ===================================================== */

    function compareVersions(a, b) {
        const first = String(a || "0").split(".").map(n => Number(n) || 0);
        const second = String(b || "0").split(".").map(n => Number(n) || 0);

        for (let i = 0; i < Math.max(first.length, second.length); i++) {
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
                    cache: "no-store",
                    headers: {
                        "Cache-Control": "no-cache"
                    }
                }
            );

            if (!response.ok) return null;

            const data = await response.json();

            if (
                !data?.version ||
                !/^\d+(\.\d+){1,3}$/.test(String(data.version))
            ) {
                return null;
            }

            remoteVersion = String(data.version);

            return data;

        } catch (error) {
            console.warn("[AITHER] Version check failed:", error);
            return null;
        }
    }

    function ensureUpdateBanner() {
        if ($("#aitherUpdateBanner")) return;

        const banner = document.createElement("div");

        banner.id = "aitherUpdateBanner";

        banner.innerHTML = `
          <div>
            <strong>Mise à jour disponible</strong>
            <div class="aither-settings-muted"
              style="font-size:11px;margin-top:2px">
              Version <span id="aitherUpdateVersion">Nouvelle</span> prête.
            </div>
          </div>

          <button type="button"
            class="aither-settings-button success"
            data-settings-action="apply-update">
            Mettre à jour
          </button>`;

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
        $("#aitherUpdateBanner")?.classList.remove("visible");
    }

    function updateUpdateUI() {
        const button = $("#settingsUpdateBtn");
        const text = $("#settingsVersionText");

        if (!button || !text) return;

        if (updateAvailable) {
            text.textContent =
                `Mise à jour disponible (v${remoteVersion || "nouvelle"})`;

            text.style.color = "#34d399";

            button.textContent = "Mettre à jour";
            button.className = "aither-settings-button success";
            button.dataset.settingsAction = "apply-update";

        } else {
            text.textContent = `À jour · v${runningVersion}`;
            text.style.color = "";

            button.textContent = "Vérifier";
            button.className = "aither-settings-button";
            button.dataset.settingsAction = "check-updates";
        }

        button.disabled = false;

        const footer = $("#settingsFooterVersion");

        if (footer) {
            footer.textContent = runningVersion;
        }
    }

    async function checkForUpdates(manual = false) {
        const button = $("#settingsUpdateBtn");

        if (manual && button && !updateAvailable) {
            button.disabled = true;
            button.textContent = "Vérification...";
        }

        const data = await fetchRemoteVersion();

        let workerWaiting = null;

        if ("serviceWorker" in navigator) {
            try {
                const registration =
                    await navigator.serviceWorker.getRegistration();

                if (registration?.waiting) {
                    workerWaiting = registration.waiting;
                }

            } catch (error) {
                console.warn(
                    "[AITHER] Service worker check failed:",
                    error
                );
            }
        }

        if (
            (data && compareVersions(data.version, runningVersion) > 0) ||
            workerWaiting
        ) {
            updateAvailable = true;
            waitingServiceWorker = workerWaiting || waitingServiceWorker;
            remoteVersion = data?.version || remoteVersion || "disponible";

            showUpdateBanner(remoteVersion);
            updateUpdateUI();

            if (manual) {
                notify(`Une mise à jour (${remoteVersion}) est disponible.`);
            }

            return true;
        }

        updateAvailable = false;
        waitingServiceWorker = null;

        hideUpdateBanner();
        updateUpdateUI();

        if (manual) {
            notify(
                data
                    ? "Votre application est à jour."
                    : "Vérification impossible. Réessaie plus tard.",
                data ? "success" : "error"
            );
        }

        return false;
    }

    async function applyUpdate() {
        const banner = $("#aitherUpdateBanner");

        if (banner) {
            banner.innerHTML = `
              <div style="color:white;font-weight:bold;text-align:center;width:100%">
                Mise à jour en cours...
              </div>`;
        }

        let reloaded = false;

        const reloadOnce = () => {
            if (reloaded) return;

            reloaded = true;
            window.location.reload();
        };

        const fallback = setTimeout(reloadOnce, 5000);

        try {
            if (!("serviceWorker" in navigator)) {
                clearTimeout(fallback);
                notify("Recharge la page pour vérifier la nouvelle version.");
                reloadOnce();
                return;
            }

            navigator.serviceWorker.addEventListener(
                "controllerchange",
                () => {
                    clearTimeout(fallback);
                    reloadOnce();
                },
                { once: true }
            );

            const registration =
                await navigator.serviceWorker.getRegistration();

            const worker =
                waitingServiceWorker || registration?.waiting;

            if (worker) {
                worker.postMessage({
                    type: "SKIP_WAITING"
                });

            } else if (registration) {
                await registration.update();

                const installing = registration.installing;

                if (installing) {
                    installing.postMessage({
                        type: "SKIP_WAITING"
                    });

                } else {
                    clearTimeout(fallback);
                    notify("Aucune mise à jour prête. Recharge la page.");
                    reloadOnce();
                }

            } else {
                clearTimeout(fallback);
                notify("Service worker introuvable. Recharge la page.");
                reloadOnce();
            }

        } catch (error) {
            clearTimeout(fallback);

            console.error("[AITHER] Update failed:", error);

            notify("Impossible d'appliquer la mise à jour.", "error");

            reloadOnce();
        }
    }

    function initUpdates() {
        if ("serviceWorker" in navigator) {
            navigator.serviceWorker.getRegistration()
                .then(registration => {
                    if (!registration) return;

                    if (registration.waiting) {
                        waitingServiceWorker = registration.waiting;
                        updateAvailable = true;

                        showUpdateBanner(remoteVersion || "disponible");
                        updateUpdateUI();
                    }

                    registration.addEventListener("updatefound", () => {
                        const worker = registration.installing;

                        if (!worker) return;

                        worker.addEventListener("statechange", () => {
                            if (
                                worker.state === "installed" &&
                                navigator.serviceWorker.controller
                            ) {
                                waitingServiceWorker = worker;
                                updateAvailable = true;

                                showUpdateBanner(remoteVersion || "disponible");
                                updateUpdateUI();
                            }
                        });
                    });
                })
                .catch(error => {
                    console.warn(
                        "[AITHER] SW registration error:",
                        error
                    );
                });
        }

        checkForUpdates();

        if (updateTimer) {
            clearInterval(updateTimer);
        }

        updateTimer = setInterval(
            () => checkForUpdates(),
            CONFIG.checkEveryMs
        );
    }

    /* =====================================================
       SUPPORT / LEGAL PAGES
       ===================================================== */

    function openLocalPage(url, pageName) {
        try {
            const destination = new URL(url, document.baseURI);

            if (destination.origin !== window.location.origin) {
                notify("Adresse de page non autorisée.", "error");
                return false;
            }

            window.location.href = destination.href;

            return true;

        } catch (error) {
            console.error(`[AITHER Settings] ${pageName}:`, error);

            notify(`Impossible d'ouvrir ${pageName}.`, "error");

            return false;
        }
    }

    function openSupport() {
        return openLocalPage(
            CONFIG.supportUrl,
            "le centre d'assistance"
        );
    }

    function openTerms() {
        return openLocalPage(
            CONFIG.termsUrl,
            "les conditions d'utilisation"
        );
    }

    function openPrivacy() {
        return openLocalPage(
            CONFIG.privacyUrl,
            "la politique de confidentialité"
        );
    }

    /* =====================================================
       EVENT BINDINGS
       ===================================================== */

    function bindEvents() {
        document.addEventListener("click", event => {
            const fontSizeChoice = event.target.closest?.("[data-font-size-choice]");
            if (fontSizeChoice) {
                event.preventDefault();
                setPreference("fontSize", fontSizeChoice.dataset.fontSizeChoice);
                return;
            }

            const target = event.target.closest?.(
                "[data-settings-action]"
            );

            if (target) {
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
                        checkForUpdates(true);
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
                            notify("Gestion de l'abonnement indisponible.");
                        }
                        break;
                }
            }

            if (event.target.matches?.("#settingsModal.active")) {
                close();
            }

            if (event.target.matches?.("#saveDisplayName")) {
                const input = $("#editDisplayName");

                if (input) {
                    saveName(input.value);
                }
            }

            if (event.target.closest?.("#settingsButton")) {
                event.preventDefault();
                open();
            }
        });

        document.addEventListener("change", event => {
            const target = event.target;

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

        document.addEventListener("keydown", event => {
            if (event.key === "Escape") {
                close();
            }
        });

        window.addEventListener(
            "beforeinstallprompt",
            captureInstallPrompt
        );

        window.addEventListener("aither:model-change", () => {
            const element = $("#settingsAssistant");

            if (element) {
                element.textContent = getAssistantName();
            }
        });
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
            `[${CONFIG.company}] Settings ${"2.5.0"} initialized.`
        );
    }

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            init,
            { once: true }
        );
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
        getVersion: () => "2.5.0"
    };

})();


/* =====================================================
   AITHER — LANGUES (i18n)
   Le français reste la langue source : les textes du code
   ne changent pas. Chaque langue est un tableau de
   traductions aligné sur SOURCE ; les textes affichés sont
   traduits à la volée (y compris ceux ajoutés plus tard).
   ===================================================== */

window.AITHER.I18n = (() => {
    const STORAGE_KEY = "aither_language";
    const SOURCE_LANG = "fr";
    const CLOSE_DELAY_MS = 170;

    const LANGUAGES = [{"code":"fr","native":"Français","english":"French","html":"fr"},{"code":"en","native":"English","english":"English","html":"en"},{"code":"es","native":"Español","english":"Spanish","html":"es"},{"code":"pt","native":"Português","english":"Portuguese","html":"pt"},{"code":"ht","native":"Kreyòl ayisyen","english":"Haitian Creole","html":"ht"},{"code":"de","native":"Deutsch","english":"German","html":"de"},{"code":"it","native":"Italiano","english":"Italian","html":"it"},{"code":"zh","native":"简体中文","english":"Chinese (Simplified)","html":"zh-Hans"}];
    const SOURCE = ["AITHER — Intelligence artificielle", "AITHER accueil", "Fermer le menu", "Nouvelle conversation", "Rechercher", "Récents", "Vos conversations apparaîtront ici.", "Découvrir les offres", "Utilisateur", "Ouvrir le menu", "Sélectionner un modèle", "Bonjour", "Que souhaitez-vous explorer aujourd'hui ?", "Je suis NEXORA ONE. Je suis prêt à vous aider à réfléchir, apprendre, créer et avancer.", "Apprendre", "Comprendre de nouvelles idées", "Créer", "Donner vie à vos idées", "Explorer", "Analyser de nouvelles possibilités", "Écrire", "Rédiger et perfectionner", "réfléchit", "Écrivez votre message...", "Votre message", "Ajouter un fichier", "Recherche web", "Dictée vocale", "Envoyer le message", "Les réponses de l'IA peuvent contenir des erreurs. Vérifiez les informations importantes.", "Compte AITHER", "Mon compte", "Abonnement et crédits", "Paramètres", "Aide et assistance", "Se déconnecter", "Rechercher une conversation", "Fermer", "Rechercher dans vos conversations...", "Impossible d'enregistrer les préférences sur cet appareil.", "Personnalise ton expérience AITHER", "Compte", "Nom du profil", "Ton nom d'affichage", "Enregistrer le nom", "Intelligence artificielle", "Modèle sélectionné", "Modèle actuellement utilisé dans tes conversations", "Préférences", "Taille du texte", "Petite", "Normale", "Grande", "Envoyer avec Entrée", "Appuyer sur Entrée pour envoyer un message", "Suggestions de conversation", "Afficher des suggestions sur l'écran d'accueil", "Réduire les animations", "Limiter les animations de l'interface", "Ton abonnement", "Consulte ton offre et tes crédits", "Actualiser", "Chargement des informations du compte...", "Gérer mon abonnement", "Données et historique", "Exporter mes conversations", "Télécharger une copie JSON de l'historique local", "Exporter", "Effacer l'historique local", "Supprimer les conversations enregistrées sur cet appareil", "Effacer", "Sécurité", "Réinitialiser le mot de passe", "Recevoir un lien de réinitialisation par e-mail", "Réinitialiser", "Déconnecter toutes les sessions", "Fermer les sessions actives de ton compte", "Déconnecter", "Supprimer définitivement mon compte", "Cette opération est irréversible", "Supprimer", "Application", "Installer AITHER", "Installer l'application sur ton appareil si disponible", "Installer", "Version de l'application", "Vérifier", "Assistance et informations", "Centre d'assistance", "Contacter l'équipe AITHER par e-mail ou WhatsApp", "Assistance", "Conditions d'utilisation", "Consulter", "Politique de confidentialité", "Nom non défini", "Connecte-toi pour modifier ton profil.", "Nom invalide.", "Impossible de modifier le nom.", "Nom mis à jour.", "Impossible de charger les informations d'abonnement.", "Exportation terminée.", "Supprimer l'historique local de cet appareil ? Cette action est irréversible.", "Historique local supprimé.", "Impossible d'envoyer le lien.", "Lien de réinitialisation envoyé.", "Déconnecter toutes les sessions de ce compte ?", "La déconnexion a échoué.", "Supprimer définitivement ton compte AITHER et les données associées ? Cette action est irréversible.", "Pour confirmer, écris SUPPRIMER.", "Suppression annulée.", "Compte supprimé.", "Suppression interrompue. Aucune confirmation de suppression n'a été reçue.", "Installation non disponible sur cet appareil.", "Installation lancée.", "Mise à jour disponible", "Version", "Nouvelle", "prête.", "Mettre à jour", "À jour · v{0}", "Vérification...", "Votre application est à jour.", "Vérification impossible. Réessaie plus tard.", "Mise à jour en cours...", "Recharge la page pour vérifier la nouvelle version.", "Impossible d'appliquer la mise à jour.", "Gestion de l'abonnement indisponible.", "✅ Paiement réussi ! Synchronisation de votre compte...", "Plan mis à jour !", "❌ Paiement annulé. Aucun montant n'a été débité.", "Activer ou désactiver la recherche Web", "La recherche Web est disponible avec NEXORA OMNI V1", "Ajouter des fichiers", "Les pièces jointes sont disponibles avec NEXORA OMNI V1 et NEXORA ONE+", "Impossible de sauvegarder l'historique.", "Historique cloud indisponible : la copie locale reste accessible.", "Suppression cloud impossible. Réessayez.", "Conversation supprimée.", "Supprimer cette conversation ?", "Préparation de votre espace...", "Impossible de charger l'accueil.", "Comment puis-je vous aider aujourd'hui ?", "Fichiers joints", "Afficher le code complet", "Copier le code", "Agrandir le code", "Plus d'options", "Télécharger le fichier", "Code copié.", "Impossible de copier le code.", "Téléchargement du code lancé.", "Code complet", "Copier", "Télécharger", "Fichier joint", "Image générée par NEXORA OMNI V1", "Impossible d'afficher l'image générée.", "Autorisez l'ouverture de la fenêtre pour agrandir l'image.", "Image générée par AITHER", "Impossible de lire la vidéo générée.", "Ouvrir la source", "Vous", "Régénérer la réponse", "Régénérer", "Copier la réponse", "Réponse copiée.", "Conversation introuvable.", "Aucune conversation active.", "Arrêter la génération", "Arrêt de la génération demandé.", "Les fichiers joints ont été retirés : ce modèle ne prend pas en charge les pièces jointes.", "Les fichiers sélectionnés nécessitent NEXORA OMNI V1 ou NEXORA ONE+.", "Fichier invalide.", "Le fichier est vide.", "Chaque fichier doit faire 10 Mo maximum.", "Les pièces jointes sont réservées à NEXORA OMNI V1 et NEXORA ONE+.", "Maximum 5 fichiers par message.", "Votre session a expiré. Veuillez vous reconnecter.", "Session invalide. Veuillez vous reconnecter.", "Limite de requêtes atteinte. Réessayez plus tard.", "La génération a échoué.", "La description de l'image est vide.", "La description de l'image dépasse la limite autorisée.", "Limite de génération atteinte. Réessayez plus tard.", "La génération de l'image a échoué.", "Image générée par NEXORA OMNI V1.", "Impossible de lancer la génération vidéo.", "La génération de la vidéo a échoué sur le serveur.", "La génération de la vidéo a pris trop de temps. Réessayez plus tard.", "Les pièces jointes sont disponibles uniquement avec NEXORA OMNI V1 et NEXORA ONE+.", "Maximum 5 fichiers.", "La taille totale des fichiers ne doit pas dépasser 20 Mo.", "Une pièce jointe n'est pas valide.", "La génération d'images nécessite NEXORA OMNI V1. Sélectionnez ce modèle pour continuer.", "La génération de vidéos nécessite OMNI V1.lite. Sélectionnez ce modèle pour continuer.", "Téléversement des fichiers...", "OMNI V1.lite prépare votre vidéo (cela peut prendre 1 à 2 minutes)...", "NEXORA OMNI prépare votre image...", "Génération arrêtée.", "Connectez-vous pour régénérer cette réponse.", "Seule la dernière réponse peut être régénérée.", "Cette réponse ne peut pas être régénérée.", "La régénération des messages avec pièces jointes n'est pas encore disponible.", "Les pièces jointes nécessitent NEXORA OMNI V1 ou NEXORA ONE+.", "La recherche Web est réservée à NEXORA OMNI V1.", "Recherche Web activée.", "Recherche Web désactivée.", "🎤 Enregistrement... Parle maintenant, re-clique pour envoyer.", "Impossible d'accéder au microphone.", "Parle plus longtemps, au moins 1 seconde.", "Vocal trop court ou vide. Recommence en parlant plus fort et plus longtemps.", "Impossible d'envoyer le vocal.", "Le centre d'assistance sera bientôt disponible.", "Service de déconnexion indisponible.", "Déconnexion effectuée.", "Impossible de vous déconnecter.", "Les paramètres ne sont pas disponibles.", "La gestion du compte n'est pas disponible.", "Les abonnements ne sont pas disponibles.", "Aucun résultat trouvé.", "Impossible de charger votre espace AITHER.", "Le service d'authentification est indisponible.", "Impossible de vérifier votre session.", "Langue", "Langue de l'interface", "Rechercher une langue", "Forfait {0}", "Format non pris en charge : {0}.", "Échec du téléversement de {0} : {1}", "Connectez-vous pour utiliser {0}.", "Impossible de contacter {0}.", "Nouvelle réponse dans « {0} ».", "La réponse de « {0} » n'a pas pu être générée.", "Impossible d'ouvrir le centre d'assistance.", "Impossible d'ouvrir les conditions d'utilisation.", "Impossible d'ouvrir la politique de confidentialité.", "Offre du compte : {0}. Informations actualisées.", "Offre du compte : {0}. Détails des crédits indisponibles.", "Adresse e-mail indisponible.", "Session utilisateur introuvable.", "Mise à jour disponible (v{0})", "Une mise à jour ({0}) est disponible.", "Session indisponible.", "Source Web", "Copie indisponible.", "Service d'authentification indisponible.", "Erreur serveur ({0}).", "OMNI V1.lite (Vidéo: {0}s)...", "Erreur de suivi vidéo ({0}).", "Tu as atteint ton quota de messages. Réessaie dans {0}.", "Un message dépasse la taille autorisée.", "Le message est vide.", "Ce modèle AITHER n'est pas disponible.", "{0} nécessite un abonnement {1} ou ULTRA.", "{0} nécessite un abonnement {1} ou supérieur.", "Limite atteinte. Réessaie plus tard.", "La génération d'images nécessite un abonnement PRO ou supérieur.", "Décris l'image à générer ou à modifier.", "La génération d'image nécessite NEXORA OMNI V1.", "Pour modifier une image, joins uniquement des fichiers image.", "Les pièces jointes nécessitent NEXORA ONE+ ou NEXORA OMNI V1.", "La recherche Web nécessite NEXORA OMNI V1.", "Les pièces jointes nécessitent un abonnement PRO ou supérieur.", "La recherche Web nécessite un abonnement PRO ou supérieur.", "La génération a été arrêtée avant la première réponse.", "La génération a échoué. Réessaie.", "Accès refusé à cette conversation.", "La taille totale des pièces jointes dépasse la limite autorisée.", "Une pièce jointe est invalide ou non prise en charge.", "Une erreur interne est survenue. Réessaie plus tard.", "Le modèle met trop de temps à répondre. Réessaie.", "Tous les services sont momentanément indisponibles. Réessaie dans quelques instants.", "La génération d'image prend trop de temps. Réessaie.", "Le service de génération d'image a rencontré une erreur. Réessaie dans quelques instants.", "Cette demande ne peut pas être utilisée pour générer une image. Essaie une autre description.", "La génération d'image a échoué après plusieurs tentatives. Réessaie avec une autre demande.", "Trop de requêtes. Réessaie plus tard.", "La requête envoyée est invalide.", "Les fichiers joints dépassent la taille autorisée.", "Bon retour.", "Connectez-vous pour retrouver votre espace intelligent.", "Nom d'utilisateur", "Exemple : Alex", "Adresse email", "vous@exemple.com", "Mot de passe", "Votre mot de passe", "Confirmer votre mot de passe", "Répétez votre mot de passe", "Mot de passe oublié ?", "Se connecter", "Vous n'avez pas encore de compte ?", "Créer un compte", "Retour à la connexion", "Créer votre compte.", "Rejoignez AITHER et découvrez NEXORA ONE.", "Choisissez un mot de passe", "Créer mon compte", "Vous avez déjà un compte ?", "Indiquez votre adresse email pour recevoir un lien de réinitialisation.", "Envoyer le lien", "Nouveau mot de passe.", "Choisissez un nouveau mot de passe pour votre compte.", "Nouveau mot de passe", "Votre nouveau mot de passe", "Enregistrer le mot de passe", "Veuillez saisir votre adresse email.", "Le mot de passe doit contenir au moins 8 caractères.", "Le nom d'utilisateur doit contenir entre 2 et 32 caractères.", "Les deux mots de passe ne correspondent pas.", "Compte créé ! Vérifiez votre boîte email pour confirmer votre adresse avant de vous connecter.", "Si cette adresse correspond à un compte, un email de réinitialisation sera envoyé. Vérifiez également vos courriers indésirables.", "Votre mot de passe a été modifié. Vous pouvez maintenant vous connecter.", "Impossible de vous déconnecter. Réessayez.", "Adresse email ou mot de passe incorrect.", "Cette adresse email possède déjà un compte.", "Le mot de passe ne respecte pas les exigences de sécurité.", "Veuillez confirmer votre adresse email avant de vous connecter.", "Trop d'emails ont été envoyés. Réessayez plus tard.", "L'email n'a pas pu être envoyé. Vérifiez la configuration email Supabase.", "Les inscriptions sont désactivées pour le moment.", "Trop de tentatives. Veuillez patienter.", "Impossible de joindre Supabase. Vérifiez votre connexion.", "Une erreur est survenue. Vérifiez vos informations et réessayez.", "Vous pouvez maintenant choisir un nouveau mot de passe.", "AITHER ne peut pas initialiser le service d'authentification. Vérifiez votre connexion et réessayez.", "Réessayer", "Découvrez l'expérience AITHER.", "Accès à NEXORA ONE", "Historique des conversations", "Pour une utilisation plus avancée.", "Tout FREE", "Accès aux modèles avancés", "Recherche Web", "Pièces jointes", "Limites élargies", "L'expérience AITHER supérieure.", "Tout PRO", "Accès aux fonctionnalités avancées", "Génération d'images", "Support prioritaire", "Connectez-vous pour consulter votre abonnement.", "Impossible de récupérer votre abonnement.", "Erreur lors du chargement de l'abonnement.", "Session expirée. Reconnectez-vous.", "Impossible de modifier le forfait.", "Votre forfait FREE est maintenant actif.", "Impossible de démarrer le paiement PayPal.", "Une erreur est survenue.", "Choisissez votre expérience.", "Découvrez les offres conçues pour accompagner votre utilisation d'AITHER.", "Les paiements sont traités par PayPal. Un paiement doit être confirmé par le serveur avant l'activation d'un forfait.", "Votre plan actuel", "Choisir", "Passer à FREE", "POPULAIRE", "/ mois", "Conversation, rédaction et code", "Lit photos, PDF et voix · édite du code", "Multimodal · recherche web · images", "Rapide et léger · génère des vidéos", "Modèles AITHER", "Chargement des modèles...", "Impossible de charger les modèles.", "Aucun modèle AITHER disponible.", "Vérifiez votre connexion et réessayez.", "Les pièces jointes sont disponibles avec NEXORA ONE+ et NEXORA OMNI V1", "Les fichiers sélectionnés nécessitent NEXORA ONE+ ou NEXORA OMNI V1.", "Cette vidéo n'est plus disponible.", "Ouvrir ou télécharger la vidéo", "Télécharger la vidéo", "La génération de la vidéo a échoué.", "La vidéo prend trop de temps. Réessaie.", "La création de la vidéo a échoué. Réessaie.", "Les pièces jointes sont disponibles avec NEXORA ONE+ et NEXORA OMNI V1.", "{0} prépare votre vidéo. Cela peut prendre 1 à 2 minutes.", "Veuillez patienter...", "Utilisation gratuite", "Limites maximales", "Redirection vers PayPal...", "AITHER — Assistant IA", "Je suis AITHER, votre assistant IA. NEXORA ONE est le modèle qui vous accompagne pour réfléchir, apprendre, créer et avancer.", "Reprenons notre dernière conversation.", "Bon après-midi", "Bonsoir", "Bonne nuit", "{0}. On reprend « {1} » ou on part sur autre chose ?", "{0}. Que voulez-vous explorer maintenant ?", "Reprendre : {0}", "Image téléchargée.", "Impossible de télécharger l'image.", "Partage indisponible sur cet appareil. Utilise Télécharger.", "Impossible de partager l'image.", "Partager", "Arrêter et envoyer le message vocal", "Envoyer un message vocal", "Message vocal trop long. Essaie un message plus court.", "Enregistrement vide. Réessaie.", "Les messages vocaux nécessitent NEXORA ONE+ ou NEXORA OMNI V1.", "Connectez-vous pour envoyer un message vocal.", "Attends la réponse en cours avant d'envoyer un vocal.", "L'enregistrement vocal n'est pas disponible sur cet appareil.", "Accès au microphone refusé.", "Impossible de démarrer l'enregistrement.", "Enregistrement… appuie à nouveau sur le micro pour envoyer.", "{0} est vide.", "{0} dépasse la limite de 10 Mo.", "Suppression interrompue : {0}", "Pas de génération vidéo", "Pour découvrir la vidéo IA avec son.", "3 crédits vidéo / mois", "5 crédits vidéo / mois", "12 crédits vidéo / mois", "30 crédits vidéo / mois", "Vidéos de 8 secondes avec son", "Qualité 720p", "Choisir PRO", "Choisir ULTRA", "Choisir PREMIUM", "Choisir STUDIO", "Pour créer régulièrement.", "Le meilleur rapport prix / vidéos.", "Tout ULTRA", "Tout PREMIUM", "Pour les créateurs intensifs.", "1 crédit = 1 vidéo générée. Les crédits se renouvellent chaque mois et ne sont pas reportés au mois suivant. Les paiements sont traités par PayPal. Un paiement doit être confirmé par le serveur avant l'activation d'un forfait."];
    const PACKS = {"en": ["AITHER — Artificial intelligence", "AITHER home", "Close menu", "New chat", "Search", "Recent", "Your chats will appear here.", "See plans", "User", "Open menu", "Select a model", "Hello", "What would you like to explore today?", "I'm NEXORA ONE. I'm ready to help you think, learn, create and move forward.", "Learn", "Understand new ideas", "Create", "Bring your ideas to life", "Explore", "Analyze new possibilities", "Write", "Draft and refine", "is thinking", "Type your message...", "Your message", "Add a file", "Web search", "Voice dictation", "Send message", "AI responses may contain errors. Please verify important information.", "AITHER account", "My account", "Subscription and credits", "Settings", "Help and support", "Sign out", "Search chats", "Close", "Search your chats...", "Couldn't save preferences on this device.", "Personalize your AITHER experience", "Account", "Profile name", "Your display name", "Save name", "Artificial intelligence", "Selected model", "Model currently used in your chats", "Preferences", "Text size", "Small", "Normal", "Large", "Send with Enter", "Press Enter to send a message", "Chat suggestions", "Show suggestions on the home screen", "Reduce animations", "Limit interface animations", "Your subscription", "View your plan and credits", "Refresh", "Loading account information...", "Manage my subscription", "Data and history", "Export my chats", "Download a JSON copy of your local history", "Export", "Clear local history", "Delete chats saved on this device", "Clear", "Security", "Reset password", "Receive a reset link by email", "Reset", "Sign out of all sessions", "Close active sessions on your account", "Sign out", "Permanently delete my account", "This action cannot be undone", "Delete", "App", "Install AITHER", "Install the app on your device if available", "Install", "App version", "Check", "Support and information", "Help center", "Contact the AITHER team by email or WhatsApp", "Support", "Terms of use", "View", "Privacy policy", "Name not set", "Sign in to edit your profile.", "Invalid name.", "Couldn't update the name.", "Name updated.", "Couldn't load subscription information.", "Export complete.", "Delete local history from this device? This action cannot be undone.", "Local history deleted.", "Couldn't send the link.", "Reset link sent.", "Sign out of all sessions on this account?", "Sign-out failed.", "Permanently delete your AITHER account and associated data? This action cannot be undone.", "To confirm, type SUPPRIMER (the French word for “delete”).", "Deletion cancelled.", "Account deleted.", "Deletion interrupted. No confirmation was received.", "Installation isn't available on this device.", "Installation started.", "Update available", "Version", "new", "available.", "Update", "Up to date · v{0}", "Checking...", "Your app is up to date.", "Couldn't check for updates. Please try again later.", "Updating...", "Reload the page to check for the new version.", "Couldn't apply the update.", "Subscription management is unavailable.", "✅ Payment successful! Syncing your account...", "Plan updated!", "❌ Payment cancelled. You have not been charged.", "Turn web search on or off", "Web search is available with NEXORA OMNI V1", "Add files", "Attachments are available with NEXORA OMNI V1 and NEXORA ONE+", "Couldn't save the history.", "Cloud history unavailable: your local copy is still accessible.", "Couldn't delete from the cloud. Please try again.", "Chat deleted.", "Delete this chat?", "Preparing your workspace...", "Couldn't load the home screen.", "How can I help you today?", "Attached files", "Show full code", "Copy code", "Expand code", "More options", "Download file", "Code copied.", "Couldn't copy the code.", "Code download started.", "Full code", "Copy", "Download", "Attached file", "Image generated by NEXORA OMNI V1", "Couldn't display the generated image.", "Allow pop-ups to enlarge the image.", "Image generated by AITHER", "Couldn't play the generated video.", "Open source", "You", "Regenerate response", "Regenerate", "Copy response", "Response copied.", "Chat not found.", "No active chat.", "Stop generating", "Stop requested.", "Attached files were removed: this model doesn't support attachments.", "The selected files require NEXORA OMNI V1 or NEXORA ONE+.", "Invalid file.", "The file is empty.", "Each file must be 10 MB or smaller.", "Attachments are reserved for NEXORA OMNI V1 and NEXORA ONE+.", "Maximum 5 files per message.", "Your session has expired. Please sign in again.", "Invalid session. Please sign in again.", "Request limit reached. Please try again later.", "Generation failed.", "The image description is empty.", "The image description exceeds the allowed limit.", "Generation limit reached. Please try again later.", "Image generation failed.", "Image generated by NEXORA OMNI V1.", "Couldn't start video generation.", "Video generation failed on the server.", "Video generation took too long. Please try again later.", "Attachments are only available with NEXORA OMNI V1 and NEXORA ONE+.", "Maximum 5 files.", "The total file size must not exceed 20 MB.", "An attachment is not valid.", "Image generation requires NEXORA OMNI V1. Select this model to continue.", "Video generation requires OMNI V1.lite. Select this model to continue.", "Uploading files...", "OMNI V1.lite is preparing your video (this can take 1 to 2 minutes)...", "NEXORA OMNI is preparing your image...", "Generation stopped.", "Sign in to regenerate this response.", "Only the latest response can be regenerated.", "This response can't be regenerated.", "Regenerating messages with attachments isn't available yet.", "Attachments require NEXORA OMNI V1 or NEXORA ONE+.", "Web search is reserved for NEXORA OMNI V1.", "Web search on.", "Web search off.", "🎤 Recording... Speak now, tap again to send.", "Couldn't access the microphone.", "Speak for longer, at least 1 second.", "Voice message too short or empty. Try again, speaking louder and for longer.", "Couldn't send the voice message.", "The help center will be available soon.", "Sign-out service unavailable.", "Signed out.", "Couldn't sign you out.", "Settings aren't available.", "Account management isn't available.", "Subscriptions aren't available.", "No results found.", "Couldn't load your AITHER workspace.", "The authentication service is unavailable.", "Couldn't verify your session.", "Language", "Interface language", "Search languages", "{0} plan", "Unsupported format: {0}.", "Failed to upload {0}: {1}", "Sign in to use {0}.", "Couldn't reach {0}.", "New response in “{0}”.", "The response in “{0}” couldn't be generated.", "Couldn't open the help center.", "Couldn't open the terms of use.", "Couldn't open the privacy policy.", "Account plan: {0}. Information updated.", "Account plan: {0}. Credit details unavailable.", "Email address unavailable.", "User session not found.", "Update available (v{0})", "An update ({0}) is available.", "Session unavailable.", "Web source", "Copy unavailable.", "Authentication service unavailable.", "Server error ({0}).", "OMNI V1.lite (Video: {0}s)...", "Video tracking error ({0}).", "You've reached your message quota. Try again in {0}.", "A message exceeds the allowed size.", "The message is empty.", "This AITHER model isn't available.", "{0} requires a {1} or ULTRA subscription.", "{0} requires a {1} subscription or higher.", "Limit reached. Please try again later.", "Image generation requires a PRO subscription or higher.", "Describe the image to generate or edit.", "Image generation requires NEXORA OMNI V1.", "To edit an image, attach image files only.", "Attachments require NEXORA ONE+ or NEXORA OMNI V1.", "Web search requires NEXORA OMNI V1.", "Attachments require a PRO subscription or higher.", "Web search requires a PRO subscription or higher.", "Generation was stopped before the first response.", "Generation failed. Please try again.", "Access to this chat was denied.", "The total size of attachments exceeds the allowed limit.", "An attachment is invalid or not supported.", "An internal error occurred. Please try again later.", "The model is taking too long to respond. Please try again.", "All services are temporarily unavailable. Try again in a few moments.", "Image generation is taking too long. Please try again.", "The image generation service ran into an error. Try again in a few moments.", "This request can't be used to generate an image. Try a different description.", "Image generation failed after several attempts. Try a different request.", "Too many requests. Please try again later.", "The request sent is invalid.", "The attached files exceed the allowed size.", "Welcome back.", "Sign in to get back to your intelligent workspace.", "Username", "Example: Alex", "Email address", "you@example.com", "Password", "Your password", "Confirm your password", "Repeat your password", "Forgot password?", "Sign in", "Don't have an account yet?", "Create an account", "Back to sign in", "Create your account.", "Join AITHER and discover NEXORA ONE.", "Choose a password", "Create my account", "Already have an account?", "Enter your email address to receive a reset link.", "Send link", "New password.", "Choose a new password for your account.", "New password", "Your new password", "Save password", "Please enter your email address.", "The password must contain at least 8 characters.", "The username must be between 2 and 32 characters.", "The two passwords don't match.", "Account created! Check your inbox to confirm your email address before signing in.", "If this address matches an account, a reset email will be sent. Also check your spam folder.", "Your password has been changed. You can now sign in.", "Couldn't sign you out. Please try again.", "Incorrect email address or password.", "This email address already has an account.", "The password doesn't meet the security requirements.", "Please confirm your email address before signing in.", "Too many emails have been sent. Please try again later.", "The email couldn't be sent. Check the Supabase email configuration.", "Sign-ups are currently disabled.", "Too many attempts. Please wait.", "Couldn't reach Supabase. Check your connection.", "Something went wrong. Check your information and try again.", "You can now choose a new password.", "AITHER can't initialize the authentication service. Check your connection and try again.", "Try again", "Discover the AITHER experience.", "Access to NEXORA ONE", "Chat history", "For more advanced use.", "Everything in FREE", "Access to advanced models", "Web search", "Attachments", "Higher limits", "The ultimate AITHER experience.", "Everything in PRO", "Access to advanced features", "Image generation", "Priority support", "Sign in to view your subscription.", "Couldn't retrieve your subscription.", "Error loading the subscription.", "Session expired. Please sign in again.", "Couldn't change the plan.", "Your FREE plan is now active.", "Couldn't start the PayPal payment.", "An error occurred.", "Choose your experience.", "Discover the plans designed to support how you use AITHER.", "Payments are processed by PayPal. A payment must be confirmed by the server before a plan is activated.", "Your current plan", "Choose", "Switch to FREE", "POPULAR", "/ month", "Conversation, writing and code", "Reads photos, PDFs and voice · edits code", "Multimodal · web search · images", "Fast and lightweight · generates videos", "AITHER models", "Loading models...", "Couldn't load the models.", "No AITHER model available.", "Check your connection and try again.", "Attachments are available with NEXORA ONE+ and NEXORA OMNI V1", "The selected files require NEXORA ONE+ or NEXORA OMNI V1.", "This video is no longer available.", "Open or download the video", "Download the video", "Video generation failed.", "The video is taking too long. Please try again.", "Video creation failed. Please try again.", "Attachments are available with NEXORA ONE+ and NEXORA OMNI V1.", "{0} is preparing your video. This can take 1 to 2 minutes.", "Please wait...", "Free to use", "Maximum limits", "Redirecting to PayPal...", "AITHER — AI assistant", "I'm AITHER, your AI assistant. NEXORA ONE is the model that helps you think, learn, create and move forward.", "Let's pick up our last conversation.", "Good afternoon", "Good evening", "Good evening", "{0}. Shall we pick up “{1}” again, or start something new?", "{0}. What would you like to explore now?", "Resume: {0}", "Image downloaded.", "Couldn't download the image.", "Sharing isn't available on this device. Use Download.", "Couldn't share the image.", "Share", "Stop and send the voice message", "Send a voice message", "Voice message too long. Try a shorter one.", "Empty recording. Please try again.", "Voice messages require NEXORA ONE+ or NEXORA OMNI V1.", "Sign in to send a voice message.", "Wait for the current response before sending a voice message.", "Voice recording isn't available on this device.", "Microphone access denied.", "Couldn't start recording.", "Recording… tap the mic again to send.", "{0} is empty.", "{0} exceeds the 10 MB limit.", "Deletion interrupted: {0}", "No video generation", "To discover AI video with sound.", "3 video credits / month", "5 video credits / month", "12 video credits / month", "30 video credits / month", "8-second videos with sound", "720p quality", "Choose PRO", "Choose ULTRA", "Choose PREMIUM", "Choose STUDIO", "For creating regularly.", "The best value for videos.", "Everything in ULTRA", "Everything in PREMIUM", "For intensive creators.", "1 credit = 1 generated video. Credits renew every month and do not roll over to the next month. Payments are processed by PayPal. A payment must be confirmed by the server before a plan is activated."],"es": ["AITHER — Inteligencia artificial", "Inicio de AITHER", "Cerrar menú", "Nuevo chat", "Buscar", "Recientes", "Tus chats aparecerán aquí.", "Ver planes", "Usuario", "Abrir menú", "Seleccionar un modelo", "Hola", "¿Qué te gustaría explorar hoy?", "Soy NEXORA ONE. Estoy listo para ayudarte a pensar, aprender, crear y avanzar.", "Aprender", "Comprender nuevas ideas", "Crear", "Dar vida a tus ideas", "Explorar", "Analizar nuevas posibilidades", "Escribir", "Redactar y perfeccionar", "está pensando", "Escribe tu mensaje...", "Tu mensaje", "Añadir un archivo", "Búsqueda web", "Dictado por voz", "Enviar mensaje", "Las respuestas de la IA pueden contener errores. Verifica la información importante.", "Cuenta de AITHER", "Mi cuenta", "Suscripción y créditos", "Ajustes", "Ayuda y soporte", "Cerrar sesión", "Buscar chats", "Cerrar", "Buscar en tus chats...", "No se pudieron guardar las preferencias en este dispositivo.", "Personaliza tu experiencia con AITHER", "Cuenta", "Nombre del perfil", "Tu nombre visible", "Guardar nombre", "Inteligencia artificial", "Modelo seleccionado", "Modelo que usas actualmente en tus chats", "Preferencias", "Tamaño del texto", "Pequeño", "Normal", "Grande", "Enviar con Intro", "Pulsa Intro para enviar un mensaje", "Sugerencias de chat", "Mostrar sugerencias en la pantalla de inicio", "Reducir animaciones", "Limitar las animaciones de la interfaz", "Tu suscripción", "Consulta tu plan y tus créditos", "Actualizar", "Cargando la información de la cuenta...", "Gestionar mi suscripción", "Datos e historial", "Exportar mis chats", "Descargar una copia JSON del historial local", "Exportar", "Borrar el historial local", "Eliminar los chats guardados en este dispositivo", "Borrar", "Seguridad", "Restablecer la contraseña", "Recibir un enlace de restablecimiento por correo", "Restablecer", "Cerrar todas las sesiones", "Cerrar las sesiones activas de tu cuenta", "Cerrar sesiones", "Eliminar mi cuenta definitivamente", "Esta acción es irreversible", "Eliminar", "Aplicación", "Instalar AITHER", "Instala la aplicación en tu dispositivo si está disponible", "Instalar", "Versión de la aplicación", "Comprobar", "Soporte e información", "Centro de ayuda", "Contacta con el equipo de AITHER por correo o WhatsApp", "Soporte", "Términos de uso", "Consultar", "Política de privacidad", "Nombre sin definir", "Inicia sesión para editar tu perfil.", "Nombre no válido.", "No se pudo cambiar el nombre.", "Nombre actualizado.", "No se pudo cargar la información de la suscripción.", "Exportación completada.", "¿Eliminar el historial local de este dispositivo? Esta acción es irreversible.", "Historial local eliminado.", "No se pudo enviar el enlace.", "Enlace de restablecimiento enviado.", "¿Cerrar todas las sesiones de esta cuenta?", "No se pudo cerrar la sesión.", "¿Eliminar definitivamente tu cuenta de AITHER y los datos asociados? Esta acción es irreversible.", "Para confirmar, escribe SUPPRIMER (la palabra francesa para «eliminar»).", "Eliminación cancelada.", "Cuenta eliminada.", "Eliminación interrumpida. No se recibió ninguna confirmación.", "La instalación no está disponible en este dispositivo.", "Instalación iniciada.", "Actualización disponible", "Versión", "nueva", "disponible.", "Actualizar", "Al día · v{0}", "Comprobando...", "Tu aplicación está al día.", "No se pudo comprobar. Inténtalo de nuevo más tarde.", "Actualizando...", "Recarga la página para comprobar la nueva versión.", "No se pudo aplicar la actualización.", "La gestión de la suscripción no está disponible.", "✅ ¡Pago realizado! Sincronizando tu cuenta...", "¡Plan actualizado!", "❌ Pago cancelado. No se ha cobrado ningún importe.", "Activar o desactivar la búsqueda web", "La búsqueda web está disponible con NEXORA OMNI V1", "Añadir archivos", "Los archivos adjuntos están disponibles con NEXORA OMNI V1 y NEXORA ONE+", "No se pudo guardar el historial.", "Historial en la nube no disponible: la copia local sigue accesible.", "No se pudo eliminar de la nube. Inténtalo de nuevo.", "Chat eliminado.", "¿Eliminar este chat?", "Preparando tu espacio...", "No se pudo cargar la pantalla de inicio.", "¿Cómo puedo ayudarte hoy?", "Archivos adjuntos", "Mostrar el código completo", "Copiar código", "Ampliar código", "Más opciones", "Descargar archivo", "Código copiado.", "No se pudo copiar el código.", "Descarga del código iniciada.", "Código completo", "Copiar", "Descargar", "Archivo adjunto", "Imagen generada por NEXORA OMNI V1", "No se pudo mostrar la imagen generada.", "Permite las ventanas emergentes para ampliar la imagen.", "Imagen generada por AITHER", "No se pudo reproducir el vídeo generado.", "Abrir la fuente", "Tú", "Regenerar respuesta", "Regenerar", "Copiar respuesta", "Respuesta copiada.", "Chat no encontrado.", "Ningún chat activo.", "Detener la generación", "Detención solicitada.", "Se quitaron los archivos adjuntos: este modelo no admite archivos adjuntos.", "Los archivos seleccionados requieren NEXORA OMNI V1 o NEXORA ONE+.", "Archivo no válido.", "El archivo está vacío.", "Cada archivo debe pesar 10 MB como máximo.", "Los archivos adjuntos están reservados para NEXORA OMNI V1 y NEXORA ONE+.", "Máximo 5 archivos por mensaje.", "Tu sesión ha caducado. Vuelve a iniciar sesión.", "Sesión no válida. Vuelve a iniciar sesión.", "Límite de solicitudes alcanzado. Inténtalo de nuevo más tarde.", "La generación ha fallado.", "La descripción de la imagen está vacía.", "La descripción de la imagen supera el límite permitido.", "Límite de generación alcanzado. Inténtalo de nuevo más tarde.", "Falló la generación de la imagen.", "Imagen generada por NEXORA OMNI V1.", "No se pudo iniciar la generación de vídeo.", "Falló la generación del vídeo en el servidor.", "La generación del vídeo tardó demasiado. Inténtalo de nuevo más tarde.", "Los archivos adjuntos solo están disponibles con NEXORA OMNI V1 y NEXORA ONE+.", "Máximo 5 archivos.", "El tamaño total de los archivos no debe superar los 20 MB.", "Un archivo adjunto no es válido.", "La generación de imágenes requiere NEXORA OMNI V1. Selecciona este modelo para continuar.", "La generación de vídeos requiere OMNI V1.lite. Selecciona este modelo para continuar.", "Subiendo archivos...", "OMNI V1.lite está preparando tu vídeo (puede tardar de 1 a 2 minutos)...", "NEXORA OMNI está preparando tu imagen...", "Generación detenida.", "Inicia sesión para regenerar esta respuesta.", "Solo se puede regenerar la última respuesta.", "Esta respuesta no se puede regenerar.", "Regenerar mensajes con archivos adjuntos aún no está disponible.", "Los archivos adjuntos requieren NEXORA OMNI V1 o NEXORA ONE+.", "La búsqueda web está reservada para NEXORA OMNI V1.", "Búsqueda web activada.", "Búsqueda web desactivada.", "🎤 Grabando... Habla ahora y toca de nuevo para enviar.", "No se pudo acceder al micrófono.", "Habla durante más tiempo, al menos 1 segundo.", "Mensaje de voz demasiado corto o vacío. Inténtalo de nuevo hablando más alto y durante más tiempo.", "No se pudo enviar el mensaje de voz.", "El centro de ayuda estará disponible pronto.", "Servicio de cierre de sesión no disponible.", "Sesión cerrada.", "No se pudo cerrar la sesión.", "Los ajustes no están disponibles.", "La gestión de la cuenta no está disponible.", "Las suscripciones no están disponibles.", "No se encontraron resultados.", "No se pudo cargar tu espacio de AITHER.", "El servicio de autenticación no está disponible.", "No se pudo verificar tu sesión.", "Idioma", "Idioma de la interfaz", "Buscar un idioma", "Plan {0}", "Formato no admitido: {0}.", "Error al subir {0}: {1}", "Inicia sesión para usar {0}.", "No se pudo conectar con {0}.", "Nueva respuesta en «{0}».", "No se pudo generar la respuesta de «{0}».", "No se pudo abrir el centro de ayuda.", "No se pudieron abrir los términos de uso.", "No se pudo abrir la política de privacidad.", "Plan de la cuenta: {0}. Información actualizada.", "Plan de la cuenta: {0}. Detalles de créditos no disponibles.", "Dirección de correo no disponible.", "Sesión de usuario no encontrada.", "Actualización disponible (v{0})", "Hay una actualización ({0}) disponible.", "Sesión no disponible.", "Fuente web", "Copia no disponible.", "Servicio de autenticación no disponible.", "Error del servidor ({0}).", "OMNI V1.lite (Vídeo: {0}s)...", "Error de seguimiento del vídeo ({0}).", "Has alcanzado tu cuota de mensajes. Inténtalo de nuevo en {0}.", "Un mensaje supera el tamaño permitido.", "El mensaje está vacío.", "Este modelo de AITHER no está disponible.", "{0} requiere una suscripción {1} o ULTRA.", "{0} requiere una suscripción {1} o superior.", "Límite alcanzado. Inténtalo de nuevo más tarde.", "La generación de imágenes requiere una suscripción PRO o superior.", "Describe la imagen que quieres generar o editar.", "La generación de imágenes requiere NEXORA OMNI V1.", "Para editar una imagen, adjunta solo archivos de imagen.", "Los archivos adjuntos requieren NEXORA ONE+ o NEXORA OMNI V1.", "La búsqueda web requiere NEXORA OMNI V1.", "Los archivos adjuntos requieren una suscripción PRO o superior.", "La búsqueda web requiere una suscripción PRO o superior.", "La generación se detuvo antes de la primera respuesta.", "La generación ha fallado. Inténtalo de nuevo.", "Acceso denegado a este chat.", "El tamaño total de los archivos adjuntos supera el límite permitido.", "Un archivo adjunto no es válido o no se admite.", "Se ha producido un error interno. Inténtalo de nuevo más tarde.", "El modelo tarda demasiado en responder. Inténtalo de nuevo.", "Todos los servicios están temporalmente no disponibles. Inténtalo de nuevo en unos instantes.", "La generación de imágenes tarda demasiado. Inténtalo de nuevo.", "El servicio de generación de imágenes ha encontrado un error. Inténtalo de nuevo en unos instantes.", "Esta solicitud no se puede usar para generar una imagen. Prueba con otra descripción.", "La generación de la imagen falló tras varios intentos. Prueba con otra solicitud.", "Demasiadas solicitudes. Inténtalo de nuevo más tarde.", "La solicitud enviada no es válida.", "Los archivos adjuntos superan el tamaño permitido.", "Bienvenido de nuevo.", "Inicia sesión para volver a tu espacio inteligente.", "Nombre de usuario", "Ejemplo: Alex", "Correo electrónico", "tu@ejemplo.com", "Contraseña", "Tu contraseña", "Confirma tu contraseña", "Repite tu contraseña", "¿Olvidaste tu contraseña?", "Iniciar sesión", "¿Aún no tienes una cuenta?", "Crear una cuenta", "Volver al inicio de sesión", "Crea tu cuenta.", "Únete a AITHER y descubre NEXORA ONE.", "Elige una contraseña", "Crear mi cuenta", "¿Ya tienes una cuenta?", "Indica tu correo electrónico para recibir un enlace de restablecimiento.", "Enviar enlace", "Nueva contraseña.", "Elige una nueva contraseña para tu cuenta.", "Nueva contraseña", "Tu nueva contraseña", "Guardar contraseña", "Introduce tu correo electrónico.", "La contraseña debe tener al menos 8 caracteres.", "El nombre de usuario debe tener entre 2 y 32 caracteres.", "Las dos contraseñas no coinciden.", "¡Cuenta creada! Revisa tu bandeja de entrada para confirmar tu correo antes de iniciar sesión.", "Si esta dirección corresponde a una cuenta, se enviará un correo de restablecimiento. Revisa también tu carpeta de spam.", "Tu contraseña ha sido cambiada. Ya puedes iniciar sesión.", "No se pudo cerrar la sesión. Inténtalo de nuevo.", "Correo electrónico o contraseña incorrectos.", "Este correo electrónico ya tiene una cuenta.", "La contraseña no cumple los requisitos de seguridad.", "Confirma tu correo electrónico antes de iniciar sesión.", "Se han enviado demasiados correos. Inténtalo de nuevo más tarde.", "No se pudo enviar el correo. Revisa la configuración de correo de Supabase.", "Los registros están desactivados por el momento.", "Demasiados intentos. Espera un momento.", "No se pudo conectar con Supabase. Revisa tu conexión.", "Se ha producido un error. Revisa tus datos e inténtalo de nuevo.", "Ya puedes elegir una nueva contraseña.", "AITHER no puede iniciar el servicio de autenticación. Revisa tu conexión e inténtalo de nuevo.", "Reintentar", "Descubre la experiencia AITHER.", "Acceso a NEXORA ONE", "Historial de chats", "Para un uso más avanzado.", "Todo lo de FREE", "Acceso a modelos avanzados", "Búsqueda web", "Archivos adjuntos", "Límites ampliados", "La mejor experiencia AITHER.", "Todo lo de PRO", "Acceso a funciones avanzadas", "Generación de imágenes", "Soporte prioritario", "Inicia sesión para ver tu suscripción.", "No se pudo obtener tu suscripción.", "Error al cargar la suscripción.", "Sesión caducada. Vuelve a iniciar sesión.", "No se pudo cambiar el plan.", "Tu plan FREE ya está activo.", "No se pudo iniciar el pago con PayPal.", "Se ha producido un error.", "Elige tu experiencia.", "Descubre los planes diseñados para acompañar tu uso de AITHER.", "Los pagos se procesan con PayPal. El servidor debe confirmar un pago antes de activar un plan.", "Tu plan actual", "Elegir", "Cambiar a FREE", "POPULAR", "/ mes", "Conversación, redacción y código", "Lee fotos, PDF y voz · edita código", "Multimodal · búsqueda web · imágenes", "Rápido y ligero · genera vídeos", "Modelos de AITHER", "Cargando modelos...", "No se pudieron cargar los modelos.", "No hay ningún modelo de AITHER disponible.", "Revisa tu conexión e inténtalo de nuevo.", "Los archivos adjuntos están disponibles con NEXORA ONE+ y NEXORA OMNI V1", "Los archivos seleccionados requieren NEXORA ONE+ o NEXORA OMNI V1.", "Este vídeo ya no está disponible.", "Abrir o descargar el vídeo", "Descargar el vídeo", "Falló la generación del vídeo.", "El vídeo tarda demasiado. Inténtalo de nuevo.", "Falló la creación del vídeo. Inténtalo de nuevo.", "Los archivos adjuntos están disponibles con NEXORA ONE+ y NEXORA OMNI V1.", "{0} está preparando tu vídeo. Puede tardar de 1 a 2 minutos.", "Espera un momento...", "Uso gratuito", "Límites máximos", "Redirigiendo a PayPal...", "AITHER — Asistente de IA", "Soy AITHER, tu asistente de IA. NEXORA ONE es el modelo que te acompaña para pensar, aprender, crear y avanzar.", "Retomemos nuestra última conversación.", "Buenas tardes", "Buenas noches", "Buenas noches", "{0}. ¿Retomamos «{1}» o empezamos con otra cosa?", "{0}. ¿Qué quieres explorar ahora?", "Retomar: {0}", "Imagen descargada.", "No se pudo descargar la imagen.", "Compartir no está disponible en este dispositivo. Usa Descargar.", "No se pudo compartir la imagen.", "Compartir", "Detener y enviar el mensaje de voz", "Enviar un mensaje de voz", "Mensaje de voz demasiado largo. Prueba con uno más corto.", "Grabación vacía. Inténtalo de nuevo.", "Los mensajes de voz requieren NEXORA ONE+ o NEXORA OMNI V1.", "Inicia sesión para enviar un mensaje de voz.", "Espera la respuesta en curso antes de enviar un mensaje de voz.", "La grabación de voz no está disponible en este dispositivo.", "Acceso al micrófono denegado.", "No se pudo iniciar la grabación.", "Grabando… toca de nuevo el micrófono para enviar.", "{0} está vacío.", "{0} supera el límite de 10 MB.", "Eliminación interrumpida: {0}", "Sin generación de video", "Para descubrir el video con IA y sonido.", "3 créditos de video / mes", "5 créditos de video / mes", "12 créditos de video / mes", "30 créditos de video / mes", "Videos de 8 segundos con sonido", "Calidad 720p", "Elegir PRO", "Elegir ULTRA", "Elegir PREMIUM", "Elegir STUDIO", "Para crear con regularidad.", "La mejor relación precio / videos.", "Todo ULTRA", "Todo PREMIUM", "Para creadores intensivos.", "1 crédito = 1 video generado. Los créditos se renuevan cada mes y no se acumulan para el mes siguiente. Los pagos se procesan con PayPal. Un pago debe ser confirmado por el servidor antes de activar un plan."],"pt": ["AITHER — Inteligência artificial", "Início do AITHER", "Fechar menu", "Novo chat", "Pesquisar", "Recentes", "Seus chats aparecerão aqui.", "Ver planos", "Usuário", "Abrir menu", "Selecionar um modelo", "Olá", "O que você gostaria de explorar hoje?", "Sou o NEXORA ONE. Estou pronto para ajudar você a pensar, aprender, criar e avançar.", "Aprender", "Entender novas ideias", "Criar", "Dar vida às suas ideias", "Explorar", "Analisar novas possibilidades", "Escrever", "Redigir e aperfeiçoar", "está pensando", "Escreva sua mensagem...", "Sua mensagem", "Adicionar um arquivo", "Pesquisa na web", "Ditado por voz", "Enviar mensagem", "As respostas da IA podem conter erros. Verifique as informações importantes.", "Conta AITHER", "Minha conta", "Assinatura e créditos", "Configurações", "Ajuda e suporte", "Sair", "Pesquisar chats", "Fechar", "Pesquisar nos seus chats...", "Não foi possível salvar as preferências neste dispositivo.", "Personalize sua experiência no AITHER", "Conta", "Nome do perfil", "Seu nome de exibição", "Salvar nome", "Inteligência artificial", "Modelo selecionado", "Modelo usado atualmente nos seus chats", "Preferências", "Tamanho do texto", "Pequeno", "Normal", "Grande", "Enviar com Enter", "Pressione Enter para enviar uma mensagem", "Sugestões de chat", "Mostrar sugestões na tela inicial", "Reduzir animações", "Limitar as animações da interface", "Sua assinatura", "Veja seu plano e seus créditos", "Atualizar", "Carregando informações da conta...", "Gerenciar minha assinatura", "Dados e histórico", "Exportar meus chats", "Baixar uma cópia JSON do histórico local", "Exportar", "Limpar o histórico local", "Excluir os chats salvos neste dispositivo", "Limpar", "Segurança", "Redefinir senha", "Receber um link de redefinição por e-mail", "Redefinir", "Encerrar todas as sessões", "Encerrar as sessões ativas da sua conta", "Encerrar sessões", "Excluir minha conta permanentemente", "Esta ação é irreversível", "Excluir", "Aplicativo", "Instalar o AITHER", "Instale o aplicativo no seu dispositivo, se disponível", "Instalar", "Versão do aplicativo", "Verificar", "Suporte e informações", "Central de ajuda", "Fale com a equipe do AITHER por e-mail ou WhatsApp", "Suporte", "Termos de uso", "Ver", "Política de privacidade", "Nome não definido", "Entre para editar seu perfil.", "Nome inválido.", "Não foi possível alterar o nome.", "Nome atualizado.", "Não foi possível carregar as informações da assinatura.", "Exportação concluída.", "Excluir o histórico local deste dispositivo? Esta ação é irreversível.", "Histórico local excluído.", "Não foi possível enviar o link.", "Link de redefinição enviado.", "Encerrar todas as sessões desta conta?", "Falha ao encerrar a sessão.", "Excluir permanentemente sua conta AITHER e os dados associados? Esta ação é irreversível.", "Para confirmar, digite SUPPRIMER (a palavra francesa para “excluir”).", "Exclusão cancelada.", "Conta excluída.", "Exclusão interrompida. Nenhuma confirmação foi recebida.", "A instalação não está disponível neste dispositivo.", "Instalação iniciada.", "Atualização disponível", "Versão", "nova", "disponível.", "Atualizar", "Atualizado · v{0}", "Verificando...", "Seu aplicativo está atualizado.", "Não foi possível verificar. Tente novamente mais tarde.", "Atualizando...", "Recarregue a página para verificar a nova versão.", "Não foi possível aplicar a atualização.", "O gerenciamento da assinatura não está disponível.", "✅ Pagamento concluído! Sincronizando sua conta...", "Plano atualizado!", "❌ Pagamento cancelado. Nenhum valor foi cobrado.", "Ativar ou desativar a pesquisa na web", "A pesquisa na web está disponível com o NEXORA OMNI V1", "Adicionar arquivos", "Os anexos estão disponíveis com o NEXORA OMNI V1 e o NEXORA ONE+", "Não foi possível salvar o histórico.", "Histórico na nuvem indisponível: a cópia local continua acessível.", "Não foi possível excluir da nuvem. Tente novamente.", "Chat excluído.", "Excluir este chat?", "Preparando seu espaço...", "Não foi possível carregar a tela inicial.", "Como posso ajudar você hoje?", "Arquivos anexados", "Mostrar o código completo", "Copiar código", "Ampliar código", "Mais opções", "Baixar arquivo", "Código copiado.", "Não foi possível copiar o código.", "Download do código iniciado.", "Código completo", "Copiar", "Baixar", "Arquivo anexado", "Imagem gerada pelo NEXORA OMNI V1", "Não foi possível exibir a imagem gerada.", "Permita pop-ups para ampliar a imagem.", "Imagem gerada pelo AITHER", "Não foi possível reproduzir o vídeo gerado.", "Abrir a fonte", "Você", "Gerar resposta novamente", "Gerar novamente", "Copiar resposta", "Resposta copiada.", "Chat não encontrado.", "Nenhum chat ativo.", "Parar a geração", "Interrupção solicitada.", "Os arquivos anexados foram removidos: este modelo não aceita anexos.", "Os arquivos selecionados exigem o NEXORA OMNI V1 ou o NEXORA ONE+.", "Arquivo inválido.", "O arquivo está vazio.", "Cada arquivo deve ter no máximo 10 MB.", "Os anexos são reservados ao NEXORA OMNI V1 e ao NEXORA ONE+.", "Máximo de 5 arquivos por mensagem.", "Sua sessão expirou. Entre novamente.", "Sessão inválida. Entre novamente.", "Limite de solicitações atingido. Tente novamente mais tarde.", "A geração falhou.", "A descrição da imagem está vazia.", "A descrição da imagem excede o limite permitido.", "Limite de geração atingido. Tente novamente mais tarde.", "A geração da imagem falhou.", "Imagem gerada pelo NEXORA OMNI V1.", "Não foi possível iniciar a geração de vídeo.", "A geração do vídeo falhou no servidor.", "A geração do vídeo demorou demais. Tente novamente mais tarde.", "Os anexos só estão disponíveis com o NEXORA OMNI V1 e o NEXORA ONE+.", "Máximo de 5 arquivos.", "O tamanho total dos arquivos não pode exceder 20 MB.", "Um anexo não é válido.", "A geração de imagens exige o NEXORA OMNI V1. Selecione este modelo para continuar.", "A geração de vídeos exige o OMNI V1.lite. Selecione este modelo para continuar.", "Enviando arquivos...", "O OMNI V1.lite está preparando seu vídeo (pode levar de 1 a 2 minutos)...", "O NEXORA OMNI está preparando sua imagem...", "Geração interrompida.", "Entre para gerar esta resposta novamente.", "Somente a última resposta pode ser gerada novamente.", "Esta resposta não pode ser gerada novamente.", "Gerar novamente mensagens com anexos ainda não está disponível.", "Os anexos exigem o NEXORA OMNI V1 ou o NEXORA ONE+.", "A pesquisa na web é reservada ao NEXORA OMNI V1.", "Pesquisa na web ativada.", "Pesquisa na web desativada.", "🎤 Gravando... Fale agora e toque novamente para enviar.", "Não foi possível acessar o microfone.", "Fale por mais tempo, pelo menos 1 segundo.", "Mensagem de voz muito curta ou vazia. Tente novamente falando mais alto e por mais tempo.", "Não foi possível enviar a mensagem de voz.", "A central de ajuda estará disponível em breve.", "Serviço de saída indisponível.", "Você saiu da conta.", "Não foi possível sair da conta.", "As configurações não estão disponíveis.", "O gerenciamento da conta não está disponível.", "As assinaturas não estão disponíveis.", "Nenhum resultado encontrado.", "Não foi possível carregar seu espaço no AITHER.", "O serviço de autenticação está indisponível.", "Não foi possível verificar sua sessão.", "Idioma", "Idioma da interface", "Pesquisar idioma", "Plano {0}", "Formato não suportado: {0}.", "Falha ao enviar {0}: {1}", "Entre para usar {0}.", "Não foi possível conectar a {0}.", "Nova resposta em “{0}”.", "Não foi possível gerar a resposta em “{0}”.", "Não foi possível abrir a central de ajuda.", "Não foi possível abrir os termos de uso.", "Não foi possível abrir a política de privacidade.", "Plano da conta: {0}. Informações atualizadas.", "Plano da conta: {0}. Detalhes dos créditos indisponíveis.", "Endereço de e-mail indisponível.", "Sessão do usuário não encontrada.", "Atualização disponível (v{0})", "Uma atualização ({0}) está disponível.", "Sessão indisponível.", "Fonte da web", "Cópia indisponível.", "Serviço de autenticação indisponível.", "Erro do servidor ({0}).", "OMNI V1.lite (Vídeo: {0}s)...", "Erro ao acompanhar o vídeo ({0}).", "Você atingiu sua cota de mensagens. Tente novamente em {0}.", "Uma mensagem excede o tamanho permitido.", "A mensagem está vazia.", "Este modelo do AITHER não está disponível.", "{0} exige uma assinatura {1} ou ULTRA.", "{0} exige uma assinatura {1} ou superior.", "Limite atingido. Tente novamente mais tarde.", "A geração de imagens exige uma assinatura PRO ou superior.", "Descreva a imagem a ser gerada ou editada.", "A geração de imagens exige o NEXORA OMNI V1.", "Para editar uma imagem, anexe apenas arquivos de imagem.", "Os anexos exigem o NEXORA ONE+ ou o NEXORA OMNI V1.", "A pesquisa na web exige o NEXORA OMNI V1.", "Os anexos exigem uma assinatura PRO ou superior.", "A pesquisa na web exige uma assinatura PRO ou superior.", "A geração foi interrompida antes da primeira resposta.", "A geração falhou. Tente novamente.", "Acesso negado a este chat.", "O tamanho total dos anexos excede o limite permitido.", "Um anexo é inválido ou não é compatível.", "Ocorreu um erro interno. Tente novamente mais tarde.", "O modelo está demorando demais para responder. Tente novamente.", "Todos os serviços estão temporariamente indisponíveis. Tente novamente em instantes.", "A geração da imagem está demorando demais. Tente novamente.", "O serviço de geração de imagens encontrou um erro. Tente novamente em instantes.", "Este pedido não pode ser usado para gerar uma imagem. Tente outra descrição.", "A geração da imagem falhou após várias tentativas. Tente outro pedido.", "Muitas solicitações. Tente novamente mais tarde.", "A solicitação enviada é inválida.", "Os arquivos anexados excedem o tamanho permitido.", "Bem-vindo de volta.", "Entre para voltar ao seu espaço inteligente.", "Nome de usuário", "Exemplo: Alex", "Endereço de e-mail", "voce@exemplo.com", "Senha", "Sua senha", "Confirme sua senha", "Repita sua senha", "Esqueceu a senha?", "Entrar", "Ainda não tem uma conta?", "Criar uma conta", "Voltar para o login", "Crie sua conta.", "Junte-se ao AITHER e descubra o NEXORA ONE.", "Escolha uma senha", "Criar minha conta", "Já tem uma conta?", "Informe seu e-mail para receber um link de redefinição.", "Enviar link", "Nova senha.", "Escolha uma nova senha para sua conta.", "Nova senha", "Sua nova senha", "Salvar senha", "Digite seu endereço de e-mail.", "A senha deve ter pelo menos 8 caracteres.", "O nome de usuário deve ter entre 2 e 32 caracteres.", "As duas senhas não coincidem.", "Conta criada! Verifique sua caixa de entrada para confirmar seu e-mail antes de entrar.", "Se este endereço corresponder a uma conta, um e-mail de redefinição será enviado. Verifique também sua caixa de spam.", "Sua senha foi alterada. Agora você já pode entrar.", "Não foi possível sair da conta. Tente novamente.", "E-mail ou senha incorretos.", "Este e-mail já possui uma conta.", "A senha não atende aos requisitos de segurança.", "Confirme seu e-mail antes de entrar.", "Muitos e-mails foram enviados. Tente novamente mais tarde.", "Não foi possível enviar o e-mail. Verifique a configuração de e-mail do Supabase.", "Os cadastros estão desativados no momento.", "Muitas tentativas. Aguarde um momento.", "Não foi possível conectar ao Supabase. Verifique sua conexão.", "Ocorreu um erro. Verifique suas informações e tente novamente.", "Agora você pode escolher uma nova senha.", "O AITHER não consegue iniciar o serviço de autenticação. Verifique sua conexão e tente novamente.", "Tentar novamente", "Descubra a experiência AITHER.", "Acesso ao NEXORA ONE", "Histórico de chats", "Para um uso mais avançado.", "Tudo do FREE", "Acesso a modelos avançados", "Pesquisa na web", "Anexos", "Limites ampliados", "A melhor experiência AITHER.", "Tudo do PRO", "Acesso a recursos avançados", "Geração de imagens", "Suporte prioritário", "Entre para ver sua assinatura.", "Não foi possível obter sua assinatura.", "Erro ao carregar a assinatura.", "Sessão expirada. Entre novamente.", "Não foi possível alterar o plano.", "Seu plano FREE agora está ativo.", "Não foi possível iniciar o pagamento pelo PayPal.", "Ocorreu um erro.", "Escolha sua experiência.", "Conheça os planos criados para acompanhar o seu uso do AITHER.", "Os pagamentos são processados pelo PayPal. Um pagamento precisa ser confirmado pelo servidor antes da ativação de um plano.", "Seu plano atual", "Escolher", "Mudar para FREE", "POPULAR", "/ mês", "Conversa, redação e código", "Lê fotos, PDFs e voz · edita código", "Multimodal · pesquisa na web · imagens", "Rápido e leve · gera vídeos", "Modelos do AITHER", "Carregando modelos...", "Não foi possível carregar os modelos.", "Nenhum modelo do AITHER disponível.", "Verifique sua conexão e tente novamente.", "Os anexos estão disponíveis com o NEXORA ONE+ e o NEXORA OMNI V1", "Os arquivos selecionados exigem o NEXORA ONE+ ou o NEXORA OMNI V1.", "Este vídeo não está mais disponível.", "Abrir ou baixar o vídeo", "Baixar o vídeo", "A geração do vídeo falhou.", "O vídeo está demorando demais. Tente novamente.", "A criação do vídeo falhou. Tente novamente.", "Os anexos estão disponíveis com o NEXORA ONE+ e o NEXORA OMNI V1.", "{0} está preparando seu vídeo. Isso pode levar de 1 a 2 minutos.", "Aguarde um momento...", "Uso gratuito", "Limites máximos", "Redirecionando para o PayPal...", "AITHER — Assistente de IA", "Sou o AITHER, seu assistente de IA. O NEXORA ONE é o modelo que acompanha você para pensar, aprender, criar e avançar.", "Vamos retomar nossa última conversa.", "Boa tarde", "Boa noite", "Boa noite", "{0}. Retomamos “{1}” ou começamos outra coisa?", "{0}. O que você quer explorar agora?", "Retomar: {0}", "Imagem baixada.", "Não foi possível baixar a imagem.", "O compartilhamento não está disponível neste dispositivo. Use Baixar.", "Não foi possível compartilhar a imagem.", "Compartilhar", "Parar e enviar a mensagem de voz", "Enviar uma mensagem de voz", "Mensagem de voz muito longa. Tente uma mais curta.", "Gravação vazia. Tente novamente.", "As mensagens de voz exigem o NEXORA ONE+ ou o NEXORA OMNI V1.", "Entre para enviar uma mensagem de voz.", "Aguarde a resposta em andamento antes de enviar uma mensagem de voz.", "A gravação de voz não está disponível neste dispositivo.", "Acesso ao microfone negado.", "Não foi possível iniciar a gravação.", "Gravando… toque no microfone novamente para enviar.", "{0} está vazio.", "{0} excede o limite de 10 MB.", "Exclusão interrompida: {0}", "Sem geração de vídeo", "Para descobrir o vídeo com IA e som.", "3 créditos de vídeo / mês", "5 créditos de vídeo / mês", "12 créditos de vídeo / mês", "30 créditos de vídeo / mês", "Vídeos de 8 segundos com som", "Qualidade 720p", "Escolher PRO", "Escolher ULTRA", "Escolher PREMIUM", "Escolher STUDIO", "Para criar regularmente.", "O melhor custo-benefício em vídeos.", "Tudo do ULTRA", "Tudo do PREMIUM", "Para criadores intensivos.", "1 crédito = 1 vídeo gerado. Os créditos são renovados todo mês e não acumulam para o mês seguinte. Os pagamentos são processados pelo PayPal. Um pagamento deve ser confirmado pelo servidor antes da ativação de um plano."],"ht": ["AITHER — Entèlijans atifisyèl", "Paj dakèy AITHER", "Fèmen meni an", "Nouvo konvèsasyon", "Chèche", "Resan", "Konvèsasyon ou yo ap parèt isit la.", "Dekouvri òf yo", "Itilizatè", "Louvri meni an", "Chwazi yon modèl", "Bonjou", "Kisa ou ta renmen eksplore jodi a?", "Mwen se NEXORA ONE. Mwen pare pou ede w reflechi, aprann, kreye ak avanse.", "Aprann", "Konprann nouvo lide", "Kreye", "Bay lide ou yo lavi", "Eksplore", "Analize nouvo posibilite", "Ekri", "Ekri epi amelyore", "ap reflechi", "Ekri mesaj ou...", "Mesaj ou", "Ajoute yon fichye", "Rechèch sou entènèt", "Dikte vokal", "Voye mesaj la", "Repons IA yo ka gen erè. Verifye enfòmasyon enpòtan yo.", "Kont AITHER", "Kont mwen", "Abònman ak kredi", "Paramèt", "Èd ak asistans", "Dekonekte", "Chèche konvèsasyon", "Fèmen", "Chèche nan konvèsasyon ou yo...", "Pa t kapab anrejistre preferans yo sou aparèy sa a.", "Pèsonalize eksperyans AITHER ou", "Kont", "Non pwofil", "Non ou ki afiche", "Anrejistre non an", "Entèlijans atifisyèl", "Modèl ou chwazi", "Modèl ou ap itilize kounye a nan konvèsasyon ou yo", "Preferans", "Gwosè tèks", "Piti", "Nòmal", "Gwo", "Voye ak Antre", "Peze Antre pou voye yon mesaj", "Sijesyon konvèsasyon", "Montre sijesyon sou paj dakèy la", "Diminye animasyon yo", "Limite animasyon entèfas la", "Abònman ou", "Gade plan ou ak kredi ou yo", "Aktyalize", "Ap chaje enfòmasyon kont lan...", "Jere abònman mwen", "Done ak istwa", "Ekspòte konvèsasyon mwen yo", "Telechaje yon kopi JSON istwa lokal la", "Ekspòte", "Efase istwa lokal la", "Efase konvèsasyon ki anrejistre sou aparèy sa a", "Efase", "Sekirite", "Reyinisyalize modpas la", "Resevwa yon lyen reyinisyalizasyon pa imèl", "Reyinisyalize", "Dekonekte tout sesyon yo", "Fèmen sesyon aktif yo sou kont ou", "Dekonekte", "Efase kont mwen pou tout tan", "Aksyon sa a pa ka defèt", "Efase", "Aplikasyon", "Enstale AITHER", "Enstale aplikasyon an sou aparèy ou si sa posib", "Enstale", "Vèsyon aplikasyon an", "Verifye", "Asistans ak enfòmasyon", "Sant èd", "Kontakte ekip AITHER la pa imèl oswa WhatsApp", "Asistans", "Kondisyon itilizasyon", "Konsilte", "Politik konfidansyalite", "Non pa defini", "Konekte pou modifye pwofil ou.", "Non pa valid.", "Pa t kapab modifye non an.", "Non an mete ajou.", "Pa t kapab chaje enfòmasyon abònman an.", "Ekspòtasyon fini.", "Efase istwa lokal la sou aparèy sa a? Aksyon sa a pa ka defèt.", "Istwa lokal la efase.", "Pa t kapab voye lyen an.", "Lyen reyinisyalizasyon an voye.", "Dekonekte tout sesyon kont sa a?", "Dekoneksyon an echwe.", "Efase kont AITHER ou a ak done ki asosye yo pou tout tan? Aksyon sa a pa ka defèt.", "Pou konfime, ekri SUPPRIMER (mo franse a pou “efase”).", "Efasman an anile.", "Kont lan efase.", "Efasman an entewonp. Pa gen konfimasyon ki te resevwa.", "Enstalasyon an pa disponib sou aparèy sa a.", "Enstalasyon an kòmanse.", "Gen yon mizajou", "Vèsyon", "nouvo", "disponib.", "Mete ajou", "Ajou · v{0}", "Ap verifye...", "Aplikasyon w lan ajou.", "Pa t kapab verifye. Eseye ankò pita.", "Ap mete ajou...", "Rechaje paj la pou verifye nouvo vèsyon an.", "Pa t kapab aplike mizajou a.", "Jesyon abònman an pa disponib.", "✅ Peman reyisi! Ap senkronize kont ou...", "Plan an mete ajou!", "❌ Peman an anile. Yo pa pran okenn lajan sou ou.", "Aktive oswa dezaktive rechèch sou entènèt la", "Rechèch sou entènèt la disponib avèk NEXORA OMNI V1", "Ajoute fichye", "Pyès jwenn yo disponib avèk NEXORA OMNI V1 ak NEXORA ONE+", "Pa t kapab anrejistre istwa a.", "Istwa nan nwaj la pa disponib: kopi lokal la toujou aksesib.", "Pa t kapab efase nan nwaj la. Eseye ankò.", "Konvèsasyon an efase.", "Efase konvèsasyon sa a?", "Ap prepare espas ou...", "Pa t kapab chaje paj dakèy la.", "Kijan mwen ka ede w jodi a?", "Fichye ki jwenn yo", "Montre tout kòd la", "Kopye kòd la", "Agrandi kòd la", "Plis opsyon", "Telechaje fichye a", "Kòd la kopye.", "Pa t kapab kopye kòd la.", "Telechajman kòd la kòmanse.", "Kòd konplè", "Kopye", "Telechaje", "Fichye ki jwenn", "Imaj NEXORA OMNI V1 jenere", "Pa t kapab montre imaj ki jenere a.", "Otorize fenèt k ap ouvri yo pou agrandi imaj la.", "Imaj AITHER jenere", "Pa t kapab li videyo ki jenere a.", "Louvri sous la", "Ou", "Rejenere repons lan", "Rejenere", "Kopye repons lan", "Repons lan kopye.", "Konvèsasyon an pa jwenn.", "Pa gen konvèsasyon aktif.", "Sispann jenerasyon an", "Demann pou sispann nan fèt.", "Yo retire fichye ki te jwenn yo: modèl sa a pa sipòte pyès jwenn.", "Fichye ou chwazi yo mande NEXORA OMNI V1 oswa NEXORA ONE+.", "Fichye pa valid.", "Fichye a vid.", "Chak fichye dwe pa plis pase 10 Mo.", "Pyès jwenn yo rezève pou NEXORA OMNI V1 ak NEXORA ONE+.", "Maksimòm 5 fichye pou chak mesaj.", "Sesyon ou an ekspire. Tanpri konekte ankò.", "Sesyon pa valid. Tanpri konekte ankò.", "Limit demann yo rive. Eseye ankò pita.", "Jenerasyon an echwe.", "Deskripsyon imaj la vid.", "Deskripsyon imaj la depase limit ki otorize a.", "Limit jenerasyon an rive. Eseye ankò pita.", "Jenerasyon imaj la echwe.", "Imaj NEXORA OMNI V1 jenere.", "Pa t kapab kòmanse jenerasyon videyo a.", "Jenerasyon videyo a echwe sou sèvè a.", "Jenerasyon videyo a pran twòp tan. Eseye ankò pita.", "Pyès jwenn yo disponib sèlman avèk NEXORA OMNI V1 ak NEXORA ONE+.", "Maksimòm 5 fichye.", "Gwosè total fichye yo pa dwe depase 20 Mo.", "Yon pyès jwenn pa valid.", "Jenerasyon imaj mande NEXORA OMNI V1. Chwazi modèl sa a pou kontinye.", "Jenerasyon videyo mande OMNI V1.lite. Chwazi modèl sa a pou kontinye.", "Ap voye fichye yo...", "OMNI V1.lite ap prepare videyo ou a (sa ka pran 1 a 2 minit)...", "NEXORA OMNI ap prepare imaj ou a...", "Jenerasyon an sispann.", "Konekte pou rejenere repons sa a.", "Se sèlman dènye repons lan ki ka rejenere.", "Pa ka rejenere repons sa a.", "Rejenerasyon mesaj ki gen pyès jwenn poko disponib.", "Pyès jwenn yo mande NEXORA OMNI V1 oswa NEXORA ONE+.", "Rechèch sou entènèt la rezève pou NEXORA OMNI V1.", "Rechèch sou entènèt la aktive.", "Rechèch sou entènèt la dezaktive.", "🎤 Ap anrejistre... Pale kounye a, tape ankò pou voye.", "Pa t kapab jwenn aksè ak mikwofòn lan.", "Pale pi lontan, omwen 1 segonn.", "Mesaj vokal la two kout oswa vid. Eseye ankò, pale pi fò epi pi lontan.", "Pa t kapab voye mesaj vokal la.", "Sant èd la ap disponib talè konsa.", "Sèvis dekonekte a pa disponib.", "Ou dekonekte.", "Pa t kapab dekonekte w.", "Paramèt yo pa disponib.", "Jesyon kont lan pa disponib.", "Abònman yo pa disponib.", "Pa gen rezilta.", "Pa t kapab chaje espas AITHER ou a.", "Sèvis otantifikasyon an pa disponib.", "Pa t kapab verifye sesyon ou.", "Lang", "Lang entèfas la", "Chèche yon lang", "Plan {0}", "Fòma ki pa sipòte: {0}.", "Echèk pou voye {0}: {1}", "Konekte pou itilize {0}.", "Pa t kapab kontakte {0}.", "Nouvo repons nan «{0}».", "Pa t kapab jenere repons «{0}» lan.", "Pa t kapab louvri sant èd la.", "Pa t kapab louvri kondisyon itilizasyon yo.", "Pa t kapab louvri politik konfidansyalite a.", "Plan kont lan: {0}. Enfòmasyon yo mete ajou.", "Plan kont lan: {0}. Detay kredi yo pa disponib.", "Adrès imèl la pa disponib.", "Sesyon itilizatè a pa jwenn.", "Gen yon mizajou (v{0})", "Gen yon mizajou ({0}) ki disponib.", "Sesyon an pa disponib.", "Sous entènèt", "Kopi a pa disponib.", "Sèvis otantifikasyon an pa disponib.", "Erè sèvè ({0}).", "OMNI V1.lite (Videyo: {0}s)...", "Erè nan swivi videyo a ({0}).", "Ou rive nan kota mesaj ou. Eseye ankò nan {0}.", "Yon mesaj depase gwosè ki otorize a.", "Mesaj la vid.", "Modèl AITHER sa a pa disponib.", "{0} mande yon abònman {1} oswa ULTRA.", "{0} mande yon abònman {1} oswa pi wo.", "Limit la rive. Eseye ankò pita.", "Jenerasyon imaj mande yon abònman PRO ou sipéryè.", "Dekri imaj ou vle jenere oswa modifye a.", "Jenerasyon imaj mande NEXORA OMNI V1.", "Pou modifye yon imaj, mete sèlman fichye imaj.", "Pyès jwenn yo mande NEXORA ONE+ oswa NEXORA OMNI V1.", "Rechèch sou entènèt la mande NEXORA OMNI V1.", "Pyès jwenn yo mande yon abònman PRO ou sipéryè.", "Rechèch sou entènèt la mande yon abònman PRO ou sipéryè.", "Jenerasyon an te sispann anvan premye repons lan.", "Jenerasyon an echwe. Eseye ankò.", "Aksè refize pou konvèsasyon sa a.", "Gwosè total pyès jwenn yo depase limit ki otorize a.", "Yon pyès jwenn pa valid oswa pa sipòte.", "Yon erè entèn rive. Eseye ankò pita.", "Modèl la pran twòp tan pou reponn. Eseye ankò.", "Tout sèvis yo pa disponib pou kounye a. Eseye ankò nan kèk moman.", "Jenerasyon imaj la pran twòp tan. Eseye ankò.", "Sèvis jenerasyon imaj la rankontre yon erè. Eseye ankò nan kèk moman.", "Yo pa ka itilize demann sa a pou jenere yon imaj. Eseye yon lòt deskripsyon.", "Jenerasyon imaj la echwe apre plizyè tantativ. Eseye yon lòt demann.", "Twòp demann. Eseye ankò pita.", "Demann ki voye a pa valid.", "Fichye ki jwenn yo depase gwosè ki otorize a.", "Byenveni ankò.", "Konekte pou retounen nan espas entèlijan ou a.", "Non itilizatè", "Egzanp: Alex", "Adrès imèl", "ou@egzanp.com", "Modpas", "Modpas ou", "Konfime modpas ou", "Repete modpas ou", "Ou bliye modpas ou?", "Konekte", "Ou poko gen kont?", "Kreye yon kont", "Retounen nan koneksyon", "Kreye kont ou.", "Antre nan AITHER epi dekouvri NEXORA ONE.", "Chwazi yon modpas", "Kreye kont mwen", "Ou deja gen yon kont?", "Antre adrès imèl ou pou resevwa yon lyen reyinisyalizasyon.", "Voye lyen an", "Nouvo modpas.", "Chwazi yon nouvo modpas pou kont ou.", "Nouvo modpas", "Nouvo modpas ou", "Anrejistre modpas la", "Tanpri antre adrès imèl ou.", "Modpas la dwe gen omwen 8 karaktè.", "Non itilizatè a dwe gen ant 2 ak 32 karaktè.", "De modpas yo pa menm.", "Kont lan kreye! Tcheke bwat imèl ou pou konfime adrès ou anvan ou konekte.", "Si adrès sa a koresponn ak yon kont, y ap voye yon imèl reyinisyalizasyon. Tcheke tou dosye spam ou.", "Yo chanje modpas ou. Kounye a ou ka konekte.", "Pa t kapab dekonekte w. Eseye ankò.", "Adrès imèl oswa modpas pa kòrèk.", "Adrès imèl sa a deja gen yon kont.", "Modpas la pa satisfè egzijans sekirite yo.", "Tanpri konfime adrès imèl ou anvan ou konekte.", "Yo voye twòp imèl. Eseye ankò pita.", "Pa t kapab voye imèl la. Verifye konfigirasyon imèl Supabase la.", "Enskripsyon yo dezaktive pou kounye a.", "Twòp tantativ. Tanpri tann.", "Pa t kapab kontakte Supabase. Verifye koneksyon ou.", "Gen yon erè ki rive. Verifye enfòmasyon ou yo epi eseye ankò.", "Kounye a ou ka chwazi yon nouvo modpas.", "AITHER pa ka inisyalize sèvis otantifikasyon an. Verifye koneksyon ou epi eseye ankò.", "Eseye ankò", "Dekouvri eksperyans AITHER la.", "Aksè ak NEXORA ONE", "Istwa konvèsasyon", "Pou yon itilizasyon pi avanse.", "Tout sa ki nan FREE", "Aksè ak modèl avanse yo", "Rechèch sou entènèt", "Pyès jwenn", "Limit ki elaji", "Pi bon eksperyans AITHER la.", "Tout sa ki nan PRO", "Aksè ak fonksyonalite avanse yo", "Jenerasyon imaj", "Sipò priyorite", "Konekte pou konsilte abònman ou.", "Pa t kapab rekipere abònman ou.", "Erè pandan chajman abònman an.", "Sesyon an ekspire. Tanpri konekte ankò.", "Pa t kapab chanje plan an.", "Plan FREE ou a aktif kounye a.", "Pa t kapab kòmanse peman PayPal la.", "Gen yon erè ki rive.", "Chwazi eksperyans ou.", "Dekouvri òf yo ki fèt pou akonpaye itilizasyon AITHER ou.", "PayPal ap trete peman yo. Sèvè a dwe konfime yon peman anvan yo aktive yon plan.", "Plan ou kounye a", "Chwazi", "Pase sou FREE", "POPILÈ", "/ mwa", "Konvèsasyon, redaksyon ak kòd", "Li foto, PDF ak vwa · modifye kòd", "Miltimodal · rechèch sou entènèt · imaj", "Rapid ak lejè · jenere videyo", "Modèl AITHER yo", "Ap chaje modèl yo...", "Pa t kapab chaje modèl yo.", "Pa gen okenn modèl AITHER ki disponib.", "Verifye koneksyon ou epi eseye ankò.", "Pyès jwenn yo disponib avèk NEXORA ONE+ ak NEXORA OMNI V1", "Fichye ou chwazi yo mande NEXORA ONE+ oswa NEXORA OMNI V1.", "Videyo sa a pa disponib ankò.", "Louvri oswa telechaje videyo a", "Telechaje videyo a", "Jenerasyon videyo a echwe.", "Videyo a pran twòp tan. Eseye ankò.", "Kreyasyon videyo a echwe. Eseye ankò.", "Pyès jwenn yo disponib avèk NEXORA ONE+ ak NEXORA OMNI V1.", "{0} ap prepare videyo ou a. Sa ka pran 1 a 2 minit.", "Tanpri tann...", "Itilizasyon gratis", "Limit maksimòm", "Ap redirije w sou PayPal...", "AITHER — Asistan IA", "Mwen se AITHER, asistan IA ou a. NEXORA ONE se modèl ki akonpaye w pou reflechi, aprann, kreye ak avanse.", "Ann kontinye dènye konvèsasyon nou an.", "Bon apremidi", "Bonswa", "Bonswa", "{0}. Nou kontinye «{1}» oswa nou kòmanse yon lòt bagay?", "{0}. Kisa ou ta renmen eksplore kounye a?", "Kontinye: {0}", "Imaj la telechaje.", "Pa t kapab telechaje imaj la.", "Pataj la pa disponib sou aparèy sa a. Itilize Telechaje.", "Pa t kapab pataje imaj la.", "Pataje", "Sispann epi voye mesaj vokal la", "Voye yon mesaj vokal", "Mesaj vokal la two long. Eseye yon lòt ki pi kout.", "Anrejistreman an vid. Eseye ankò.", "Mesaj vokal yo mande NEXORA ONE+ oswa NEXORA OMNI V1.", "Konekte pou voye yon mesaj vokal.", "Tann repons ki ap fèt la anvan ou voye yon mesaj vokal.", "Anrejistreman vokal la pa disponib sou aparèy sa a.", "Aksè ak mikwofòn lan refize.", "Pa t kapab kòmanse anrejistreman an.", "Ap anrejistre… peze mikwofòn lan ankò pou voye.", "{0} vid.", "{0} depase limit 10 Mo a.", "Efasman an entewonp: {0}", "Pa gen jenerasyon videyo", "Pou dekouvri videyo IA ak son.", "3 kredi videyo / mwa", "5 kredi videyo / mwa", "12 kredi videyo / mwa", "30 kredi videyo / mwa", "Videyo 8 segonn ak son", "Kalite 720p", "Chwazi PRO", "Chwazi ULTRA", "Chwazi PREMIUM", "Chwazi STUDIO", "Pou kreye regilyèman.", "Pi bon rapò pri / videyo.", "Tout ULTRA", "Tout PREMIUM", "Pou kreyatè entansif yo.", "1 kredi = 1 videyo jenere. Kredi yo renouvle chak mwa epi yo pa pase nan mwa apre a. Peman yo fèt ak PayPal. Sèvè a dwe konfime yon peman anvan yon plan aktive."],"de": ["AITHER — Künstliche Intelligenz", "AITHER Startseite", "Menü schließen", "Neuer Chat", "Suchen", "Zuletzt", "Deine Chats erscheinen hier.", "Pläne entdecken", "Nutzer", "Menü öffnen", "Modell auswählen", "Hallo", "Was möchtest du heute erkunden?", "Ich bin NEXORA ONE. Ich helfe dir gern beim Nachdenken, Lernen, Gestalten und Vorankommen.", "Lernen", "Neue Ideen verstehen", "Erschaffen", "Deine Ideen zum Leben erwecken", "Entdecken", "Neue Möglichkeiten analysieren", "Schreiben", "Formulieren und verfeinern", "denkt nach", "Schreibe deine Nachricht...", "Deine Nachricht", "Datei hinzufügen", "Websuche", "Spracheingabe", "Nachricht senden", "KI-Antworten können Fehler enthalten. Überprüfe wichtige Informationen.", "AITHER-Konto", "Mein Konto", "Abo und Guthaben", "Einstellungen", "Hilfe und Support", "Abmelden", "Chats durchsuchen", "Schließen", "Deine Chats durchsuchen...", "Die Einstellungen konnten auf diesem Gerät nicht gespeichert werden.", "Passe dein AITHER-Erlebnis an", "Konto", "Profilname", "Dein Anzeigename", "Namen speichern", "Künstliche Intelligenz", "Ausgewähltes Modell", "Modell, das du aktuell in deinen Chats verwendest", "Präferenzen", "Textgröße", "Klein", "Normal", "Groß", "Mit Eingabetaste senden", "Eingabetaste drücken, um eine Nachricht zu senden", "Chat-Vorschläge", "Vorschläge auf dem Startbildschirm anzeigen", "Animationen reduzieren", "Animationen der Oberfläche einschränken", "Dein Abo", "Sieh dir deinen Plan und dein Guthaben an", "Aktualisieren", "Kontoinformationen werden geladen...", "Mein Abo verwalten", "Daten und Verlauf", "Meine Chats exportieren", "Eine JSON-Kopie des lokalen Verlaufs herunterladen", "Exportieren", "Lokalen Verlauf löschen", "Auf diesem Gerät gespeicherte Chats löschen", "Löschen", "Sicherheit", "Passwort zurücksetzen", "Link zum Zurücksetzen per E-Mail erhalten", "Zurücksetzen", "Alle Sitzungen abmelden", "Aktive Sitzungen deines Kontos beenden", "Abmelden", "Mein Konto endgültig löschen", "Dieser Vorgang ist unwiderruflich", "Löschen", "App", "AITHER installieren", "Installiere die App auf deinem Gerät, falls verfügbar", "Installieren", "App-Version", "Prüfen", "Support und Informationen", "Hilfezentrum", "Kontaktiere das AITHER-Team per E-Mail oder WhatsApp", "Support", "Nutzungsbedingungen", "Ansehen", "Datenschutzerklärung", "Name nicht festgelegt", "Melde dich an, um dein Profil zu bearbeiten.", "Ungültiger Name.", "Der Name konnte nicht geändert werden.", "Name aktualisiert.", "Die Abo-Informationen konnten nicht geladen werden.", "Export abgeschlossen.", "Lokalen Verlauf von diesem Gerät löschen? Dieser Vorgang ist unwiderruflich.", "Lokaler Verlauf gelöscht.", "Der Link konnte nicht gesendet werden.", "Link zum Zurücksetzen gesendet.", "Alle Sitzungen dieses Kontos abmelden?", "Die Abmeldung ist fehlgeschlagen.", "Dein AITHER-Konto und die zugehörigen Daten endgültig löschen? Dieser Vorgang ist unwiderruflich.", "Tippe zur Bestätigung SUPPRIMER (das französische Wort für „löschen“).", "Löschung abgebrochen.", "Konto gelöscht.", "Löschung unterbrochen. Es wurde keine Bestätigung empfangen.", "Die Installation ist auf diesem Gerät nicht verfügbar.", "Installation gestartet.", "Update verfügbar", "Version", "neue", "verfügbar.", "Aktualisieren", "Aktuell · v{0}", "Wird geprüft...", "Deine App ist auf dem neuesten Stand.", "Prüfung nicht möglich. Versuche es später erneut.", "Wird aktualisiert...", "Lade die Seite neu, um die neue Version zu prüfen.", "Das Update konnte nicht angewendet werden.", "Die Abo-Verwaltung ist nicht verfügbar.", "✅ Zahlung erfolgreich! Dein Konto wird synchronisiert...", "Plan aktualisiert!", "❌ Zahlung abgebrochen. Es wurde nichts abgebucht.", "Websuche ein- oder ausschalten", "Die Websuche ist mit NEXORA OMNI V1 verfügbar", "Dateien hinzufügen", "Anhänge sind mit NEXORA OMNI V1 und NEXORA ONE+ verfügbar", "Der Verlauf konnte nicht gespeichert werden.", "Cloud-Verlauf nicht verfügbar: Die lokale Kopie bleibt zugänglich.", "Löschen in der Cloud nicht möglich. Versuche es erneut.", "Chat gelöscht.", "Diesen Chat löschen?", "Dein Bereich wird vorbereitet...", "Der Startbildschirm konnte nicht geladen werden.", "Wie kann ich dir heute helfen?", "Angehängte Dateien", "Gesamten Code anzeigen", "Code kopieren", "Code vergrößern", "Weitere Optionen", "Datei herunterladen", "Code kopiert.", "Der Code konnte nicht kopiert werden.", "Code-Download gestartet.", "Gesamter Code", "Kopieren", "Herunterladen", "Angehängte Datei", "Von NEXORA OMNI V1 erstelltes Bild", "Das erstellte Bild konnte nicht angezeigt werden.", "Erlaube Pop-ups, um das Bild zu vergrößern.", "Von AITHER erstelltes Bild", "Das erstellte Video konnte nicht abgespielt werden.", "Quelle öffnen", "Du", "Antwort neu generieren", "Neu generieren", "Antwort kopieren", "Antwort kopiert.", "Chat nicht gefunden.", "Kein aktiver Chat.", "Generierung stoppen", "Stopp angefordert.", "Die angehängten Dateien wurden entfernt: Dieses Modell unterstützt keine Anhänge.", "Die ausgewählten Dateien erfordern NEXORA OMNI V1 oder NEXORA ONE+.", "Ungültige Datei.", "Die Datei ist leer.", "Jede Datei darf höchstens 10 MB groß sein.", "Anhänge sind NEXORA OMNI V1 und NEXORA ONE+ vorbehalten.", "Maximal 5 Dateien pro Nachricht.", "Deine Sitzung ist abgelaufen. Bitte melde dich erneut an.", "Ungültige Sitzung. Bitte melde dich erneut an.", "Anfragelimit erreicht. Versuche es später erneut.", "Die Generierung ist fehlgeschlagen.", "Die Bildbeschreibung ist leer.", "Die Bildbeschreibung überschreitet das zulässige Limit.", "Generierungslimit erreicht. Versuche es später erneut.", "Die Bilderstellung ist fehlgeschlagen.", "Von NEXORA OMNI V1 erstelltes Bild.", "Die Videogenerierung konnte nicht gestartet werden.", "Die Videogenerierung ist auf dem Server fehlgeschlagen.", "Die Videogenerierung hat zu lange gedauert. Versuche es später erneut.", "Anhänge sind nur mit NEXORA OMNI V1 und NEXORA ONE+ verfügbar.", "Maximal 5 Dateien.", "Die Gesamtgröße der Dateien darf 20 MB nicht überschreiten.", "Ein Anhang ist ungültig.", "Die Bilderstellung erfordert NEXORA OMNI V1. Wähle dieses Modell, um fortzufahren.", "Die Videoerstellung erfordert OMNI V1.lite. Wähle dieses Modell, um fortzufahren.", "Dateien werden hochgeladen...", "OMNI V1.lite bereitet dein Video vor (das kann 1 bis 2 Minuten dauern)...", "NEXORA OMNI bereitet dein Bild vor...", "Generierung gestoppt.", "Melde dich an, um diese Antwort neu zu generieren.", "Nur die letzte Antwort kann neu generiert werden.", "Diese Antwort kann nicht neu generiert werden.", "Das Neugenerieren von Nachrichten mit Anhängen ist noch nicht verfügbar.", "Anhänge erfordern NEXORA OMNI V1 oder NEXORA ONE+.", "Die Websuche ist NEXORA OMNI V1 vorbehalten.", "Websuche aktiviert.", "Websuche deaktiviert.", "🎤 Aufnahme läuft... Sprich jetzt und tippe erneut zum Senden.", "Zugriff auf das Mikrofon nicht möglich.", "Sprich länger, mindestens 1 Sekunde.", "Sprachnachricht zu kurz oder leer. Versuche es erneut und sprich lauter und länger.", "Die Sprachnachricht konnte nicht gesendet werden.", "Das Hilfezentrum ist bald verfügbar.", "Abmeldedienst nicht verfügbar.", "Abgemeldet.", "Abmeldung nicht möglich.", "Die Einstellungen sind nicht verfügbar.", "Die Kontoverwaltung ist nicht verfügbar.", "Abos sind nicht verfügbar.", "Keine Ergebnisse gefunden.", "Dein AITHER-Bereich konnte nicht geladen werden.", "Der Authentifizierungsdienst ist nicht verfügbar.", "Deine Sitzung konnte nicht überprüft werden.", "Sprache", "Sprache der Oberfläche", "Sprache suchen", "{0}-Plan", "Nicht unterstütztes Format: {0}.", "Hochladen von {0} fehlgeschlagen: {1}", "Melde dich an, um {0} zu nutzen.", "{0} ist nicht erreichbar.", "Neue Antwort in „{0}“.", "Die Antwort in „{0}“ konnte nicht erstellt werden.", "Das Hilfezentrum konnte nicht geöffnet werden.", "Die Nutzungsbedingungen konnten nicht geöffnet werden.", "Die Datenschutzerklärung konnte nicht geöffnet werden.", "Kontoplan: {0}. Informationen aktualisiert.", "Kontoplan: {0}. Guthabendetails nicht verfügbar.", "E-Mail-Adresse nicht verfügbar.", "Nutzersitzung nicht gefunden.", "Update verfügbar (v{0})", "Ein Update ({0}) ist verfügbar.", "Sitzung nicht verfügbar.", "Webquelle", "Kopieren nicht verfügbar.", "Authentifizierungsdienst nicht verfügbar.", "Serverfehler ({0}).", "OMNI V1.lite (Video: {0}s)...", "Fehler bei der Videoverfolgung ({0}).", "Du hast dein Nachrichtenkontingent erreicht. Versuche es in {0} erneut.", "Eine Nachricht überschreitet die zulässige Größe.", "Die Nachricht ist leer.", "Dieses AITHER-Modell ist nicht verfügbar.", "{0} erfordert ein {1}- oder ULTRA-Abo.", "{0} erfordert ein {1}-Abo oder höher.", "Limit erreicht. Versuche es später erneut.", "Die Bilderstellung erfordert ein PRO-Abo oder höher.", "Beschreibe das Bild, das erstellt oder bearbeitet werden soll.", "Die Bilderstellung erfordert NEXORA OMNI V1.", "Hänge zum Bearbeiten eines Bildes nur Bilddateien an.", "Anhänge erfordern NEXORA ONE+ oder NEXORA OMNI V1.", "Die Websuche erfordert NEXORA OMNI V1.", "Anhänge erfordern ein PRO-Abo oder höher.", "Die Websuche erfordert ein PRO-Abo oder höher.", "Die Generierung wurde vor der ersten Antwort gestoppt.", "Die Generierung ist fehlgeschlagen. Versuche es erneut.", "Zugriff auf diesen Chat verweigert.", "Die Gesamtgröße der Anhänge überschreitet das zulässige Limit.", "Ein Anhang ist ungültig oder wird nicht unterstützt.", "Ein interner Fehler ist aufgetreten. Versuche es später erneut.", "Das Modell braucht zu lange für die Antwort. Versuche es erneut.", "Alle Dienste sind vorübergehend nicht verfügbar. Versuche es in wenigen Augenblicken erneut.", "Die Bilderstellung dauert zu lange. Versuche es erneut.", "Beim Bilderstellungsdienst ist ein Fehler aufgetreten. Versuche es in wenigen Augenblicken erneut.", "Diese Anfrage kann nicht zur Bilderstellung verwendet werden. Versuche eine andere Beschreibung.", "Die Bilderstellung ist nach mehreren Versuchen fehlgeschlagen. Versuche es mit einer anderen Anfrage.", "Zu viele Anfragen. Versuche es später erneut.", "Die gesendete Anfrage ist ungültig.", "Die angehängten Dateien überschreiten die zulässige Größe.", "Willkommen zurück.", "Melde dich an, um zu deinem intelligenten Bereich zurückzukehren.", "Benutzername", "Beispiel: Alex", "E-Mail-Adresse", "du@beispiel.com", "Passwort", "Dein Passwort", "Passwort bestätigen", "Wiederhole dein Passwort", "Passwort vergessen?", "Anmelden", "Du hast noch kein Konto?", "Konto erstellen", "Zurück zur Anmeldung", "Erstelle dein Konto.", "Werde Teil von AITHER und entdecke NEXORA ONE.", "Wähle ein Passwort", "Mein Konto erstellen", "Du hast bereits ein Konto?", "Gib deine E-Mail-Adresse ein, um einen Link zum Zurücksetzen zu erhalten.", "Link senden", "Neues Passwort.", "Wähle ein neues Passwort für dein Konto.", "Neues Passwort", "Dein neues Passwort", "Passwort speichern", "Bitte gib deine E-Mail-Adresse ein.", "Das Passwort muss mindestens 8 Zeichen enthalten.", "Der Benutzername muss zwischen 2 und 32 Zeichen lang sein.", "Die beiden Passwörter stimmen nicht überein.", "Konto erstellt! Bestätige deine E-Mail-Adresse über dein Postfach, bevor du dich anmeldest.", "Wenn diese Adresse zu einem Konto gehört, wird eine E-Mail zum Zurücksetzen gesendet. Prüfe auch deinen Spam-Ordner.", "Dein Passwort wurde geändert. Du kannst dich jetzt anmelden.", "Abmeldung nicht möglich. Versuche es erneut.", "E-Mail-Adresse oder Passwort falsch.", "Zu dieser E-Mail-Adresse existiert bereits ein Konto.", "Das Passwort erfüllt die Sicherheitsanforderungen nicht.", "Bitte bestätige deine E-Mail-Adresse, bevor du dich anmeldest.", "Es wurden zu viele E-Mails gesendet. Versuche es später erneut.", "Die E-Mail konnte nicht gesendet werden. Prüfe die E-Mail-Konfiguration von Supabase.", "Registrierungen sind derzeit deaktiviert.", "Zu viele Versuche. Bitte warte einen Moment.", "Supabase ist nicht erreichbar. Prüfe deine Verbindung.", "Ein Fehler ist aufgetreten. Prüfe deine Angaben und versuche es erneut.", "Du kannst jetzt ein neues Passwort wählen.", "AITHER kann den Authentifizierungsdienst nicht initialisieren. Prüfe deine Verbindung und versuche es erneut.", "Erneut versuchen", "Entdecke das AITHER-Erlebnis.", "Zugang zu NEXORA ONE", "Chatverlauf", "Für die erweiterte Nutzung.", "Alles aus FREE", "Zugang zu erweiterten Modellen", "Websuche", "Anhänge", "Erweiterte Limits", "Das ultimative AITHER-Erlebnis.", "Alles aus PRO", "Zugang zu erweiterten Funktionen", "Bilderstellung", "Prioritäts-Support", "Melde dich an, um dein Abo anzusehen.", "Dein Abo konnte nicht abgerufen werden.", "Fehler beim Laden des Abos.", "Sitzung abgelaufen. Melde dich erneut an.", "Der Plan konnte nicht geändert werden.", "Dein FREE-Plan ist jetzt aktiv.", "Die PayPal-Zahlung konnte nicht gestartet werden.", "Ein Fehler ist aufgetreten.", "Wähle dein Erlebnis.", "Entdecke die Pläne, die deine Nutzung von AITHER unterstützen.", "Zahlungen werden über PayPal abgewickelt. Eine Zahlung muss vom Server bestätigt werden, bevor ein Plan aktiviert wird.", "Dein aktueller Plan", "Auswählen", "Zu FREE wechseln", "BELIEBT", "/ Monat", "Unterhaltung, Texte und Code", "Liest Fotos, PDFs und Sprache · bearbeitet Code", "Multimodal · Websuche · Bilder", "Schnell und leicht · erstellt Videos", "AITHER-Modelle", "Modelle werden geladen...", "Die Modelle konnten nicht geladen werden.", "Kein AITHER-Modell verfügbar.", "Prüfe deine Verbindung und versuche es erneut.", "Anhänge sind mit NEXORA ONE+ und NEXORA OMNI V1 verfügbar", "Die ausgewählten Dateien erfordern NEXORA ONE+ oder NEXORA OMNI V1.", "Dieses Video ist nicht mehr verfügbar.", "Video öffnen oder herunterladen", "Video herunterladen", "Die Videogenerierung ist fehlgeschlagen.", "Das Video braucht zu lange. Versuche es erneut.", "Die Videoerstellung ist fehlgeschlagen. Versuche es erneut.", "Anhänge sind mit NEXORA ONE+ und NEXORA OMNI V1 verfügbar.", "{0} bereitet dein Video vor. Das kann 1 bis 2 Minuten dauern.", "Bitte warten...", "Kostenlose Nutzung", "Maximale Limits", "Weiterleitung zu PayPal...", "AITHER — KI-Assistent", "Ich bin AITHER, dein KI-Assistent. NEXORA ONE ist das Modell, das dich beim Nachdenken, Lernen, Gestalten und Vorankommen begleitet.", "Machen wir mit unserem letzten Gespräch weiter.", "Guten Tag", "Guten Abend", "Guten Abend", "{0}. Sollen wir „{1}“ fortsetzen oder etwas Neues beginnen?", "{0}. Was möchtest du jetzt erkunden?", "Fortsetzen: {0}", "Bild heruntergeladen.", "Das Bild konnte nicht heruntergeladen werden.", "Teilen ist auf diesem Gerät nicht verfügbar. Nutze Herunterladen.", "Das Bild konnte nicht geteilt werden.", "Teilen", "Stoppen und Sprachnachricht senden", "Sprachnachricht senden", "Sprachnachricht zu lang. Versuche eine kürzere.", "Leere Aufnahme. Versuche es erneut.", "Sprachnachrichten erfordern NEXORA ONE+ oder NEXORA OMNI V1.", "Melde dich an, um eine Sprachnachricht zu senden.", "Warte auf die laufende Antwort, bevor du eine Sprachnachricht sendest.", "Sprachaufnahme ist auf diesem Gerät nicht verfügbar.", "Mikrofonzugriff verweigert.", "Die Aufnahme konnte nicht gestartet werden.", "Aufnahme läuft… tippe erneut auf das Mikrofon, um zu senden.", "{0} ist leer.", "{0} überschreitet das Limit von 10 MB.", "Löschung unterbrochen: {0}", "Keine Videogenerierung", "Um KI-Videos mit Ton zu entdecken.", "3 Videocredits / Monat", "5 Videocredits / Monat", "12 Videocredits / Monat", "30 Videocredits / Monat", "8-sekündige Videos mit Ton", "720p-Qualität", "PRO wählen", "ULTRA wählen", "PREMIUM wählen", "STUDIO wählen", "Für regelmäßiges Erstellen.", "Das beste Preis-Leistungs-Verhältnis für Videos.", "Alles aus ULTRA", "Alles aus PREMIUM", "Für intensive Creator.", "1 Credit = 1 generiertes Video. Credits erneuern sich jeden Monat und werden nicht in den nächsten Monat übertragen. Zahlungen werden über PayPal abgewickelt. Eine Zahlung muss vom Server bestätigt werden, bevor ein Plan aktiviert wird."],"it": ["AITHER — Intelligenza artificiale", "Home di AITHER", "Chiudi il menu", "Nuova chat", "Cerca", "Recenti", "Le tue chat appariranno qui.", "Scopri i piani", "Utente", "Apri il menu", "Seleziona un modello", "Ciao", "Cosa ti piacerebbe esplorare oggi?", "Sono NEXORA ONE. Sono pronto ad aiutarti a riflettere, imparare, creare e andare avanti.", "Imparare", "Capire nuove idee", "Creare", "Dare vita alle tue idee", "Esplorare", "Analizzare nuove possibilità", "Scrivere", "Redigere e perfezionare", "sta pensando", "Scrivi il tuo messaggio...", "Il tuo messaggio", "Aggiungi un file", "Ricerca web", "Dettatura vocale", "Invia messaggio", "Le risposte dell'IA possono contenere errori. Verifica le informazioni importanti.", "Account AITHER", "Il mio account", "Abbonamento e crediti", "Impostazioni", "Aiuto e assistenza", "Esci", "Cerca chat", "Chiudi", "Cerca nelle tue chat...", "Impossibile salvare le preferenze su questo dispositivo.", "Personalizza la tua esperienza con AITHER", "Account", "Nome del profilo", "Il tuo nome visualizzato", "Salva il nome", "Intelligenza artificiale", "Modello selezionato", "Modello attualmente usato nelle tue chat", "Preferenze", "Dimensione del testo", "Piccola", "Normale", "Grande", "Invia con Invio", "Premi Invio per inviare un messaggio", "Suggerimenti per le chat", "Mostra suggerimenti nella schermata iniziale", "Riduci le animazioni", "Limita le animazioni dell'interfaccia", "Il tuo abbonamento", "Consulta il tuo piano e i tuoi crediti", "Aggiorna", "Caricamento delle informazioni dell'account...", "Gestisci il mio abbonamento", "Dati e cronologia", "Esporta le mie chat", "Scarica una copia JSON della cronologia locale", "Esporta", "Cancella la cronologia locale", "Elimina le chat salvate su questo dispositivo", "Cancella", "Sicurezza", "Reimposta la password", "Ricevi un link di reimpostazione via e-mail", "Reimposta", "Disconnetti tutte le sessioni", "Chiudi le sessioni attive del tuo account", "Disconnetti", "Elimina definitivamente il mio account", "Questa operazione è irreversibile", "Elimina", "App", "Installa AITHER", "Installa l'app sul tuo dispositivo, se disponibile", "Installa", "Versione dell'app", "Verifica", "Assistenza e informazioni", "Centro assistenza", "Contatta il team di AITHER via e-mail o WhatsApp", "Assistenza", "Condizioni d'uso", "Consulta", "Informativa sulla privacy", "Nome non impostato", "Accedi per modificare il tuo profilo.", "Nome non valido.", "Impossibile modificare il nome.", "Nome aggiornato.", "Impossibile caricare le informazioni sull'abbonamento.", "Esportazione completata.", "Eliminare la cronologia locale da questo dispositivo? Questa operazione è irreversibile.", "Cronologia locale eliminata.", "Impossibile inviare il link.", "Link di reimpostazione inviato.", "Disconnettere tutte le sessioni di questo account?", "Disconnessione non riuscita.", "Eliminare definitivamente il tuo account AITHER e i dati associati? Questa operazione è irreversibile.", "Per confermare, scrivi SUPPRIMER (la parola francese per «elimina»).", "Eliminazione annullata.", "Account eliminato.", "Eliminazione interrotta. Nessuna conferma ricevuta.", "L'installazione non è disponibile su questo dispositivo.", "Installazione avviata.", "Aggiornamento disponibile", "Versione", "nuova", "disponibile.", "Aggiorna", "Aggiornato · v{0}", "Verifica in corso...", "La tua app è aggiornata.", "Impossibile verificare. Riprova più tardi.", "Aggiornamento in corso...", "Ricarica la pagina per verificare la nuova versione.", "Impossibile applicare l'aggiornamento.", "La gestione dell'abbonamento non è disponibile.", "✅ Pagamento riuscito! Sincronizzazione del tuo account...", "Piano aggiornato!", "❌ Pagamento annullato. Nessun importo è stato addebitato.", "Attiva o disattiva la ricerca web", "La ricerca web è disponibile con NEXORA OMNI V1", "Aggiungi file", "Gli allegati sono disponibili con NEXORA OMNI V1 e NEXORA ONE+", "Impossibile salvare la cronologia.", "Cronologia cloud non disponibile: la copia locale resta accessibile.", "Impossibile eliminare dal cloud. Riprova.", "Chat eliminata.", "Eliminare questa chat?", "Preparazione del tuo spazio...", "Impossibile caricare la schermata iniziale.", "Come posso aiutarti oggi?", "File allegati", "Mostra il codice completo", "Copia il codice", "Ingrandisci il codice", "Altre opzioni", "Scarica il file", "Codice copiato.", "Impossibile copiare il codice.", "Download del codice avviato.", "Codice completo", "Copia", "Scarica", "File allegato", "Immagine generata da NEXORA OMNI V1", "Impossibile mostrare l'immagine generata.", "Consenti i pop-up per ingrandire l'immagine.", "Immagine generata da AITHER", "Impossibile riprodurre il video generato.", "Apri la fonte", "Tu", "Rigenera la risposta", "Rigenera", "Copia la risposta", "Risposta copiata.", "Chat non trovata.", "Nessuna chat attiva.", "Interrompi la generazione", "Interruzione richiesta.", "I file allegati sono stati rimossi: questo modello non supporta gli allegati.", "I file selezionati richiedono NEXORA OMNI V1 o NEXORA ONE+.", "File non valido.", "Il file è vuoto.", "Ogni file deve pesare al massimo 10 MB.", "Gli allegati sono riservati a NEXORA OMNI V1 e NEXORA ONE+.", "Massimo 5 file per messaggio.", "La tua sessione è scaduta. Accedi di nuovo.", "Sessione non valida. Accedi di nuovo.", "Limite di richieste raggiunto. Riprova più tardi.", "La generazione non è riuscita.", "La descrizione dell'immagine è vuota.", "La descrizione dell'immagine supera il limite consentito.", "Limite di generazione raggiunto. Riprova più tardi.", "La generazione dell'immagine non è riuscita.", "Immagine generata da NEXORA OMNI V1.", "Impossibile avviare la generazione del video.", "La generazione del video non è riuscita sul server.", "La generazione del video ha richiesto troppo tempo. Riprova più tardi.", "Gli allegati sono disponibili solo con NEXORA OMNI V1 e NEXORA ONE+.", "Massimo 5 file.", "La dimensione totale dei file non deve superare 20 MB.", "Un allegato non è valido.", "La generazione di immagini richiede NEXORA OMNI V1. Seleziona questo modello per continuare.", "La generazione di video richiede OMNI V1.lite. Seleziona questo modello per continuare.", "Caricamento dei file...", "OMNI V1.lite sta preparando il tuo video (può richiedere da 1 a 2 minuti)...", "NEXORA OMNI sta preparando la tua immagine...", "Generazione interrotta.", "Accedi per rigenerare questa risposta.", "Solo l'ultima risposta può essere rigenerata.", "Questa risposta non può essere rigenerata.", "La rigenerazione dei messaggi con allegati non è ancora disponibile.", "Gli allegati richiedono NEXORA OMNI V1 o NEXORA ONE+.", "La ricerca web è riservata a NEXORA OMNI V1.", "Ricerca web attivata.", "Ricerca web disattivata.", "🎤 Registrazione in corso... Parla ora, tocca di nuovo per inviare.", "Impossibile accedere al microfono.", "Parla più a lungo, almeno 1 secondo.", "Messaggio vocale troppo breve o vuoto. Riprova parlando più forte e più a lungo.", "Impossibile inviare il messaggio vocale.", "Il centro assistenza sarà presto disponibile.", "Servizio di disconnessione non disponibile.", "Disconnessione effettuata.", "Impossibile disconnetterti.", "Le impostazioni non sono disponibili.", "La gestione dell'account non è disponibile.", "Gli abbonamenti non sono disponibili.", "Nessun risultato trovato.", "Impossibile caricare il tuo spazio AITHER.", "Il servizio di autenticazione non è disponibile.", "Impossibile verificare la tua sessione.", "Lingua", "Lingua dell'interfaccia", "Cerca una lingua", "Piano {0}", "Formato non supportato: {0}.", "Caricamento di {0} non riuscito: {1}", "Accedi per usare {0}.", "Impossibile contattare {0}.", "Nuova risposta in «{0}».", "Impossibile generare la risposta in «{0}».", "Impossibile aprire il centro assistenza.", "Impossibile aprire le condizioni d'uso.", "Impossibile aprire l'informativa sulla privacy.", "Piano dell'account: {0}. Informazioni aggiornate.", "Piano dell'account: {0}. Dettagli dei crediti non disponibili.", "Indirizzo e-mail non disponibile.", "Sessione utente non trovata.", "Aggiornamento disponibile (v{0})", "È disponibile un aggiornamento ({0}).", "Sessione non disponibile.", "Fonte web", "Copia non disponibile.", "Servizio di autenticazione non disponibile.", "Errore del server ({0}).", "OMNI V1.lite (Video: {0}s)...", "Errore nel monitoraggio del video ({0}).", "Hai raggiunto la tua quota di messaggi. Riprova tra {0}.", "Un messaggio supera la dimensione consentita.", "Il messaggio è vuoto.", "Questo modello AITHER non è disponibile.", "{0} richiede un abbonamento {1} o ULTRA.", "{0} richiede un abbonamento {1} o superiore.", "Limite raggiunto. Riprova più tardi.", "La generazione di immagini richiede un abbonamento PRO o superiore.", "Descrivi l'immagine da generare o modificare.", "La generazione di immagini richiede NEXORA OMNI V1.", "Per modificare un'immagine, allega solo file immagine.", "Gli allegati richiedono NEXORA ONE+ o NEXORA OMNI V1.", "La ricerca web richiede NEXORA OMNI V1.", "Gli allegati richiedono un abbonamento PRO o superiore.", "La ricerca web richiede un abbonamento PRO o superiore.", "La generazione è stata interrotta prima della prima risposta.", "La generazione non è riuscita. Riprova.", "Accesso negato a questa chat.", "La dimensione totale degli allegati supera il limite consentito.", "Un allegato non è valido o non è supportato.", "Si è verificato un errore interno. Riprova più tardi.", "Il modello impiega troppo tempo a rispondere. Riprova.", "Tutti i servizi sono temporaneamente non disponibili. Riprova tra qualche istante.", "La generazione dell'immagine richiede troppo tempo. Riprova.", "Il servizio di generazione immagini ha riscontrato un errore. Riprova tra qualche istante.", "Questa richiesta non può essere usata per generare un'immagine. Prova con un'altra descrizione.", "La generazione dell'immagine non è riuscita dopo diversi tentativi. Prova con un'altra richiesta.", "Troppe richieste. Riprova più tardi.", "La richiesta inviata non è valida.", "I file allegati superano la dimensione consentita.", "Bentornato.", "Accedi per tornare al tuo spazio intelligente.", "Nome utente", "Esempio: Alex", "Indirizzo e-mail", "tu@esempio.com", "Password", "La tua password", "Conferma la tua password", "Ripeti la tua password", "Password dimenticata?", "Accedi", "Non hai ancora un account?", "Crea un account", "Torna all'accesso", "Crea il tuo account.", "Unisciti ad AITHER e scopri NEXORA ONE.", "Scegli una password", "Crea il mio account", "Hai già un account?", "Inserisci il tuo indirizzo e-mail per ricevere un link di reimpostazione.", "Invia il link", "Nuova password.", "Scegli una nuova password per il tuo account.", "Nuova password", "La tua nuova password", "Salva la password", "Inserisci il tuo indirizzo e-mail.", "La password deve contenere almeno 8 caratteri.", "Il nome utente deve contenere tra 2 e 32 caratteri.", "Le due password non coincidono.", "Account creato! Controlla la tua casella e-mail per confermare l'indirizzo prima di accedere.", "Se questo indirizzo corrisponde a un account, verrà inviata un'e-mail di reimpostazione. Controlla anche la cartella spam.", "La tua password è stata modificata. Ora puoi accedere.", "Impossibile disconnetterti. Riprova.", "Indirizzo e-mail o password errati.", "Questo indirizzo e-mail ha già un account.", "La password non rispetta i requisiti di sicurezza.", "Conferma il tuo indirizzo e-mail prima di accedere.", "Sono state inviate troppe e-mail. Riprova più tardi.", "Impossibile inviare l'e-mail. Controlla la configurazione e-mail di Supabase.", "Le registrazioni sono attualmente disattivate.", "Troppi tentativi. Attendi un momento.", "Impossibile contattare Supabase. Controlla la tua connessione.", "Si è verificato un errore. Controlla i tuoi dati e riprova.", "Ora puoi scegliere una nuova password.", "AITHER non riesce a inizializzare il servizio di autenticazione. Controlla la tua connessione e riprova.", "Riprova", "Scopri l'esperienza AITHER.", "Accesso a NEXORA ONE", "Cronologia delle chat", "Per un utilizzo più avanzato.", "Tutto di FREE", "Accesso ai modelli avanzati", "Ricerca web", "Allegati", "Limiti ampliati", "La migliore esperienza AITHER.", "Tutto di PRO", "Accesso alle funzioni avanzate", "Generazione di immagini", "Assistenza prioritaria", "Accedi per consultare il tuo abbonamento.", "Impossibile recuperare il tuo abbonamento.", "Errore durante il caricamento dell'abbonamento.", "Sessione scaduta. Accedi di nuovo.", "Impossibile modificare il piano.", "Il tuo piano FREE è ora attivo.", "Impossibile avviare il pagamento con PayPal.", "Si è verificato un errore.", "Scegli la tua esperienza.", "Scopri i piani pensati per accompagnare il tuo utilizzo di AITHER.", "I pagamenti sono elaborati da PayPal. Un pagamento deve essere confermato dal server prima dell'attivazione di un piano.", "Il tuo piano attuale", "Scegli", "Passa a FREE", "POPOLARE", "/ mese", "Conversazione, scrittura e codice", "Legge foto, PDF e voce · modifica il codice", "Multimodale · ricerca web · immagini", "Veloce e leggero · genera video", "Modelli AITHER", "Caricamento dei modelli...", "Impossibile caricare i modelli.", "Nessun modello AITHER disponibile.", "Controlla la tua connessione e riprova.", "Gli allegati sono disponibili con NEXORA ONE+ e NEXORA OMNI V1", "I file selezionati richiedono NEXORA ONE+ o NEXORA OMNI V1.", "Questo video non è più disponibile.", "Apri o scarica il video", "Scarica il video", "La generazione del video non è riuscita.", "Il video richiede troppo tempo. Riprova.", "La creazione del video non è riuscita. Riprova.", "Gli allegati sono disponibili con NEXORA ONE+ e NEXORA OMNI V1.", "{0} sta preparando il tuo video. Possono volerci da 1 a 2 minuti.", "Attendi...", "Uso gratuito", "Limiti massimi", "Reindirizzamento a PayPal...", "AITHER — Assistente IA", "Sono AITHER, il tuo assistente IA. NEXORA ONE è il modello che ti accompagna per riflettere, imparare, creare e andare avanti.", "Riprendiamo la nostra ultima conversazione.", "Buon pomeriggio", "Buonasera", "Buonasera", "{0}. Riprendiamo «{1}» o partiamo con qualcos'altro?", "{0}. Cosa vuoi esplorare adesso?", "Riprendi: {0}", "Immagine scaricata.", "Impossibile scaricare l'immagine.", "La condivisione non è disponibile su questo dispositivo. Usa Scarica.", "Impossibile condividere l'immagine.", "Condividi", "Interrompi e invia il messaggio vocale", "Invia un messaggio vocale", "Messaggio vocale troppo lungo. Prova con uno più breve.", "Registrazione vuota. Riprova.", "I messaggi vocali richiedono NEXORA ONE+ o NEXORA OMNI V1.", "Accedi per inviare un messaggio vocale.", "Attendi la risposta in corso prima di inviare un messaggio vocale.", "La registrazione vocale non è disponibile su questo dispositivo.", "Accesso al microfono negato.", "Impossibile avviare la registrazione.", "Registrazione in corso… tocca di nuovo il microfono per inviare.", "{0} è vuoto.", "{0} supera il limite di 10 MB.", "Eliminazione interrotta: {0}", "Nessuna generazione video", "Per scoprire i video IA con audio.", "3 crediti video / mese", "5 crediti video / mese", "12 crediti video / mese", "30 crediti video / mese", "Video di 8 secondi con audio", "Qualità 720p", "Scegli PRO", "Scegli ULTRA", "Scegli PREMIUM", "Scegli STUDIO", "Per creare regolarmente.", "Il miglior rapporto prezzo / video.", "Tutto ULTRA", "Tutto PREMIUM", "Per i creatori intensivi.", "1 credito = 1 video generato. I crediti si rinnovano ogni mese e non vengono riportati al mese successivo. I pagamenti sono gestiti da PayPal. Un pagamento deve essere confermato dal server prima dell'attivazione di un piano."],"zh": ["AITHER — 人工智能", "AITHER 首页", "关闭菜单", "新对话", "搜索", "最近", "你的对话将显示在这里。", "查看方案", "用户", "打开菜单", "选择模型", "你好", "今天想探索点什么？", "我是 NEXORA ONE。我随时准备帮你思考、学习、创作并不断前进。", "学习", "理解新想法", "创作", "让你的想法变为现实", "探索", "分析新的可能性", "写作", "撰写与润色", "正在思考", "输入你的消息...", "你的消息", "添加文件", "网页搜索", "语音输入", "发送消息", "AI 的回答可能包含错误，请核实重要信息。", "AITHER 账户", "我的账户", "订阅与额度", "设置", "帮助与支持", "退出登录", "搜索对话", "关闭", "在你的对话中搜索...", "无法在此设备上保存偏好设置。", "个性化你的 AITHER 体验", "账户", "个人资料名称", "你的显示名称", "保存名称", "人工智能", "已选模型", "你的对话当前使用的模型", "偏好设置", "文字大小", "小", "标准", "大", "按 Enter 发送", "按 Enter 键发送消息", "对话建议", "在主屏幕上显示建议", "减少动画", "限制界面动画", "你的订阅", "查看你的方案和额度", "刷新", "正在加载账户信息...", "管理我的订阅", "数据与历史记录", "导出我的对话", "下载本地历史记录的 JSON 副本", "导出", "清除本地历史记录", "删除保存在此设备上的对话", "清除", "安全", "重置密码", "通过电子邮件接收重置链接", "重置", "退出所有会话", "关闭你账户上的所有活跃会话", "退出", "永久删除我的账户", "此操作无法撤销", "删除", "应用", "安装 AITHER", "如果可用，将应用安装到你的设备上", "安装", "应用版本", "检查", "支持与信息", "帮助中心", "通过电子邮件或 WhatsApp 联系 AITHER 团队", "支持", "使用条款", "查看", "隐私政策", "未设置名称", "登录后才能编辑你的资料。", "名称无效。", "无法修改名称。", "名称已更新。", "无法加载订阅信息。", "导出完成。", "要删除此设备上的本地历史记录吗？此操作无法撤销。", "本地历史记录已删除。", "无法发送链接。", "重置链接已发送。", "要退出此账户的所有会话吗？", "退出失败。", "要永久删除你的 AITHER 账户及相关数据吗？此操作无法撤销。", "请输入 SUPPRIMER 以确认（法语，意为“删除”）。", "已取消删除。", "账户已删除。", "删除已中断，未收到确认。", "此设备不支持安装。", "已开始安装。", "有可用更新", "版本", "新", "可用。", "更新", "已是最新 · v{0}", "正在检查...", "你的应用已是最新版本。", "无法检查更新，请稍后再试。", "正在更新...", "请刷新页面以检查新版本。", "无法应用更新。", "订阅管理暂不可用。", "✅ 支付成功！正在同步你的账户...", "方案已更新！", "❌ 支付已取消，未扣除任何费用。", "开启或关闭网页搜索", "NEXORA OMNI V1 支持网页搜索", "添加文件", "NEXORA OMNI V1 和 NEXORA ONE+ 支持附件", "无法保存历史记录。", "云端历史记录不可用：本地副本仍可访问。", "无法从云端删除，请重试。", "对话已删除。", "要删除此对话吗？", "正在准备你的空间...", "无法加载主屏幕。", "今天我能帮你什么？", "附件", "显示完整代码", "复制代码", "放大代码", "更多选项", "下载文件", "代码已复制。", "无法复制代码。", "已开始下载代码。", "完整代码", "复制", "下载", "附件", "由 NEXORA OMNI V1 生成的图片", "无法显示生成的图片。", "请允许弹出窗口以放大图片。", "由 AITHER 生成的图片", "无法播放生成的视频。", "打开来源", "你", "重新生成回答", "重新生成", "复制回答", "回答已复制。", "未找到对话。", "没有活跃的对话。", "停止生成", "已请求停止。", "已移除附件：此模型不支持附件。", "所选文件需要 NEXORA OMNI V1 或 NEXORA ONE+。", "文件无效。", "文件为空。", "每个文件不得超过 10 MB。", "附件仅限 NEXORA OMNI V1 和 NEXORA ONE+ 使用。", "每条消息最多 5 个文件。", "你的会话已过期，请重新登录。", "会话无效，请重新登录。", "已达到请求上限，请稍后再试。", "生成失败。", "图片描述为空。", "图片描述超出允许的长度。", "已达到生成上限，请稍后再试。", "图片生成失败。", "由 NEXORA OMNI V1 生成的图片。", "无法开始生成视频。", "服务器上的视频生成失败。", "视频生成耗时过长，请稍后再试。", "附件仅支持 NEXORA OMNI V1 和 NEXORA ONE+。", "最多 5 个文件。", "文件总大小不得超过 20 MB。", "有一个附件无效。", "生成图片需要 NEXORA OMNI V1，请选择该模型后继续。", "生成视频需要 OMNI V1.lite，请选择该模型后继续。", "正在上传文件...", "OMNI V1.lite 正在准备你的视频（可能需要 1 到 2 分钟）...", "NEXORA OMNI 正在准备你的图片...", "已停止生成。", "请登录后重新生成此回答。", "只能重新生成最后一条回答。", "无法重新生成此回答。", "暂不支持重新生成带附件的消息。", "附件需要 NEXORA OMNI V1 或 NEXORA ONE+。", "网页搜索仅限 NEXORA OMNI V1 使用。", "网页搜索已开启。", "网页搜索已关闭。", "🎤 正在录音... 现在请说话，再次点击即可发送。", "无法访问麦克风。", "请说久一点，至少 1 秒。", "语音消息太短或为空。请重试，并提高音量、延长时间。", "无法发送语音消息。", "帮助中心即将上线。", "退出登录服务不可用。", "已退出登录。", "无法退出登录。", "设置不可用。", "账户管理不可用。", "订阅功能不可用。", "未找到结果。", "无法加载你的 AITHER 空间。", "身份验证服务不可用。", "无法验证你的会话。", "语言", "界面语言", "搜索语言", "{0} 方案", "不支持的格式：{0}。", "上传 {0} 失败：{1}", "请登录后使用 {0}。", "无法连接 {0}。", "“{0}”中有新回答。", "无法生成“{0}”中的回答。", "无法打开帮助中心。", "无法打开使用条款。", "无法打开隐私政策。", "账户方案：{0}。信息已更新。", "账户方案：{0}。额度详情不可用。", "电子邮件地址不可用。", "未找到用户会话。", "有可用更新（v{0}）", "有可用更新（{0}）。", "会话不可用。", "网页来源", "复制不可用。", "身份验证服务不可用。", "服务器错误（{0}）。", "OMNI V1.lite（视频：{0}s）...", "视频跟踪错误（{0}）。", "你已达到消息配额。请在 {0} 后重试。", "有一条消息超出允许的大小。", "消息为空。", "此 AITHER 模型不可用。", "{0} 需要 {1} 或 ULTRA 订阅。", "{0} 需要 {1} 或更高级别的订阅。", "已达到上限，请稍后再试。", "生成图片需要 PRO 或更高级别的订阅。", "请描述要生成或编辑的图片。", "生成图片需要 NEXORA OMNI V1。", "编辑图片时，请只附加图片文件。", "附件需要 NEXORA ONE+ 或 NEXORA OMNI V1。", "网页搜索需要 NEXORA OMNI V1。", "附件需要 PRO 或更高级别的订阅。", "网页搜索需要 PRO 或更高级别的订阅。", "生成在第一条回答之前被停止。", "生成失败，请重试。", "无权访问此对话。", "附件总大小超出允许的上限。", "有一个附件无效或不受支持。", "发生内部错误，请稍后再试。", "模型响应时间过长，请重试。", "所有服务暂时不可用，请稍后再试。", "图片生成耗时过长，请重试。", "图片生成服务出错，请稍后再试。", "此请求无法用于生成图片，请尝试其他描述。", "多次尝试后图片生成仍失败，请尝试其他请求。", "请求过多，请稍后再试。", "发送的请求无效。", "附件超出允许的大小。", "欢迎回来。", "登录以回到你的智能空间。", "用户名", "例如：Alex", "电子邮件地址", "you@example.com", "密码", "你的密码", "确认你的密码", "再次输入密码", "忘记密码？", "登录", "还没有账户？", "创建账户", "返回登录", "创建你的账户。", "加入 AITHER，探索 NEXORA ONE。", "设置密码", "创建我的账户", "已有账户？", "输入你的电子邮件地址，以接收重置链接。", "发送链接", "新密码。", "为你的账户设置新密码。", "新密码", "你的新密码", "保存密码", "请输入你的电子邮件地址。", "密码至少需要 8 个字符。", "用户名长度必须在 2 到 32 个字符之间。", "两次输入的密码不一致。", "账户已创建！请先查收邮件并确认你的邮箱地址，然后再登录。", "如果该地址对应一个账户，我们会发送一封重置邮件。请同时检查垃圾邮件文件夹。", "你的密码已修改，现在可以登录了。", "无法退出登录，请重试。", "电子邮件地址或密码不正确。", "该电子邮件地址已注册账户。", "密码不符合安全要求。", "请先确认你的电子邮件地址再登录。", "已发送过多邮件，请稍后再试。", "邮件发送失败。请检查 Supabase 的邮件配置。", "目前已关闭注册。", "尝试次数过多，请稍候。", "无法连接 Supabase，请检查你的网络连接。", "出错了。请检查你的信息后重试。", "现在你可以设置新密码了。", "AITHER 无法初始化身份验证服务。请检查你的网络连接后重试。", "重试", "探索 AITHER 的体验。", "使用 NEXORA ONE", "对话历史记录", "适合更进阶的使用。", "包含 FREE 的全部内容", "使用高级模型", "网页搜索", "附件", "更高的额度上限", "AITHER 的终极体验。", "包含 PRO 的全部内容", "使用高级功能", "图片生成", "优先支持", "请登录后查看你的订阅。", "无法获取你的订阅信息。", "加载订阅时出错。", "会话已过期，请重新登录。", "无法更改方案。", "你的 FREE 方案现已生效。", "无法发起 PayPal 支付。", "发生错误。", "选择你的体验。", "了解为你使用 AITHER 而设计的各种方案。", "付款由 PayPal 处理。付款须经服务器确认后，方案才会生效。", "你当前的方案", "选择", "切换到 FREE", "热门", "/ 月", "对话、写作与代码", "可读取照片、PDF 和语音 · 可编辑代码", "多模态 · 网页搜索 · 图片", "快速轻巧 · 可生成视频", "AITHER 模型", "正在加载模型...", "无法加载模型。", "没有可用的 AITHER 模型。", "请检查你的网络连接后重试。", "NEXORA ONE+ 和 NEXORA OMNI V1 支持附件", "所选文件需要 NEXORA ONE+ 或 NEXORA OMNI V1。", "此视频已不可用。", "打开或下载视频", "下载视频", "视频生成失败。", "视频耗时过长，请重试。", "视频创建失败，请重试。", "NEXORA ONE+ 和 NEXORA OMNI V1 支持附件。", "{0} 正在准备你的视频，可能需要 1 到 2 分钟。", "请稍候...", "免费使用", "最高额度上限", "正在跳转到 PayPal...", "AITHER — AI 助手", "我是 AITHER，你的 AI 助手。NEXORA ONE 是陪你思考、学习、创作并不断前进的模型。", "我们继续上次的对话吧。", "下午好", "晚上好", "晚上好", "{0}。要继续“{1}”，还是聊点别的？", "{0}。现在想探索点什么？", "继续：{0}", "图片已下载。", "无法下载图片。", "此设备不支持分享。请使用下载。", "无法分享图片。", "分享", "停止并发送语音消息", "发送语音消息", "语音消息太长，请发送较短的消息。", "录音为空，请重试。", "语音消息需要 NEXORA ONE+ 或 NEXORA OMNI V1。", "请登录后发送语音消息。", "请等待当前回答完成后再发送语音消息。", "此设备不支持语音录制。", "麦克风访问被拒绝。", "无法开始录音。", "正在录音… 再次点击麦克风即可发送。", "{0} 为空。", "{0} 超出 10 MB 的限制。", "删除已中断：{0}", "无视频生成", "探索带声音的 AI 视频。", "每月 3 个视频额度", "每月 5 个视频额度", "每月 12 个视频额度", "每月 30 个视频额度", "8 秒带声音视频", "720p 画质", "选择 PRO", "选择 ULTRA", "选择 PREMIUM", "选择 STUDIO", "适合经常创作。", "视频性价比最高。", "包含 ULTRA 全部内容", "包含 PREMIUM 全部内容", "适合高强度创作者。", "1 个额度 = 1 个生成的视频。额度每月刷新，不结转到下个月。付款通过 PayPal 处理。付款必须经服务器确认后才能激活套餐。"]};

    const EXPAND = {
        "Forfait {0}": ["Free", "Pro", "Ultra", "Premium", "Studio", "FREE", "PRO", "ULTRA", "PREMIUM", "STUDIO"]
    };

    const ATTRS = ["placeholder", "title", "aria-label", "alt"];
    const SKIP_TREE = [
        "script", "style", "noscript", "pre", "code", "kbd", "samp",
        "[contenteditable=\"true\"]", "[translate=\"no\"]", ".notranslate",
        "[data-no-i18n]", ".message-content"
    ].join(",");
    const SKIP_TEXT = SKIP_TREE + ",textarea";

    const ICON_CHECK = "<svg viewBox=\"0 0 20 20\" width=\"20\" height=\"20\" fill=\"none\" aria-hidden=\"true\"><path d=\"m4.5 10.5 3.6 3.6 7.4-8\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/></svg>";
    const ICON_SEARCH = "<svg viewBox=\"0 0 20 20\" fill=\"none\" aria-hidden=\"true\"><circle cx=\"9\" cy=\"9\" r=\"5.5\" stroke=\"currentColor\" stroke-width=\"1.7\"/><path d=\"m13.2 13.2 3.3 3.3\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\"/></svg>";

    const ICON_GLOBE = "<svg viewBox=\"0 0 20 20\" width=\"16\" height=\"16\" fill=\"none\" aria-hidden=\"true\"><circle cx=\"10\" cy=\"10\" r=\"7.3\" stroke=\"currentColor\" stroke-width=\"1.6\"/><path d=\"M2.7 10h14.6M10 2.7c2 2.1 3 4.5 3 7.3s-1 5.2-3 7.3c-2-2.1-3-4.5-3-7.3s1-5.2 3-7.3Z\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linejoin=\"round\"/></svg>";
    const ICON_CHEVRON_SMALL = "<svg viewBox=\"0 0 20 20\" width=\"14\" height=\"14\" fill=\"none\" aria-hidden=\"true\"><path d=\"m5.5 8 4.5 4.5L14.5 8\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/></svg>";

    const compiled = new Map();
    const textState = new WeakMap();
    const attrState = new WeakMap();

    let current = SOURCE_LANG;
    let active = null;
    let observer = null;
    let picker = null;
    let isOpen = false;
    let closeTimer = null;
    let lastTrigger = null;
    let choosing = false;
    let displayNames = null;
    let displayNamesFor = "";
    let authButton = null;
    let authScreenEl = null;
    let authWatcher = null;

    const norm = value => String(value).replace(/[’‘]/g, "'").replace(/…/g, "...").replace(/\s+/g, " ").trim();
    const escapeRe = value => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const fold = value => String(value).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const escapeHtml = value => String(value).replace(/[&<>"']/g, c => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"
    }[c]));

    function getMeta(code) {
        return LANGUAGES.find(language => language.code === code) || null;
    }

    /* ---------- Dictionnaires ---------- */

    function compile(code) {
        if (compiled.has(code)) return compiled.get(code);

        const pack = PACKS[code];
        if (!pack) return null;

        const map = new Map();
        const templates = [];

        SOURCE.forEach((source, index) => {
            const output = pack[index];
            if (!source || !output) return;

            if (EXPAND[source]) {
                for (const word of EXPAND[source]) {
                    map.set(norm(source.replace("{0}", word)), output.replace("{0}", word));
                }
                return;
            }

            if (/\{\d+\}/.test(source)) {
                const order = [];
                const pattern = escapeRe(source).replace(/\\\{(\d+)\\\}/g, (_, n) => {
                    order.push(Number(n));
                    return "(.+?)";
                });

                templates.push({ re: new RegExp("^" + pattern + "$"), output, order });
                return;
            }

            map.set(norm(source), output);
        });

        templates.sort((a, b) => b.re.source.length - a.re.source.length);

        const entry = { map, templates };
        compiled.set(code, entry);
        return entry;
    }

    function translatePart(part) {
        const exact = active.map.get(norm(part));
        if (exact !== undefined) return exact;

        for (let i = part.length - 1; i > 0; i--) {
            if (part[i] !== "," && part[i] !== " ") continue;

            const head = active.map.get(norm(part.slice(0, i)));
            if (head !== undefined) return head + part.slice(i);
        }

        return part;
    }

    function lookup(key) {
        if (!active || !key) return null;

        const direct = active.map.get(key);
        if (direct !== undefined) return direct;
        if (key.length > 260) return null;

        for (const template of active.templates) {
            const match = template.re.exec(key);
            if (!match) continue;

            return template.output.replace(/\{(\d+)\}/g, (_, n) => {
                const position = template.order.indexOf(Number(n));
                return translatePart(position >= 0 ? match[position + 1] : "");
            });
        }

        return null;
    }

    function translate(message) {
        if (typeof message !== "string" || !active) return message;
        const hit = lookup(norm(message));
        return hit == null ? message : hit;
    }

    /* ---------- Traduction du DOM ---------- */

    function processTextNode(node) {
        const parent = node.parentElement;
        if (!parent || parent.closest(SKIP_TEXT)) return;

        const value = node.nodeValue;
        if (!value || !/\S/.test(value)) return;

        const state = textState.get(node);
        const ours = Boolean(state && value === state.out);
        const source = ours ? state.src : value;
        const translated = active ? lookup(norm(source)) : null;

        if (translated == null) {
            if (ours && value !== state.src) node.nodeValue = state.src;
            if (state) textState.delete(node);
            return;
        }

        const lead = source.match(/^\s*/)[0];
        const trail = source.match(/\s*$/)[0];
        const out = lead + translated + trail;

        if (value !== out) node.nodeValue = out;
        textState.set(node, { src: source, out });
    }

    function processAttributes(element) {
        if (element.closest(SKIP_TREE)) return;

        for (const attr of ATTRS) {
            if (!element.hasAttribute(attr)) continue;

            const value = element.getAttribute(attr);
            let states = attrState.get(element);
            const state = states && states[attr];
            const ours = Boolean(state && value === state.out);
            const source = ours ? state.src : value;
            const translated = active && /\S/.test(source) ? lookup(norm(source)) : null;

            if (translated == null) {
                if (ours && value !== state.src) element.setAttribute(attr, state.src);
                if (state) delete states[attr];
                continue;
            }

            if (value !== translated) element.setAttribute(attr, translated);

            if (!states) {
                states = {};
                attrState.set(element, states);
            }

            states[attr] = { src: source, out: translated };
        }
    }

    function processTree(root) {
        if (!root) return;

        if (root.nodeType === 3) {
            processTextNode(root);
            return;
        }

        if (root.nodeType !== 1) return;
        if (root.closest(SKIP_TREE)) return;

        processAttributes(root);

        const walker = document.createTreeWalker(
            root,
            NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
            {
                acceptNode(node) {
                    return node.nodeType === 1 && node.matches(SKIP_TREE)
                        ? NodeFilter.FILTER_REJECT
                        : NodeFilter.FILTER_ACCEPT;
                }
            }
        );

        let node;

        while ((node = walker.nextNode())) {
            if (node.nodeType === 3) processTextNode(node);
            else processAttributes(node);
        }
    }

    const OBSERVE = {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: ATTRS
    };

    function onMutations(records) {
        observer.disconnect();

        try {
            for (const record of records) {
                if (record.type === "childList") {
                    record.addedNodes.forEach(processTree);
                } else if (record.type === "characterData") {
                    processTextNode(record.target);
                } else if (record.type === "attributes" && record.target.nodeType === 1) {
                    processAttributes(record.target);
                }
            }
        } finally {
            observer.observe(document.documentElement, OBSERVE);
        }
    }

    function applyAll() {
        if (observer) observer.disconnect();

        processTree(document.documentElement);

        if (current !== SOURCE_LANG) {
            if (!observer) observer = new MutationObserver(onMutations);
            observer.observe(document.documentElement, OBSERVE);
        }
    }

    /* ---------- Langue active ---------- */

    function getLanguage() {
        return current;
    }

    function setLanguage(code, options = {}) {
        const meta = getMeta(code);
        if (!meta) return false;

        const pack = code === SOURCE_LANG ? null : compile(code);
        if (code !== SOURCE_LANG && !pack) return false;

        current = code;
        active = pack;

        const root = document.documentElement;
        root.lang = meta.html || code;
        root.dir = "ltr";
        root.dataset.language = code;

        if (options.persist !== false) {
            try {
                localStorage.setItem(STORAGE_KEY, code);
            } catch {
                /* stockage indisponible : la langue ne sera pas mémorisée */
            }
        }

        applyAll();
        refreshState();

        window.dispatchEvent(new CustomEvent("aither:language-change", {
            detail: { language: code }
        }));

        return true;
    }

    function readSaved() {
        try {
            const saved = localStorage.getItem(STORAGE_KEY);
            return saved && getMeta(saved) ? saved : null;
        } catch {
            return null;
        }
    }

    /* ---------- Fenêtres natives et requête d'accueil ---------- */

    ["alert", "confirm", "prompt"].forEach(name => {
        const original = window[name];
        if (typeof original !== "function") return;

        window[name] = function (message, ...rest) {
            return original.call(window, translate(message), ...rest);
        };
    });

    if (typeof window.fetch === "function") {
        const nativeFetch = window.fetch.bind(window);

        window.fetch = function (input, init) {
            try {
                if (
                    current !== SOURCE_LANG &&
                    init &&
                    typeof init.body === "string" &&
                    init.body.includes("\"welcome\"")
                ) {
                    const url = typeof input === "string" ? input : (input && input.url) || "";

                    if (url.includes("/api/chat")) {
                        const body = JSON.parse(init.body);

                        if (body && body.action === "welcome") {
                            body.language = getMeta(current).english;
                            init = { ...init, body: JSON.stringify(body) };
                        }
                    }
                }
            } catch {
                /* on laisse passer la requête telle quelle */
            }

            return nativeFetch(input, init);
        };
    }

    /* ---------- Sélecteur de langue ---------- */

    function injectStyles() {
        if (document.getElementById("aitherI18nStyles")) return;

        const style = document.createElement("style");
        style.id = "aitherI18nStyles";

        style.textContent = `
            .aither-lang-trigger{box-sizing:border-box;display:flex;align-items:center;justify-content:space-between;gap:16px;width:calc(100% + 32px);margin:-16px;padding:16px;border:0;border-radius:13px;background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer;transition:background .2s}
            .aither-lang-trigger:hover{background:rgba(255,255,255,.035)}
            .aither-lang-trigger:focus-visible{outline:2px solid #8063ed;outline-offset:-2px}
            .aither-lang-current{display:inline-flex;align-items:center;gap:6px;flex-shrink:0;padding:8px 8px 8px 12px;border:1px solid rgba(255,255,255,.12);border-radius:9px;background:rgba(255,255,255,.07);color:#fff;font-size:12px;font-weight:600;white-space:nowrap;transition:background .2s}
            .aither-lang-trigger:hover .aither-lang-current{background:rgba(255,255,255,.13)}
            .aither-lang-current svg{color:#92939d}
            .aither-lang-overlay{box-sizing:border-box;position:fixed;inset:0;z-index:10050;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(4,4,8,.66);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);opacity:0;transition:opacity .2s ease}
            .aither-lang-overlay[hidden]{display:none}
            .aither-lang-overlay.open{opacity:1}
            .aither-lang-panel{box-sizing:border-box;display:flex;flex-direction:column;width:min(420px,100%);max-height:min(640px,86vh);overflow:hidden;background:#111217;color:#f4f4f6;border:1px solid rgba(255,255,255,.09);border-radius:20px;box-shadow:0 25px 90px rgba(0,0,0,.55);font-family:inherit;transform:translateY(16px) scale(.98);transition:transform .26s cubic-bezier(.22,.9,.3,1)}
            .aither-lang-overlay.open .aither-lang-panel{transform:none}
            .aither-lang-grabber{display:none;flex-shrink:0;width:38px;height:4px;margin:9px auto 0;border-radius:4px;background:rgba(255,255,255,.2)}
            .aither-lang-header{display:flex;flex-shrink:0;align-items:center;justify-content:space-between;padding:18px 20px 12px}
            .aither-lang-title{margin:0;font-size:18px;font-weight:700;color:#f4f4f6}
            .aither-lang-close{width:36px;height:36px;border:0;border-radius:10px;background:rgba(255,255,255,.07);color:#fff;font-size:21px;line-height:1;cursor:pointer;transition:background .2s}
            .aither-lang-close:hover{background:rgba(255,255,255,.13)}
            .aither-lang-close:focus-visible{outline:2px solid #8063ed;outline-offset:2px}
            .aither-lang-search{position:relative;flex-shrink:0;margin:0 16px 8px}
            .aither-lang-search svg{position:absolute;left:13px;top:50%;width:18px;height:18px;transform:translateY(-50%);color:#7d7e89;pointer-events:none}
            .aither-lang-input{box-sizing:border-box;width:100%;height:44px;padding:0 14px 0 40px;border:1px solid rgba(255,255,255,.12);border-radius:12px;background:#191a21;color:#fff;font:inherit;font-size:16px;outline:none;-webkit-appearance:none;appearance:none}
            .aither-lang-input::placeholder{color:#7d7e89}
            .aither-lang-input:focus{border-color:#8063ed}
            .aither-lang-list{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:4px 10px 14px;-webkit-overflow-scrolling:touch}
            .aither-lang-option{box-sizing:border-box;display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%;min-height:58px;margin:2px 0;padding:10px 14px;border:1px solid transparent;border-radius:12px;background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer;transition:background .15s,border-color .15s}
            .aither-lang-option:hover{background:rgba(255,255,255,.05)}
            .aither-lang-option:focus-visible{outline:2px solid #8063ed;outline-offset:-2px}
            .aither-lang-option[aria-selected="true"]{background:rgba(117,85,232,.14);border-color:rgba(128,99,237,.45)}
            .aither-lang-text{display:flex;flex-direction:column;gap:3px;min-width:0}
            .aither-lang-native{font-size:15.5px;font-weight:600;color:#f4f4f6}
            .aither-lang-english{font-size:12px;color:#92939d}
            .aither-lang-check{flex-shrink:0;width:20px;height:20px;color:#b5a2ff;opacity:0;transform:scale(.7);transition:opacity .15s,transform .15s}
            .aither-lang-option[aria-selected="true"] .aither-lang-check{opacity:1;transform:none}
            .aither-lang-empty{margin:0;padding:26px 20px 34px;text-align:center;color:#92939d;font-size:13px}
            .aither-lang-float{box-sizing:border-box;position:fixed;top:calc(env(safe-area-inset-top,0px) + 14px);right:14px;z-index:10040;display:inline-flex;align-items:center;gap:8px;height:38px;padding:0 12px 0 11px;border:1px solid rgba(255,255,255,.16);border-radius:19px;background:rgba(17,18,23,.78);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);color:#f4f4f6;font:inherit;font-size:13px;font-weight:600;cursor:pointer;transition:background .2s,border-color .2s}
            .aither-lang-float[hidden]{display:none}
            .aither-lang-float:hover{background:rgba(35,36,46,.92);border-color:rgba(255,255,255,.26)}
            .aither-lang-float:focus-visible{outline:2px solid #8063ed;outline-offset:2px}
            .aither-lang-float svg{flex-shrink:0;color:#b5a2ff}
            @media(max-width:600px){
                .aither-lang-overlay{align-items:flex-end;padding:0}
                .aither-lang-panel{width:100%;max-height:84vh;padding-bottom:env(safe-area-inset-bottom);border-radius:20px 20px 0 0;transform:translateY(100%)}
                .aither-lang-grabber{display:block}
                .aither-lang-header{padding-top:10px}
            }
            @supports(height:100dvh){@media(max-width:600px){.aither-lang-panel{max-height:84dvh}}}
            html.reduce-motion .aither-lang-overlay,html.reduce-motion .aither-lang-panel,html.reduce-motion .aither-lang-option,html.reduce-motion .aither-lang-check{transition:none}
            @media(prefers-reduced-motion:reduce){.aither-lang-overlay,.aither-lang-panel,.aither-lang-option,.aither-lang-check{transition:none}}
        `;

        document.head.appendChild(style);
    }

    function localizedName(meta) {
        try {
            const locale = (getMeta(current) || {}).html || "en";

            if (displayNamesFor !== locale || !displayNames) {
                displayNames = new Intl.DisplayNames([locale], { type: "language" });
                displayNamesFor = locale;
            }

            const name = displayNames.of(meta.html);

            if (name && name.toLowerCase() !== meta.html.toLowerCase()) {
                return name.charAt(0).toLocaleUpperCase(locale) + name.slice(1);
            }
        } catch {
            /* Intl.DisplayNames indisponible : on garde le nom anglais */
        }

        return meta.english;
    }

    function renderOptions(filter) {
        const query = fold(filter || "");
        let count = 0;

        picker.list.textContent = "";

        for (const meta of LANGUAGES) {
            const secondary = localizedName(meta);
            const haystack = fold([meta.native, meta.english, secondary, meta.code].join(" "));

            if (query && !haystack.includes(query)) continue;

            count += 1;

            const option = document.createElement("button");
            option.type = "button";
            option.className = "aither-lang-option";
            option.setAttribute("role", "option");
            option.setAttribute("translate", "no");
            option.setAttribute("aria-selected", String(meta.code === current));
            option.dataset.lang = meta.code;

            const showSecondary = fold(secondary) !== fold(meta.native);

            option.innerHTML =
                "<span class=\"aither-lang-text\">" +
                "<span class=\"aither-lang-native\" lang=\"" + escapeHtml(meta.html) + "\">" + escapeHtml(meta.native) + "</span>" +
                (showSecondary ? "<span class=\"aither-lang-english\">" + escapeHtml(secondary) + "</span>" : "") +
                "</span>" +
                "<span class=\"aither-lang-check\">" + ICON_CHECK + "</span>";

            picker.list.appendChild(option);
        }

        picker.empty.hidden = count > 0;
    }

    function ensurePicker() {
        if (picker) return picker;

        injectStyles();

        const overlay = document.createElement("div");
        overlay.id = "aitherLangSheet";
        overlay.className = "aither-lang-overlay";
        overlay.hidden = true;
        overlay.setAttribute("aria-hidden", "true");

        overlay.innerHTML = `
            <div class="aither-lang-panel" role="dialog" aria-modal="true" aria-labelledby="aitherLangTitle">
              <div class="aither-lang-grabber" aria-hidden="true"></div>
              <div class="aither-lang-header">
                <h2 id="aitherLangTitle" class="aither-lang-title">Langue</h2>
                <button type="button" class="aither-lang-close" data-lang-close aria-label="Fermer">×</button>
              </div>
              <div class="aither-lang-search">
                ${ICON_SEARCH}
                <input type="search" id="aitherLangSearch" class="aither-lang-input"
                  placeholder="Rechercher une langue" aria-label="Rechercher une langue"
                  autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search">
              </div>
              <div class="aither-lang-list" role="listbox" aria-labelledby="aitherLangTitle"></div>
              <p class="aither-lang-empty" hidden>Aucun résultat trouvé.</p>
            </div>
        `;

        document.body.appendChild(overlay);

        picker = {
            overlay,
            list: overlay.querySelector(".aither-lang-list"),
            search: overlay.querySelector("#aitherLangSearch"),
            empty: overlay.querySelector(".aither-lang-empty")
        };

        overlay.addEventListener("click", event => {
            if (event.target === overlay || event.target.closest("[data-lang-close]")) {
                closePicker();
                return;
            }

            const option = event.target.closest(".aither-lang-option");
            if (option) choose(option.dataset.lang);
        });

        picker.search.addEventListener("input", () => renderOptions(picker.search.value));

        picker.search.addEventListener("keydown", event => {
            if (event.key !== "Enter") return;

            event.preventDefault();
            const first = picker.list.querySelector(".aither-lang-option");
            if (first) choose(first.dataset.lang);
        });

        return picker;
    }

    function openPicker(trigger) {
        ensurePicker();
        clearTimeout(closeTimer);

        lastTrigger = trigger || document.activeElement;
        choosing = false;
        picker.search.value = "";
        renderOptions("");

        picker.overlay.hidden = false;
        picker.overlay.setAttribute("aria-hidden", "false");
        isOpen = true;

        void picker.overlay.offsetWidth;
        picker.overlay.classList.add("open");

        const selected =
            picker.list.querySelector("[aria-selected=\"true\"]") ||
            picker.list.querySelector(".aither-lang-option");

        if (selected) {
            selected.focus({ preventScroll: true });
            picker.list.scrollTop = Math.max(
                0,
                selected.offsetTop - (picker.list.clientHeight - selected.offsetHeight) / 2
            );
        }
    }

    function closePicker() {
        if (!picker || !isOpen) return;

        isOpen = false;
        picker.overlay.classList.remove("open");
        picker.overlay.setAttribute("aria-hidden", "true");

        clearTimeout(closeTimer);
        closeTimer = setTimeout(() => {
            picker.overlay.hidden = true;
        }, 230);

        if (lastTrigger && lastTrigger.isConnected) {
            lastTrigger.focus({ preventScroll: true });
        }
    }

    function choose(code) {
        if (!isOpen || choosing) return;

        choosing = true;
        setLanguage(code);

        setTimeout(() => {
            choosing = false;
            closePicker();
        }, CLOSE_DELAY_MS);
    }

    function refreshState() {
        const meta = getMeta(current);
        const label = document.getElementById("settingLanguageName");

        if (label && meta) label.textContent = meta.native;

        if (picker && isOpen) renderOptions(picker.search.value);

        syncAuthButton();
    }

    function onKeydown(event) {
        if (!picker || !isOpen) return;

        if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            closePicker();
            return;
        }

        if (event.key === "Tab") {
            const items = [...picker.overlay.querySelectorAll("button, input")]
                .filter(element => !element.closest("[hidden]"));

            if (!items.length) return;

            const first = items[0];
            const last = items[items.length - 1];
            const focused = document.activeElement;

            if (!picker.overlay.contains(focused)) {
                event.preventDefault();
                first.focus();
            } else if (event.shiftKey && focused === first) {
                event.preventDefault();
                last.focus();
            } else if (!event.shiftKey && focused === last) {
                event.preventDefault();
                first.focus();
            }

            return;
        }

        if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;

        const options = [...picker.list.querySelectorAll(".aither-lang-option")];
        if (!options.length) return;

        const focused = document.activeElement;
        const onSearch = focused === picker.search;
        let index = options.indexOf(focused);

        if (event.key === "ArrowDown") {
            index = index < 0 ? 0 : Math.min(index + 1, options.length - 1);
        } else if (event.key === "ArrowUp") {
            if (index <= 0) {
                event.preventDefault();
                picker.search.focus();
                return;
            }

            index -= 1;
        } else if (onSearch) {
            return;
        } else {
            index = event.key === "Home" ? 0 : options.length - 1;
        }

        event.preventDefault();
        options[index].focus();
    }

    /* ---------- Bouton de langue sur l'écran de connexion ---------- */

    function ensureAuthButton() {
        if (authButton) return authButton;

        injectStyles();

        authButton = document.createElement("button");
        authButton.type = "button";
        authButton.id = "authLanguageButton";
        authButton.className = "aither-lang-float";
        authButton.hidden = true;
        authButton.setAttribute("aria-haspopup", "dialog");
        authButton.setAttribute("aria-label", "Langue");
        authButton.innerHTML = ICON_GLOBE + "<span id=\"authLanguageName\" translate=\"no\"></span>" + ICON_CHEVRON_SMALL;
        authButton.addEventListener("click", () => openPicker(authButton));

        document.body.appendChild(authButton);
        return authButton;
    }

    function syncAuthButton() {
        const screen = document.getElementById("authScreen");

        const visible =
            Boolean(screen) &&
            !screen.hidden &&
            !screen.classList.contains("hidden") &&
            screen.style.display !== "none";

        if (!visible && !authButton) return;

        const button = ensureAuthButton();
        const meta = getMeta(current);
        const label = button.querySelector("#authLanguageName");

        button.hidden = !visible;
        if (label && meta) label.textContent = meta.native;

        if (screen && screen !== authScreenEl) {
            authScreenEl = screen;
            if (authWatcher) authWatcher.disconnect();

            authWatcher = new MutationObserver(() => syncAuthButton());
            authWatcher.observe(screen, { attributes: true, attributeFilter: ["class", "style", "hidden"] });
        }
    }

    function watchAuthScreen() {
        syncAuthButton();

        if (authScreenEl) return;

        const finder = new MutationObserver(() => {
            if (!document.getElementById("authScreen")) return;

            finder.disconnect();
            syncAuthButton();
        });

        finder.observe(document.documentElement, { childList: true, subtree: true });
    }

    /* ---------- Initialisation ---------- */

    function init() {
        injectStyles();
        refreshState();
        watchAuthScreen();
    }

    injectStyles();

    window.addEventListener("keydown", onKeydown, true);

    document.addEventListener("click", event => {
        const trigger = event.target.closest && event.target.closest("#settingLanguageButton");

        if (trigger) {
            event.preventDefault();
            openPicker(trigger);
        }
    });

    const saved = readSaved();

    if (saved && saved !== SOURCE_LANG && document.body) {
        setLanguage(saved, { persist: false });
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", () => {
            const again = readSaved();

            if (again && again !== SOURCE_LANG && current !== again) {
                setLanguage(again, { persist: false });
            } else if (current !== SOURCE_LANG) {
                applyAll();
            }

            init();
        }, { once: true });
    } else {
        init();
    }

    return {
        getLanguage,
        setLanguage,
        languages: () => LANGUAGES.map(language => ({ ...language })),
        translate,
        openPicker,
        closePicker
    };
})();
