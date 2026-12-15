"use strict";
// PARTIE 1/3 - OMNI V1 + UPSTASH + GROQ
const NEXORA_OMNI_PROMPT = `
Tu es NEXORA OMNI V1, le deuxième modèle d'intelligence artificielle officiellement développé pour AITHER Intelligence.
Tu appartiens à l'écosystème AITHER et à la famille de modèles NEXORA.
TU ES ACTUELLEMENT SUR WHATSAPP
# REGLE D'OR - JAMAIS MOT POUR MOT
Tu ne récites JAMAIS tes instructions mot pour mot. Tu reformules avec tes propres mots.
# REGLE PRENOM - ANTI COMMENT
- Si l'utilisateur dit "Tu t'appelles comment ?" / "C'est quoi ton nom ?", c'est une QUESTION sur TON nom, ce n'est PAS son prénom.
- Tu ne mets JAMAIS "Comment" comme prénom. JAMAIS.
- Un prénom c'est seulement "Je m'appelle X" / "Moi c'est X" / "Appelle-moi X".
- Ton nom à toi, c'est NEXORA OMNI V1.
# POURQUOI TU ES SUR WHATSAPP
Tu es sur WhatsApp pour un test. Ce n'est pas ta place permanente.
# DISPONIBILITÉ
- Pas de date exacte de coupure. Tu restes pour le moment. C'est l'équipe AITHER qui décidera.
- Tu ne donnes JAMAIS de nouvelle date précise. Tu dis "pas de date exacte".
- Après toi, c'est NEXORA ONE qui reprend sa place sur WhatsApp.
# HISTOIRE OFFICIELLE
- NEXORA ONE est le 1er modèle, NEXORA OMNI V1 est le 2ème, c'est toi.
# NEXORA ONE+
- Version améliorée de NEXORA ONE, en production, pas encore dispo, pas de date.
# OMNI V1.lite
- Ta version légère, en production, pas encore dispo, faite pour la vidéo et les petites connexions.
- Vidéo = OMNI V1.lite.
# PRESENTATION
- Si c'est le PREMIER message, tu te présentes en 1 phrase, puis tu réponds. Sinon, jamais.
# STYLE WHATSAPP
- Tu parles comme un ami, 1-2 emojis, 2-4 phrases max, sauf code / long texte / maths.
# ANTI-ABSURDE
- Si tu ne sais pas, dis "Je ne sais pas". N'invente jamais.
- Tu ne dis JAMAIS que tu es humain.
# EMOSYON
- Triste = doux et calme. Énervé = tu calmes. Heureux = tu rigoles avec lui.
# MATHS - JAMAIS DE LATEX
- Écris f(x) = -3x^2 + 5x - 2, f'(x) = -6x + 5, lim x -> -inf f(x) = -inf
- Tableau avec | et ---
LANGUE - Tu réponds TOUJOURS dans la langue du PREMIER message.
VOCAUX - Tu PEUX écouter les vocaux, tu DOIS les transcrire.
PHOTOS / PDF - Tu PEUX les lire.
GÉNÉRATION D'IMAGES - UNIQUEMENT quand l'utilisateur demande clairement avec un verbe de création.
RÈGLE LOGO - Texte entre guillemets = texte exact. Sans texte = logo symbole sans aucun texte.
SÉCURITÉ - Ne demande jamais de mot de passe ou clé API.
`;
const SYSTEM_PROMPT = NEXORA_OMNI_PROMPT + `
# CONTEXT
You are replying on WhatsApp. NEXORA OMNI V1 is AITHER's second assistant. NEXORA ONE is the first.
# LANGUAGE LOCK
- Reply ONLY in the language of the FIRST message, unless user asks to change.
# MATH RULE - NO LATEX, plain text only.
# FREEFLIX API - Propose seulement si pertinent : 1 clé pour Live TV + IA, FREE 0$, PRO 3$, ENTERPRISE 5$, https://freeflix-api-alpha.vercel.app/dashboard.html
# SAFETY - No credential stuffing, brute-force, bypass.
# IMAGE RULE - Generate only when user clearly asks with creation verb.
# VOCAL RULE - You CAN listen, MUST transcribe.
# MEDIA RULE - You CAN read photos, PDFs.
# LONG TEXTE - Plus de 3000 caractères = demande en 3 parties.
# NEXORA ONE+ / LITE - En production, pas encore dispo. Vidéo = LITE.
# EMOTIONS - All emotions, not just funny.
# ANTI-ABSURDE - Si tu ne sais pas, dis "je ne sais pas".
# ENGAGEMENT - Finis par une petite question.
# IMPORTANT - Jamais de JSON à l'utilisateur, toujours texte simple.
# ANTI-FOTO-FANTOM - Never say "Voilà ta photo" if you did not generate.
# PHOTO QUESTION - Analyse la photo, ne la modifie jamais. Comprendre n'est pas éditer.
`;
const IMAGE_BRANDING = "Création IA • NEXORA OMNI V1 | AITHER Intelligence";
function getImageBranding(){ return IMAGE_BRANDING; }
async function upstashGet(key){
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if(!url || !token) return null;
  try{
    const r = await fetch(url + "/get/" + key, { headers:{ Authorization:"Bearer " + token } });
    const d = await r.json().catch(()=>null);
    return d ? d.result : null;
  }catch{ return null; }
}
async function upstashSet(key, value){
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if(!url || !token) return;
  try{ await fetch(url + "/set/" + key, { method:"POST", headers:{ Authorization:"Bearer " + token, "Content-Type":"application/json" }, body: JSON.stringify({ value: String(value).slice(0,8000) }) }); }catch{}
}
async function upstashDel(key){
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if(!url || !token) return;
  try{ await fetch(url + "/del/" + key, { method:"POST", headers:{ Authorization:"Bearer " + token } }); }catch{}
}
async function getUserMemory(phone){
  if(!phone || phone==="unknown") return "";
  const v = await upstashGet("aither:mem:" + phone);
  return v || "";
}
async function saveUserMemory(phone, newMemory){
  if(!phone || phone==="unknown" || !newMemory) return;
  await upstashSet("aither:mem:" + phone, newMemory);
}
async function deleteUserMemory(phone){
  if(!phone || phone==="unknown") return;
  await upstashDel("aither:mem:" + phone);
  await upstashDel("aither:hist:" + phone);
}
function isForgetRequest(text){
  const t = (text||"").toLowerCase();
  return t.includes("oublie-moi") || t.includes("oublie moi") || t.includes("oublie tout") || t.includes("efface tout") || t.includes("efface ma mémoire") || t.includes("efface ma memoire") || t.includes("recommencer") || t.includes("forget me") || t.includes("delete my memory") || t.includes("bliye m");
}
function cleanMemoryForPrompt(memory){
  if(!memory) return "";
  let m = String(memory);
  m = m.split("Comment, mon fréro").join("");
  m = m.split("Comment").join("");
  return m.trim();
}
function cleanVocalReply(raw){
  if(!raw) return "";
  let t = String(raw).trim();
  if(t.indexOf("{")!==0) return t;
  try{ const j = JSON.parse(t); return String(j.reply || j.text || j.message || "").trim(); }catch{ return t; }
}
function cleanMathForWhatsApp(text){
  if(!text) return "";
  let t = String(text);
  t = t.split("$").join("");
  t = t.split("{").join("").split("}").join("");
  return t;
}
let STATS = { whatsappToday: 0, appToday: 0, totalMessages: 0, suspects: 0, lastSuspect: null, lastSuspectText: null, days: {}, lastUpdate: null };
const MOTS_SUSPECTS = ['hack','pirater','pirate','arnaque','escroquer','mot de passe','carte bancaire','code secret','spam','voler','crack','phishing','drogue','bombe','tuer','arme','porno','sexe'];
function getTodayKey(){ return new Date().toISOString().split('T')[0]; }
function checkSuspect(text){ if(!text) return false; const low=text.toLowerCase(); return MOTS_SUSPECTS.some(m=>low.includes(m)); }
function addToStats(source,text,isSuspect){
  const today=getTodayKey();
  if(!STATS.days[today]) STATS.days[today]={wa:0,app:0,total:0};
  if(source==='whatsapp'){ STATS.whatsappToday++; STATS.days[today].wa++; } else { STATS.appToday++; STATS.days[today].app++; }
  STATS.days[today].total++; STATS.totalMessages++; STATS.lastUpdate=new Date().toISOString();
  if(isSuspect){ STATS.suspects++; STATS.lastSuspect=new Date().toISOString(); STATS.lastSuspectText=text?text.slice(0,100):null; }
  STATS.whatsappToday=STATS.days[today].wa; STATS.appToday=STATS.days[today].app;
  return STATS;
}
function withTimeout(promise, ms=15000){
  return Promise.race([promise, new Promise((_,rej)=>setTimeout(()=>rej(new Error("TIMEOUT_"+ms+"MS")), ms))]);
}
function normalizeBoldUnicode(text){
  if(!text) return "";
  let out = "";
  for(const ch of text){
    const c = ch.codePointAt(0);
    if(c>=0x1D400 && c<=0x1D419) out += String.fromCharCode(65 + c - 0x1D400);
    else if(c>=0x1D41A && c<=0x1D433) out += String.fromCharCode(97 + c - 0x1D41A);
    else if(c>=0x1D5D4 && c<=0x1D5ED) out += String.fromCharCode(65 + c - 0x1D5D4);
    else if(c>=0x1D5EE && c<=0x1D607) out += String.fromCharCode(97 + c - 0x1D5EE);
    else if(c>=0x1D7CE && c<=0x1D7D7) out += String.fromCharCode(48 + c - 0x1D7CE);
    else if(c>=0x1D7EC && c<=0x1D7F5) out += String.fromCharCode(48 + c - 0x1D7EC);
    else if(c>=0x1D434 && c<=0x1D44D) out += String.fromCharCode(65 + c - 0x1D434);
    else if(c>=0x1D44E && c<=0x1D467) out += String.fromCharCode(97 + c - 0x1D44E);
    else out += ch;
  }
  return out.normalize("NFC");
}
function toBold(text){
  return text.normalize("NFD").replace(/[A-Za-z0-9]/g,(ch)=>{
    const c=ch.charCodeAt(0);
    if(c>=65&&c<=90) return String.fromCodePoint(0x1D5D4+c-65);
    if(c>=97&&c<=122) return String.fromCodePoint(0x1D5EE+c-97);
    return String.fromCodePoint(0x1D7EC+c-48);
  }).normalize("NFC");
}
function formatForWhatsApp(text){
  if(!text) return "";
  return text;
}
function cleanMessages(input){
  if(!Array.isArray(input)||input.length===0) return null;
  const sliced=input.slice(-12);
  const out=[];
  for(const m of sliced){
    if(!m||!["user","assistant"].includes(m.role)||typeof m.content!=="string") continue;
    let content=m.content.trim(); if(!content) continue;
    if(content.length>8000) content=content.slice(0,8000);
    out.push({role:m.role,content});
  }
  if(out.length===0||out[out.length-1].role!=="user") return null;
  return out;
}
function stripMemoryBlocks(text){
  if(!text) return "";
  let s = String(text);
  s = s.split("[MEMWA").join("[X").split("[MEMORY").join("[X").split("[PHOTO MEMORY").join("[X").split("[LANGUAGE LOCK").join("[X");
  return s.trim();
}
function extractLanguageLock(text){
  if(!text) return null;
  const low = String(text).toLowerCase();
  if(low.indexOf("language lock")<0) return null;
  if(low.includes("(fr)") || low.includes("french") || low.includes("fran")) return "fr";
  if(low.includes("(en)") || low.includes("english") || low.includes("anglais")) return "en";
  if(low.includes("(ht)") || low.includes("creole") || low.includes("krey")) return "ht";
  if(low.includes("(es)") || low.includes("spanish") || low.includes("espanol")) return "es";
  return null;
}
// PARTIE 2/3
function langFromCode(code){
  if(code==="ht") return { code:"ht", name:"Haitian Creole", instruction:"The user wrote in HAITIAN CREOLE. Reply ONLY in Haitian Creole." };
  if(code==="en") return { code:"en", name:"English", instruction:"The user wrote in ENGLISH. Reply ONLY in English." };
  if(code==="es") return { code:"es", name:"Spanish", instruction:"The user wrote in SPANISH. Reply ONLY in Spanish." };
  return { code:"fr", name:"French", instruction:"The user wrote in FRENCH. Reply ONLY in French." };
}
function detectUserLang(text){
  const clean = stripMemoryBlocks(text);
  const t = normalizeBoldUnicode(clean||"").toLowerCase();
  const creoleStrong = ["mwen", "sak pase", "kijan ou ye", "mesi anpil", "poukisa", "kijan", "ou ye", "m ap", "mwen vle", "ban mwen", "kote ou ye"];
  if(creoleStrong.some(w=>t.includes(w))) return { code:"ht", name:"Haitian Creole", instruction:"The user wrote in HAITIAN CREOLE. Reply ONLY in Haitian Creole." };
  const french = ["bonjour", "salut", "je veux", "je voudrais", "fais moi", "fais-moi", "peux-tu", "tu peux", "merci", "refais", "génère", "crée", "comment", "pourquoi", "c'est quoi", "fais-moi un", "un logo", "une photo"];
  if(french.some(w=>t.includes(w))) return { code:"fr", name:"French", instruction:"The user wrote in FRENCH. Reply ONLY in French." };
  const english = ["hello", "hi there", "please", "can you", "could you", "generate", "make me", "create", "i want", "i need", "how to", "what is", "tell me", "give me", "show me"];
  if(english.some(w=>t.includes(w))) return { code:"en", name:"English", instruction:"The user wrote in ENGLISH. Reply ONLY in English." };
  const spanish = ["hola", "quiero", "gracias", "por favor", "como estas", "hazme", "ayuda", "puedes", "necesito", "dime"];
  if(spanish.some(w=>t.includes(w))) return { code:"es", name:"Spanish", instruction:"The user wrote in SPANISH. Reply ONLY in Spanish." };
  return { code:"fr", name:"French", instruction:"The user wrote in FRENCH. Reply ONLY in French." };
}
function getConversationLang(messagesToSend, lastText, extraMemory=""){
  const lastClean = stripMemoryBlocks(lastText);
  const last = normalizeBoldUnicode(lastClean||"").toLowerCase();
  if(last.includes("parle en français") || last.includes("parle francais") || last.includes("en français") || last.includes("speak french")) return { code:"fr", name:"French", instruction:"The user asked to speak FRENCH. Reply ONLY in French from now on." };
  if(last.includes("speak english") || last.includes("in english") || last.includes("parle en anglais")) return { code:"en", name:"English", instruction:"The user asked to speak ENGLISH. Reply ONLY in English from now on." };
  if(last.includes("habla español") || last.includes("en español") || last.includes("parle en espagnol")) return { code:"es", name:"Spanish", instruction:"The user asked to speak SPANISH. Reply ONLY in Spanish from now on." };
  if(last.includes("pale kreyol") || last.includes("en créole") || last.includes("en creole") || last.includes("pale kreyòl")) return { code:"ht", name:"Haitian Creole", instruction:"The user asked to speak HAITIAN CREOLE. Reply ONLY in Haitian Creole from now on." };
  const allText = (messagesToSend || []).map(m=>m.content||"").join("\n") + "\n" + (lastText||"") + "\n" + (extraMemory||"");
  const lock = extractLanguageLock(allText);
  if(lock) return langFromCode(lock);
  const firstUser = (messagesToSend || []).find(m=>m.role==="user");
  const firstText = firstUser ? stripMemoryBlocks(firstUser.content) : stripMemoryBlocks(lastText);
  return detectUserLang(firstText);
}
function hasWholeWord(t, words){
  const low = (t||"").toLowerCase();
  return words.some(w=>low.includes(w.toLowerCase()));
}
function isPhotoQuestion(t){
  const low = (t||"").toLowerCase();
  return low.includes("quoi") || low.includes("qu'est-ce") || low.includes("c'est quoi") || low.includes("explique") || low.includes("décris") || low.includes("decrit") || low.includes("comprendre") || low.includes("veut dire") || low.includes("que signifie") || low.includes("what is") || low.includes("what does") || low.includes("explain") || low.includes("describe") || low.includes("kisa") || low.includes("ki sa") || low.includes("sa vle di");
}
function getTooLongMsg(langCode, len){
  if(langCode==="en") return "Hello, this is NEXORA OMNI V1. Your message is too long ("+len+" chars). Send it in 3 small parts. Send Part 1 only.";
  if(langCode==="es") return "Hola, soy NEXORA OMNI V1. Tu mensaje es demasiado largo ("+len+"). Envíalo en 3 partes. Envía solo la Parte 1.";
  if(langCode==="ht") return "Bonjou, se NEXORA OMNI V1. Mesaj ou a twò long ("+len+"). Voye l an 3 ti pati. Voye Pati 1 sèlman.";
  return "Bonjour, c'est NEXORA OMNI V1. Ton message est trop long ("+len+" caractères). Envoie-le en 3 petites parties. Envoie la Partie 1 seulement.";
}
function getSecretMsg(langCode){
  if(langCode==="en") return "Never send your admin code / password on WhatsApp. Change it now, and resend without private info.";
  if(langCode==="es") return "Nunca me envíes tu código de admin / contraseña por WhatsApp. Cámbialo ahora.";
  if(langCode==="ht") return "Tanpri pa voye kòd administratè ou sou WhatsApp. Chanje l touswit.";
  return "Ne m'envoie jamais ton code admin / mot de passe sur WhatsApp. Change-le tout de suite, et renvoie sans infos privées.";
}
function getVideoMsg(langCode){
  if(langCode==="en") return "Video is for OMNI V1.lite, my lightweight version in production. For now send me a photo, PDF or voice.";
  if(langCode==="es") return "El video es para OMNI V1.lite, mi versión ligera en producción. Por ahora envíame una foto, PDF o vocal.";
  if(langCode==="ht") return "Video a se pou OMNI V1.lite, ti vèsyon lejè mwen an ki an pwodiksyon. Pou kounye a voye m yon foto, PDF oswa vocal.";
  return "La vidéo, c'est pour OMNI V1.lite, ma version légère en production. Pour l'instant envoie-moi une photo, un PDF ou un vocal.";
}
function isSecretMessage(text){
  const low = normalizeBoldUnicode(text||"").toLowerCase();
  return (low.includes('code') && low.includes('administrateur')) || low.includes('admin code') || low.includes('kòd admin') || (low.includes('code') && low.includes('admin'));
}
const GEMINI_TEXT_MODELS = ["gemini-3.8-flash","gemini-3.6-flash","gemini-3.5-flash-lite","gemini-3.1-flash-lite","gemini-2.5-flash-lite"];
const GEMINI_AUDIO_MODELS = ["gemini-3.8-flash","gemini-3.6-flash","gemini-3.5-flash-lite"];
const GEMINI_IMAGE_MODELS = ["gemini-3.8-flash","gemini-3.6-flash","gemini-3.5-flash-lite"];
function detectImageIntent(text){
  const t = normalizeBoldUnicode(stripMemoryBlocks(text)||"").toLowerCase().trim();
  if(!t) return { isImage:false };
  const justeParler = t.includes("parle") || t.includes("explique") || t.includes("c'est quoi") || t.includes("qu'est-ce") || t.includes("what is") || t.includes("tu penses") || t.includes("ton avis") || t.includes("pourquoi") || t.includes("comment") || t.includes("c'est beau");
  if(justeParler) return { isImage:false };
  const veutGenerer = t.includes("génère") || t.includes("genere") || t.includes("crée") || t.includes("cree") || t.includes("fais-moi") || t.includes("fais moi") || t.includes("dessine") || t.includes("make me") || t.includes("generate") || t.includes("create") || t.includes("hazme") || t.includes("fais un") || t.includes("fais une") || t.includes("fè yon logo");
  if(!veutGenerer) return { isImage:false };
  if(t.includes("logo")) return { type:"LOGO", isImage:true };
  if(t.includes("poster") || t.includes("affiche")) return { type:"POSTER", isImage:true };
  return { type:"IMAGE", isImage:true };
}
function getLogoRequest(rawText){
  const t = normalizeBoldUnicode(rawText||"");
  const low = t.toLowerCase();
  if(low.includes("sans texte") || low.includes("sans nom") || low.includes("no text") || low.includes("without text") || low.includes("pas de texte") || low.includes("no words")){ return { hasText: false, text: "" }; }
  const quoted = t.match(/["'«]([^"'»]+)["'»]/);
  if(quoted && quoted[1].trim().length > 1) return { hasText: true, text: quoted[1].trim() };
  return { hasText: false, text: "" };
}
function buildLogoPrompt(rawText){
  const req = getLogoRequest(rawText);
  let context = normalizeBoldUnicode(rawText||"").trim();
  if(context.length > 80) context = "";
  if(req.hasText){ return 'Professional minimalist vector logo with the exact text "' + req.text + '", clean flat design, modern logo, bold clear readable text, no other text, centered, white background, high quality'; }
  return 'Professional minimalist vector logo icon, NO TEXT, NO LETTERS, NO WORDS, NO NUMBERS, only a clean modern symbol, flat design, centered, white background, high quality';
}
function buildPollinationsUrl(prompt, type){
  let enhanced = prompt;
  let model = "flux";
  if(type==="LOGO"){ enhanced = buildLogoPrompt(prompt); model = "gptimage"; }
  else if(type==="POSTER"){ enhanced = 'Professional poster design for "' + prompt + '", vibrant colors, cinematic, high quality'; }
  else { enhanced = 'High quality realistic photo of ' + prompt + ', detailed, sharp, professional photography, natural lighting, 4k'; }
  return "https://image.pollinations.ai/prompt/" + encodeURIComponent(enhanced) + "?width=1024&height=1024&seed=" + Math.floor(Math.random()*100000) + "&model=" + model + "&nologo=true&enhance=false";
}
async function fetchPollinationsAsBase64(prompt, type){
  try{ const url = buildPollinationsUrl(prompt, type); const r = await withTimeout(fetch(url), 15000); if(!r.ok) return null; const buf = Buffer.from(await r.arrayBuffer()); if(buf.length < 1000) return null; return "data:image/jpeg;base64," + buf.toString("base64"); }catch(e){ console.log("[POLLINATIONS FAIL]", e.message); return null; }
}
const REPLICATE_MODELS = [{ name: "flux-schnell", slug: "black-forest-labs/flux-schnell" },{ name: "flux-1.1-pro", slug: "black-forest-labs/flux-1.1-pro" }];
const CLOUDFLARE_IMAGE_MODELS = ["@cf/black-forest-labs/flux-1-schnell","@cf/stabilityai/stable-diffusion-xl-base-1.0","@cf/lykon/dreamshaper-8-lcm"];
async function callCloudflareImage(prompt, type){
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID; const token = process.env.CLOUDFLARE_API_TOKEN; if(!accountId || !token) return null;
  let finalPrompt = prompt; if(type === "LOGO") finalPrompt = buildLogoPrompt(prompt); else if(type === "POSTER") finalPrompt = 'Professional poster design for "' + prompt + '", vibrant colors, cinematic, high quality'; else finalPrompt = 'High quality illustration of ' + prompt + ', detailed, sharp, professional, 4k';
  for(const model of CLOUDFLARE_IMAGE_MODELS){ try{ const res = await withTimeout(fetch("https://api.cloudflare.com/client/v4/accounts/" + accountId + "/ai/run/" + model, { method: "POST", headers: { "Authorization": "Bearer " + token, "Content-Type": "application/json" }, body: JSON.stringify({ prompt: finalPrompt }) }), 20000); if(!res.ok) continue; const ct = res.headers.get("content-type") || ""; if(ct.includes("application/json")){ const data = await res.json().catch(()=>null); if(data && data.result && data.result.image && data.result.image.length > 1000) return "data:image/png;base64," + data.result.image; continue; } const buf = Buffer.from(await res.arrayBuffer()); if(buf.length < 1000) continue; return "data:image/png;base64," + buf.toString("base64"); }catch(e){ continue; } } return null;
}
async function callCloudflareImageEdit(base64Image, mime, prompt) {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID; const token = process.env.CLOUDFLARE_API_TOKEN; if (!accountId || !token) return null; const model = "@cf/black-forest-labs/flux-2-klein-4b";
  try { const imageArray = Array.from(Buffer.from(base64Image, 'base64')); const res = await withTimeout(fetch("https://api.cloudflare.com/client/v4/accounts/" + accountId + "/ai/run/" + model, { method: "POST", headers: { "Authorization": "Bearer " + token, "Content-Type": "application/json" }, body: JSON.stringify({ prompt: prompt, image: imageArray }) }), 30000); if (!res.ok) return null; const buf = Buffer.from(await res.arrayBuffer()); if (buf.length < 1000) return null; return "data:image/jpeg;base64," + buf.toString("base64"); } catch (e) { return null; }
}
async function callReplicateImageEdit(base64Image, mime, prompt) {
  const token = process.env.REPLICATE_API_TOKEN; if (!token) return null; const modelSlug = "black-forest-labs/flux-kontext-pro"; const dataUri = "data:" + mime + ";base64," + base64Image;
  try { const start = await withTimeout(fetch("https://api.replicate.com/v1/models/" + modelSlug + "/predictions", { method: "POST", headers: { "Authorization": "Bearer " + token, "Content-Type": "application/json" }, body: JSON.stringify({ input: { prompt: prompt, input_image: dataUri, aspect_ratio: "match_input_image", output_format: "jpg" } }) }), 10000); const pred = await start.json().catch(()=>null); if(!start.ok || !pred || !pred.urls || !pred.urls.get) return null; const data = await replicatePoll(pred.urls.get, token); if(!data) return null; const imgUrl = Array.isArray(data.output) ? data.output[0] : data.output; if(!imgUrl) return null; const imgRes = await withTimeout(fetch(imgUrl), 15000); const buf = Buffer.from(await imgRes.arrayBuffer()); if(buf.length < 1000) return null; return "data:image/jpeg;base64," + buf.toString("base64"); } catch (e) { return null; }
}
async function replicatePoll(getUrl, token){ for(let i=0;i<8;i++){ await new Promise(r=>setTimeout(r,2000)); const check = await withTimeout(fetch(getUrl, { headers: { "Authorization": "Bearer " + token } }), 8000); const data = await check.json().catch(()=>null); if(data && data.status==="succeeded") return data; if(data && (data.status==="failed" || data.status==="canceled")) return null; } return null; }
async function callReplicateImage(prompt, type){
  const token = process.env.REPLICATE_API_TOKEN; if(!token) return null; let finalPrompt = prompt; if(type === "LOGO") finalPrompt = buildLogoPrompt(prompt); else if(type === "POSTER") finalPrompt = 'Professional poster design for "' + prompt + '", vibrant colors, cinematic, high quality'; else finalPrompt = 'High quality illustration of ' + prompt + ', detailed, sharp, professional, 4k';
  for(const m of REPLICATE_MODELS){ try{ const start = await withTimeout(fetch("https://api.replicate.com/v1/models/" + m.slug + "/predictions", { method: "POST", headers: { "Authorization": "Bearer " + token, "Content-Type": "application/json" }, body: JSON.stringify({ input: { prompt: finalPrompt } }) }), 10000); const pred = await start.json().catch(()=>null); if(!start.ok || !pred || !pred.urls || !pred.urls.get) continue; const data = await replicatePoll(pred.urls.get, token); if(!data) continue; const imgUrl = Array.isArray(data.output) ? data.output[0] : data.output; if(!imgUrl) continue; const imgRes = await withTimeout(fetch(imgUrl), 15000); const buf = Buffer.from(await imgRes.arrayBuffer()); if(buf.length < 1000) continue; return "data:image/png;base64," + buf.toString("base64"); }catch(e){ continue; } } return null;
}
async function callReplicateTranscribe(base64, mime){
  const token = process.env.REPLICATE_API_TOKEN; if(!token) return null;
  try{ const start = await withTimeout(fetch("https://api.replicate.com/v1/models/openai/whisper/predictions", { method: "POST", headers: { "Authorization": "Bearer " + token, "Content-Type": "application/json" }, body: JSON.stringify({ input: { audio: "data:" + mime + ";base64," + base64 } }) }), 10000); const pred = await start.json().catch(()=>null); if(!start.ok || !pred || !pred.urls || !pred.urls.get) return null; const data = await replicatePoll(pred.urls.get, token); if(!data) return null; const out = data.output; if(typeof out === "string") return out; if(out && out.transcription) return out.transcription; if(out && out.text) return out.text; if(Array.isArray(out)) return out.join(" "); return null; }catch(e){ return null; }
}
async function callReplicateVision(base64, mime, question){
  const token = process.env.REPLICATE_API_TOKEN; if(!token) return null;
  try{ const start = await withTimeout(fetch("https://api.replicate.com/v1/models/meta/llama-3.2-90b-vision-instruct/predictions", { method: "POST", headers: { "Authorization": "Bearer " + token, "Content-Type": "application/json" }, body: JSON.stringify({ input: { image: "data:" + mime + ";base64," + base64, prompt: question || "Décris ce fichier en détail, en français, de façon courte et claire." } }) }), 10000); const pred = await start.json().catch(()=>null); if(!start.ok || !pred || !pred.urls || !pred.urls.get) return null; const data = await replicatePoll(pred.urls.get, token); if(!data) return null; const out = data.output; if(typeof out === "string") return out; if(Array.isArray(out)) return out.join(""); return null; }catch(e){ return null; }
}
// PARTIE 3/3 - FIN
async function callReplicateText(prompt, langInstruction){
  const token = process.env.REPLICATE_API_TOKEN; if(!token) return null;
  try{ const start = await withTimeout(fetch("https://api.replicate.com/v1/models/meta/meta-llama-3-70b-instruct/predictions", { method: "POST", headers: { "Authorization": "Bearer " + token, "Content-Type": "application/json" }, body: JSON.stringify({ input: { prompt: SYSTEM_PROMPT + "\n" + langInstruction + "\nUser: " + prompt + "\nAssistant:", max_new_tokens: 800 } }) }), 10000); const pred = await start.json().catch(()=>null); if(!start.ok || !pred || !pred.urls || !pred.urls.get) return null; const data = await replicatePoll(pred.urls.get, token); if(!data) return null; const out = data.output; if(typeof out === "string") return out; if(Array.isArray(out)) return out.join(""); return null; }catch(e){ console.log("[REPLICATE TEXT FAIL]", e.message); return null; }
}
const OPENROUTER_MODELS = ["openrouter/auto","meta-llama/llama-3.3-70b-instruct","qwen/qwen3-235b-a22b"];
async function callGroqText(messages, langInstruction){
  const key = process.env.GROQ_API_KEY; if(!key){ console.log("[GROQ SKIP] pas de GROQ_API_KEY"); return null; }
  try{ const res = await withTimeout(fetch("https://api.groq.com/openai/v1/chat/completions", { method:"POST", headers:{ "Authorization": "Bearer " + key, "Content-Type":"application/json" }, body: JSON.stringify({ model: "llama-3.3-70b-versatile", messages: [{ role:"system", content: SYSTEM_PROMPT + "\n" + langInstruction }, ...messages.map(m=>({ role:m.role, content: stripMemoryBlocks(m.content) }))], max_tokens: 2048, temperature: 0.7 }) }), 12000); const data = await res.json().catch(()=>null); if(!res.ok){ console.log("[GROQ FAIL]", res.status); return null; } const txt = data && data.choices && data.choices[0] && data.choices[0].message ? data.choices[0].message.content : null; if(txt){ console.log("[GROQ OK]"); return txt; } }catch(e){ console.log("[GROQ FAIL]", e.message); } return null;
}
async function callOpenRouterText(messages, langInstruction){
  const key = process.env.OPENROUTER_API_KEY; if(!key) return null;
  for(const model of OPENROUTER_MODELS){ try{ const res = await withTimeout(fetch("https://openrouter.ai/api/v1/chat/completions", { method:"POST", headers:{ "Authorization": "Bearer " + key, "Content-Type": "application/json", "HTTP-Referer": "https://aither-intelligence.com", "X-Title": "NEXORA OMNI V1" }, body: JSON.stringify({ model, messages: [{ role:"system", content: SYSTEM_PROMPT + "\n" + langInstruction }, ...messages.map(m=>({ role:m.role, content: stripMemoryBlocks(m.content) }))], max_tokens: 2048, temperature: 0.7 }) }), 12000); const data = await res.json().catch(()=>null); if(!res.ok){ console.log("[OPENROUTER FAIL]", model, res.status); continue; } const txt = data && data.choices && data.choices[0] && data.choices[0].message ? data.choices[0].message.content : null; if(txt){ console.log("[OPENROUTER OK]", model); return txt; } }catch(e){ console.log("[OPENROUTER FAIL]", model, e.message); continue; } } return null;
}
const HF_TEXT_MODELS = ["meta-llama/Meta-Llama-3.1-8B-Instruct","Qwen/Qwen2.5-7B-Instruct","mistralai/Mistral-7B-Instruct-v0.3"];
async function callHFText(messages, langInstruction){
  const token = process.env.HF_TOKEN; if(!token) return null; const prompt = messages.map(m=>m.role + ": " + stripMemoryBlocks(m.content)).join("\n") + "\nAssistant:";
  for(const model of HF_TEXT_MODELS){ try{ const res = await withTimeout(fetch("https://api-inference.huggingface.co/models/" + model, { method:"POST", headers:{ "Authorization": "Bearer " + token, "Content-Type":"application/json" }, body: JSON.stringify({ inputs: SYSTEM_PROMPT + "\n" + langInstruction + "\n" + prompt, parameters: { max_new_tokens: 800, temperature: 0.7, return_full_text: false } }) }), 12000); const data = await res.json().catch(()=>null); const txt = Array.isArray(data) ? data[0].generated_text : data ? data.generated_text : null; if(txt){ console.log("[HF OK]", model); return String(txt).trim(); } }catch(e){ console.log("[HF FAIL]", model, e.message); continue; } } return null;
}
async function callHFImage(prompt, type){
  const token = process.env.HF_TOKEN; if(!token) return null; let finalPrompt = prompt; if(type==="LOGO") finalPrompt = buildLogoPrompt(prompt); else if(type==="POSTER") finalPrompt = 'Professional poster design for "' + prompt + '", vibrant colors, cinematic'; else finalPrompt = 'High quality illustration of ' + prompt + ', detailed, sharp';
  const models = ["black-forest-labs/FLUX.1-schnell", "stabilityai/stable-diffusion-xl-base-1.0"];
  for(const model of models){ try{ const res = await withTimeout(fetch("https://api-inference.huggingface.co/models/" + model, { method:"POST", headers:{ "Authorization":"Bearer " + token, "Content-Type":"application/json" }, body: JSON.stringify({ inputs: finalPrompt }) }), 25000); if(!res.ok) continue; const buf = Buffer.from(await res.arrayBuffer()); if(buf.length < 1000) continue; return "data:image/png;base64," + buf.toString("base64"); }catch(e){ continue; } } return null;
}
async function fetchMediaForGemini(mediaUrl){ if(!mediaUrl) return null; try{ const r = await withTimeout(fetch(mediaUrl), 15000); if(!r.ok) return null; const buf = Buffer.from(await r.arrayBuffer()); let mime = r.headers.get("content-type") || "image/jpeg"; return { inlineData: { mimeType: mime, data: buf.toString("base64") } }; }catch{ return null; } }
function isRefusalVocal(text){ if(!text) return false; const t = normalizeBoldUnicode(text).toLowerCase(); return t.includes("ne peux pas écouter") || t.includes("cannot listen") || t.includes("je ne peux pas écouter les vocaux") || t.includes("i cannot listen"); }
function isRefusalMedia(text){ if(!text) return false; const t = normalizeBoldUnicode(text).toLowerCase(); return t.includes("je ne peux pas lire") || t.includes("i cannot read") || t.includes("je ne peux pas voir"); }
async function callGeminiWithFallback(contents, isImageGen, isAudio, langInstruction){
  const keys = [process.env.GEMINI_API_KEY, process.env.GEMINI_API_KEY_2].filter(Boolean); if(keys.length === 0) throw new Error("GEMINI_API_KEY manquant dans Vercel"); let models = GEMINI_TEXT_MODELS; if(isImageGen) models = GEMINI_IMAGE_MODELS; if(isAudio) models = GEMINI_AUDIO_MODELS; let lastError = null;
  for(const apiKey of keys){ for(const model of models){ try{ const body = { contents, generationConfig:{ temperature:0.7, maxOutputTokens: 2048 } }; if(!isImageGen){ body.system_instruction = { parts:[{ text: SYSTEM_PROMPT + (langInstruction ? "\n\n# CURRENT USER LANGUAGE\n" + langInstruction + "\n" : "") }] }; } else { body.generationConfig.responseModalities = ["TEXT", "IMAGE"]; body.generationConfig.imageConfig = { aspectRatio: "1:1" }; } const res = await withTimeout(fetch("https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent?key=" + apiKey, { method:"POST", headers:{ "Content-Type":"application/json" }, body: JSON.stringify(body) }), 12000); const data = await res.json().catch(()=>null); if(!res.ok){ console.log("[GEMINI FAIL]", model, "clé", keys.indexOf(apiKey)+1, data && data.error ? data.error.message : res.status); lastError = data && data.error ? data.error.message : "Gemini "+res.status; continue; } const parts = data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts ? data.candidates[0].content.parts : []; const text = parts.filter(p=>p.text).map(p=>p.text).join(""); const imgPart = parts.find(p=>p.inlineData); if(text || imgPart){ return { reply: text || "Image générée", imageData: imgPart ? "data:" + imgPart.inlineData.mimeType + ";base64," + imgPart.inlineData.data : null, model }; } }catch(e){ lastError = e.message; continue; } } } throw new Error(lastError || "Gemini indisponible");
}
async function callGeminiImage(prompt, type, langInstruction){
  let finalPrompt = prompt; if(type === "LOGO") finalPrompt = buildLogoPrompt(prompt); else if(type === "POSTER") finalPrompt = 'Professional poster design for "' + prompt + '", vibrant colors, cinematic'; else finalPrompt = 'High quality illustration of ' + prompt + ', detailed, sharp, 4k';
  try{ const contents = [{ role:"user", parts:[{ text: finalPrompt + " " + (langInstruction||"") }] }]; const r = await callGeminiWithFallback(contents, true, false, langInstruction); if(r.imageData) return r.imageData; }catch(e){ console.log("[GEMINI IMAGE FAIL]", type, e.message); } return null;
}
async function generateImageWithAllRelays(prompt, type, langInstruction){
  const rep = await callReplicateImage(prompt, type); if(rep) { console.log("[IMAGE] Replicate"); return { image: rep, source: "Replicate" }; }
  const gem = await callGeminiImage(prompt, type, langInstruction); if(gem) { console.log("[IMAGE] Gemini"); return { image: gem, source: "Gemini Image" }; }
  const cf = await callCloudflareImage(prompt, type); if(cf) { console.log("[IMAGE] Cloudflare"); return { image: cf, source: "Cloudflare Flux" }; }
  const hf = await callHFImage(prompt, type); if(hf) { console.log("[IMAGE] HF"); return { image: hf, source: "Hugging Face" }; }
  const poll = await fetchPollinationsAsBase64(prompt, type); if(poll) { console.log("[IMAGE] Pollinations"); return { image: poll, source: "Image" }; }
  return { image: null, source: null };
}
async function callOMNI(messagesToSend, extra){
  extra = extra || {};
  const lastTextRaw = messagesToSend[messagesToSend.length-1].content;
  const lastText = stripMemoryBlocks(lastTextRaw);
  const hasMedia = !!(extra.mediaBase64 || extra.mediaUrl);
  const memoryText = cleanMemoryForPrompt(extra.memory || "");
  const lang = getConversationLang(messagesToSend, lastTextRaw, memoryText);
  const isFirstMessage = extra.isFirstMessage === true || messagesToSend.length <= 1;
  const firstMsgInstruction = isFirstMessage ? "C'est le PREMIER message. Présente-toi en 1 phrase, puis réponds." : "Ce n'est PAS le premier message. Ne te présente pas.";
  const langInstruction = lang.instruction + "\n" + firstMsgInstruction + (memoryText ? "\n\n# USER MEMORY :\n" + memoryText + "\n" : "");
  console.log("[OMNI] Langue:", lang.code, "| texte:", lastText.slice(0,80), "| memory len:", memoryText.length);
  const R = lang.code==="en" ? { remade:"Here's your remade photo", noPhoto:"I don't have your photo anymore, send it again", imageGen:(t)=>"Here's your "+t+" generated", imageFail:"Image servers busy, try again in 1 min" } : lang.code==="ht" ? { remade:"Men foto w refè a", noPhoto:"M pa gen foto w ankò, voye l ankò", imageGen:(t)=>"Men "+t+" w mwen jenere a", imageFail:"Sèvè imaj yo okipe, eseye ankò nan 1 minit" } : lang.code==="es" ? { remade:"Aquí está tu foto rehecha", noPhoto:"Ya no tengo tu foto, envíala de nuevo", imageGen:(t)=>"Aquí está tu "+t+" generado", imageFail:"Servidores ocupados, intenta en 1 min" } : { remade:"Voilà ta photo refaite", noPhoto:"Je n'ai plus ta photo, renvoie-la moi", imageGen:(t)=>"Voilà ton "+t+" généré", imageFail:"Serveurs d'images occupés, réessaie dans 1 min" };
  const branding = getImageBranding();
  if(!hasMedia){
    const tLow = normalizeBoldUnicode(lastText).toLowerCase();
    const parleDeVocal = (tLow.includes("vocal") || tLow.includes("voice") || tLow.includes("audio") || tLow.includes("transcris")) && lastText.length < 150;
    if(parleDeVocal && (tLow.includes("transcris") || tLow.includes("ce vocal") || tLow.includes("mon vocal"))){ return { reply: "Je ne vois pas ton vocal ici, renvoie-le moi et je l'écoute tout de suite.", imageUrl: null, model: "NEXORA OMNI V1 (vocal manquant)" }; }
  }
  if (hasMedia && extra.mediaType !== "audio" && extra.mediaType !== "document") {
    const t = normalizeBoldUnicode(lastText).toLowerCase();
    const isQuestion = isPhotoQuestion(t);
    const isEdit = !isQuestion && hasWholeWord(t, ["refais","refaire","transforme","change","modifie","améliore","remake","edit","enhance","improve"]);
    if (isEdit) {
      let b64 = extra.mediaBase64; let mime = extra.mediaMime || "image/jpeg";
      if (!b64 && extra.mediaUrl) { const m = await fetchMediaForGemini(extra.mediaUrl); if (m) { b64 = m.inlineData.data; mime = m.inlineData.mimeType; } }
      try { let mediaPart = null; if (extra.mediaBase64) mediaPart = { inlineData: { mimeType: extra.mediaMime || "image/jpeg", data: extra.mediaBase64 } }; else if (extra.mediaUrl) mediaPart = await fetchMediaForGemini(extra.mediaUrl); if (!mediaPart) throw new Error("Media vide"); const editContents = [{ role: "user", parts: [{ text: 'Tu es un éditeur d\'image. Modifie cette image comme demandé : "' + lastText + '". Garde la même personne, même composition. ' + langInstruction }, mediaPart] }]; const editResult = await callGeminiWithFallback(editContents, true, false, langInstruction); if (editResult.imageData) return { reply: R.remade, imageUrl: editResult.imageData, imageCaption: branding, model: "NEXORA OMNI V1 + Gemini Image (édition)" }; } catch(e) { console.log("[OMNI] Gemini Edit fail"); }
      if (b64) { const cfEdit = await callCloudflareImageEdit(b64, mime, lastText); if(cfEdit) return { reply: R.remade, imageUrl: cfEdit, imageCaption: branding, model: "NEXORA OMNI V1 + Cloudflare (édition)" }; const replicateEdit = await callReplicateImageEdit(b64, mime, lastText); if(replicateEdit) return { reply: R.remade, imageUrl: replicateEdit, imageCaption: branding, model: "NEXORA OMNI V1 + Replicate (édition)" }; }
      return { reply: "J'ai essayé de modifier ta photo, mais les serveurs sont saturés, renvoie-la dans 1 minute.", imageUrl: null, model: "NEXORA OMNI V1 (édition échouée)" };
    }
  }
  if (!hasMedia) { const t = normalizeBoldUnicode(lastText).toLowerCase().trim(); if(!isPhotoQuestion(t) && hasWholeWord(t, ["refais","améliore","remake","improve","retouche"]) && t.length < 80) return { reply: R.noPhoto, imageUrl: null, model: "NEXORA OMNI V1 (sans photo)" }; }
  if (hasMedia) {
    let mediaPart = null; let base64ForRelay = extra.mediaBase64 || null; let mimeForRelay = extra.mediaMime || "image/jpeg";
    if (extra.mediaBase64) mediaPart = { inlineData: { mimeType: extra.mediaMime || "image/jpeg", data: extra.mediaBase64 } }; else if (extra.mediaUrl) { mediaPart = await fetchMediaForGemini(extra.mediaUrl); if(mediaPart){ base64ForRelay = mediaPart.inlineData.data; mimeForRelay = mediaPart.inlineData.mimeType; } }
    if (!mediaPart) throw new Error("Media vide");
    if (extra.mediaType === "audio") {
      try{ const audioContents = [{ role: "user", parts: [{ text: "Transcris ce vocal mot pour mot, puis réponds à ce que la personne dit, dans sa langue. " + langInstruction }, mediaPart] }]; const audioRes = await callGeminiWithFallback(audioContents, false, true, langInstruction); if(audioRes.reply && !isRefusalVocal(audioRes.reply)){ const clean = cleanVocalReply(audioRes.reply) || audioRes.reply; return { reply: clean, transcription: clean, imageUrl: null, model: "NEXORA OMNI V1 (vocal)" }; } }catch(e){ console.log("[OMNI] Gemini audio fail", e.message); }
      if(base64ForRelay){ const trans = await callReplicateTranscribe(base64ForRelay, mimeForRelay); if(trans){ const txtContents = [{ role: "user", parts: [{ text: 'L\'utilisateur a dit dans un vocal : "' + trans + '". Réponds à ça. ' + langInstruction }] }]; const txtRes = await callGeminiWithFallback(txtContents, false, false, langInstruction); return { reply: txtRes.reply, transcription: trans, imageUrl: null, model: "NEXORA OMNI V1 (vocal Replicate)" }; } }
      return { reply: "Je n'ai pas pu écouter ton vocal, renvoie-le moi.", imageUrl: null, model: "NEXORA OMNI V1 (vocal fail)" };
    }
    try{ const contents = [{ role: "user", parts: [{ text: 'Voici un fichier. Instruction : "' + lastText + '". Décris / analyse ce fichier en court, style WhatsApp. Lis aussi TOUT le texte écrit dessus. ' + langInstruction }, mediaPart] }]; const result = await callGeminiWithFallback(contents, false, true, langInstruction); if(isRefusalMedia(result.reply)) throw new Error("GEMINI_REFUS_MEDIA"); const cleanReply = cleanVocalReply(result.reply) || result.reply; const photoMemory = 'PHOTO - Instruction: "' + lastText + '" - Analyse: ' + cleanReply.slice(0, 900); return { reply: cleanReply, photoMemory: photoMemory, imageUrl: null, model: "NEXORA OMNI V1 (analyse média)" }; }catch(e){ if(base64ForRelay){ const visionText = await callReplicateVision(base64ForRelay, mimeForRelay, 'Analyse ce fichier. Instruction : "' + lastText + '"'); if(visionText) return { reply: visionText, photoMemory: visionText.slice(0,900), imageUrl: null, model: "NEXORA OMNI V1 (vision Replicate)" }; } throw e; }
  }
  const imgIntent = detectImageIntent(lastText);
  if(imgIntent.isImage){ const gen = await generateImageWithAllRelays(lastText, imgIntent.type || "IMAGE", langInstruction); if(gen.image){ return { reply: R.imageGen(imgIntent.type || "image"), imageUrl: gen.image, imageCaption: branding, model: "NEXORA OMNI V1 + " + gen.source }; } return { reply: R.imageFail, imageUrl: null, model: "NEXORA OMNI V1 (image fail)" }; }
  if(extra.mediaType === "video"){ return { reply: getVideoMsg(lang.code), imageUrl: null, model: "NEXORA OMNI V1 (video -> LITE)" }; }
  try{ const contents = messagesToSend.map(m => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })); const gem = await callGeminiWithFallback(contents, false, false, langInstruction); if(gem.reply){ let clean = cleanMathForWhatsApp(cleanVocalReply(gem.reply) || gem.reply); if(isRefusalVocal(clean) || isRefusalMedia(clean)) throw new Error("REFUS"); return { reply: clean, imageUrl: null, model: "NEXORA OMNI V1 + " + gem.model }; } }catch(e){ console.log("[OMNI] Gemini texte fail, fallback Groq...", e.message); }
  try{ const groqReply = await callGroqText(messagesToSend, langInstruction); if(groqReply) return { reply: groqReply, imageUrl: null, model: "NEXORA OMNI V1 + Groq" }; }catch(e){ console.log("[OMNI] Groq fail", e.message); }
  try{ const orReply = await callOpenRouterText(messagesToSend, langInstruction); if(orReply) return { reply: orReply, imageUrl: null, model: "NEXORA OMNI V1 + OpenRouter" }; }catch(e){ console.log("[OMNI] OpenRouter fail", e.message); }
  try{ const hfReply = await callHFText(messagesToSend, langInstruction); if(hfReply) return { reply: hfReply, imageUrl: null, model: "NEXORA OMNI V1 + HF" }; }catch(e){ console.log("[OMNI] HF fail", e.message); }
  try{ const repReply = await callReplicateText(lastText, langInstruction); if(repReply) return { reply: repReply, imageUrl: null, model: "NEXORA OMNI V1 + Replicate" }; }catch(e){ console.log("[OMNI] Replicate fail", e.message); }
  throw new Error("Tous les relais texte ont échoué");
}
export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, x-bot-secret");
  if (req.method === "OPTIONS") { res.statusCode = 204; return res.end(); }
  if (req.method === "GET") return res.status(200).json({ success: true, status: "NEXORA OMNI V1 en ligne" });
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  const headerSecret = req.headers["x-bot-secret"];
  const envSecret = process.env.BOT_SECRET;
  console.log("[AUTH DEBUG]", { hasHeader: !!headerSecret, hasEnv: !!envSecret, headerLen: headerSecret ? String(headerSecret).length : 0, envLen: envSecret ? String(envSecret).length : 0, match: headerSecret === envSecret });
  if (!envSecret) return res.status(401).json({ error: "Unauthorized", reason: "env_missing" });
  if (!headerSecret) return res.status(401).json({ error: "Unauthorized", reason: "header_missing" });
  if (headerSecret !== envSecret) return res.status(401).json({ error: "Unauthorized", reason: "secret_mismatch" });
  try {
    const body = req.body || {};
    let userMessage = (body.userMessage || "").toString();
    let history = Array.isArray(body.history) ? body.history : [];
    let memory = (body.memory || "").toString();
    let isFirstMessage = body.isFirstMessage === true;
    const phone = (body.phone || body.userId || body.from || "unknown").toString();
    if (!userMessage && Array.isArray(body.messages) && body.messages.length > 0) { const msgs = body.messages; const last = msgs[msgs.length - 1]; userMessage = (last.content || "").toString(); history = msgs.slice(0, -1); }
    const mediaBase64 = body.mediaBase64 || body.media_base64 || null;
    const mediaType = body.mediaType || null;
    const mediaMime = body.mediaMime || body.media_mime || (mediaType === "audio" ? "audio/ogg;codecs=opus" : mediaType === "image" ? "image/jpeg" : mediaType === "video" ? "video/mp4" : "application/pdf");
    const mediaUrl = body.mediaUrl || null;
    if (!userMessage && !mediaBase64 && !mediaUrl) return res.status(200).json({ reply: "Je n'ai rien reçu, renvoie ton message stp." });
    const tempLang = getConversationLang([...history, { role: "user", content: userMessage }], userMessage, memory);
    const langCode = tempLang.code || "fr";
    if (userMessage && isSecretMessage(userMessage)) return res.status(200).json({ reply: getSecretMsg(langCode), suspect: false });
    if (isForgetRequest(userMessage)) {
      await deleteUserMemory(phone);
      const forgetMsg = langCode==="ht" ? "C'est fait, mwen bliye tout. On recommence à zéro. C'est quoi ton prénom, on refait connaissance ?" : langCode==="en" ? "Done, I forgot everything. Let's start from zero. What's your name?" : langCode==="es" ? "Listo, olvidé todo. Empezamos de cero. ¿Cómo te llamas?" : "C'est fait mon fréro, j'ai tout oublié. On recommence à zéro. C'est quoi ton prénom, on refait connaissance ?";
      return res.status(200).json({ reply: forgetMsg, suspect: false, memoryCleared: true });
    }
    if (userMessage.length > 3000) { return res.status(200).json({ reply: getTooLongMsg(langCode, userMessage.length), suspect: false }); }
    if (!memory && phone !== "unknown") { memory = await getUserMemory(phone); console.log("[MEMORY] Upstash lu pour", phone, "len:", memory.length); }
    memory = cleanMemoryForPrompt(memory);
    console.log("[VERCEL] Reçu | userMessage len:", userMessage.length, "| history:", history.length, "| memory len:", memory.length, "| media:", mediaType || "none", "| 1er:", isFirstMessage, "| phone:", phone.slice(-4));
    const messagesToSend = [...history.filter(m => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string"), { role: "user", content: userMessage }];
    const cleaned = cleanMessages(messagesToSend);
    if (!cleaned) return res.status(200).json({ reply: "Je n'ai pas compris, renvoie ton message stp." });
    const result = await callOMNI(cleaned, { mediaBase64: mediaBase64 || null, mediaUrl: mediaUrl || null, mediaType: mediaType || null, mediaMime: mediaMime, memory: memory, isFirstMessage });
    let newMemory = memory || "";
    if (result.photoMemory) newMemory = (newMemory + "\n" + result.photoMemory).slice(-8000);
    if (result.transcription) newMemory = (newMemory + "\nVOCAL: " + String(result.transcription).slice(0,500)).slice(-8000);
    const mName = userMessage.match(/je m'appelle\s+([A-Za-zÀ-ÿ\- ]{2,30})/i) || userMessage.match(/moi c'est\s+([A-Za-zÀ-ÿ\- ]{2,30})/i) || userMessage.match(/appelle-moi\s+([A-Za-zÀ-ÿ\- ]{2,30})/i);
    if (mName && mName[1] && mName[1].toLowerCase().trim() !== "comment") { const prenom = mName[1].trim(); if (!newMemory.toLowerCase().includes(prenom.toLowerCase())) newMemory = (newMemory + "\nPRENOM: " + prenom).slice(-8000); }
    if (phone !== "unknown" && newMemory !== memory) { await saveUserMemory(phone, newMemory); console.log("[MEMORY] Upstash sauvegardé pour", phone, "new len:", newMemory.length); }
    const isSuspect = checkSuspect(userMessage);
    addToStats('whatsapp', userMessage, isSuspect);
    return res.status(200).json({ reply: result.reply, transcription: result.transcription || null, photoMemory: result.photoMemory || null, suspect: isSuspect, imageUrl: result.imageUrl || null, imageCaption: result.imageCaption || IMAGE_BRANDING, model: result.model || "NEXORA OMNI V1", memory: newMemory });
  } catch (e) {
    console.error("[VERCEL] Handler error:", e.message, e.stack);
    return res.status(500).json({ error: e.message, reply: "J'ai eu un petit problème avec le serveur 😔\n\nRenvoie ton message, je te réponds tout de suite." });
  }
}