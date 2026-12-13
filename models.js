
/* ==========================================
   AITHER — OFFICIAL MODEL SELECTOR
   NEXORA ONE + NEXORA ONE+ + NEXORA OMNI V1 + NEXORA OMNI V1.LITE
   Responsive Frontend Model Management
   Version 1.4.0 — Secure Plan Access
========================================== */

(function () {
  "use strict";

  const API_URL = "/api/models";
  const STORAGE_KEY = "aither_selected_model";

  const AITHER = window.AITHER || (window.AITHER = {});

  /* Catalogue officiel et capacités de chaque modèle. */
  const OFFICIAL_MODELS = {
    "nexora-one": {
      id: "nexora-one",
      name: "NEXORA ONE",
      tagline: "Conversation, rédaction et code",
      avatar: "N",
      minPlan: "FREE",
      attachments: false,
      webSearch: false,
      images: false,
      video: false
    },
    "nexora-one-plus": {
      id: "nexora-one-plus",
      name: "NEXORA ONE+",
      tagline: "Lit photos, PDF et voix · édite du code",
      avatar: "N",
      minPlan: "PRO",
      attachments: true,
      webSearch: false,
      images: false,
      video: false
    },
    "nexora-omni": {
      id: "nexora-omni",
      name: "NEXORA OMNI V1",
      tagline: "Multimodal · recherche web · images",
      avatar: "O",
      minPlan: "PRO",
      attachments: true,
      webSearch: true,
      images: true,
      video: false
    },
    "nexora-omni-lite": {
      id: "nexora-omni-lite",
      name: "NEXORA OMNI V1.LITE",
      tagline: "Rapide et léger · génère des vidéos",
      avatar: "O",
      minPlan: "PRO",
      attachments: false,
      webSearch: false,
      images: false,
      video: true
    }
  };

  AITHER.ModelInfo = OFFICIAL_MODELS;
  AITHER.models = [];

  /* Sécurité : forfait FREE par défaut. */
  AITHER.userPlan = "FREE";

  const PLAN_RANK = {
    FREE: 0,
    PRO: 1,
    ULTRA: 2
  };

  let savedModel = null;

  try {
    savedModel = localStorage.getItem(STORAGE_KEY);
  } catch (error) {
    console.warn("[AITHER STORAGE]", error);
  }

  AITHER.selectedModel = OFFICIAL_MODELS[savedModel]
    ? savedModel
    : "nexora-one";

  let selector = null;
  let menu = null;
  let list = null;
  let isLoading = false;
  let loadPromise = null;

  /* ==========================================
     OFFICIAL MODEL INFORMATION
  ========================================== */

  function normalizeModel(model) {
    if (!model || typeof model.id !== "string") {
      return null;
    }

    const official = OFFICIAL_MODELS[model.id];

    if (!official) {
      return null;
    }

    return {
      ...model,
      ...official
    };
  }

  /* ==========================================
     PLAN SECURITY
  ========================================== */

  function isLocked(model) {
    if (!model) return true;

    const userPlan =
      Object.prototype.hasOwnProperty.call(
        PLAN_RANK,
        AITHER.userPlan
      )
        ? AITHER.userPlan
        : "FREE";

    const requiredPlan =
      Object.prototype.hasOwnProperty.call(
        PLAN_RANK,
        model.minPlan || "FREE"
      )
        ? (model.minPlan || "FREE")
        : "ULTRA";

    return PLAN_RANK[userPlan] < PLAN_RANK[requiredPlan];
  }

  function notify(message) {
    if (typeof window.showToast === "function") {
      window.showToast(message);
    }
  }

  function setUserPlan(plan) {
    const requestedPlan = String(plan || "").toUpperCase();

    const normalized =
      Object.prototype.hasOwnProperty.call(
        PLAN_RANK,
        requestedPlan
      )
        ? requestedPlan
        : "FREE";

    const previousPlan = AITHER.userPlan;

    AITHER.userPlan = normalized;

    const current =
      AITHER.models.find(
        model => model.id === AITHER.selectedModel
      ) || OFFICIAL_MODELS[AITHER.selectedModel];

    if (current && isLocked(current)) {
      AITHER.selectedModel = "nexora-one";

      try {
        localStorage.setItem(
          STORAGE_KEY,
          "nexora-one"
        );
      } catch (error) {
        console.warn("[AITHER STORAGE]", error);
      }

      updateSelectorLabel();
      notifyModelChange("nexora-one");

      if (previousPlan !== normalized) {
        notify(
          "Votre forfait ne permet pas ce modèle. NEXORA ONE a été sélectionné."
        );
      }
    }

    renderModels();
  }

  function getModelName(modelId) {
    return OFFICIAL_MODELS[modelId]?.name || "NEXORA ONE";
  }

  /* ==========================================
     RESPONSIVE STYLES
  ========================================== */

  function injectStyles() {
    if (document.getElementById("aither-model-styles")) return;

    const style = document.createElement("style");
    style.id = "aither-model-styles";

    style.textContent = `
      .aither-model-menu {
        position: fixed;
        width: 340px;
        max-width: calc(100vw - 24px);
        max-height: min(470px, calc(100vh - 100px));
        overflow-x: hidden;
        overflow-y: auto;
        padding: 10px;
        background: #17171c;
        border: 1px solid rgba(255,255,255,.10);
        border-radius: 16px;
        box-shadow: 0 18px 55px rgba(0,0,0,.45);
        z-index: 10000;
        display: none;
        color: #fff;
        box-sizing: border-box;
        overscroll-behavior: contain;
        scrollbar-width: thin;
        scrollbar-color: #555 #17171c;
      }

      .aither-model-menu.open {
        display: block;
        animation: aitherModelOpen .16s ease;
      }

      @keyframes aitherModelOpen {
        from { opacity: 0; transform: translateY(-5px); }
        to { opacity: 1; transform: translateY(0); }
      }

      .aither-model-heading {
        padding: 9px 10px 12px;
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 1px;
        color: #9999a8;
        text-transform: uppercase;
      }

      .aither-model-item {
        width: 100%;
        min-width: 0;
        border: 0;
        background: transparent;
        color: #f4f4f7;
        padding: 13px 11px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        text-align: left;
        border-radius: 10px;
        cursor: pointer;
        transition: background .18s ease;
        box-sizing: border-box;
      }

      .aither-model-item:hover {
        background: rgba(255,255,255,.07);
      }

      .aither-model-item.locked {
        opacity: .55;
      }

      .aither-model-item.selected {
        background: rgba(124,92,255,.13);
      }

      .aither-model-item > div:first-child {
        flex: 1;
        min-width: 0;
      }

      .aither-model-name {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 7px;
        font-size: 13px;
        font-weight: 600;
        line-height: 1.5;
        overflow-wrap: anywhere;
      }

      .aither-model-plan {
        padding: 1px 7px;
        border-radius: 20px;
        background: rgba(124,92,255,.18);
        color: #b9a9ff;
        font-size: 10px;
        font-weight: 700;
        letter-spacing: .04em;
      }

      .aither-model-provider {
        margin-top: 4px;
        font-size: 11px;
        line-height: 1.45;
        color: #9999a8;
      }

      .aither-model-check {
        color: #9b83ff;
        font-size: 17px;
        flex-shrink: 0;
      }

      .aither-model-message {
        padding: 18px 12px;
        color: #aaaab5;
        font-size: 13px;
        text-align: center;
        line-height: 1.6;
      }

      .aither-model-retry {
        margin-top: 10px;
        border: 1px solid rgba(255,255,255,.15);
        background: rgba(255,255,255,.06);
        color: #fff;
        padding: 8px 14px;
        border-radius: 9px;
        cursor: pointer;
      }

      @media (max-width: 480px) {
        .aither-model-menu {
          width: min(340px, calc(100vw - 20px));
          max-width: calc(100vw - 20px);
          max-height: min(430px, calc(100dvh - 90px));
          border-radius: 14px;
          padding: 8px;
        }

        .aither-model-item {
          padding: 13px 10px;
        }
      }

      @media (max-height: 500px) {
        .aither-model-menu {
          max-height: calc(100dvh - 70px);
        }
      }
    `;

    document.head.appendChild(style);
  }

  /* ==========================================
     UPDATE SELECTOR LABEL
  ========================================== */

  function updateSelectorLabel() {
    if (!selector) return;

    const name = getModelName(AITHER.selectedModel);

    const label = selector.querySelector(
      "#selectedModelName"
    ) || selector.querySelector("span:nth-child(2)");

    if (label) {
      label.textContent = name;
    } else {
      const spans = selector.querySelectorAll("span");

      if (spans.length > 1) {
        spans[1].textContent = name;
      }
    }
  }

  /* ==========================================
     CREATE MENU
  ========================================== */

  function createMenu() {
    if (document.getElementById("aitherModelMenu")) {
      menu = document.getElementById("aitherModelMenu");
      list = menu.querySelector("#aitherModelList");
      return;
    }

    menu = document.createElement("div");
    menu.className = "aither-model-menu";
    menu.id = "aitherModelMenu";

    menu.innerHTML = `
      <div class="aither-model-heading">
        Modèles AITHER
      </div>

      <div id="aitherModelList">
        <div class="aither-model-message">
          Chargement des modèles...
        </div>
      </div>
    `;

    document.body.appendChild(menu);

    list = menu.querySelector("#aitherModelList");
  }

  /* ==========================================
     RESPONSIVE MENU POSITION
  ========================================== */

  function positionMenu() {
    if (!selector || !menu) return;

    const rect = selector.getBoundingClientRect();

    const viewportWidth = document.documentElement.clientWidth;
    const viewportHeight = window.visualViewport
      ? window.visualViewport.height
      : window.innerHeight;

    const margin = 10;
    const gap = 10;

    const menuWidth = Math.min(340, viewportWidth - margin * 2);

    let left = rect.left + rect.width / 2 - menuWidth / 2;

    left = Math.max(
      margin,
      Math.min(left, viewportWidth - menuWidth - margin)
    );

    const availableBelow =
      viewportHeight - rect.bottom - gap - margin;

    const availableAbove =
      rect.top - gap - margin;

    let top;
    let maxHeight;

    if (availableBelow >= 180 || availableBelow >= availableAbove) {
      top = rect.bottom + gap;
      maxHeight = Math.max(120, availableBelow);
    } else {
      maxHeight = Math.max(120, availableAbove);

      top = Math.max(
        margin,
        rect.top - gap - Math.min(menu.scrollHeight, maxHeight)
      );
    }

    menu.style.left = left + "px";
    menu.style.top = top + "px";
    menu.style.width = menuWidth + "px";
    menu.style.maxHeight = maxHeight + "px";
  }

  /* ==========================================
     OPEN / CLOSE MENU
  ========================================== */

  function openMenu() {
    menu.classList.add("open");
    selector.setAttribute("aria-expanded", "true");

    positionMenu();

    if (AITHER.models.length === 0) {
      loadModels();
    }
  }

  function closeMenu() {
    if (!menu || !selector) return;

    menu.classList.remove("open");
    selector.setAttribute("aria-expanded", "false");
  }

  function toggleMenu() {
    if (menu.classList.contains("open")) {
      closeMenu();
    } else {
      openMenu();
    }
  }

  /* ==========================================
     LOAD MODELS FROM BACKEND
  ========================================== */

  async function loadModels() {
    if (loadPromise) return loadPromise;

    if (!list) return [];

    isLoading = true;

    list.innerHTML = `
      <div class="aither-model-message">
        Chargement des modèles...
      </div>
    `;

    loadPromise = (async () => {
      try {
        const response = await fetch(API_URL, {
          method: "GET",
          headers: {
            "Accept": "application/json"
          },
          cache: "no-store"
        });

        const data = await response.json();

        if (!response.ok || !data.success) {
          throw new Error(
            data.error || "Impossible de charger les modèles."
          );
        }

        if (!Array.isArray(data.models)) {
          throw new Error("Liste des modèles invalide.");
        }

        const backendModels = data.models
          .map(normalizeModel)
          .filter(Boolean);

        if (backendModels.length === 0) {
          throw new Error(
            "Aucun modèle AITHER disponible actuellement."
          );
        }

        /* Le catalogue officiel local définit les modèles autorisés.
           Le serveur reste responsable de la vérification réelle des droits. */
        AITHER.models = Object.values(OFFICIAL_MODELS).map(official => ({
          ...(backendModels.find(
            model => model.id === official.id
          ) || {}),
          ...official
        }));

        const savedModelExists = AITHER.models.some(
          model => model.id === AITHER.selectedModel
        );

        if (!savedModelExists) {
          AITHER.selectedModel = "nexora-one";

          try {
            localStorage.setItem(
              STORAGE_KEY,
              "nexora-one"
            );
          } catch (error) {
            console.warn("[AITHER STORAGE]", error);
          }
        }

        /* Vérifie le modèle enregistré avec le forfait actuel. */
        const currentModel = AITHER.models.find(
          model => model.id === AITHER.selectedModel
        );

        if (currentModel && isLocked(currentModel)) {
          AITHER.selectedModel = "nexora-one";

          try {
            localStorage.setItem(
              STORAGE_KEY,
              "nexora-one"
            );
          } catch (error) {
            console.warn("[AITHER STORAGE]", error);
          }
        }

        updateSelectorLabel();
        renderModels();
        positionMenu();

        notifyModelChange(AITHER.selectedModel);

        return AITHER.models;

      } catch (error) {
        console.error("AITHER Models:", error);

        list.innerHTML = `
          <div class="aither-model-message">
            Impossible de charger les modèles.
            <br>
            Vérifiez votre connexion et réessayez.
            <br>
            <button class="aither-model-retry" type="button">
              Réessayer
            </button>
          </div>
        `;

        list.querySelector(".aither-model-retry")
          ?.addEventListener("click", () => {
            loadModels();
          });

        throw error;

      } finally {
        isLoading = false;
        loadPromise = null;
      }
    })();

    return loadPromise;
  }

  /* ==========================================
     DISPLAY MODELS
  ========================================== */

  function renderModels() {
    if (!list) return;

    list.innerHTML = "";

    AITHER.models.forEach(model => {
      const isSelected =
        model.id === AITHER.selectedModel;

      const locked = isLocked(model);

      const button = document.createElement("button");

      button.type = "button";

      button.className =
        "aither-model-item" +
        (isSelected ? " selected" : "") +
        (locked ? " locked" : "");

      if (locked) {
        button.setAttribute("aria-disabled", "true");
      }

      button.setAttribute(
        "aria-pressed",
        String(isSelected)
      );

      const info = document.createElement("div");

      const name = document.createElement("div");
      name.className = "aither-model-name";

      const nameText = document.createElement("span");
      nameText.textContent = model.name;

      name.appendChild(nameText);

      if (model.minPlan && model.minPlan !== "FREE") {
        const plan = document.createElement("span");

        plan.className = "aither-model-plan";
        plan.textContent = "PRO · ULTRA";

        name.appendChild(plan);
      }

      const provider = document.createElement("div");

      provider.className = "aither-model-provider";
      provider.textContent = model.tagline || "AITHER";

      info.append(name, provider);

      const check = document.createElement("span");

      check.className = "aither-model-check";
      check.textContent = isSelected ? "✓" : "";

      button.append(info, check);

      button.addEventListener("click", () => {
        selectModel(model.id);
      });

      list.appendChild(button);
    });
  }

  /* ==========================================
     SELECT MODEL
  ========================================== */

  function selectModel(modelId) {
    const model = AITHER.models.find(
      item => item.id === modelId
    );

    if (!model || isLocked(model)) {
      closeMenu();

      if (model) {
        notify(
          model.name + " nécessite un abonnement PRO ou ULTRA."
        );
      }

      const subscription = AITHER.Subscription;

      if (typeof subscription?.open === "function") {
        subscription.open();
      } else if (typeof subscription?.show === "function") {
        subscription.show();
      }

      return;
    }

    const changed = AITHER.selectedModel !== modelId;

    AITHER.selectedModel = modelId;

    try {
      localStorage.setItem(STORAGE_KEY, modelId);
    } catch (error) {
      console.warn("[AITHER STORAGE]", error);
    }

    updateSelectorLabel();
    renderModels();
    closeMenu();

    if (changed) {
      notifyModelChange(modelId);
    }
  }

  /* ==========================================
     NOTIFY OTHER APP MODULES
  ========================================== */

  function notifyModelChange(modelId) {
    const model = AITHER.models.find(
      item => item.id === modelId
    );

    window.dispatchEvent(
      new CustomEvent("aither:model-change", {
        detail: {
          modelId,
          model,
          modelName: getModelName(modelId)
        }
      })
    );
  }

  /* ==========================================
     INITIALIZE
  ========================================== */

  function init() {
    selector = document.getElementById("modelSelector");

    if (!selector) {
      console.error(
        "AITHER: bouton modelSelector introuvable."
      );
      return;
    }

    injectStyles();
    createMenu();

    selector.setAttribute("aria-haspopup", "true");
    selector.setAttribute("aria-expanded", "false");

    updateSelectorLabel();

    selector.addEventListener("click", toggleMenu);

    document.addEventListener("click", event => {
      if (
        !selector.contains(event.target) &&
        !menu.contains(event.target)
      ) {
        closeMenu();
      }
    });

    document.addEventListener("keydown", event => {
      if (event.key === "Escape") {
        closeMenu();
      }
    });

    window.addEventListener("resize", () => {
      if (menu.classList.contains("open")) {
        positionMenu();
      }
    });

    window.addEventListener("scroll", () => {
      if (menu.classList.contains("open")) {
        positionMenu();
      }
    }, true);

    if (window.visualViewport) {
      window.visualViewport.addEventListener(
        "resize",
        () => {
          if (menu.classList.contains("open")) {
            positionMenu();
          }
        }
      );
    }

    loadModels().catch(() => {});
  }

  /* ==========================================
     PUBLIC API
  ========================================== */

  AITHER.ModelSelector = {
    init,
    loadModels,
    selectModel,
    setUserPlan,

    getSelectedModel: () => AITHER.selectedModel,

    getSelectedModelName: () =>
      getModelName(AITHER.selectedModel),

    getModels: () => [...AITHER.models],

    getUserPlan: () => AITHER.userPlan
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

})();
