
/* =====================================================
   AITHER — SETTINGS
   Account & Application Settings
   Version 1.0.0
===================================================== */

"use strict";

(function () {

    const AITHER = window.AITHER || (window.AITHER = {});

    const Settings = {

        initialized: false,
        modal: null,

        init() {
            if (this.initialized) return;

            this.initialized = true;
            this.createModal();
            this.bindEvents();
        },

        createModal() {

            if (document.getElementById("aitherSettingsModal")) {
                this.modal = document.getElementById("aitherSettingsModal");
                return;
            }

            const modal = document.createElement("div");

            modal.id = "aitherSettingsModal";
            modal.className = "aither-settings-overlay";
            modal.innerHTML = `
                <div class="aither-settings-panel">

                    <div class="aither-settings-header">
                        <div>
                            <span class="aither-settings-label">
                                AITHER
                            </span>
                            <h2>Paramètres</h2>
                        </div>

                        <button
                            type="button"
                            class="aither-settings-close"
                            id="aitherSettingsClose"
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
                                id="aitherSettingsSubscription"
                            >
                                Découvrir les offres
                            </button>
                        </div>
                    </section>

                    <section class="aither-settings-section">
                        <h3>Sécurité</h3>

                        <button
                            type="button"
                            class="aither-settings-action"
                            id="aitherSettingsPassword"
                        >
                            <span>Réinitialiser mon mot de passe</span>
                            <span>›</span>
                        </button>

                        <p class="aither-settings-feedback"
                           id="aitherSettingsFeedback"></p>
                    </section>

                    <section class="aither-settings-section">
                        <h3>Application</h3>

                        <div class="aither-settings-row">
                            <span>Version</span>
                            <span>1.0.0</span>
                        </div>

                        <div class="aither-settings-row">
                            <span>Entreprise</span>
                            <span>AITHER</span>
                        </div>
                    </section>

                    <button
                        type="button"
                        class="aither-settings-logout"
                        id="aitherSettingsLogout"
                    >
                        Se déconnecter
                    </button>

                    <div class="aither-settings-footer">
                        AITHER · NEXORA ONE
                    </div>

                </div>
            `;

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
                    max-width: 480px;
                    max-height: 88vh;
                    overflow-y: auto;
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

                .aither-settings-action {
                    width: 100%;
                    display: flex;
                    justify-content: space-between;
                    padding: 13px 0;
                    border: 0;
                    background: transparent;
                    color: #ededf2;
                    font-size: 13px;
                    text-align: left;
                    cursor: pointer;
                }

                .aither-settings-action span:last-child {
                    color: #9999a5;
                    font-size: 20px;
                }

                .aither-settings-feedback {
                    color: #b7a1ff;
                    font-size: 12px;
                    line-height: 1.5;
                }

                .aither-settings-row {
                    display: flex;
                    justify-content: space-between;
                    padding: 7px 0;
                    color: #aaaab5;
                    font-size: 13px;
                }

                .aither-settings-row span:last-child {
                    color: #f0f0f4;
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
                    text-align: center;
                }

                @media(max-width: 480px) {
                    .aither-settings-panel {
                        padding: 20px;
                    }

                    .aither-settings-plan {
                        align-items: flex-start;
                        flex-direction: column;
                    }
                }
            `;

            document.head.appendChild(style);
            document.body.appendChild(modal);

            this.modal = modal;
        },

        bindEvents() {

            document.addEventListener("click", (event) => {

                const settingsButton = event.target.closest(
                    "#settingsButton, #accountButton"
                );

                if (settingsButton) {
                    event.preventDefault();
                    event.stopImmediatePropagation();
                    this.open();
                    return;
                }

                if (event.target.closest("#aitherSettingsClose")) {
                    this.close();
                    return;
                }

                if (event.target === this.modal) {
                    this.close();
                    return;
                }

                if (event.target.closest("#aitherSettingsSubscription")) {
                    this.close();

                    window.dispatchEvent(
                        new CustomEvent("aither:open-subscriptions")
                    );

                    return;
                }

                if (event.target.closest("#aitherSettingsPassword")) {
                    this.resetPassword();
                    return;
                }

                if (event.target.closest("#aitherSettingsLogout")) {
                    this.logout();
                }

            }, true);

        },

        open() {
            if (!this.modal) return;

            this.updateAccount();
            this.modal.classList.add("active");
        },

        close() {
            if (this.modal) {
                this.modal.classList.remove("active");
            }
        },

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

            const plan = profile.plan || "FREE";

            document.getElementById("aitherSettingsName").textContent = name;
            document.getElementById("aitherSettingsEmail").textContent = email;
            document.getElementById("aitherSettingsPlan").textContent = plan;
            document.getElementById("aitherSettingsAvatar").textContent =
                name.charAt(0).toUpperCase();

        },

        async resetPassword() {

            const feedback = document.getElementById(
                "aitherSettingsFeedback"
            );

            const user = AITHER.user || {};
            const client = AITHER.Auth?.getClient?.();

            if (!user.email || !client) {
                feedback.textContent =
                    "Impossible de contacter le service de sécurité.";
                return;
            }

            feedback.textContent = "Envoi du lien de réinitialisation...";

            try {

                const { error } = await client.auth.resetPasswordForEmail(
                    user.email,
                    {
                        redirectTo: window.location.origin
                    }
                );

                if (error) throw error;

                feedback.textContent =
                    "Un lien de réinitialisation a été envoyé à votre adresse e-mail.";

            } catch (error) {

                console.error("AITHER Settings Password:", error);

                feedback.textContent =
                    error.message || "Une erreur est survenue.";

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
