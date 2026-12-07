
/* ==========================================
   AITHER — OFFICIAL MODEL SELECTOR
   NEXORA ONE + NEXORA OMNI V1
   Responsive Frontend Model Management
   Version 1.2.0
========================================== */

(function () {
  "use strict";

  const API_URL = "/api/models";
  const STORAGE_KEY = "aither_selected_model";

  const AITHER = window.AITHER || (window.AITHER = {});

  const OFFICIAL_MODELS = {
    "nexora-one": {
      id: "nexora-one",
      name: "NEXORA ONE"
    },
    "nexora-omni": {
      id: "nexora-omni",
      name: "NEXORA OMNI V1"
    }
  };

  AITHER.models = [];
  AITHER.selectedModel =
    localStorage.getItem(STORAGE_KEY) || "nexora-one";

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
      id: official.id,
      name: official.name
    };
  }

  function getModelName(modelId) {
    const model = AITHER.models.find(
      item => item.id === modelId
    );

    if (model) return model.name;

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
        max-height: min(430px, calc(100vh - 100px));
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
        from {
          opacity: 0;
          transform: translateY(-5px);
        }
        to {
          opacity: 1;
          transform: translateY(0);
        }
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

      .aither-model-item.selected {
        background: rgba(124,92,255,.13);
      }

      .aither-model-item > div:first-child {
        flex: 1;
        min-width: 0;
      }

      .aither-model-name {
        font-size: 13px;
        font-weight: 600;
        line-height: 1.5;
        overflow-wrap: anywhere;
        white-space: normal;
      }

      .aither-model-provider {
        margin-top: 4px;
        font-size: 11px;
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
          max-height: min(380px, calc(100dvh - 90px));
          border-radius: 14px;
          padding: 8px;
        }

        .aither-model-item {
          padding: 13px 10px;
        }

        .aither-model-name {
          font-size: 13px;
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
          }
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

        const models = data.models
          .map(normalizeModel)
          .filter(Boolean);

        // Ne jamais afficher des modèles non autorisés
        // dans le catalogue public AITHER.
        AITHER.models = Object.values(OFFICIAL_MODELS)
          .map(official =>
            models.find(model => model.id === official.id)
          )
          .filter(Boolean);

        if (AITHER.models.length === 0) {
          throw new Error(
            "Aucun modèle AITHER disponible actuellement."
          );
        }

        const savedModelExists = AITHER.models.some(
          model => model.id === AITHER.selectedModel
        );

        if (!savedModelExists) {
          const defaultModel = AITHER.models.find(
            model => model.id === "nexora-one"
          ) || AITHER.models[0];

          AITHER.selectedModel = defaultModel.id;

          localStorage.setItem(
            STORAGE_KEY,
            AITHER.selectedModel
          );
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

      const button = document.createElement("button");

      button.type = "button";
      button.className =
        "aither-model-item" +
        (isSelected ? " selected" : "");

      button.setAttribute(
        "aria-pressed",
        String(isSelected)
      );

      const info = document.createElement("div");

      const name = document.createElement("div");
      name.className = "aither-model-name";
      name.textContent = model.name;

      const provider = document.createElement("div");
      provider.className = "aither-model-provider";
      provider.textContent = "AITHER";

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

    if (!model) return;

    const changed = AITHER.selectedModel !== modelId;

    AITHER.selectedModel = modelId;

    localStorage.setItem(STORAGE_KEY, modelId);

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

    // Chargement immédiat du catalogue.
    loadModels().catch(() => {});
  }

  /* ==========================================
     PUBLIC API
  ========================================== */

  AITHER.ModelSelector = {
    init,
    loadModels,
    selectModel,
    getSelectedModel: () => AITHER.selectedModel,
    getSelectedModelName: () => getModelName(AITHER.selectedModel),
    getModels: () => [...AITHER.models]
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

})();
