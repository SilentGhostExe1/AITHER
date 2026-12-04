
/* ==========================================
   AITHER — NEXORA ONE MODEL SELECTOR
   Frontend model management
========================================== */

(function () {
  "use strict";

  const API_URL = "/api/models";
  const STORAGE_KEY = "aither_selected_model";

  const AITHER = window.AITHER || (window.AITHER = {});

  AITHER.models = [];
  AITHER.selectedModel = localStorage.getItem(STORAGE_KEY) || null;

  let selector;
  let menu;
  let list;
  let isLoading = false;

  /* ==========================================
     STYLES
  ========================================== */

  function injectStyles() {
    if (document.getElementById("aither-model-styles")) return;

    const style = document.createElement("style");
    style.id = "aither-model-styles";

    style.textContent = `
      .aither-model-menu {
        position: absolute;
        top: calc(100% + 12px);
        left: 50%;
        transform: translateX(-50%);
        width: min(340px, calc(100vw - 32px));
        max-height: 430px;
        overflow-y: auto;
        padding: 10px;
        background: #17171c;
        border: 1px solid rgba(255,255,255,.10);
        border-radius: 16px;
        box-shadow: 0 18px 55px rgba(0,0,0,.45);
        z-index: 10000;
        display: none;
        color: #fff;
      }

      .aither-model-menu.open {
        display: block;
        animation: aitherModelOpen .16s ease;
      }

      @keyframes aitherModelOpen {
        from {
          opacity: 0;
          margin-top: -5px;
        }
        to {
          opacity: 1;
          margin-top: 0;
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
        border: 0;
        background: transparent;
        color: #f4f4f7;
        padding: 12px 11px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        text-align: left;
        border-radius: 10px;
        cursor: pointer;
        transition: background .18s ease;
      }

      .aither-model-item:hover {
        background: rgba(255,255,255,.07);
      }

      .aither-model-item.selected {
        background: rgba(124,92,255,.13);
      }

      .aither-model-name {
        font-size: 13px;
        font-weight: 600;
        overflow-wrap: anywhere;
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

      .topbar-center {
        position: relative;
      }

      @media (max-width: 480px) {
        .aither-model-menu {
          left: 0;
          transform: none;
          width: min(320px, calc(100vw - 28px));
        }
      }
    `;

    document.head.appendChild(style);
  }

  /* ==========================================
     CREATE MENU
  ========================================== */

  function createMenu() {
    menu = document.createElement("div");
    menu.className = "aither-model-menu";
    menu.id = "aitherModelMenu";

    menu.innerHTML = `
      <div class="aither-model-heading">
        Modèles disponibles
      </div>

      <div id="aitherModelList">
        <div class="aither-model-message">
          Chargement des modèles...
        </div>
      </div>
    `;

    selector.parentElement.appendChild(menu);

    list = menu.querySelector("#aitherModelList");
  }

  /* ==========================================
     OPEN / CLOSE MENU
  ========================================== */

  function openMenu() {
    menu.classList.add("open");
    selector.setAttribute("aria-expanded", "true");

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
    if (isLoading) return;

    isLoading = true;

    list.innerHTML = `
      <div class="aither-model-message">
        Chargement des modèles...
      </div>
    `;

    try {
      const response = await fetch(API_URL, {
        method: "GET",
        headers: {
          "Accept": "application/json"
        }
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || "Impossible de charger les modèles.");
      }

      if (!Array.isArray(data.models)) {
        throw new Error("Liste des modèles invalide.");
      }

      AITHER.models = data.models.filter(model =>
        model &&
        typeof model.id === "string" &&
        model.id.length > 0
      );

      if (AITHER.models.length === 0) {
        throw new Error("Aucun modèle disponible actuellement.");
      }

      // Si le modèle mémorisé n'existe plus, sélectionner le premier.
      const savedModelExists = AITHER.models.some(
        model => model.id === AITHER.selectedModel
      );

      if (!savedModelExists) {
        AITHER.selectedModel = AITHER.models[0].id;
        localStorage.setItem(STORAGE_KEY, AITHER.selectedModel);
      }

      renderModels();

      // Informer l'application du modèle sélectionné.
      notifyModelChange(AITHER.selectedModel);

    } catch (error) {
      console.error("AITHER Models:", error);

      list.innerHTML = `
        <div class="aither-model-message">
          Impossible de charger les modèles.
          <br>
          Vérifie ta connexion et réessaie.
          <br>
          <button class="aither-model-retry" type="button">
            Réessayer
          </button>
        </div>
      `;

      list.querySelector(".aither-model-retry")
        .addEventListener("click", loadModels);

    } finally {
      isLoading = false;
    }
  }

  /* ==========================================
     DISPLAY MODELS
  ========================================== */

  function renderModels() {
    list.innerHTML = "";

    AITHER.models.forEach(model => {
      const isSelected = model.id === AITHER.selectedModel;

      const button = document.createElement("button");
      button.type = "button";
      button.className =
        "aither-model-item" + (isSelected ? " selected" : "");

      const info = document.createElement("div");

      const name = document.createElement("div");
      name.className = "aither-model-name";
      name.textContent = model.name || model.id;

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
    const model = AITHER.models.find(item => item.id === modelId);

    if (!model) return;

    AITHER.selectedModel = modelId;

    localStorage.setItem(STORAGE_KEY, modelId);

    renderModels();
    notifyModelChange(modelId);
    closeMenu();
  }

  /* ==========================================
     NOTIFY OTHER APP MODULES
  ========================================== */

  function notifyModelChange(modelId) {
    const model = AITHER.models.find(item => item.id === modelId);

    window.dispatchEvent(
      new CustomEvent("aither:model-change", {
        detail: {
          modelId,
          model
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
      console.error("AITHER: bouton modelSelector introuvable.");
      return;
    }

    injectStyles();
    createMenu();

    selector.setAttribute("aria-haspopup", "true");
    selector.setAttribute("aria-expanded", "false");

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
  }

  // API publique du module.
  AITHER.ModelSelector = {
    init,
    loadModels,
    selectModel,
    getSelectedModel: () => AITHER.selectedModel,
    getModels: () => [...AITHER.models]
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

})();
