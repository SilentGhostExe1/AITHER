
/* =====================================================
   AITHER — SUBSCRIPTION SYSTEM
   Plans & Subscription Interface
   Version 1.1.0
===================================================== */

"use strict";

(function () {

    const AITHER = window.AITHER || (window.AITHER = {});

    const Subscription = {

        modal: null,
        initialized: false,

        plans: [
            {
                id: "FREE",
                name: "FREE",
                price: "0",
                description: "Découvrez l'expérience AITHER.",
                features: [
                    "Accès à NEXORA ONE",
                    "Messages illimités",
                    "Protection anti-abus",
                    "Historique des conversations"
                ]
            },
            {
                id: "PRO",
                name: "PRO",
                price: "3",
                description: "Pour une utilisation plus avancée.",
                popular: true,
                features: [
                    "Tous les avantages FREE",
                    "Avantages PRO à définir",
                    "Fonctionnalités supplémentaires à venir"
                ]
            },
            {
                id: "ULTRA",
                name: "ULTRA",
                price: "5",
                description: "L'expérience AITHER supérieure.",
                features: [
                    "Tous les avantages PRO",
                    "Avantages ULTRA à définir",
                    "Fonctionnalités avancées à venir"
                ]
            }
        ],

        init() {

            if (this.initialized) return;

            this.initialized = true;

            this.createModal();
            this.bindEvents();

        },

        createModal() {

            if (document.getElementById("aitherSubscriptionModal")) {

                this.modal = document.getElementById(
                    "aitherSubscriptionModal"
                );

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

                        <button
                            type="button"
                            id="aitherSubscriptionClose"
                            aria-label="Fermer"
                        >×</button>

                    </header>

                    <div
                        class="aither-subscription-plans"
                        id="aitherSubscriptionPlans"
                    ></div>

                    <p class="aither-subscription-notice">
                        Les paiements et les changements de plan ne sont
                        pas encore activés. Les offres PRO et ULTRA
                        seront disponibles après l'intégration du système
                        de paiement.
                    </p>

                    <footer>
                        AITHER · NEXORA ONE
                    </footer>

                </div>
            `;

            const style = document.createElement("style");

            style.id = "aitherSubscriptionStyles";

            style.textContent = `
                .aither-subscription-overlay {
                    position: fixed;
                    inset: 0;
                    z-index: 10001;
                    display: none;
                    align-items: center;
                    justify-content: center;
                    padding: 18px;
                    background: rgba(0,0,0,.78);
                    backdrop-filter: blur(10px);
                }

                .aither-subscription-overlay.active {
                    display: flex;
                }

                .aither-subscription-panel {
                    width: 100%;
                    max-width: 1000px;
                    max-height: 90vh;
                    overflow-y: auto;
                    padding: 30px;
                    border: 1px solid rgba(255,255,255,.09);
                    border-radius: 22px;
                    background: #141418;
                    color: #f5f5f7;
                    font-family: inherit;
                }

                .aither-subscription-header {
                    display: flex;
                    justify-content: space-between;
                    gap: 20px;
                    margin-bottom: 28px;
                }

                .aither-subscription-header span {
                    color: #a78bfa;
                    font-size: 10px;
                    font-weight: 800;
                    letter-spacing: 2px;
                }

                .aither-subscription-header h2 {
                    margin: 9px 0;
                    font-size: clamp(22px, 4vw, 32px);
                }

                .aither-subscription-header p {
                    max-width: 500px;
                    margin: 0;
                    color: #9999a5;
                    font-size: 13px;
                    line-height: 1.6;
                }

                #aitherSubscriptionClose {
                    flex-shrink: 0;
                    width: 36px;
                    height: 36px;
                    border: 0;
                    border-radius: 10px;
                    background: #25252b;
                    color: white;
                    font-size: 24px;
                    cursor: pointer;
                }

                .aither-subscription-plans {
                    display: grid;
                    grid-template-columns: repeat(3, minmax(0, 1fr));
                    gap: 15px;
                }

                .aither-plan-card {
                    position: relative;
                    display: flex;
                    flex-direction: column;
                    padding: 22px 18px;
                    border: 1px solid rgba(255,255,255,.09);
                    border-radius: 17px;
                    background: #1b1b21;
                }

                .aither-plan-card.popular {
                    border-color: #8b5cf6;
                    background: linear-gradient(
                        160deg,
                        #272039,
                        #1b1b21 65%
                    );
                }

                .aither-plan-popular {
                    position: absolute;
                    top: -11px;
                    right: 15px;
                    padding: 5px 9px;
                    border-radius: 20px;
                    background: #8b5cf6;
                    color: white;
                    font-size: 9px;
                    font-weight: 800;
                }

                .aither-plan-name {
                    font-size: 16px;
                    font-weight: 800;
                    letter-spacing: 1px;
                }

                .aither-plan-description {
                    min-height: 38px;
                    margin-top: 8px;
                    color: #9999a5;
                    font-size: 11px;
                    line-height: 1.5;
                }

                .aither-plan-price {
                    margin: 17px 0;
                    font-size: 34px;
                    font-weight: 800;
                }

                .aither-plan-price small {
                    color: #9999a5;
                    font-size: 12px;
                    font-weight: 400;
                }

                .aither-plan-divider {
                    height: 1px;
                    margin-bottom: 17px;
                    background: rgba(255,255,255,.08);
                }

                .aither-plan-features {
                    display: flex;
                    flex-direction: column;
                    gap: 13px;
                    flex: 1;
                    margin: 0;
                    padding: 0;
                    list-style: none;
                }

                .aither-plan-features li {
                    color: #d0d0d8;
                    font-size: 11px;
                    line-height: 1.5;
                }

                .aither-plan-features li::before {
                    content: "✓";
                    margin-right: 8px;
                    color: #a78bfa;
                    font-weight: 800;
                }

                .aither-plan-button {
                    width: 100%;
                    margin-top: 22px;
                    padding: 12px;
                    border: 1px solid rgba(255,255,255,.12);
                    border-radius: 10px;
                    background: #292930;
                    color: white;
                    font-size: 12px;
                    font-weight: 700;
                    cursor: pointer;
                }

                .aither-plan-button.current {
                    border-color: rgba(167,139,250,.4);
                    background: rgba(139,92,246,.13);
                    color: #c4b5fd;
                    cursor: default;
                }

                .aither-plan-button:disabled {
                    opacity: .7;
                }

                .aither-subscription-notice {
                    margin: 23px 0 0;
                    color: #9999a5;
                    font-size: 11px;
                    line-height: 1.6;
                    text-align: center;
                }

                .aither-subscription-panel footer {
                    margin-top: 22px;
                    color: #777782;
                    font-size: 10px;
                    text-align: center;
                }

                @media(max-width: 760px) {

                    .aither-subscription-plans {
                        grid-template-columns: 1fr;
                    }

                    .aither-plan-description {
                        min-height: 0;
                    }

                    .aither-subscription-panel {
                        padding: 21px;
                    }

                }
            `;

            document.head.appendChild(style);
            document.body.appendChild(modal);

            this.modal = modal;

            this.renderPlans();

        },

        renderPlans() {

            const container = document.getElementById(
                "aitherSubscriptionPlans"
            );

            if (!container) return;

            const currentPlan =
                String(AITHER.profile?.plan || "FREE").toUpperCase();

            container.innerHTML = this.plans.map(plan => {

                const isCurrent = currentPlan === plan.id;

                const features = plan.features.map(feature => `
                    <li>${this.escapeHTML(feature)}</li>
                `).join("");

                return `
                    <article class="aither-plan-card
                        ${plan.popular ? "popular" : ""}">

                        ${plan.popular ? `
                            <span class="aither-plan-popular">
                                POPULAIRE
                            </span>
                        ` : ""}

                        <div class="aither-plan-name">
                            ${this.escapeHTML(plan.name)}
                        </div>

                        <div class="aither-plan-description">
                            ${this.escapeHTML(plan.description)}
                        </div>

                        <div class="aither-plan-price">
                            $${plan.price}
                            <small>/ mois</small>
                        </div>

                        <div class="aither-plan-divider"></div>

                        <ul class="aither-plan-features">
                            ${features}
                        </ul>

                        <button
                            type="button"
                            class="aither-plan-button
                                ${isCurrent ? "current" : ""}"
                            data-plan="${plan.id}"
                            ${isCurrent ? "disabled" : ""}
                        >
                            ${isCurrent
                                ? "Votre plan actuel"
                                : plan.id === "FREE"
                                    ? "Plan gratuit"
                                    : "Bientôt disponible"
                            }
                        </button>

                    </article>
                `;

            }).join("");

        },

        escapeHTML(value) {

            return String(value).replace(/[&<>"']/g, character => ({
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#039;"
            })[character]);

        },

        bindEvents() {

            document.addEventListener("click", event => {

                // Bouton Découvrir les offres
                const upgradeButton = event.target.closest(
                    "#upgradeButton"
                );

                // Bouton Abonnement et crédits
                const subscriptionButton = event.target.closest(
                    "#subscriptionButton"
                );

                if (upgradeButton || subscriptionButton) {

                    event.preventDefault();
                    event.stopImmediatePropagation();

                    this.open();

                    return;
                }

                // Fermeture avec le bouton X
                if (event.target.closest("#aitherSubscriptionClose")) {

                    event.preventDefault();

                    this.close();

                    return;
                }

                // Fermeture en cliquant sur le fond
                if (event.target === this.modal) {

                    this.close();

                }

            }, true);

            // Ouverture depuis les paramètres
            window.addEventListener(
                "aither:open-subscriptions",
                () => this.open()
            );

            // Fermeture avec la touche Escape
            document.addEventListener("keydown", event => {

                if (
                    event.key === "Escape" &&
                    this.modal?.classList.contains("active")
                ) {

                    this.close();

                }

            });

        },

        open() {

            if (!this.modal) return;

            this.renderPlans();

            this.modal.classList.add("active");

            document.body.style.overflow = "hidden";

        },

        close() {

            if (!this.modal) return;

            this.modal.classList.remove("active");

            document.body.style.overflow = "";

        }

    };

    AITHER.Subscription = Subscription;

    if (document.readyState === "loading") {

        document.addEventListener("DOMContentLoaded", () => {
            Subscription.init();
        });

    } else {

        Subscription.init();

    }

})();
