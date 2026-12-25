/* ==========================================
   AITHER — OFFICIAL MODEL SELECTOR
   Version 1.5.0 — OWNER / ADMIN FULL ACCESS
   Le plan commercial reste indépendant du rôle.
========================================== */
(function () {
  "use strict";

  const API_URL = "/api/models";
  const STORAGE_KEY = "aither_selected_model";
  const AITHER = window.AITHER || (window.AITHER = {});

  const OFFICIAL_MODELS = {
    "nexora-one": { id:"nexora-one", name:"NEXORA ONE", tagline:"Conversation, rédaction et code", avatar:"N", minPlan:"FREE", attachments:false, webSearch:false, images:false, video:false },
    "nexora-one-plus": { id:"nexora-one-plus", name:"NEXORA ONE+", tagline:"Lit photos, PDF et voix · édite du code", avatar:"N", minPlan:"PRO", attachments:true, webSearch:false, images:false, video:false },
    "nexora-omni": { id:"nexora-omni", name:"NEXORA OMNI V1", tagline:"Multimodal · recherche web · images", avatar:"O", minPlan:"PRO", attachments:true, webSearch:true, images:true, video:false },
    "nexora-omni-lite": { id:"nexora-omni-lite", name:"NEXORA OMNI V1.LITE", tagline:"Rapide et léger · génère des vidéos", avatar:"O", minPlan:"PRO", attachments:false, webSearch:false, images:false, video:true }
  };

  AITHER.ModelInfo = OFFICIAL_MODELS;
  AITHER.models = AITHER.models || [];
  AITHER.userPlan = "FREE";
  AITHER.role = "USER";
  AITHER.hasFullAccess = false;

  const PLAN_RANK = { FREE:0, PRO:1, ULTRA:2, PREMIUM:3, STUDIO:4 };
  let savedModel = null;
  try { savedModel = localStorage.getItem(STORAGE_KEY); } catch (e) { console.warn("[AITHER STORAGE]", e); }
  AITHER.selectedModel = OFFICIAL_MODELS[savedModel] ? savedModel : "nexora-one";

  let selector = null, menu = null, list = null, loadPromise = null;

  function isPrivileged() {
    return AITHER.hasFullAccess === true && ["OWNER", "ADMIN"].includes(AITHER.role);
  }

  function isLocked(model) {
    if (!model) return true;
    if (isPrivileged()) return false;
    const userPlan = PLAN_RANK[AITHER.userPlan] !== undefined ? AITHER.userPlan : "FREE";
    const requiredPlan = PLAN_RANK[model.minPlan || "FREE"] !== undefined ? (model.minPlan || "FREE") : "ULTRA";
    return PLAN_RANK[userPlan] < PLAN_RANK[requiredPlan];
  }

  function notify(message) {
    if (typeof window.showToast === "function") window.showToast(message);
  }

  function persistModel(id) {
    try { localStorage.setItem(STORAGE_KEY, id); } catch (e) { console.warn("[AITHER STORAGE]", e); }
  }

  function getModelName(id) { return OFFICIAL_MODELS[id]?.name || "NEXORA ONE"; }

  function updateSelectorLabel() {
    if (!selector) return;
    const label = selector.querySelector("#selectedModelName") || selector.querySelector("span:nth-child(2)");
    if (label) label.textContent = getModelName(AITHER.selectedModel);
  }

  function injectStyles() {
    if (document.getElementById("aither-model-styles")) return;
    const style = document.createElement("style");
    style.id = "aither-model-styles";
    style.textContent = `
      .aither-model-menu{position:fixed;width:340px;max-width:calc(100vw - 24px);max-height:min(470px,calc(100vh - 100px));overflow:auto;padding:10px;background:#17171c;border:1px solid rgba(255,255,255,.10);border-radius:16px;box-shadow:0 18px 55px rgba(0,0,0,.45);z-index:10000;display:none;color:#fff;box-sizing:border-box;overscroll-behavior:contain;scrollbar-width:thin}
      .aither-model-menu.open{display:block;animation:aitherModelOpen .16s ease}@keyframes aitherModelOpen{from{opacity:0;transform:translateY(-5px)}to{opacity:1;transform:translateY(0)}}
      .aither-model-heading{padding:9px 10px 12px;font-size:11px;font-weight:700;letter-spacing:1px;color:#9999a8;text-transform:uppercase}
      .aither-model-item{width:100%;border:0;background:transparent;color:#f4f4f7;padding:13px 11px;display:flex;align-items:center;justify-content:space-between;gap:12px;text-align:left;border-radius:10px;cursor:pointer;box-sizing:border-box}
      .aither-model-item:hover{background:rgba(255,255,255,.07)}.aither-model-item.locked{opacity:.55}.aither-model-item.selected{background:rgba(124,92,255,.13)}.aither-model-item>div:first-child{flex:1;min-width:0}
      .aither-model-name{display:flex;align-items:center;flex-wrap:wrap;gap:7px;font-size:13px;font-weight:600;line-height:1.5;overflow-wrap:anywhere}
      .aither-model-plan{padding:1px 7px;border-radius:20px;background:rgba(124,92,255,.18);color:#b9a9ff;font-size:10px;font-weight:700;letter-spacing:.04em}
      .aither-model-provider{margin-top:4px;font-size:11px;line-height:1.45;color:#9999a8}.aither-model-check{color:#9b83ff;font-size:17px;flex-shrink:0}
      .aither-model-message{padding:18px 12px;color:#aaaab5;font-size:13px;text-align:center;line-height:1.6}.aither-model-retry{margin-top:10px;border:1px solid rgba(255,255,255,.15);background:rgba(255,255,255,.06);color:#fff;padding:8px 14px;border-radius:9px;cursor:pointer}
      @media(max-width:480px){.aither-model-menu{width:min(340px,calc(100vw - 20px));max-width:calc(100vw - 20px);max-height:min(430px,calc(100dvh - 90px));border-radius:14px;padding:8px}.aither-model-item{padding:13px 10px}}
      @media(max-height:500px){.aither-model-menu{max-height:calc(100dvh - 70px)}}`;
    document.head.appendChild(style);
  }

  function createMenu() {
    menu = document.getElementById("aitherModelMenu");
    if (menu) { list = menu.querySelector("#aitherModelList"); return; }
    menu = document.createElement("div");
    menu.className = "aither-model-menu"; menu.id = "aitherModelMenu";
    menu.innerHTML = '<div class="aither-model-heading">Modèles AITHER</div><div id="aitherModelList"><div class="aither-model-message">Chargement des modèles...</div></div>';
    document.body.appendChild(menu); list = menu.querySelector("#aitherModelList");
  }

  function positionMenu() {
    if (!selector || !menu) return;
    const rect = selector.getBoundingClientRect();
    const vw = document.documentElement.clientWidth;
    const vh = window.visualViewport ? window.visualViewport.height : window.innerHeight;
    const margin = 10, gap = 10, width = Math.min(340, vw - margin * 2);
    const left = Math.max(margin, Math.min(rect.left + rect.width / 2 - width / 2, vw - width - margin));
    const below = vh - rect.bottom - gap - margin, above = rect.top - gap - margin;
    let top, maxHeight;
    if (below >= 180 || below >= above) { top = rect.bottom + gap; maxHeight = Math.max(120, below); }
    else { maxHeight = Math.max(120, above); top = Math.max(margin, rect.top - gap - Math.min(menu.scrollHeight, maxHeight)); }
    menu.style.left = left + "px"; menu.style.top = top + "px"; menu.style.width = width + "px"; menu.style.maxHeight = maxHeight + "px";
  }

  function closeMenu() { if (!menu || !selector) return; menu.classList.remove("open"); selector.setAttribute("aria-expanded", "false"); }
  function openMenu() { menu.classList.add("open"); selector.setAttribute("aria-expanded", "true"); positionMenu(); if (!AITHER.models.length) loadModels().catch(()=>{}); }
  function toggleMenu() { menu.classList.contains("open") ? closeMenu() : openMenu(); }

  function notifyModelChange(modelId) {
    const model = AITHER.models.find(x => x.id === modelId) || OFFICIAL_MODELS[modelId];
    window.dispatchEvent(new CustomEvent("aither:model-change", { detail:{ modelId, model, modelName:getModelName(modelId) } }));
  }

  function renderModels() {
    if (!list) return;
    list.innerHTML = "";
    AITHER.models.forEach(model => {
      const selected = model.id === AITHER.selectedModel, locked = isLocked(model);
      const button = document.createElement("button");
      button.type = "button"; button.className = "aither-model-item" + (selected ? " selected" : "") + (locked ? " locked" : "");
      button.setAttribute("aria-disabled", String(locked)); button.setAttribute("aria-pressed", String(selected));
      const info = document.createElement("div"), name = document.createElement("div"); name.className = "aither-model-name";
      const nameText = document.createElement("span"); nameText.textContent = model.name; name.appendChild(nameText);
      if (model.minPlan && model.minPlan !== "FREE" && !isPrivileged()) { const plan = document.createElement("span"); plan.className = "aither-model-plan"; plan.textContent = "PRO · ULTRA"; name.appendChild(plan); }
      const tagline = document.createElement("div"); tagline.className = "aither-model-provider"; tagline.textContent = model.tagline || "AITHER";
      info.append(name, tagline);
      const check = document.createElement("span"); check.className = "aither-model-check"; check.textContent = selected ? "✓" : "";
      button.append(info, check); button.addEventListener("click", () => selectModel(model.id)); list.appendChild(button);
    });
  }

  async function loadModels() {
    if (loadPromise) return loadPromise;
    if (!list) return [];
    list.innerHTML = '<div class="aither-model-message">Chargement des modèles...</div>';
    loadPromise = (async () => {
      try {
        const response = await fetch(API_URL, { method:"GET", headers:{ Accept:"application/json" }, cache:"no-store", credentials:"same-origin" });
        const data = await response.json();
        if (!response.ok || !data.success || !Array.isArray(data.models)) throw new Error(data.error || "Impossible de charger les modèles.");
        const backendIds = new Set(data.models.map(x => x && x.id));
        AITHER.models = Object.values(OFFICIAL_MODELS).filter(x => backendIds.has(x.id));
        if (!AITHER.models.length) throw new Error("Aucun modèle AITHER disponible.");
        if (!AITHER.models.some(x => x.id === AITHER.selectedModel) || isLocked(AITHER.models.find(x => x.id === AITHER.selectedModel))) {
          AITHER.selectedModel = "nexora-one"; persistModel(AITHER.selectedModel);
        }
        updateSelectorLabel(); renderModels(); positionMenu(); notifyModelChange(AITHER.selectedModel);
        return AITHER.models;
      } catch (error) {
        console.error("AITHER Models:", error);
        list.innerHTML = '<div class="aither-model-message">Impossible de charger les modèles.<br>Vérifiez votre connexion et réessayez.<br><button class="aither-model-retry" type="button">Réessayer</button></div>';
        list.querySelector(".aither-model-retry")?.addEventListener("click", () => loadModels().catch(()=>{}));
        throw error;
      } finally { loadPromise = null; }
    })();
    return loadPromise;
  }

  function selectModel(modelId) {
    const model = AITHER.models.find(x => x.id === modelId);
    if (!model || isLocked(model)) {
      closeMenu();
      if (model) notify(model.name + " nécessite un abonnement " + (model.minPlan || "PRO") + " ou supérieur.");
      const sub = AITHER.Subscription;
      if (typeof sub?.open === "function") sub.open(); else if (typeof sub?.show === "function") sub.show();
      return false;
    }
    const changed = AITHER.selectedModel !== modelId;
    AITHER.selectedModel = modelId; persistModel(modelId); updateSelectorLabel(); renderModels(); closeMenu();
    if (changed) notifyModelChange(modelId);
    return true;
  }

  function setUserPlan(plan) {
    const normalized = String(plan || "FREE").toUpperCase();
    AITHER.userPlan = PLAN_RANK[normalized] !== undefined ? normalized : "FREE";
    const current = AITHER.models.find(x => x.id === AITHER.selectedModel) || OFFICIAL_MODELS[AITHER.selectedModel];
    if (current && isLocked(current)) { AITHER.selectedModel = "nexora-one"; persistModel(AITHER.selectedModel); updateSelectorLabel(); notifyModelChange(AITHER.selectedModel); }
    renderModels();
  }

  // Appelé uniquement avec le rôle et fullAccess renvoyés par /api/subscription.
  // Le backend reste l'autorité finale et revalide le rôle à chaque requête.
  function setAccessContext(role, fullAccess) {
    const normalized = String(role || "USER").toUpperCase();
    AITHER.role = ["OWNER", "ADMIN"].includes(normalized) ? normalized : "USER";
    AITHER.hasFullAccess = fullAccess === true && ["OWNER", "ADMIN"].includes(AITHER.role);
    const current = AITHER.models.find(x => x.id === AITHER.selectedModel) || OFFICIAL_MODELS[AITHER.selectedModel];
    if (current && isLocked(current)) { AITHER.selectedModel = "nexora-one"; persistModel(AITHER.selectedModel); updateSelectorLabel(); notifyModelChange(AITHER.selectedModel); }
    renderModels();
  }

  function init() {
    selector = document.getElementById("modelSelector");
    if (!selector) { console.error("AITHER: bouton modelSelector introuvable."); return; }
    injectStyles(); createMenu(); selector.setAttribute("aria-haspopup", "true"); selector.setAttribute("aria-expanded", "false"); updateSelectorLabel();
    selector.addEventListener("click", toggleMenu);
    document.addEventListener("click", e => { if (!selector.contains(e.target) && !menu.contains(e.target)) closeMenu(); });
    document.addEventListener("keydown", e => { if (e.key === "Escape") closeMenu(); });
    const reposition = () => { if (menu.classList.contains("open")) positionMenu(); };
    window.addEventListener("resize", reposition); window.addEventListener("scroll", reposition, true);
    if (window.visualViewport) window.visualViewport.addEventListener("resize", reposition);
    loadModels().catch(()=>{});
  }

  AITHER.ModelSelector = {
    init, loadModels, selectModel, setUserPlan, setAccessContext,
    getSelectedModel:() => AITHER.selectedModel,
    getSelectedModelName:() => getModelName(AITHER.selectedModel),
    getModels:() => [...AITHER.models],
    getUserPlan:() => AITHER.userPlan,
    hasFullAccess:isPrivileged
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
