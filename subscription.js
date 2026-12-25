/* =====================================================
   AITHER — SUBSCRIPTION SYSTEM
   Version 4.0.0
   Plans en crédits vidéo par mois
===================================================== */

"use strict";

(function () {
    const AITHER = window.AITHER = window.AITHER || {};

    const Subscription = {
        modal: null,
        initialized: false,
        currentPlan: "FREE",
        pendingPlan: null,
        busyPlan: null,
        status: null,

        plans: [
            {
                id: "FREE",
                name: "FREE",
                price: "0",
                description: "Découvrez l'expérience AITHER.",
                features: [
                    "Accès à NEXORA ONE",
                    "Historique des conversations",
                    "Utilisation gratuite",
                    "Pas de génération vidéo"
                ]
            },
            {
                id: "PRO",
                name: "PRO",
                price: "3",
                description: "Pour découvrir la vidéo IA avec son.",
                features: [
                    "Tout FREE",
                    "3 crédits vidéo / mois",
                    "Vidéos de 8 secondes avec son",
                    "Qualité 720p",
                    "Recherche Web",
                    "Pièces jointes"
                ]
            },
            {
                id: "ULTRA",
                name: "ULTRA",
                price: "5",
                description: "Pour créer régulièrement.",
                features: [
                    "Tout PRO",
                    "5 crédits vidéo / mois",
                    "Vidéos de 8 secondes avec son",
                    "Qualité 720p",
                    "Génération d'images",
                    "Limites élargies"
                ]
            },
            {
                id: "PREMIUM",
                name: "PREMIUM",
                price: "10",
                description: "Le meilleur rapport prix / vidéos.",
                popular: true,
                features: [
                    "Tout ULTRA",
                    "12 crédits vidéo / mois",
                    "Vidéos de 8 secondes avec son",
                    "Qualité 720p",
                    "Limites maximales",
                    "Support prioritaire"
                ]
            },
            {
                id: "STUDIO",
                name: "STUDIO",
                price: "20",
                description: "Pour les créateurs intensifs.",
                features: [
                    "Tout PREMIUM",
                    "30 crédits vidéo / mois",
                    "Vidéos de 8 secondes avec son",
                    "Qualité 720p",
                    "Limites maximales",
                    "Support prioritaire"
                ]
            }
        ],

        async getToken() {
            try {
                const client = AITHER.Auth?.getClient?.();
                if (!client?.auth?.getSession) return null;

                const { data, error } = await client.auth.getSession();
                if (error) return null;

                return data?.session?.access_token || null;
            } catch (error) {
                console.warn("[AITHER SUB AUTH]", error);
                return null;
            }
        },

        async refreshCurrentPlan() {
            try {
                const token = await this.getToken();

                if (!token) {
                    this.status = {
                        type: "error",
                        message: "Connectez-vous pour consulter votre abonnement."
                    };
                    this.renderPlans();
                    return false;
                }

                const response = await fetch("/api/subscription", {
                    method: "GET",
                    headers: {
                        "Authorization": "Bearer " + token,
                        "Accept": "application/json"
                    },
                    cache: "no-store"
                });

                const data = await response.json().catch(() => ({}));

                if (!response.ok || !data.success) {
                    throw new Error(data.error || "Impossible de récupérer votre abonnement.");
                }

                this.currentPlan = String(data.plan || "FREE").toUpperCase();
                this.pendingPlan = data.pendingPlan || null;

                if (AITHER.profile) {
                    AITHER.profile.plan = this.currentPlan;
                }

                this.status = null;
                this.renderPlans();

                window.dispatchEvent(new CustomEvent("aither:plan-updated", {
                    detail: {
                        plan: this.currentPlan,
                        pendingPlan: this.pendingPlan,
                        fullPlatformAccess: Boolean(data.fullPlatformAccess)
                    }
                }));

                return true;

            } catch (error) {
                console.error("[AITHER SUB REFRESH]", error);

                this.status = {
                    type: "error",
                    message: error.message || "Erreur lors du chargement de l'abonnement."
                };

                this.renderPlans();
                return false;
            }
        },

        async refresh() {
            return this.refreshCurrentPlan();
        },

        async requestPlan(planId) {
            if (this.busyPlan) return;

            planId = String(planId || "").toUpperCase();

            if (!["FREE", "PRO", "ULTRA", "PREMIUM", "STUDIO"].includes(planId)) {
                return;
            }

            if (planId === this.currentPlan && !this.pendingPlan) {
                return;
            }

            this.busyPlan = planId;
            this.status = null;
            this.renderPlans();

            try {
                const token = await this.getToken();

                if (!token) {
                    throw new Error("Session expirée. Reconnectez-vous.");
                }

                if (planId === "FREE") {
                    const response = await fetch("/api/subscription", {
                        method: "POST",
                        headers: {
                            "Authorization": "Bearer " + token,
                            "Content-Type": "application/json"
                        },
                        body: JSON.stringify({ plan: "FREE" })
                    });

                    const data = await response.json().catch(() => ({}));

                    if (!response.ok || !data.success) {
                        throw new Error(data.error || "Impossible de modifier le forfait.");
                    }

                    await this.refreshCurrentPlan();

                    this.status = {
                        type: "success",
                        message: "Votre forfait FREE est maintenant actif."
                    };

                    return;
                }

                const response = await fetch("/api/paypal-checkout", {
                    method: "POST",
                    headers: {
                        "Authorization": "Bearer " + token,
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({ planId })
                });

                const data = await response.json().catch(() => ({}));

                if (!response.ok || !data.success || !data.url) {
                    throw new Error(data.error || "Impossible de démarrer le paiement PayPal.");
                }

                this.status = {
                    type: "info",
                    message: "Redirection vers PayPal..."
                };

                this.renderPlans();
                window.location.assign(data.url);
                return;

            } catch (error) {
                console.error("[AITHER SUB CHECKOUT]", error);

                this.status = {
                    type: "error",
                    message: error.message || "Une erreur est survenue."
                };

            } finally {
                this.busyPlan = null;
                this.renderPlans();
            }
        },

        createModal() {
            if (document.getElementById("aitherSubscriptionModal")) {
                this.modal = document.getElementById("aitherSubscriptionModal");
                return;
            }

            const modal = document.createElement("div");
            modal.id = "aitherSubscriptionModal";
            modal.className = "aither-subscription-overlay";

            modal.innerHTML = `
                <div class="aither-subscription-panel">
                    <header class="aither-subscription-header">
                        <div>
                            <span>AITHER MEMBERSHIP</span>
                            <h2>Choisissez votre expérience.</h2>
                            <p>
                                Découvrez les offres conçues pour accompagner
                                votre utilisation d'AITHER.
                            </p>
                        </div>
                        <button type="button"
                            id="aitherSubscriptionClose"
                            aria-label="Fermer">×</button>
                    </header>

                    <div id="aitherSubscriptionStatus"
                         class="aither-subscription-status"></div>

                    <div id="aitherSubscriptionPlans"
                         class="aither-subscription-plans"></div>

                    <p class="aither-subscription-notice">
                        1 crédit = 1 vidéo générée. Les crédits se renouvellent
                        chaque mois et ne sont pas reportés au mois suivant.
                        Les paiements sont traités par PayPal.
                        Un paiement doit être confirmé par le serveur
                        avant l'activation d'un forfait.
                    </p>

                    <footer>AITHER · NEXORA</footer>
                </div>
            `;

            const style = document.createElement("style");
            style.id = "aitherSubscriptionStyles";

            style.textContent = `
                .aither-subscription-overlay {
                    position:fixed;
                    inset:0;
                    z-index:10001;
                    display:none;
                    align-items:center;
                    justify-content:center;
                    padding:16px;
                    background:rgba(0,0,0,.82);
                    backdrop-filter:blur(12px);
                }

                .aither-subscription-overlay.active {
                    display:flex;
                }

                .aither-subscription-panel {
                    width:100%;
                    max-width:1220px;
                    max-height:90vh;
                    overflow-y:auto;
                    padding:28px;
                    border:1px solid rgba(255,255,255,.1);
                    border-radius:22px;
                    background:#141418;
                    color:#f5f5f7;
                    font-family:inherit;
                }

                .aither-subscription-header {
                    display:flex;
                    justify-content:space-between;
                    gap:20px;
                    margin-bottom:22px;
                }

                .aither-subscription-header span {
                    color:#a78bfa;
                    font-size:10px;
                    font-weight:800;
                    letter-spacing:2px;
                }

                .aither-subscription-header h2 {
                    margin:9px 0;
                    font-size:clamp(22px,4vw,32px);
                }

                .aither-subscription-header p {
                    color:#9999a5;
                    font-size:13px;
                    line-height:1.6;
                }

                #aitherSubscriptionClose {
                    flex-shrink:0;
                    width:38px;
                    height:38px;
                    border:0;
                    border-radius:10px;
                    background:#292930;
                    color:white;
                    font-size:24px;
                    cursor:pointer;
                }

                .aither-subscription-status {
                    display:none;
                    margin-bottom:18px;
                    padding:12px;
                    border-radius:10px;
                    font-size:12px;
                    line-height:1.5;
                }

                .aither-subscription-status.active {
                    display:block;
                }

                .aither-subscription-status.error {
                    color:#fca5a5;
                    background:rgba(239,68,68,.12);
                }

                .aither-subscription-status.success {
                    color:#6ee7b7;
                    background:rgba(16,185,129,.12);
                }

                .aither-subscription-status.info {
                    color:#c4b5fd;
                    background:rgba(139,92,246,.12);
                }

                .aither-subscription-plans {
                    display:grid;
                    grid-template-columns:repeat(5,minmax(0,1fr));
                    gap:13px;
                }

                .aither-plan-card {
                    position:relative;
                    display:flex;
                    flex-direction:column;
                    padding:22px 16px;
                    border:1px solid rgba(255,255,255,.1);
                    border-radius:17px;
                    background:#1b1b21;
                }

                .aither-plan-card.popular {
                    border-color:#8b5cf6;
                    background:linear-gradient(160deg,#272039,#1b1b21 65%);
                }

                .aither-plan-popular {
                    position:absolute;
                    top:-11px;
                    right:15px;
                    padding:5px 9px;
                    border-radius:20px;
                    background:#8b5cf6;
                    color:white;
                    font-size:9px;
                    font-weight:800;
                }

                .aither-plan-name {
                    font-size:15px;
                    font-weight:800;
                    letter-spacing:1px;
                }

                .aither-plan-description {
                    min-height:40px;
                    margin-top:8px;
                    color:#9999a5;
                    font-size:11px;
                    line-height:1.5;
                }

                .aither-plan-price {
                    margin:17px 0;
                    font-size:32px;
                    font-weight:800;
                }

                .aither-plan-price small {
                    color:#9999a5;
                    font-size:12px;
                    font-weight:400;
                }

                .aither-plan-divider {
                    height:1px;
                    margin-bottom:17px;
                    background:rgba(255,255,255,.08);
                }

                .aither-plan-features {
                    display:flex;
                    flex-direction:column;
                    gap:13px;
                    flex:1;
                    margin:0;
                    padding:0;
                    list-style:none;
                }

                .aither-plan-features li {
                    color:#d0d0d8;
                    font-size:11px;
                    line-height:1.5;
                }

                .aither-plan-features li::before {
                    content:"✓";
                    margin-right:8px;
                    color:#a78bfa;
                    font-weight:800;
                }

                .aither-plan-button {
                    width:100%;
                    margin-top:22px;
                    padding:12px;
                    border:1px solid rgba(255,255,255,.12);
                    border-radius:10px;
                    background:#292930;
                    color:white;
                    font-size:12px;
                    font-weight:700;
                    cursor:pointer;
                }

                .aither-plan-button.current {
                    border-color:rgba(167,139,250,.4);
                    background:rgba(139,92,246,.13);
                    color:#c4b5fd;
                    cursor:default;
                }

                .aither-plan-button:disabled {
                    opacity:.65;
                    cursor:not-allowed;
                }

                .aither-subscription-notice {
                    margin-top:22px;
                    color:#9999a5;
                    font-size:11px;
                    line-height:1.6;
                    text-align:center;
                }

                .aither-subscription-panel footer {
                    margin-top:22px;
                    color:#777782;
                    font-size:10px;
                    text-align:center;
                }

                @media(max-width:1020px) {
                    .aither-subscription-plans {
                        grid-template-columns:repeat(2,minmax(0,1fr));
                    }
                }

                @media(max-width:560px) {
                    .aither-subscription-plans {
                        grid-template-columns:1fr;
                    }

                    .aither-subscription-panel {
                        padding:20px;
                    }
                }
            `;

            document.head.appendChild(style);
            document.body.appendChild(modal);

            this.modal = modal;
            this.renderPlans();
        },

        renderPlans() {
            const container = document.getElementById("aitherSubscriptionPlans");
            const statusBox = document.getElementById("aitherSubscriptionStatus");

            if (!container) return;

            if (statusBox) {
                if (this.status?.message) {
                    statusBox.className =
                        "aither-subscription-status active " + this.status.type;
                    statusBox.textContent = this.status.message;
                } else {
                    statusBox.className = "aither-subscription-status";
                    statusBox.textContent = "";
                }
            }

            container.innerHTML = this.plans.map(plan => {
                const current = this.currentPlan === plan.id;
                const busy = this.busyPlan === plan.id;
                const disabled = current || Boolean(this.busyPlan);

                let label = current
                    ? "Votre plan actuel"
                    : busy
                        ? "Chargement..."
                        : "Choisir " + plan.name;

                if (plan.id === "FREE" && !current) {
                    label = "Passer à FREE";
                }

                const badge = plan.popular
                    ? '<span class="aither-plan-popular">POPULAIRE</span>'
                    : "";

                return `
                    <article class="aither-plan-card ${plan.popular ? "popular" : ""}">
                        ${badge}
                        <div class="aither-plan-name">${this.escapeHTML(plan.name)}</div>
                        <div class="aither-plan-description">${this.escapeHTML(plan.description)}</div>
                        <div class="aither-plan-price">
                            $${plan.price}<small> / mois</small>
                        </div>
                        <div class="aither-plan-divider"></div>
                        <ul class="aither-plan-features">
                            ${plan.features.map(feature =>
                                `<li>${this.escapeHTML(feature)}</li>`
                            ).join("")}
                        </ul>
                        <button
                            type="button"
                            class="aither-plan-button ${current ? "current" : ""}"
                            data-plan="${plan.id}"
                            ${disabled ? "disabled" : ""}
                        >${label}</button>
                    </article>
                `;
            }).join("");
        },

        escapeHTML(value) {
            return String(value ?? "").replace(/[&<>"']/g, character => ({
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#039;"
            })[character]);
        },

        bindEvents() {
            if (this.eventsBound) return;
            this.eventsBound = true;

            document.addEventListener("click", event => {
                const planButton = event.target.closest(
                    ".aither-plan-button[data-plan]"
                );

                if (planButton && !planButton.disabled) {
                    event.preventDefault();
                    this.requestPlan(planButton.dataset.plan);
                    return;
                }

                if (event.target.closest("#upgradeButton, #subscriptionButton")) {
                    event.preventDefault();
                    this.open();
                    return;
                }

                if (event.target.closest("#aitherSubscriptionClose")) {
                    event.preventDefault();
                    this.close();
                    return;
                }

                if (event.target === this.modal) {
                    this.close();
                }
            }, true);

            window.addEventListener("aither:open-subscriptions", () => {
                this.open();
            });

            document.addEventListener("keydown", event => {
                if (
                    event.key === "Escape" &&
                    this.modal?.classList.contains("active")
                ) {
                    this.close();
                }
            });
        },

        async init() {
            if (this.initialized) return;

            this.initialized = true;
            this.createModal();
            this.bindEvents();
            await this.refreshCurrentPlan();
        },

        open() {
            if (!this.modal) this.createModal();

            this.renderPlans();
            this.modal.classList.add("active");
            document.body.style.overflow = "hidden";

            this.refreshCurrentPlan();
        },

        show() {
            this.open();
        },

        close() {
            if (!this.modal) return;

            this.modal.classList.remove("active");
            document.body.style.overflow = "";
        }
    };

    AITHER.Subscription = Subscription;

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", () => Subscription.init());
    } else {
        Subscription.init();
    }
})();