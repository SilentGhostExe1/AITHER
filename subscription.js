/* =====================================================
   AITHER — SUBSCRIPTION SYSTEM
   Plans & Subscription Interface
   Version 2.1.2 — Refresh Fix + Event Dispatch
===================================================== */

"use strict";

(function () {

    const AITHER = window.AITHER || (window.AITHER = {});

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
                    "Limites de base anti-abus"
                ]
            },
            {
                id: "PRO",
                name: "PRO",
                price: "3",
                description: "Pour une utilisation plus avancée.",
                popular: true,
                features: [
                    "Tout FREE",
                    "Accès à NEXORA OMNI V1",
                    "Recherche web",
                    "Pièces jointes (images, PDF, audio)",
                    "Limites élargies"
                ]
            },
            {
                id: "ULTRA",
                name: "ULTRA",
                price: "5",
                description: "L'expérience AITHER supérieure.",
                features: [
                    "Tout PRO",
                    "Génération d'images prioritaire",
                    "Limites maximales",
                    "Support prioritaire"
                ]
            }
        ],

        async init() {
            if (this.initialized) return;
            this.initialized = true;
            this.createModal();
            this.bindEvents();
            await this.refreshCurrentPlan();
        },

        /* ---------- Auth ---------- */

        async getToken() {
            try {
                if (AITHER.auth?.getToken) {
                    const t = await AITHER.auth.getToken();
                    if (t) return t;
                }
            } catch {}

            try {
                const client =
                    window.supabaseClient ||
                    window.supabase ||
                    AITHER.supabase;

                if (client?.auth?.getSession) {
                    const { data } = await client.auth.getSession();
                    if (data?.session?.access_token) {
                        return data.session.access_token;
                    }
                }
            } catch {}

            try {
                for (const k of ["aither_token", "access_token", "sb-access-token"]) {
                    const v = localStorage.getItem(k);
                    if (v) return v;
                }
                for (let i = 0; i < localStorage.length; i++) {
                    const k = localStorage.key(i);
                    if (k && k.startsWith("sb-") && k.endsWith("-auth-token")) {
                        const raw = localStorage.getItem(k);
                        try {
                            const v = JSON.parse(raw);
                            if (v?.access_token) return v.access_token;
                        } catch {}
                    }
                }
            } catch {}

            return null;
        },

        /* ---------- Fetch / change plan ---------- */

        async refreshCurrentPlan() {
            try {
                const token = await this.getToken();
                if (!token) return;

                const res = await fetch("/api/subscription", {
                    method: "GET",
                    headers: { "Authorization": `Bearer ${token}` }
                });

                if (!res.ok) return;

                const data = await res.json();
                if (data?.success) {
                    this.currentPlan = String(data.plan || "FREE").toUpperCase();
                    this.pendingPlan = data.pendingPlan || null;
                    
                    if (AITHER.profile) AITHER.profile.plan = this.currentPlan;
                    this.renderPlans();

                    // FIX : On avertit toute l'application que le plan a changé
                    // pour qu'elle mette à jour la barre latérale (Forfait ULTRA)
                    window.dispatchEvent(new CustomEvent("aither:plan-updated", {
                        detail: { plan: this.currentPlan }
                    }));
                }
            } catch (e) {
                console.warn("[AITHER Subscription] refresh failed:", e?.message);
            }
        },

        async requestPlan(planId) {
            if (this.busyPlan) return;
            if (planId === this.currentPlan && !this.pendingPlan) return;

            this.busyPlan = planId;
            this.status = null;
            this.renderPlans();

            try {
                // 1. GESTION DU PLAN FREE (Rétrogradation)
                if (planId === "FREE") {
                    const token = await this.getToken();
                    if (!token) throw new Error("Session expirée. Reconnecte-toi.");

                    const res = await fetch("/api/subscription", {
                        method: "POST",
                        headers: {
                            "Authorization": `Bearer ${token}`,
                            "Content-Type": "application/json"
                        },
                        body: JSON.stringify({ plan: "FREE" })
                    });

                    const data = await res.json().catch(() => ({}));
                    if (!res.ok || !data.success) throw new Error(data.error || "Erreur serveur.");

                    this.currentPlan = "FREE";
                    if (AITHER.profile) AITHER.profile.plan = "FREE";
                    this.status = { type: "info", message: "Tu es repassé au plan FREE." };
                    this.busyPlan = null;
                    this.renderPlans();
                    return;
                }

                // 2. GESTION DE PAYPAL (PRO et ULTRA)
                const userId = AITHER.profile?.id;
                
                if (!userId) {
                    throw new Error("Impossible de récupérer ton profil. Reconnecte-toi.");
                }

                const res = await fetch("/api/paypal-checkout", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ planId, userId }) 
                });

                const data = await res.json().catch(() => ({}));

                if (data.success && data.url) {
                    this.status = { type: "info", message: "Redirection vers PayPal..." };
                    this.renderPlans();
                    window.location.href = data.url;
                } else {
                    throw new Error(data.error || "Impossible de contacter PayPal.");
                }

            } catch (e) {
                this.busyPlan = null;
                this.status = { type: "error", message: e?.message || "Erreur inattendue." };
                this.renderPlans();
            }
        },

        /* ---------- Modal ---------- */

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
                        <button type="button" id="aitherSubscriptionClose" aria-label="Fermer">×</button>
                    </header>

                    <div id="aitherSubscriptionStatus" class="aither-subscription-status"></div>

                    <div class="aither-subscription-plans" id="aitherSubscriptionPlans"></div>

                    <p class="aither-subscription-notice">
                        Paiements sécurisés via PayPal. Les abonnements sont mensuels et renouvelables.
                    </p>

                    <footer>AITHER · NEXORA</footer>
                </div>
            `;

            const style = document.createElement("style");
            style.id = "aitherSubscriptionStyles";
            style.textContent = `
                .aither-subscription-overlay {
                    position: fixed; inset: 0; z-index: 10001;
                    display: none; align-items: center; justify-content: center;
                    padding: 18px; background: rgba(0,0,0,.78);
                    backdrop-filter: blur(10px);
                }
                .aither-subscription-overlay.active { display: flex; }

                .aither-subscription-panel {
                    width: 100%; max-width: 1000px; max-height: 90vh;
                    overflow-y: auto; padding: 30px;
                    border: 1px solid rgba(255,255,255,.09);
                    border-radius: 22px; background: #141418;
                    color: #f5f5f7; font-family: inherit;
                }

                .aither-subscription-header {
                    display: flex; justify-content: space-between;
                    gap: 20px; margin-bottom: 22px;
                }
                .aither-subscription-header span {
                    color: #a78bfa; font-size: 10px; font-weight: 800;
                    letter-spacing: 2px;
                }
                .aither-subscription-header h2 {
                    margin: 9px 0; font-size: clamp(22px, 4vw, 32px);
                }
                .aither-subscription-header p {
                    max-width: 500px; margin: 0; color: #9999a5;
                    font-size: 13px; line-height: 1.6;
                }
                #aitherSubscriptionClose {
                    flex-shrink: 0; width: 36px; height: 36px;
                    border: 0; border-radius: 10px; background: #25252b;
                    color: white; font-size: 24px; cursor: pointer;
                }

                .aither-subscription-status {
                    margin-bottom: 18px; padding: 10px 14px;
                    border-radius: 10px; font-size: 12px; line-height: 1.5;
                    display: none;
                }
                .aither-subscription-status.active { display: block; }
                .aither-subscription-status.success {
                    background: rgba(16,185,129,.12);
                    border: 1px solid rgba(16,185,129,.35);
                    color: #6ee7b7;
                }
                .aither-subscription-status.error {
                    background: rgba(239,68,68,.12);
                    border: 1px solid rgba(239,68,68,.35);
                    color: #fca5a5;
                }
                .aither-subscription-status.info {
                    background: rgba(139,92,246,.12);
                    border: 1px solid rgba(139,92,246,.35);
                    color: #c4b5fd;
                }

                .aither-subscription-plans {
                    display: grid;
                    grid-template-columns: repeat(3, minmax(0, 1fr));
                    gap: 15px;
                }

                .aither-plan-card {
                    position: relative; display: flex; flex-direction: column;
                    padding: 22px 18px;
                    border: 1px solid rgba(255,255,255,.09);
                    border-radius: 17px; background: #1b1b21;
                }
                .aither-plan-card.popular {
                    border-color: #8b5cf6;
                    background: linear-gradient(160deg, #272039, #1b1b21 65%);
                }

                .aither-plan-popular {
                    position: absolute; top: -11px; right: 15px;
                    padding: 5px 9px; border-radius: 20px;
                    background: #8b5cf6; color: white;
                    font-size: 9px; font-weight: 800;
                }

                .aither-plan-name {
                    font-size: 16px; font-weight: 800; letter-spacing: 1px;
                }
                .aither-plan-description {
                    min-height: 38px; margin-top: 8px;
                    color: #9999a5; font-size: 11px; line-height: 1.5;
                }
                .aither-plan-price {
                    margin: 17px 0; font-size: 34px; font-weight: 800;
                }
                .aither-plan-price small {
                    color: #9999a5; font-size: 12px; font-weight: 400;
                }
                .aither-plan-divider {
                    height: 1px; margin-bottom: 17px;
                    background: rgba(255,255,255,.08);
                }
                .aither-plan-features {
                    display: flex; flex-direction: column; gap: 13px;
                    flex: 1; margin: 0; padding: 0; list-style: none;
                }
                .aither-plan-features li {
                    color: #d0d0d8; font-size: 11px; line-height: 1.5;
                }
                .aither-plan-features li::before {
                    content: "✓"; margin-right: 8px;
                    color: #a78bfa; font-weight: 800;
                }

                .aither-plan-button {
                    width: 100%; margin-top: 22px; padding: 12px;
                    border: 1px solid rgba(255,255,255,.12);
                    border-radius: 10px; background: #292930;
                    color: white; font-size: 12px; font-weight: 700;
                    cursor: pointer;
                }
                .aither-plan-button.current {
                    border-color: rgba(167,139,250,.4);
                    background: rgba(139,92,246,.13);
                    color: #c4b5fd; cursor: default;
                }
                .aither-plan-button:disabled { opacity: .7; cursor: default; }

                .aither-subscription-notice {
                    margin: 23px 0 0; color: #9999a5;
                    font-size: 11px; line-height: 1.6; text-align: center;
                }
                .aither-subscription-panel footer {
                    margin-top: 22px; color: #777782;
                    font-size: 10px; text-align: center;
                }

                @media (max-width: 760px) {
                    .aither-subscription-plans { grid-template-columns: 1fr; }
                    .aither-plan-description { min-height: 0; }
                    .aither-subscription-panel { padding: 21px; }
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
                    statusBox.className = `aither-subscription-status active ${this.status.type}`;
                    statusBox.textContent = this.status.message;
                } else {
                    statusBox.className = "aither-subscription-status";
                    statusBox.textContent = "";
                }
            }

            const current = this.currentPlan;

            container.innerHTML = this.plans.map(plan => {
                const isCurrent = current === plan.id;
                const isBusy = this.busyPlan === plan.id;
                const otherBusy = this.busyPlan && !isBusy;

                let label;
                let disabled = true;

                if (isCurrent) label = "Votre plan actuel";
                else if (isBusy) label = "Envoi…";
                else if (otherBusy) { label = "Sélectionner"; disabled = true; }
                else if (plan.id === "FREE" && current !== "FREE") { label = "Rétrograder vers FREE"; disabled = false; }
                else { label = `Choisir ${plan.name}`; disabled = false; }

                const buttonClass = isCurrent ? "current" : "";
                const cardClass = isCurrent ? "" : plan.popular ? "popular" : "";

                const badge = isCurrent
                    ? ""
                    : plan.popular
                        ? `<span class="aither-plan-popular">POPULAIRE</span>`
                        : "";

                return `
                    <article class="aither-plan-card ${cardClass}">
                        ${badge}
                        <div class="aither-plan-name">${this.escapeHTML(plan.name)}</div>
                        <div class="aither-plan-description">${this.escapeHTML(plan.description)}</div>
                        <div class="aither-plan-price">$${plan.price}<small> / mois</small></div>
                        <div class="aither-plan-divider"></div>
                        <ul class="aither-plan-features">
                            ${plan.features.map(f => `<li>${this.escapeHTML(f)}</li>`).join("")}
                        </ul>
                        <button
                            type="button"
                            class="aither-plan-button ${buttonClass}"
                            data-plan="${plan.id}"
                            ${disabled ? "disabled" : ""}
                        >${label}</button>
                    </article>
                `;
            }).join("");
        },

        escapeHTML(value) {
            return String(value).replace(/[&<>"']/g, c => ({
                "&": "&amp;", "<": "&lt;", ">": "&gt;",
                '"': "&quot;", "'": "&#039;"
            })[c]);
        },

        bindEvents() {
            document.addEventListener("click", event => {
                const planBtn = event.target.closest(".aither-plan-button[data-plan]");
                if (planBtn && !planBtn.disabled) {
                    event.preventDefault();
                    this.requestPlan(planBtn.dataset.plan);
                    return;
                }

                const upgradeBtn = event.target.closest("#upgradeButton, #subscriptionButton");
                if (upgradeBtn) {
                    event.preventDefault();
                    this.open();
                    return;
                }

                if (event.target.closest("#aitherSubscriptionClose")) {
                    event.preventDefault();
                    this.close();
                    return;
                }

                if (event.target === this.modal) this.close();

            }, true);

            window.addEventListener("aither:open-subscriptions", () => this.open());

            document.addEventListener("keydown", event => {
                if (event.key === "Escape" && this.modal?.classList.contains("active")) {
                    this.close();
                }
            });
        },

        open() {
            if (!this.modal) return;
            this.renderPlans();
            this.modal.classList.add("active");
            document.body.style.overflow = "hidden";
            this.refreshCurrentPlan();
        },

        close() {
            if (!this.modal) return;
            this.modal.classList.remove("active");
            document.body.style.overflow = "";
        }
    };

    // =====================================================
    // FIX : Alias pour que le bouton "Actualiser" de Settings marche
    // =====================================================
    Subscription.refresh = function() {
        return this.refreshCurrentPlan();
    };

    AITHER.Subscription = Subscription;

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", () => Subscription.init());
    } else {
        Subscription.init();
    }

})();