/* =====================================================
   AITHER — SETTINGS
   Version 2.4.4

   Account • Preferences • Subscription • Data
   Security • Account deletion • PWA • Updates • Legal
   ===================================================== */
"use strict";

window.AITHER = window.AITHER || {};

window.AITHER.Settings = (() => {
    const CONFIG = {
        company: "AITHER",
        appVersion: "1.2.4",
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
    const VALID_PLANS = ["FREE", "PRO", "ULTRA", "BUSINESS", "API"];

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
                  <div class="aither-settings-label">Taille du texte</div>
                  <select id="settingFontSize" class="aither-settings-select">
                    <option value="small">Petite</option>
                    <option value="medium">Normale</option>
                    <option value="large">Grande</option>
                  </select>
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

        const font = $("#settingFontSize");
        const enter = $("#settingEnterToSend");
        const suggestions = $("#settingSuggestions");
        const motion = $("#settingReduceMotion");

        if (font) font.value = prefs.fontSize;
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

        window.location.reload();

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
            `[${CONFIG.company}] Settings ${"2.4.4"} initialized.`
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
        getVersion: () => "2.4.4"
    };

})();