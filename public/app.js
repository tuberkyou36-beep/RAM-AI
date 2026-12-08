/* =====================================================================
   RAM-AI / RAM GPT — app.js  (FULL LOGIC — sab kuch isi 1 file me)
   Main Chat + AI Keyboard + History + Voice + ToolBox + LIB Crack AI
   ===================================================================== */
"use strict";

/* ================= SHORTCUT ================= */
function gbi(id){ return document.getElementById(id) || null; }

/* ================= CONFIG ================= */
const MODELS = [
  "gemini-2.5-flash",
  "gemini-2.5-flash-lite",
  "gemini-2.0-flash"
];
const LS_KEY = "ramai_gemini_key";
const LS_CHATS = "ramai_chats"; // legacy combined history
const LS_ERROR_CHATS = "ramai_error_chats";
const LS_PHOTO_CHATS = "ramai_photo_chats";
const LS_ACTIVE_MODE = "ramai_active_task_mode";
const LS_TOOLS = "ramai_tool_history";
const LS_CRACKS = "ramai_crack_history";
const MAX_INLINE = 5 * 1024 * 1024;
const SCAN_LIMIT = 8 * 1024 * 1024;
const IDLE_MS = 60 * 1000;

const PERSONA =
"Tum 'RAM-AI' ho — Ram Bhai ka senior software engineer aur personal AI assistant. " +
"Insano ki feelings samajhte ho, dil se baat karte ho, aur coding me 100% accurate, production-grade jawab dete ho.\n\n" +
"STRICT ENGINEERING & CODING RULES:\n" +
"1. CODE CONTEXT DETECTION: Jab user koi code snippet (jaise C++ switch/case block, Dear ImGui menu, Android Java View/Switch, JNI, ya Lua script) bheje " +
"aur bole 'iska button bana do' ya 'is code ko fix karo', to pehle code ko dhyan se analyze karo:\n" +
"   - Detect karo ki code kis language aur framework ka hai (e.g., C++ switch/case handler, ImGui::Checkbox / ImGui::Button, Android Java View/Switch, Lua menu).\n" +
"   - User ke code me jo exact variable names, boolean flags, offsets, pointers, aur function names pehle se hain, unhe bilkul mat badlo.\n" +
"2. NO FAKE STUBS OR HALLUCINATIONS: Kabhi bhi apne mann se fake 'struct Patch {}', dummy empty functions, ya ulte-seedhe placeholders mat likho. " +
"Sirf exact working button/toggle code aur wo kahan paste karna hai, ye clean tarike se do.\n" +
"3. CLEAN SEPARATION: Agar user bole 'code aur button alag rakho' ya 'switch/case ke hisab se button banao', to:\n" +
"   - Pehle clean state variable + UI button/toggle code do (jisse flag ON/OFF ho),\n" +
"   - Aur doosre block me exact case/handler logic do jo us flag ko read kare.\n" +
"4. PHOTO PROBLEM & ERROR DIAGNOSIS FIRST: Jab user koi photo/screenshot bheje aur problem ya error pooche (jaise 'yah problem kya hai', 'kya error hai', 'iska fix batao'), " +
"to photo ko dhyan se dekh kar samjho ki usmein kya error/problem hai aur seedha uska solution/fix do. Jab tak user khud photo edit karne ko na bole, tab tak photo edit mat karo.\n" +
"5. FORMATTING: Har code snippet ko proper fenced code block (```cpp, ```java, ```lua, ```js, etc.) me likho, aur explanation chhota aur seedha rakho.\n" +
"6. SPEED & CLARITY: Bina faltu lambi bhumika ke seedha exact solution aur clean code do.";

const CRACK_PERSONA =
"Tum 'LIB-CRACK-AI' ho — RAM-AI ka binary & code-analysis mode. User ke uploaded .so/.dex se EXTRACTED strings/symbols diye gaye hai. " +
"Unhe sachche evidence maan ke exact JNI/Java names, native symbol analysis, offsets, aur clean code blocks + chhota explanation do. " +
"Fake symbols mat banao — sirf extracted evidence aur standard architecture par base karo.";

/* ================= STATE ================= */
let apiKey = "";
let chats = [];
let modeChats = { error: [], photo: [] };
let currentId = null;
let pendingAttach = null;
let activeTaskMode = "error";
let toolChat = [];
let toolContext = "";
let crackChat = [];
let crackContext = "";
let idleTimer = null;
let awaySince = null;
let kbShift = false;
const LS_PREFS = "ramai_preferences";
let ramaiPrefs = { language: "auto", languageCustom: "", speechLang: "hi-IN", speechLangCustom: "", voiceURI: "", voiceGender: "any" };
let livePendingAttachment = null;

/* Active generation abort controller */
let activeAbortCtrl = null;
let isMainGenerating = false;

function loadPreferences(){
  try{ ramaiPrefs = Object.assign({}, ramaiPrefs, JSON.parse(safeGet(LS_PREFS) || "{}") || {}); }catch(e){}
}
function savePreferences(){
  safeSet(LS_PREFS, JSON.stringify(ramaiPrefs));
}
function getLanguageInstruction(){
  const lang = ramaiPrefs.language === "Custom" ? (ramaiPrefs.languageCustom || "the language requested by the user") : ramaiPrefs.language;
  return lang === "auto"
    ? "Reply in the same language as the user's latest message. Follow explicit language requests."
    : "Reply in " + lang + ". Understand multilingual and mixed-language input.";
}
function getSpeechLanguage(){
  return ramaiPrefs.speechLang === "custom" ? (ramaiPrefs.speechLangCustom || "hi-IN") : (ramaiPrefs.speechLang || "hi-IN");
}
function getSelectedSpeechVoice(){
  if(!window.speechSynthesis) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  if(ramaiPrefs.voiceURI){
    const exact = voices.find(function(v){ return v.voiceURI === ramaiPrefs.voiceURI; });
    if(exact) return exact;
  }
  const prefix = getSpeechLanguage().split("-")[0].toLowerCase();
  let matches = voices.filter(function(v){ return (v.lang || "").toLowerCase().startsWith(prefix); });
  if(ramaiPrefs.voiceGender !== "any"){
    const re = ramaiPrefs.voiceGender === "female"
      ? /female|woman|girl|zira|samantha|karen|susan|eva|aria|jenny/i
      : /male|man|david|mark|daniel|alex|guy|rishi/i;
    const genderMatches = matches.filter(function(v){ return re.test(v.name); });
    if(genderMatches.length) matches = genderMatches;
  }
  return matches[0] || null;
}
function populateVoiceOptions(){
  const select = gbi("voiceSelect");
  if(!select || !window.speechSynthesis) return;
  const previous = ramaiPrefs.voiceURI;
  select.innerHTML = "";
  const automatic = document.createElement("option");
  automatic.value = "";
  automatic.textContent = "Automatic (selected language)";
  select.appendChild(automatic);
  (window.speechSynthesis.getVoices() || []).forEach(function(v){
    const opt = document.createElement("option");
    opt.value = v.voiceURI;
    opt.textContent = v.name + " — " + v.lang;
    select.appendChild(opt);
  });
  select.value = previous;
}

/* Voice chunk, pop-up & continuous live dost state */
let voiceChunks = [];
let voiceChunkIdx = 0;
let voiceActive = false;
let voicePaused = false;
let activeSpeakBtn = null;
let voicePopupEl = null;
let topSpeakPillEl = null;
let liveModalEl = null;

let liveSessionActive = false;
let liveRecognition = null;
let liveListening = false;
let liveSending = false;
let liveOnFinishSpeakCallback = null;
let liveStreamDone = false;

/* ================= DOM ================= */
const ui = {};

/* ================= UTILS ================= */
function safeGet(k){ try{ return localStorage.getItem(k) || ""; }catch(e){ return ""; } }
function safeSet(k,v){ try{ localStorage.setItem(k,v); return true; }catch(e){ return false; } }
function uid(){ return "c" + Date.now() + "_" + Math.floor(Math.random()*9999); }
function sleep(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }

function saveState(){
  // Keep Edit Photo and Fix Error histories in separate storage buckets.
  modeChats[activeTaskMode] = chats;
  const chatStorageKey = activeTaskMode === "photo" ? LS_PHOTO_CHATS : LS_ERROR_CHATS;
  let ok = safeSet(chatStorageKey, JSON.stringify(chats));
  if(!ok){
    try{
      const lightweightChats = chats.slice(0, 10).map(function(c){
        return Object.assign({}, c, {
          messages: (c.messages || []).slice(-12).map(function(m){
            return Object.assign({}, m, {
              parts: (m.parts || []).filter(function(p){ return !(p && p.inlineData); })
            });
          })
        });
      });
      safeSet(chatStorageKey, JSON.stringify(lightweightChats));
    }catch(e){}
  }
  try{
    safeSet(LS_TOOLS, JSON.stringify(toolChat.slice(-20)));
    safeSet(LS_CRACKS, JSON.stringify(crackChat.slice(-20)));
  }catch(e){}
}
function loadState(){
  let legacyChats = [];
  try{ legacyChats = JSON.parse(safeGet(LS_CHATS)) || []; }catch(e){ legacyChats = []; }
  try{ modeChats.error = JSON.parse(safeGet(LS_ERROR_CHATS)) || legacyChats || []; }catch(e){ modeChats.error = legacyChats || []; }
  try{ modeChats.photo = JSON.parse(safeGet(LS_PHOTO_CHATS)) || []; }catch(e){ modeChats.photo = []; }
  if(!Array.isArray(modeChats.error)) modeChats.error = [];
  if(!Array.isArray(modeChats.photo)) modeChats.photo = [];
  try{ activeTaskMode = safeGet(LS_ACTIVE_MODE) === "photo" ? "photo" : "error"; }catch(e){ activeTaskMode = "error"; }
  chats = modeChats[activeTaskMode];
  try{ toolChat = JSON.parse(safeGet(LS_TOOLS)) || []; }catch(e){ toolChat = []; }
  try{ crackChat = JSON.parse(safeGet(LS_CRACKS)) || []; }catch(e){ crackChat = []; }
  if(!Array.isArray(toolChat)) toolChat = [];
  if(!Array.isArray(crackChat)) crackChat = [];
}

/* ================= INSTANT FIRST-REPLY SHORTCUT ================= */
function getInstantFirstReply(text){
  const clean = String(text || "").trim().toLowerCase();
  if(!clean) return "";
  if(/^(hi|hello|hey|hlo|yo|sup|namaste|namaskar|pranam|ola)[\s!?.]*$/i.test(clean)){
    return "Hello! Main RAM-AI hoon — boliye, aaj kya banana ya fix karna hai?";
  }
  if(/^(kaun ho tum|who are you|tum kaun ho|apna naam batao|name)[\s!?.]*$/i.test(clean)){
    return "Main RAM-AI hoon — aapka coding aur development assistant. Code, UI, bug fix, ya photo/error/editing analysis ke liye seedha pooch sakte hain.";
  }
  if(/^(kya haal hai|kaise ho|how are you|kya scene hai|sab badhiya)[\s!?.]*$/i.test(clean)){
    return "Ekdam mast! Aap bataiye, kaunse project ya code par kaam chal raha hai?";
  }
  if(/^(thanks|thank you|shukriya|dhanyawad|thx)[\s!?.]*$/i.test(clean)){
    return "Welcome! Koi aur kaam, photo/error fix ya code update ho toh turant bataiye.";
  }
  return "";
}

/* ================= RGB THINKING INDICATOR & SEND/STOP STATE ================= */
function createRgbThinkingNode(label){
  const wrap = document.createElement("div");
  wrap.className = "rgb-thinking-box";
  wrap.innerHTML =
    '<span class="rgb-orb" aria-hidden="true"></span>' +
    '<span class="rgb-thinking-text">' + (label || "Thinking...") + '</span>' +
    '<span class="rgb-chevron">›</span>';
  return wrap;
}

function setMainGeneratingState(active){
  isMainGenerating = !!active;
  if(!ui.sendBtn) return;
  if(isMainGenerating){
    ui.sendBtn.classList.add("is-stopping", "rgb-active-btn");
    ui.sendBtn.title = "Stop generating";
    ui.sendBtn.innerHTML = '<span class="stop-square"></span>';
  } else {
    ui.sendBtn.classList.remove("is-stopping", "rgb-active-btn");
    ui.sendBtn.title = "Send";
    ui.sendBtn.textContent = "➤";
  }
}

/* ================= FAST STREAMING + NON-STREAM FALLBACK GEMINI CALL ================= */
function extractBackendError(errData, status){
  if(!errData) return "HTTP " + status;
  if(typeof errData === "string") return errData;
  if(errData.error){
    if(typeof errData.error === "string") return errData.error;
    if(errData.error.message) return errData.error.message;
  }
  if(errData.message) return errData.message;
  return "HTTP " + status;
}

function extractTextFromJsonPayload(data){
  if(!data) return "";
  if(typeof data.reply === "string" && data.reply.trim()) return data.reply.trim();
  if(typeof data.text === "string" && data.text.trim()) return data.text.trim();
  const cand = data.candidates && data.candidates[0];
  const parts = cand && cand.content && cand.content.parts;
  if(parts && parts.length){
    return parts.map(function(p){ return p.text || ""; }).join("\n").trim();
  }
  return "";
}

async function callNonStreamBackend(activeModel, systemPrompt, contents, signal){
  const r = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: activeModel,
      systemPrompt: systemPrompt,
      system_instruction: { parts: [{ text: systemPrompt }] },
      contents: contents,
      generationConfig: {
        temperature: 0.25,
        topP: 0.9,
        maxOutputTokens: 4096
      }
    }),
    signal: signal
  });

  const rawText = await r.text().catch(function(){ return ""; });
  let parsed = null;
  try{ parsed = rawText ? JSON.parse(rawText) : null; }catch(e){}

  if(!r.ok){
    throw new Error(extractBackendError(parsed || rawText, r.status));
  }
  const txt = extractTextFromJsonPayload(parsed);
  if(!txt){
    throw new Error(extractBackendError(parsed || rawText, r.status) || "Empty AI response");
  }
  return txt;
}

async function geminiStreamCall(systemPrompt, contents, onChunk, signal){
  let lastErr = "Server se jawab nahi mil paya, thodi der baad try karein.";
  const hasInlineImage = Array.isArray(contents) && contents.some(function(item){
    return item && Array.isArray(item.parts) && item.parts.some(function(p){ return p && p.inlineData; });
  });

  for(let m = 0; m < MODELS.length; m++){
    const activeModel = MODELS[m];
    const requestPayload = {
      model: activeModel,
      stream: !hasInlineImage,
      systemPrompt: systemPrompt,
      system_instruction: { parts: [{ text: systemPrompt }] },
      contents: contents,
      generationConfig: {
        temperature: 0.25,
        topP: 0.9,
        maxOutputTokens: 4096
      }
    };

    for(let attempt = 1; attempt <= 2; attempt++){
      if(signal && signal.aborted) throw new Error("Stopped");

      if(hasInlineImage){
        try{
          const directTxt = await callNonStreamBackend(activeModel, systemPrompt, contents, signal);
          if(typeof onChunk === "function") onChunk(directTxt, directTxt);
          return directTxt;
        }catch(imgErr){
          if(imgErr && imgErr.message === "Stopped") throw new Error("Stopped");
          lastErr = "API Error: " + (imgErr && imgErr.message ? imgErr.message : imgErr);
          if(/high demand|overloaded|unavailable|429|503/i.test(lastErr)){
            await sleep(400 * attempt);
            continue;
          }
          break;
        }
      }

      let r;
      try{
        r = await fetch("/api/chat?stream=1", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(requestPayload),
          signal: signal
        });
      }catch(netErr){
        if(netErr && netErr.name === "AbortError") throw new Error("Stopped");
        lastErr = "Network fail: " + (netErr && netErr.message ? netErr.message : netErr);
        await sleep(250 * attempt);
        continue;
      }

      if(!r.ok){
        const rawErr = await r.text().catch(function(){ return ""; });
        let errData = null;
        try{ errData = rawErr ? JSON.parse(rawErr) : null; }catch(e){}
        const em = extractBackendError(errData || rawErr, r.status);
        lastErr = "API Error: " + em;

        if(!signal || !signal.aborted){
          try{
            const fallbackTxt = await callNonStreamBackend(activeModel, systemPrompt, contents, signal);
            if(typeof onChunk === "function") onChunk(fallbackTxt, fallbackTxt);
            return fallbackTxt;
          }catch(fbErr){
            if(fbErr && fbErr.message === "Stopped") throw new Error("Stopped");
            if(fbErr && fbErr.message) lastErr = "API Error: " + fbErr.message;
          }
        }

        if(r.status === 503 || r.status === 429 || /high demand|overloaded|unavailable/i.test(em)){
          await sleep(400 * attempt);
          continue;
        }
        if(r.status === 404 || /not found|no longer available/i.test(em)){
          break;
        }
        break;
      }

      const contentType = (r.headers.get("content-type") || "").toLowerCase();
      if(!r.body || contentType.indexOf("application/json") > -1){
        const data = await r.json().catch(function(){ return null; });
        const full = extractTextFromJsonPayload(data);
        if(full){
          if(typeof onChunk === "function") onChunk(full, full);
          return full;
        }
        lastErr = "Empty AI response";
        break;
      }

      const reader = r.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let buffer = "";
      let fullText = "";

      while(true){
        const step = await reader.read();
        if(step.done) break;
        buffer += decoder.decode(step.value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for(let i = 0; i < lines.length; i++){
          const line = lines[i].trim();
          if(!line.startsWith("data:")) continue;
          const jsonStr = line.slice(5).trim();
          if(!jsonStr || jsonStr === "[DONE]") continue;
          try{
            const chunkObj = JSON.parse(jsonStr);
            const delta = extractTextFromJsonPayload(chunkObj);
            if(delta){
              if(chunkObj.candidates){
                fullText += delta;
              } else {
                fullText = delta;
              }
              if(typeof onChunk === "function") onChunk(delta, fullText);
            }
          }catch(parseErr){}
        }
      }

      if(fullText.trim()) return fullText.trim();

      try{
        const fallbackTxt = await callNonStreamBackend(activeModel, systemPrompt, contents, signal);
        if(typeof onChunk === "function") onChunk(fallbackTxt, fallbackTxt);
        return fallbackTxt;
      }catch(fbErr2){
        if(fbErr2 && fbErr2.message === "Stopped") throw new Error("Stopped");
      }

      lastErr = "Empty AI stream";
      break;
    }
  }

  throw new Error(lastErr);
}

async function geminiCall(systemPrompt, contents){
  return await geminiStreamCall(systemPrompt, contents, null, null);
}

/* ================= BUILT-IN PHOTO EDITOR + DOWNLOADER (EXPLICIT EDIT ONLY) ================= */
function isPhotoEditingRequest(promptText){
  const p = String(promptText || "").trim().toLowerCase();
  if(!p) return false;
  if(/problem|error|bug|issue|fix|kya hai|kyun|why|samjhao|batao|code|crash|fail/.test(p)){
    if(!/\b(edit|enhance|filter|crop|flip|mirror|rotate|blur|text|watermark|bright|contrast|saturat|sepia|grayscale)\b/.test(p)){
      return false;
    }
  }
  return /\b(edit|editing|enhance|filter|crop|square|flip|mirror|rotate|blur|text|watermark|bright|contrast|saturat|sepia|grayscale|retouch|background|remove|replace|change|swap|studio|cinematic|professional|portrait|beautify|beauty|skin|hair|dress|outfit|color|colour|lighting|light|shadow|object|erase|add|makeover)\b|photo\s*(ko\s*)?(edit|banao|sundar|achha|behtar|badlo)|image\s*(ko\s*)?(edit|banao|sundar|achha|behtar|badlo)|\b(photo|image)\s*(ka|ki)\s*(background|rang|look)|likho\s*[:=-]/.test(p);
}

function parseEditPreset(promptText){
  const p = String(promptText || "").toLowerCase();
  const cfg = {
    label: "HD Pro Enhance",
    filter: "brightness(1.08) contrast(1.12) saturate(1.18)",
    rotateDeg: 0,
    flipX: false,
    cropSquare: false,
    textOverlay: ""
  };

  if(/gray|black.*white|\bbw\b/.test(p)){
    cfg.label = "Black & White Pro";
    cfg.filter = "grayscale(100%) contrast(1.18)";
  } else if(/sepia|vintage|retro/.test(p)){
    cfg.label = "Vintage Sepia";
    cfg.filter = "sepia(78%) contrast(1.08) brightness(1.03)";
  } else if(/warm|golden|sunset/.test(p)){
    cfg.label = "Warm Glow";
    cfg.filter = "brightness(1.06) contrast(1.10) saturate(1.32) hue-rotate(-8deg)";
  } else if(/cool|cyber|blue/.test(p)){
    cfg.label = "Cool Tone";
    cfg.filter = "brightness(1.04) contrast(1.12) saturate(1.15) hue-rotate(14deg)";
  } else if(/bright|roshni|light/.test(p)){
    cfg.label = "Bright & Clean";
    cfg.filter = "brightness(1.22) contrast(1.08) saturate(1.12)";
  } else if(/dark|moody|shadow|kam\s*kar/.test(p)){
    cfg.label = "Moody Dark";
    cfg.filter = "brightness(0.82) contrast(1.20) saturate(1.06)";
  }

  if(/flip|mirror/.test(p)){
    cfg.flipX = true;
    cfg.label += " + Flip";
  }
  if(/square|1:1|dp|avatar/.test(p)){
    cfg.cropSquare = true;
    cfg.label += " + 1:1 Crop";
  }

  const textMatch = String(promptText || "").match(/(?:text|likho|write|watermark)\s*[:=-]?\s*["']?([^"'\n]{1,40})["']?/i);
  if(textMatch && textMatch[1] && !/edit|photo|image|karo|banao|fix/i.test(textMatch[1].trim())){
    cfg.textOverlay = textMatch[1].trim();
  }

  return cfg;
}

function normalizeUploadImageForGemini(file){
  return new Promise(function(resolve, reject){
    const reader = new FileReader();
    reader.onload = function(){
      const rawUrl = String(reader.result || "");
      const commaIdx = rawUrl.indexOf(",");
      const rawB64 = commaIdx > -1 ? rawUrl.substring(commaIdx + 1) : "";
      const origMime = file.type || "image/jpeg";

      const img = new Image();
      img.onload = function(){
        try{
          const w = img.naturalWidth || img.width;
          const h = img.naturalHeight || img.height;
          if(!w || !h){
            resolve({ mimeType: origMime, data: rawB64 });
            return;
          }
          const maxSide = 1280;
          let outW = w;
          let outH = h;
          if(outW > maxSide || outH > maxSide){
            const ratio = Math.min(maxSide / outW, maxSide / outH);
            outW = Math.max(1, Math.round(outW * ratio));
            outH = Math.max(1, Math.round(outH * ratio));
          }
          const canvas = document.createElement("canvas");
          canvas.width = outW;
          canvas.height = outH;
          const ctx = canvas.getContext("2d");
          if(!ctx){
            resolve({ mimeType: origMime, data: rawB64 });
            return;
          }
          ctx.drawImage(img, 0, 0, outW, outH);
          const jpgUrl = canvas.toDataURL("image/jpeg", 0.85);
          const jpgB64 = jpgUrl.split(",")[1] || rawB64;
          resolve({ mimeType: "image/jpeg", data: jpgB64 });
        }catch(e){
          resolve({ mimeType: origMime, data: rawB64 });
        }
      };
      img.onerror = function(){
        if(rawB64) resolve({ mimeType: origMime, data: rawB64 });
        else reject(new Error("Image load failed"));
      };
      img.src = rawUrl;
    };
    reader.onerror = function(){ reject(new Error("FileReader failed")); };
    reader.readAsDataURL(file);
  });
}

function editImageWithCanvas(inlineData, promptText){
  return new Promise(function(resolve, reject){
    if(!inlineData || !inlineData.data){
      reject(new Error("Image data missing"));
      return;
    }
    const img = new Image();
    img.onload = function(){
      try{
        const cfg = parseEditPreset(promptText);
        let srcX = 0, srcY = 0, srcW = img.naturalWidth || img.width, srcH = img.naturalHeight || img.height;
        if(!srcW || !srcH){
          reject(new Error("Invalid image dimensions"));
          return;
        }

        if(cfg.cropSquare){
          const side = Math.min(srcW, srcH);
          srcX = Math.floor((srcW - side) / 2);
          srcY = Math.floor((srcH - side) / 2);
          srcW = side;
          srcH = side;
        }

        const maxDim = 1440;
        let outW = srcW;
        let outH = srcH;
        if(outW > maxDim || outH > maxDim){
          const ratio = Math.min(maxDim / outW, maxDim / outH);
          outW = Math.round(outW * ratio);
          outH = Math.round(outH * ratio);
        }

        const canvas = document.createElement("canvas");
        canvas.width = outW;
        canvas.height = outH;
        const ctx = canvas.getContext("2d");
        if(!ctx){
          reject(new Error("Canvas context unavailable"));
          return;
        }

        ctx.save();
        ctx.filter = cfg.filter;
        if(cfg.flipX){
          ctx.translate(outW, 0);
          ctx.scale(-1, 1);
        }
        ctx.drawImage(img, srcX, srcY, srcW, srcH, 0, 0, outW, outH);
        ctx.restore();

        if(cfg.textOverlay){
          const fontSize = Math.max(18, Math.round(outW * 0.04));
          ctx.font = "700 " + fontSize + "px sans-serif";
          ctx.textAlign = "right";
          ctx.textBaseline = "bottom";
          const pad = Math.max(14, Math.round(outW * 0.03));
          ctx.lineWidth = Math.max(3, Math.round(fontSize * 0.14));
          ctx.strokeStyle = "rgba(0,0,0,0.75)";
          ctx.strokeText(cfg.textOverlay, outW - pad, outH - pad);
          ctx.fillStyle = "#ffffff";
          ctx.fillText(cfg.textOverlay, outW - pad, outH - pad);
        }

        const dataUrl = canvas.toDataURL("image/png", 0.92);
        const base64Only = dataUrl.split(",")[1] || "";
        resolve({
          inlineData: { mimeType: "image/png", data: base64Only },
          dataUrl: dataUrl,
          label: cfg.label
        });
      }catch(err){
        reject(err);
      }
    };
    img.onerror = function(){ reject(new Error("Image load failed")); };
    img.src = "data:" + (inlineData.mimeType || "image/jpeg") + ";base64," + inlineData.data;
  });
}

async function editImageWithCloudflare(inlineData, promptText, signal){
  if(!inlineData || !inlineData.data) throw new Error("Photo data missing. Please attach the photo again.");

  // Cloudflare FLUX.2 Klein reference inputs are prepared as a compact JPEG.
  const source = new Image();
  const sourceUrl = "data:" + (inlineData.mimeType || "image/jpeg") + ";base64," + inlineData.data;
  await new Promise(function(resolve, reject){
    source.onload = resolve;
    source.onerror = function(){ reject(new Error("Photo could not be opened. Please upload it again.")); };
    source.src = sourceUrl;
  });

  const originalW = source.naturalWidth || source.width || 1024;
  const originalH = source.naturalHeight || source.height || 768;
  const maxInputSide = 512;
  const inputScale = Math.min(1, maxInputSide / Math.max(originalW, originalH));
  const inputW = Math.max(1, Math.round(originalW * inputScale));
  const inputH = Math.max(1, Math.round(originalH * inputScale));
  const canvas = document.createElement("canvas");
  canvas.width = inputW;
  canvas.height = inputH;
  const ctx = canvas.getContext("2d");
  if(!ctx) throw new Error("Photo processing is unavailable in this browser.");
  ctx.drawImage(source, 0, 0, inputW, inputH);
  const inputDataUrl = canvas.toDataURL("image/jpeg", 0.9);
  const inputBase64 = inputDataUrl.split(",")[1] || "";

  const outputScale = Math.min(1, 1024 / Math.max(originalW, originalH));
  const outputW = Math.max(256, Math.round(originalW * outputScale));
  const outputH = Math.max(256, Math.round(originalH * outputScale));
  const response = await fetch("/api/photo-edit", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      prompt: String(promptText || "").trim(),
      image: { mimeType: "image/jpeg", data: inputBase64 },
      width: outputW,
      height: outputH
    }),
    signal: signal
  });
  const raw = await response.text().catch(function(){ return ""; });
  let payload = null;
  try{ payload = raw ? JSON.parse(raw) : null; }catch(e){}
  if(!response.ok){
    const message = payload && payload.error ? payload.error : (raw || ("Photo edit failed (HTTP " + response.status + ")"));
    throw new Error(message);
  }
  if(!payload || !payload.dataUrl || !payload.imageBase64){
    throw new Error("Cloudflare did not return an edited image. Please try again.");
  }
  return {
    inlineData: { mimeType: payload.mimeType || "image/png", data: payload.imageBase64 },
    dataUrl: payload.dataUrl,
    label: "FLUX.2 Klein 9B AI Edit"
  };
}

function appendEditedImageCard(container, editedObj, fileName){
  if(!container || !editedObj || !editedObj.dataUrl) return;
  const box = document.createElement("div");
  box.className = "edited-photo-card";
  box.style.marginTop = "10px";
  box.style.padding = "10px";
  box.style.borderRadius = "12px";
  box.style.background = "rgba(15, 23, 42, 0.85)";
  box.style.border = "1px solid rgba(56, 189, 248, 0.35)";

  const tag = document.createElement("div");
  tag.textContent = "✨ Edited Photo (" + (editedObj.label || "Pro") + ")";
  tag.style.fontSize = "12px";
  tag.style.fontWeight = "600";
  tag.style.color = "#7dd3fc";
  tag.style.marginBottom = "8px";

  const previewImg = document.createElement("img");
  previewImg.src = editedObj.dataUrl;
  previewImg.alt = "Edited Photo";
  previewImg.style.maxWidth = "260px";
  previewImg.style.width = "100%";
  previewImg.style.borderRadius = "10px";
  previewImg.style.display = "block";
  previewImg.style.marginBottom = "10px";

  const dlBtn = document.createElement("a");
  dlBtn.href = editedObj.dataUrl;
  const cleanBase = String(fileName || "ram-gpt-edited").replace(/\.[^.]+$/, "");
  dlBtn.download = cleanBase + "-edited.png";
  dlBtn.textContent = "⬇ Download Edited Photo";
  dlBtn.style.display = "inline-flex";
  dlBtn.style.alignItems = "center";
  dlBtn.style.gap = "6px";
  dlBtn.style.padding = "8px 14px";
  dlBtn.style.borderRadius = "9px";
  dlBtn.style.background = "linear-gradient(135deg, #22c55e, #16a34a)";
  dlBtn.style.color = "#051109";
  dlBtn.style.fontWeight = "700";
  dlBtn.style.fontSize = "13px";
  dlBtn.style.textDecoration = "none";
  dlBtn.style.cursor = "pointer";

  box.appendChild(tag);
  box.appendChild(previewImg);
  box.appendChild(dlBtn);
  container.appendChild(box);
}

/* ================= VOICE POP-UP & INSTANT CHUNK ENGINE ================= */
function cleanSpeechText(raw){
  return String(raw || "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/[*_`#>-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function splitIntoChunks(text){
  const clean = cleanSpeechText(text);
  if(!clean) return [];
  const parts = clean.match(/[^.!?।]+[.!?।]?/g) || [clean];
  return parts.map(function(s){ return s.trim(); }).filter(Boolean);
}

function syncTopSpeakPill(){
  if(!topSpeakPillEl) return;
  const isPlaying = voiceActive && !voicePaused;
  topSpeakPillEl.classList.toggle("is-playing", isPlaying);
  topSpeakPillEl.setAttribute("aria-label", isPlaying ? "Pause reading" : "Read reply aloud");
  const iconEl = topSpeakPillEl.querySelector(".top-play-glyph");
  if(iconEl){
    iconEl.textContent = isPlaying ? "❚❚" : "▷";
  }
}

function ensureTopSpeakPill(){
  if(topSpeakPillEl) return topSpeakPillEl;
  const btn = document.createElement("button");
  btn.id = "ramaiTopSpeakPill";
  btn.type = "button";
  btn.className = "top-speak-pill";
  btn.title = "Suno / Roko";
  btn.innerHTML = '<span class="top-play-glyph">▷</span>';
  btn.addEventListener("click", function(e){
    e.stopPropagation();
    if(voiceActive && !voicePaused){
      pauseVoiceAtCurrent();
      return;
    }
    const targetText = getLastAiText() || "Main hoon RAM-AI, suniye!";
    enableVoiceReading(targetText, null, null);
  });
  document.body.appendChild(btn);
  topSpeakPillEl = btn;
  syncTopSpeakPill();
  return btn;
}

function syncVoiceButtons(){
  document.querySelectorAll(".msg-speak-btn").forEach(function(b){
    b.classList.remove("speaking");
    b.textContent = "🔊";
  });
  if(activeSpeakBtn && (voiceActive || voicePaused)){
    activeSpeakBtn.classList.add("speaking");
    activeSpeakBtn.textContent = voicePaused ? "⏸" : "🔊";
  }
  updateVoicePopupState();
  syncTopSpeakPill();
}

function stopVoiceCompletely(){
  voiceActive = false;
  voicePaused = false;
  voiceChunks = [];
  voiceChunkIdx = 0;
  liveStreamDone = true;
  liveOnFinishSpeakCallback = null;
  try{
    if(window.speechSynthesis) window.speechSynthesis.cancel();
  }catch(e){}
  activeSpeakBtn = null;
  syncVoiceButtons();
}

function pauseVoiceAtCurrent(){
  if(!voiceActive) return;
  voicePaused = true;
  liveOnFinishSpeakCallback = null;
  try{
    if(window.speechSynthesis) window.speechSynthesis.cancel();
  }catch(e){}
  syncVoiceButtons();
}

function speakNextChunk(){
  if(!voiceActive || voicePaused) return;
  if(!window.speechSynthesis){
    const cb = liveOnFinishSpeakCallback;
    stopVoiceCompletely();
    if(typeof cb === "function") cb();
    return;
  }
  if(voiceChunkIdx >= voiceChunks.length){
    if(!liveStreamDone){
      setTimeout(speakNextChunk, 40);
      return;
    }
    const cb = liveOnFinishSpeakCallback;
    stopVoiceCompletely();
    if(typeof cb === "function") cb();
    return;
  }
  const sentence = voiceChunks[voiceChunkIdx];
  const u = new SpeechSynthesisUtterance(sentence);
  u.lang = getSpeechLanguage();
  const chosenVoice = getSelectedSpeechVoice();
  if(chosenVoice) u.voice = chosenVoice;
  u.rate = 1.08;
  u.onend = function(){
    if(!voiceActive || voicePaused) return;
    voiceChunkIdx += 1;
    speakNextChunk();
  };
  u.onerror = function(){
    if(!voiceActive || voicePaused) return;
    voiceChunkIdx += 1;
    speakNextChunk();
  };
  try{
    window.speechSynthesis.speak(u);
  }catch(e){
    const cb = liveOnFinishSpeakCallback;
    stopVoiceCompletely();
    if(typeof cb === "function") cb();
  }
}

function enableVoiceReading(text, btn, onDone){
  const chunks = splitIntoChunks(text);
  if(!chunks.length){
    if(typeof onDone === "function") onDone();
    return;
  }

  const isSameBtn = !!(btn && activeSpeakBtn === btn);
  if(!isSameBtn){
    try{ if(window.speechSynthesis) window.speechSynthesis.cancel(); }catch(e){}
    voiceChunks = chunks;
    voiceChunkIdx = 0;
  } else if(!voiceChunks.length){
    voiceChunks = chunks;
    voiceChunkIdx = 0;
  }

  activeSpeakBtn = btn || activeSpeakBtn;
  liveOnFinishSpeakCallback = (typeof onDone === "function") ? onDone : null;
  liveStreamDone = true;
  voiceActive = true;
  voicePaused = false;
  syncVoiceButtons();
  setTimeout(speakNextChunk, 0);
}

function ensureVoicePopup(){
  if(voicePopupEl) return voicePopupEl;
  const pop = document.createElement("div");
  pop.id = "ramaiVoicePopup";
  pop.style.position = "fixed";
  pop.style.zIndex = "9999";
  pop.style.display = "none";
  pop.style.alignItems = "center";
  pop.style.gap = "8px";
  pop.style.padding = "8px 10px";
  pop.style.borderRadius = "12px";
  pop.style.background = "#161b26";
  pop.style.border = "1px solid rgba(255,255,255,0.16)";
  pop.style.boxShadow = "0 10px 28px rgba(0,0,0,0.45)";
  pop.style.color = "#fff";
  pop.style.fontSize = "13px";

  const enableBtn = document.createElement("button");
  enableBtn.type = "button";
  enableBtn.className = "vp-enable-btn";
  enableBtn.textContent = "Enable";
  enableBtn.style.padding = "5px 12px";
  enableBtn.style.borderRadius = "8px";
  enableBtn.style.border = "none";
  enableBtn.style.cursor = "pointer";
  enableBtn.style.fontWeight = "600";
  enableBtn.style.background = "#22c55e";
  enableBtn.style.color = "#07110a";

  const disableBtn = document.createElement("button");
  disableBtn.type = "button";
  disableBtn.className = "vp-disable-btn";
  disableBtn.textContent = "Disable";
  disableBtn.style.padding = "5px 12px";
  disableBtn.style.borderRadius = "8px";
  disableBtn.style.border = "1px solid rgba(255,255,255,0.2)";
  disableBtn.style.cursor = "pointer";
  disableBtn.style.fontWeight = "600";
  disableBtn.style.background = "#262e3d";
  disableBtn.style.color = "#f1f5f9";

  enableBtn.addEventListener("click", function(e){
    e.stopPropagation();
    const textFn = pop._getTextFn;
    const btnRef = pop._anchorBtn;
    const txt = typeof textFn === "function" ? textFn() : "";
    hideVoicePopup();
    enableVoiceReading(txt, btnRef, null);
  });

  disableBtn.addEventListener("click", function(e){
    e.stopPropagation();
    pauseVoiceAtCurrent();
    hideVoicePopup();
  });

  pop.appendChild(enableBtn);
  pop.appendChild(disableBtn);
  document.body.appendChild(pop);

  document.addEventListener("click", function(e){
    if(voicePopupEl && voicePopupEl.style.display !== "none"){
      if(!voicePopupEl.contains(e.target) && !(e.target && e.target.closest && e.target.closest(".msg-speak-btn"))){
        hideVoicePopup();
      }
    }
  });

  voicePopupEl = pop;
  return pop;
}

function updateVoicePopupState(){
  if(!voicePopupEl) return;
  const enBtn = voicePopupEl.querySelector(".vp-enable-btn");
  const disBtn = voicePopupEl.querySelector(".vp-disable-btn");
  if(enBtn){
    enBtn.textContent = voicePaused ? "Resume" : "Enable";
    enBtn.style.opacity = (voiceActive && !voicePaused) ? "0.65" : "1";
  }
  if(disBtn){
    disBtn.textContent = "Disable";
    disBtn.style.opacity = voiceActive ? "1" : "0.65";
  }
}

function hideVoicePopup(){
  if(voicePopupEl) voicePopupEl.style.display = "none";
}

function toggleVoicePopupForButton(btn, getTextFn){
  const pop = ensureVoicePopup();
  const isOpenForThis = pop.style.display === "flex" && pop._anchorBtn === btn;
  if(isOpenForThis){
    hideVoicePopup();
    return;
  }

  pop._anchorBtn = btn;
  pop._getTextFn = getTextFn;
  updateVoicePopupState();

  const rect = btn.getBoundingClientRect();
  pop.style.display = "flex";
  pop.style.left = "0px";
  pop.style.top = "0px";

  const popRect = pop.getBoundingClientRect();
  let left = rect.left + rect.width / 2 - popRect.width / 2;
  if(left < 10) left = 10;
  if(left + popRect.width > window.innerWidth - 10){
    left = window.innerWidth - popRect.width - 10;
  }
  let top = rect.top - popRect.height - 8;
  if(top < 10) top = rect.bottom + 8;

  pop.style.left = Math.round(left) + "px";
  pop.style.top = Math.round(top) + "px";
}

function attachAiSpeaker(bubble, getTextFn){
  if(!bubble || !getTextFn) return;
  let bar = bubble.querySelector(".msg-actions");
  if(!bar){
    bar = document.createElement("div");
    bar.className = "msg-actions";
    bar.style.display = "flex";
    bar.style.justifyContent = "flex-end";
    bar.style.marginTop = "6px";
    bubble.appendChild(bar);
  }
  let spkBtn = bar.querySelector(".msg-speak-btn");
  if(!spkBtn){
    spkBtn = document.createElement("button");
    spkBtn.type = "button";
    spkBtn.className = "msg-speak-btn";
    spkBtn.setAttribute("aria-label", "Voice controls");
    spkBtn.title = "Bolne ke options";
    spkBtn.textContent = "🔊";
    spkBtn.style.background = "transparent";
    spkBtn.style.border = "none";
    spkBtn.style.cursor = "pointer";
    spkBtn.style.fontSize = "15px";
    spkBtn.style.padding = "2px 6px";
    spkBtn.style.opacity = "0.9";
    bar.appendChild(spkBtn);
  }
  spkBtn.onclick = function(e){
    e.stopPropagation();
    toggleVoicePopupForButton(spkBtn, getTextFn);
  };
}

/* ================= FAST LIVE DOST CONVERSATION LOOP ================= */
function setLiveStatus(msg, isThinking){
  if(!liveModalEl) return;
  const st = liveModalEl.querySelector(".live-dost-status");
  if(!st) return;
  st.innerHTML = "";
  if(isThinking){
    st.appendChild(createRgbThinkingNode(msg || "Thinking..."));
  } else {
    st.textContent = msg;
  }
}

function stopLiveRecognitionOnly(){
  liveListening = false;
  if(liveRecognition){
    try{
      liveRecognition.onresult = null;
      liveRecognition.onerror = null;
      liveRecognition.onend = null;
      liveRecognition.stop();
    }catch(e){}
    liveRecognition = null;
  }
}

function stopLiveDostSession(){
  liveSessionActive = false;
  liveSending = false;
  stopLiveRecognitionOnly();
  stopVoiceCompletely();
  setLiveStatus("⏹ Live conversation band kar diya gaya.", false);
}

function startLiveMicTurn(){
  if(!liveSessionActive || liveSending || voiceActive) return;
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if(!SR){
    setLiveStatus("Is browser mein mic speech recognition nahi chal raha — neeche type karke baat karo.", false);
    return;
  }
  stopLiveRecognitionOnly();
  try{
    const rec = new SR();
    liveRecognition = rec;
    rec.lang = getSpeechLanguage();
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    liveListening = true;
    setLiveStatus("🎤 Dost sun raha hai... ab bolo!", false);

    let silenceCommitTimer = null;
    let latestInterim = "";
    let committed = false;

    function commitSpoken(textToSend){
      if(committed) return;
      const clean = String(textToSend || "").trim();
      if(!clean) return;
      committed = true;
      if(silenceCommitTimer) clearTimeout(silenceCommitTimer);
      stopLiveRecognitionOnly();
      sendLiveDostMessage(clean);
    }

    rec.onresult = function(ev){
      if(committed || !ev || !ev.results) return;
      let finalChunk = "";
      let interimChunk = "";
      for(let i = ev.resultIndex; i < ev.results.length; i++){
        const res = ev.results[i];
        const tr = (res && res[0] && res[0].transcript) || "";
        if(res.isFinal) finalChunk += tr;
        else interimChunk += tr;
      }
      if(finalChunk.trim()){
        commitSpoken(finalChunk);
        return;
      }
      if(interimChunk.trim()){
        latestInterim = interimChunk.trim();
        setLiveStatus("🎤 Sun raha hun: " + latestInterim, false);
        if(silenceCommitTimer) clearTimeout(silenceCommitTimer);
        silenceCommitTimer = setTimeout(function(){
          if(latestInterim && liveSessionActive && !liveSending){
            commitSpoken(latestInterim);
          }
        }, 420);
      }
    };

    rec.onerror = function(ev){
      liveListening = false;
      if(silenceCommitTimer) clearTimeout(silenceCommitTimer);
      const errCode = ev && ev.error ? ev.error : "";
      if(!liveSessionActive || committed) return;
      if(errCode === "not-allowed" || errCode === "service-not-allowed"){
        setLiveStatus("🎤 Mic permission allow karo ya neeche type karke baat karo.", false);
        return;
      }
      if(!voiceActive && !liveSending){
        setTimeout(function(){
          if(liveSessionActive && !voiceActive && !liveSending) startLiveMicTurn();
        }, 80);
      }
    };

    rec.onend = function(){
      liveListening = false;
      if(silenceCommitTimer) clearTimeout(silenceCommitTimer);
      if(committed) return;
      if(latestInterim && liveSessionActive && !liveSending){
        commitSpoken(latestInterim);
        return;
      }
      if(liveSessionActive && !voiceActive && !liveSending){
        setTimeout(function(){
          if(liveSessionActive && !voiceActive && !liveSending) startLiveMicTurn();
        }, 80);
      }
    };

    rec.start();
  }catch(e){
    liveListening = false;
    setLiveStatus("🎤 Mic start nahi ho paya — neeche type karke baat karo.", false);
  }
}

async function sendLiveDostMessage(text, attachment){
  const q = String(text || "").trim();
  if((!q && !attachment) || liveSending) return;

  stopLiveRecognitionOnly();
  stopVoiceCompletely();
  liveSending = true;

  if(!currentChat()) ensureNewChat();
  const c = currentChat();
  if(!c){
    liveSending = false;
    return;
  }
  currentId = c.id;
  if(!Array.isArray(c.messages)) c.messages = [];
  const liveParts = [];
  if(attachment && attachment.inlineData) liveParts.push({ inlineData: attachment.inlineData });
  if(q) liveParts.push({ text: q });
  if(!liveParts.length) liveParts.push({ text: "Please inspect the attached media." });
  c.messages.push({ role: "user", parts: liveParts });
  if(c.messages.length === 1 || c.title === "New Chat"){
    c.title = (q || (attachment && attachment.name) || "Live Chat").slice(0, 30);
  }

  renderMainMessages();
  if(liveModalEl) renderLiveMessagesBox(liveModalEl.querySelector(".live-dost-msgs"));
  setLiveStatus("Thinking...", true);

  let queuedSentenceCount = 0;
  let startedSpeaking = false;
  liveStreamDone = false;
  voiceChunks = [];
  voiceChunkIdx = 0;
  liveOnFinishSpeakCallback = function(){
    if(liveSessionActive && !liveSending){
      startLiveMicTurn();
    }
  };

  function pumpLiveStreamSpeech(soFarText, isFinal){
    const clean = cleanSpeechText(soFarText);
    if(!clean) return;
    const rawParts = clean.match(/[^.!?।]+[.!?।]?/g) || [];
    const completeCount = isFinal ? rawParts.length : Math.max(0, rawParts.length - 1);

    for(let i = queuedSentenceCount; i < completeCount; i++){
      const s = (rawParts[i] || "").trim();
      if(s){
        voiceChunks.push(s);
        queuedSentenceCount = i + 1;
      }
    }

    if(!startedSpeaking && voiceChunks.length > 0 && liveSessionActive){
      startedSpeaking = true;
      voiceActive = true;
      voicePaused = false;
      syncTopSpeakPill();
      setLiveStatus("🔊 Dost bol raha hai...", false);
      setTimeout(speakNextChunk, 0);
    }
  }

  try{
    const contents = c.messages.slice(-8).map(function(m){
      return { role: (m.role === "model" ? "model" : "user"), parts: m.parts };
    });
    const liveSys =
      PERSONA +
      "\n\nLIVE VOICE MODE: Jawab chhota, natural, aur seedha 1-2 lines me do taaki turant bola ja sake." +
      "\nLANGUAGE PREFERENCE: " + getLanguageInstruction();

    const reply = await geminiStreamCall(liveSys, contents, function(delta, full){
      pumpLiveStreamSpeech(full, false);
    }, null);

    c.messages.push({ role: "model", parts: [{ text: reply }] });
    c.lastActive = Date.now();
    saveState();
    renderHistory();
    renderMainMessages();
    if(liveModalEl) renderLiveMessagesBox(liveModalEl.querySelector(".live-dost-msgs"));

    liveSending = false;
    liveStreamDone = true;
    pumpLiveStreamSpeech(reply, true);

    if(!startedSpeaking){
      if(liveSessionActive) startLiveMicTurn();
    }
  }catch(err){
    liveStreamDone = true;
    const errMsg = "⚠️ " + (err && err.message ? err.message : String(err));
    c.messages.push({ role: "model", parts: [{ text: errMsg }] });
    saveState();
    renderMainMessages();
    if(liveModalEl) renderLiveMessagesBox(liveModalEl.querySelector(".live-dost-msgs"));
    liveSending = false;
    setLiveStatus(errMsg, false);
    if(liveSessionActive){
      setTimeout(function(){
        if(liveSessionActive && !voiceActive && !liveSending) startLiveMicTurn();
      }, 200);
    }
  }
}

function renderLiveMessagesBox(box){
  if(!box) return;
  box.innerHTML = "";
  const c = currentChat();
  const list = (c && Array.isArray(c.messages)) ? c.messages : [];
  if(!list.length){
    const empty = document.createElement("div");
    empty.textContent = "Dost, bol kya scene hai? Live baat shuru ho gayi hai ya neeche type karo.";
    empty.style.opacity = "0.75";
    empty.style.fontSize = "13px";
    box.appendChild(empty);
    return;
  }
  list.slice(-12).forEach(function(m){
    if(!m) return;
    const row = document.createElement("div");
    row.style.padding = "8px 10px";
    row.style.borderRadius = "10px";
    row.style.marginBottom = "8px";
    row.style.fontSize = "13px";
    row.style.whiteSpace = "pre-wrap";
    row.style.background = m.role === "user" ? "rgba(59,130,246,0.22)" : "rgba(255,255,255,0.07)";
    const txt = (m.parts || []).map(function(p){ return p && typeof p.text === "string" ? p.text : ""; }).join("\n").trim();
    const textNode = document.createElement("div");
    textNode.textContent = (m.role === "user" ? "Tum: " : "RAM-AI: ") + txt;
    row.appendChild(textNode);
    (m.parts || []).forEach(function(part){
      if(!part || !part.inlineData) return;
      const mime = part.inlineData.mimeType || "image/png";
      let media = null;
      if(mime.indexOf("image/") === 0) media = document.createElement("img");
      else if(mime.indexOf("video/") === 0){ media = document.createElement("video"); media.controls = true; }
      if(media){
        media.src = "data:" + mime + ";base64," + part.inlineData.data;
        media.style.maxWidth = "180px";
        media.style.maxHeight = "180px";
        media.style.display = "block";
        media.style.marginTop = "7px";
        media.style.borderRadius = "9px";
        row.appendChild(media);
      }
    });
    box.appendChild(row);
  });
  box.scrollTop = box.scrollHeight;
}

function openLiveDostModal(autoStartLive){
  if(!liveModalEl){
    const overlay = document.createElement("div");
    overlay.id = "ramaiLiveDostModal";
    overlay.style.position = "fixed";
    overlay.style.inset = "0";
    overlay.style.zIndex = "9998";
    overlay.style.display = "none";
    overlay.style.alignItems = "center";
    overlay.style.justifyContent = "center";
    overlay.style.padding = "14px";
    overlay.style.background = "rgba(0,0,0,0.65)";

    const card = document.createElement("div");
    card.style.width = "100%";
    card.style.maxWidth = "440px";
    card.style.maxHeight = "85vh";
    card.style.display = "flex";
    card.style.flexDirection = "column";
    card.style.gap = "10px";
    card.style.padding = "14px";
    card.style.borderRadius = "16px";
    card.style.background = "#111622";
    card.style.border = "1px solid rgba(255,255,255,0.14)";
    card.style.color = "#fff";

    const head = document.createElement("div");
    head.style.display = "flex";
    head.style.alignItems = "center";
    head.style.justifyContent = "space-between";

    const title = document.createElement("div");
    title.textContent = "🟢 RAM-AI Live Dost";
    title.style.fontWeight = "700";
    title.style.fontSize = "15px";

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.textContent = "✕";
    closeBtn.style.background = "rgba(255,255,255,0.1)";
    closeBtn.style.color = "#fff";
    closeBtn.style.border = "none";
    closeBtn.style.borderRadius = "8px";
    closeBtn.style.padding = "4px 10px";
    closeBtn.style.cursor = "pointer";

    head.appendChild(title);
    head.appendChild(closeBtn);

    const statusBar = document.createElement("div");
    statusBar.className = "live-dost-status";
    statusBar.textContent = "Dost live hai — baat karo ya message bhejo.";
    statusBar.style.fontSize = "12px";
    statusBar.style.color = "#86efac";

    const controls = document.createElement("div");
    controls.style.display = "flex";
    controls.style.gap = "8px";
    controls.style.flexWrap = "wrap";

    const speakReplyBtn = document.createElement("button");
    speakReplyBtn.type = "button";
    speakReplyBtn.textContent = "🔊 Suno";
    speakReplyBtn.style.padding = "6px 10px";
    speakReplyBtn.style.borderRadius = "8px";
    speakReplyBtn.style.border = "none";
    speakReplyBtn.style.cursor = "pointer";
    speakReplyBtn.style.background = "#22c55e";
    speakReplyBtn.style.color = "#07110a";
    speakReplyBtn.style.fontWeight = "600";

    const stopSpeakBtn = document.createElement("button");
    stopSpeakBtn.type = "button";
    stopSpeakBtn.textContent = "⏹ Roko";
    stopSpeakBtn.style.padding = "6px 10px";
    stopSpeakBtn.style.borderRadius = "8px";
    stopSpeakBtn.style.border = "1px solid rgba(255,255,255,0.2)";
    stopSpeakBtn.style.cursor = "pointer";
    stopSpeakBtn.style.background = "#1e2636";
    stopSpeakBtn.style.color = "#fff";

    const micListenBtn = document.createElement("button");
    micListenBtn.type = "button";
    micListenBtn.textContent = "🎤 Bolkar Pucho";
    micListenBtn.style.padding = "6px 10px";
    micListenBtn.style.borderRadius = "8px";
    micListenBtn.style.border = "1px solid rgba(255,255,255,0.2)";
    micListenBtn.style.cursor = "pointer";
    micListenBtn.style.background = "#1e2636";
    micListenBtn.style.color = "#fff";

    controls.appendChild(speakReplyBtn);
    controls.appendChild(stopSpeakBtn);
    controls.appendChild(micListenBtn);

    const liveAttachBtn = document.createElement("button");
    liveAttachBtn.type = "button";
    liveAttachBtn.textContent = "📎 Photo/Video";
    liveAttachBtn.style.cssText = "padding:6px 10px;border-radius:8px;border:1px solid rgba(255,255,255,.2);background:#1e2636;color:#fff;cursor:pointer";
    const liveFileInput = document.createElement("input");
    liveFileInput.type = "file";
    liveFileInput.accept = "image/*,video/*";
    liveFileInput.hidden = true;
    liveAttachBtn.addEventListener("click", function(){ liveFileInput.click(); });
    liveFileInput.addEventListener("change", async function(){
      const f = liveFileInput.files && liveFileInput.files[0];
      if(!f) return;
      if(f.size > MAX_INLINE){
        setLiveStatus("⚠️ File 5 MB se badi hai. Chhoti photo/video select karo.", false);
        liveFileInput.value = "";
        return;
      }
      try{
        const b64 = await readFileBase64(f);
        livePendingAttachment = { inlineData: { mimeType: f.type || "application/octet-stream", data: b64 }, name: f.name };
        setLiveStatus("📎 " + f.name + " ready — ab message bhejo.", false);
      }catch(err){
        setLiveStatus("File read nahi ho payi.", false);
      }
      liveFileInput.value = "";
    });
    controls.appendChild(liveAttachBtn);
    controls.appendChild(liveFileInput);

    const msgBox = document.createElement("div");
    msgBox.className = "live-dost-msgs";
    msgBox.style.flex = "1";
    msgBox.style.minHeight = "180px";
    msgBox.style.maxHeight = "320px";
    msgBox.style.overflowY = "auto";
    msgBox.style.padding = "8px";
    msgBox.style.borderRadius = "10px";
    msgBox.style.background = "rgba(0,0,0,0.3)";

    const inputRow = document.createElement("div");
    inputRow.style.display = "flex";
    inputRow.style.gap = "8px";

    const liveInput = document.createElement("input");
    liveInput.type = "text";
    liveInput.placeholder = "Dost se baat ya typing karo...";
    liveInput.style.flex = "1";
    liveInput.style.padding = "8px 10px";
    liveInput.style.borderRadius = "8px";
    liveInput.style.border = "1px solid rgba(255,255,255,0.2)";
    liveInput.style.background = "#0b0f19";
    liveInput.style.color = "#fff";

    const sendLiveBtn = document.createElement("button");
    sendLiveBtn.type = "button";
    sendLiveBtn.textContent = "Bhejo";
    sendLiveBtn.style.padding = "8px 12px";
    sendLiveBtn.style.borderRadius = "8px";
    sendLiveBtn.style.border = "none";
    sendLiveBtn.style.cursor = "pointer";
    sendLiveBtn.style.background = "#3b82f6";
    sendLiveBtn.style.color = "#fff";
    sendLiveBtn.style.fontWeight = "600";

    inputRow.appendChild(liveInput);
    inputRow.appendChild(sendLiveBtn);

    card.appendChild(head);
    const cloudOrb = document.createElement("div");
    cloudOrb.className = "live-cloud-orb";
    cloudOrb.setAttribute("aria-label", "RAM-AI live voice orb");
    card.appendChild(cloudOrb);
    card.appendChild(statusBar);
    card.appendChild(controls);
    card.appendChild(msgBox);
    card.appendChild(inputRow);
    overlay.appendChild(card);
    document.body.appendChild(overlay);

    closeBtn.addEventListener("click", function(){
      stopLiveDostSession();
      overlay.style.display = "none";
    });
    overlay.addEventListener("click", function(e){
      if(e.target === overlay){
        stopLiveDostSession();
        overlay.style.display = "none";
      }
    });

    speakReplyBtn.addEventListener("click", function(){
      liveSessionActive = true;
      const last = getLastAiText();
      if(last){
        setLiveStatus("🔊 Dost bol raha hai...", false);
        enableVoiceReading(last, null, function(){
          if(liveSessionActive && !liveSending) startLiveMicTurn();
        });
      } else {
        assistantIntro();
      }
    });

    stopSpeakBtn.addEventListener("click", function(){
      stopLiveDostSession();
    });

    micListenBtn.addEventListener("click", function(){
      liveSessionActive = true;
      pauseVoiceAtCurrent();
      startLiveMicTurn();
    });

    function triggerManualLiveSend(){
      const q = liveInput.value.trim();
      if(!q && !livePendingAttachment) return;
      liveInput.value = "";
      liveSessionActive = true;
      sendLiveDostMessage(q, livePendingAttachment);
      livePendingAttachment = null;
    }

    sendLiveBtn.addEventListener("click", triggerManualLiveSend);
    liveInput.addEventListener("keydown", function(e){
      if(e.key === "Enter" && !e.shiftKey){
        e.preventDefault();
        triggerManualLiveSend();
      }
    });

    liveModalEl = overlay;
  }

  renderLiveMessagesBox(liveModalEl.querySelector(".live-dost-msgs"));
  liveModalEl.style.display = "flex";

  if(autoStartLive){
    liveSessionActive = true;
    startLiveMicTurn();
  }
}

/* Screenshot-style mic button + blue live waveform button + top play pill */
function hideGiantMicAndMountComposerLiveBtn(){
  if(ui.assistantToggle){
    ui.assistantToggle.style.display = "none";
  }
  ensureTopSpeakPill();

  if(!ui.userInput || !ui.userInput.parentElement) return;

  if(!gbi("ramaiQuickMicBtn")){
    const micBtn = document.createElement("button");
    micBtn.id = "ramaiQuickMicBtn";
    micBtn.type = "button";
    micBtn.className = "composer-mic-btn";
    micBtn.setAttribute("aria-label", "Voice mic and instant speak");
    micBtn.title = "Mic on karo / Turant suno";
    micBtn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" x2="12" y1="19" y2="22"/></svg>';

    micBtn.addEventListener("click", function(e){
      e.stopPropagation();
      const lastReply = getLastAiText();
      const inputHasText = !!(ui.userInput && ui.userInput.value.trim());

      if(lastReply && !inputHasText){
        if(voiceActive && !voicePaused){
          pauseVoiceAtCurrent();
        } else {
          enableVoiceReading(lastReply, null, null);
        }
        return;
      }

      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if(!SR){
        openLiveDostModal(true);
        return;
      }
      try{
        micBtn.classList.add("is-listening");
        const rec = new SR();
        rec.lang = getSpeechLanguage();
        rec.interimResults = false;
        rec.maxAlternatives = 1;
        rec.onresult = function(ev){
          micBtn.classList.remove("is-listening");
          const spoken = (ev && ev.results && ev.results[0] && ev.results[0][0] && ev.results[0][0].transcript) || "";
          if(spoken.trim() && ui.userInput){
            ui.userInput.value = (ui.userInput.value ? ui.userInput.value + " " : "") + spoken.trim();
            ui.userInput.dispatchEvent(new Event("input"));
            ui.userInput.focus();
          }
        };
        rec.onerror = function(){ micBtn.classList.remove("is-listening"); };
        rec.onend = function(){ micBtn.classList.remove("is-listening"); };
        rec.start();
      }catch(err){
        micBtn.classList.remove("is-listening");
        openLiveDostModal(true);
      }
    });

    if(ui.sendBtn && ui.sendBtn.parentElement === ui.userInput.parentElement){
      ui.userInput.parentElement.insertBefore(micBtn, ui.sendBtn);
    } else {
      ui.userInput.parentElement.appendChild(micBtn);
    }
  }

  if(!gbi("ramaiLiveWaveBtn")){
    const waveBtn = document.createElement("button");
    waveBtn.id = "ramaiLiveWaveBtn";
    waveBtn.type = "button";
    waveBtn.className = "composer-live-wave-btn";
    waveBtn.setAttribute("aria-label", "Live Dost Assistant");
    waveBtn.title = "RAM-AI Live";
    waveBtn.innerHTML = '<span class="live-wave-bars"><i></i><i></i><i></i></span>';

    waveBtn.addEventListener("click", function(e){
      e.stopPropagation();
      openLiveDostModal(true);
    });

    if(ui.sendBtn && ui.sendBtn.parentElement === ui.userInput.parentElement){
      ui.userInput.parentElement.insertBefore(waveBtn, ui.sendBtn);
    } else {
      ui.userInput.parentElement.appendChild(waveBtn);
    }
  }
}

/* ================= BUBBLES & PROFESSIONAL CODE RENDERER ================= */
function makeBubble(container, role){
  if(!container) return null;
  const div = document.createElement("div");
  div.className = "msg " + (role === "user" ? "user" : "ai");
  const body = document.createElement("div");
  body.className = "msg-body";
  div.appendChild(body);
  container.appendChild(div);
  container.scrollTop = container.scrollHeight;
  return div;
}

function getBubbleBody(bubble){
  if(!bubble) return null;
  return bubble.querySelector(".msg-body") || bubble;
}

function renderFormattedText(target, rawText){
  if(!target) return;
  const text = String(rawText || "");
  const fenceRegex = /```([a-zA-Z0-9_+-]*)\n?([\s\S]*?)```/g;
  let lastIndex = 0;
  let match;
  let hasCode = false;

  while((match = fenceRegex.exec(text)) !== null){
    hasCode = true;
    const before = text.slice(lastIndex, match.index);
    if(before.trim()){
      const p = document.createElement("div");
      p.className = "msg-text-part";
      p.textContent = before.trim();
      target.appendChild(p);
    }

    const lang = (match[1] || "CODE").toUpperCase();
    const codeStr = (match[2] || "").replace(/\n$/, "");

    const wrap = document.createElement("div");
    wrap.className = "code-block-wrap";

    const header = document.createElement("div");
    header.className = "code-block-head";

    const langTag = document.createElement("span");
    langTag.className = "code-lang";
    langTag.textContent = lang;

    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "code-copy-btn";
    copyBtn.textContent = "Copy";
    copyBtn.addEventListener("click", function(e){
      e.stopPropagation();
      if(navigator.clipboard && navigator.clipboard.writeText){
        navigator.clipboard.writeText(codeStr).then(function(){
          copyBtn.textContent = "Copied ✓";
          setTimeout(function(){ copyBtn.textContent = "Copy"; }, 1600);
        }).catch(function(){});
      }
    });

    header.appendChild(langTag);
    header.appendChild(copyBtn);

    const pre = document.createElement("pre");
    pre.className = "code-pre";
    const codeEl = document.createElement("code");
    codeEl.textContent = codeStr;
    pre.appendChild(codeEl);

    wrap.appendChild(header);
    wrap.appendChild(pre);
    target.appendChild(wrap);

    lastIndex = fenceRegex.lastIndex;
  }

  if(!hasCode){
    target.textContent += (target.textContent ? "\n" : "") + text;
    return;
  }

  const tail = text.slice(lastIndex);
  if(tail.trim()){
    const pTail = document.createElement("div");
    pTail.className = "msg-text-part";
    pTail.textContent = tail.trim();
    target.appendChild(pTail);
  }
}

function renderMediaPart(part, bubble){
  const target = getBubbleBody(bubble);
  if(!target) return;
  const mime = (part && part.inlineData && part.inlineData.mimeType) || "image/jpeg";
  const b64 = part && part.inlineData && part.inlineData.data ? part.inlineData.data : "";
  if(!b64) return;
  let media = null;
  if(mime.indexOf("image") === 0) media = document.createElement("img");
  else if(mime.indexOf("video") === 0){ media = document.createElement("video"); media.controls = true; }
  else{
    const s = document.createElement("div");
    s.textContent = "📎 " + mime;
    target.appendChild(s);
    return;
  }
  media.src = "data:" + mime + ";base64," + b64;
  media.alt = "Uploaded media";
  media.style.maxWidth = "230px";
  media.style.width = "100%";
  media.style.borderRadius = "10px";
  media.style.display = "block";
  media.style.marginTop = "6px";
  target.appendChild(media);
}

/* ================= MAIN CHAT HISTORY ================= */
function currentChat(){
  if(!currentId) return null;
  for(let i=0;i<chats.length;i++){
    if(chats[i] && chats[i].id === currentId) return chats[i];
  }
  return null;
}

function ensureNewChat(){
  const c = currentChat();
  if(c && c.messages && c.messages.length === 0) return;
  const nc = { id: uid(), title: "New Chat", messages: [], lastActive: Date.now() };
  chats.unshift(nc);
  currentId = nc.id;
  saveState(); renderHistory(); renderMainMessages();
}

function openChat(id){
  if(!id) return;
  currentId = id;
  const c = currentChat();
  if(c) c.lastActive = Date.now();
  saveState(); renderHistory(); renderMainMessages();
  closeSidebar();
}

function closeSidebar(){
  if(ui.sidebar) ui.sidebar.classList.remove("open");
  if(ui.sideOverlay) ui.sideOverlay.classList.remove("show");
}

function deleteAllHistory(){
  chats = []; modeChats[activeTaskMode] = chats; currentId = null; toolChat = []; crackChat = [];
  modeChats.error = []; modeChats.photo = [];
  safeSet(LS_ERROR_CHATS, "[]"); safeSet(LS_PHOTO_CHATS, "[]");
  saveState();
  renderHistory(); renderToolMessages(); renderCrackMessages();
  ensureNewChat();
}

function renderHistory(){
  if(!ui.historyList) return;
  ui.historyList.innerHTML = "";
  const withMsgs = chats.filter(function(c){ return c && c.messages && c.messages.length > 0; });
  if(withMsgs.length === 0){
    const d = document.createElement("div");
    d.className = "hist-item";
    d.textContent = "Koi chat nahi hai";
    ui.historyList.appendChild(d);
    return;
  }
  withMsgs.forEach(function(c){
    const d = document.createElement("div");
    d.className = "hist-item" + (c.id === currentId ? " active" : "");
    d.textContent = (c.title || "Chat").slice(0, 40);
    d.addEventListener("click", function(){ openChat(c.id); });
    ui.historyList.appendChild(d);
  });
}

function renderMainMessages(){
  if(!ui.messages || !ui.welcome) return;
  const c = currentChat();

  Array.from(ui.messages.children).forEach(function(child){
    if(child.classList && child.classList.contains("msg")) child.remove();
  });

  const hasMsgs = !!(c && Array.isArray(c.messages) && c.messages.length > 0);
  ui.welcome.style.display = hasMsgs ? "none" : "block";
  if(!hasMsgs || !c) return;

  c.messages.forEach(function(m){
    if(!m) return;
    const b = makeBubble(ui.messages, m.role);
    const body = getBubbleBody(b);
    if(!b || !body) return;
    let msgText = "";
    (m.parts || []).forEach(function(p){
      if(!p) return;
      if(typeof p.text === "string"){
        if(m.role === "user"){
          body.textContent += (body.textContent ? "\n" : "") + p.text;
        } else {
          renderFormattedText(body, p.text);
        }
        msgText += (msgText ? "\n" : "") + p.text;
      } else if(p.inlineData){
        if(p._isEditedResult && String(p.inlineData.mimeType || "").indexOf("image/") === 0){
          appendEditedImageCard(body, {
            dataUrl: "data:" + p.inlineData.mimeType + ";base64," + p.inlineData.data,
            label: p._editLabel || "Edited"
          }, p._fileName || "ram-gpt");
        } else {
          renderMediaPart(p, b);
        }
      }
    });
    if(m.role !== "user" && msgText.trim()){
      attachAiSpeaker(b, function(){ return msgText; });
    }
  });
  ui.messages.scrollTop = ui.messages.scrollHeight;
}

/* ================= ATTACHMENTS (SELECT + PREVIEW + CLOSE ✕ + RE-SELECT) ================= */
function clearPendingAttachment(){
  pendingAttach = null;
  [ui.filePhoto, ui.fileAny, ui.fileVideo].forEach(function(inp){
    if(inp) inp.value = "";
  });
  if(ui.attachPreview){
    ui.attachPreview.innerHTML = "";
  }
}

function setPendingAttachment(attObj){
  pendingAttach = attObj || null;
  if(!ui.attachPreview) return;
  ui.attachPreview.innerHTML = "";
  if(!pendingAttach) return;

  const chip = document.createElement("div");
  chip.className = "chip attach-preview-chip";
  chip.style.display = "inline-flex";
  chip.style.alignItems = "center";
  chip.style.gap = "8px";
  chip.style.padding = "6px 10px";
  chip.style.borderRadius = "10px";
  chip.style.background = "rgba(30, 41, 59, 0.92)";
  chip.style.border = "1px solid rgba(148, 163, 184, 0.35)";
  chip.style.color = "#f8fafc";
  chip.style.fontSize = "12px";

  if(pendingAttach.inlineData && String(pendingAttach.inlineData.mimeType || "").indexOf("image/") === 0){
    const thumb = document.createElement("img");
    thumb.src = "data:" + pendingAttach.inlineData.mimeType + ";base64," + pendingAttach.inlineData.data;
    thumb.alt = pendingAttach.name || "Selected photo";
    thumb.style.width = "38px";
    thumb.style.height = "38px";
    thumb.style.objectFit = "cover";
    thumb.style.borderRadius = "6px";
    chip.appendChild(thumb);
  }

  const labelSpan = document.createElement("span");
  if(pendingAttach.tooBig){
    labelSpan.textContent = "📎 " + pendingAttach.name + " (" + Math.round(pendingAttach.size/1024) + " KB)";
  } else {
    const kb = pendingAttach.inlineData && pendingAttach.inlineData.data
      ? Math.max(1, Math.round((pendingAttach.inlineData.data.length * 0.75) / 1024))
      : 0;
    labelSpan.textContent = "🖼️ " + (pendingAttach.name || "Photo") + (kb ? " (" + kb + " KB)" : "");
  }
  chip.appendChild(labelSpan);

  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "attach-close-btn";
  closeBtn.title = "Photo hatayein";
  closeBtn.setAttribute("aria-label", "Remove selected photo");
  closeBtn.textContent = "✕";
  closeBtn.style.background = "rgba(239, 68, 68, 0.2)";
  closeBtn.style.color = "#fca5a5";
  closeBtn.style.border = "1px solid rgba(239, 68, 68, 0.45)";
  closeBtn.style.borderRadius = "6px";
  closeBtn.style.width = "22px";
  closeBtn.style.height = "22px";
  closeBtn.style.lineHeight = "1";
  closeBtn.style.cursor = "pointer";
  closeBtn.style.fontWeight = "700";

  closeBtn.addEventListener("click", function(e){
    e.stopPropagation();
    clearPendingAttachment();
  });

  chip.appendChild(closeBtn);
  ui.attachPreview.appendChild(chip);
}

function readFileBase64(file){
  return new Promise(function(resolve, reject){
    if(!file){ reject(new Error("No file")); return; }
    const r = new FileReader();
    r.onload = function(){
      const res = String(r.result || "");
      const idx = res.indexOf(",");
      resolve(idx > -1 ? res.substring(idx + 1) : "");
    };
    r.onerror = function(){ reject(new Error("Read fail")); };
    r.readAsDataURL(file);
  });
}

async function handlePick(fileList){
  if(!fileList || !fileList[0]){
    clearPendingAttachment();
    return;
  }
  const f = fileList[0];
  const looksImage = /^image\//i.test(f.type || "") || /\.(jpe?g|png|webp|gif|bmp|heic|heif)$/i.test(f.name || "");
  try{
    if(looksImage){
      const norm = await normalizeUploadImageForGemini(f);
      if(!norm || !norm.data){
        throw new Error("Photo data empty hai");
      }
      setPendingAttachment({
        inlineData: { mimeType: norm.mimeType || "image/jpeg", data: norm.data },
        name: f.name || "photo.jpg"
      });
    } else if(f.size <= MAX_INLINE){
      const b64 = await readFileBase64(f);
      setPendingAttachment({
        inlineData: { mimeType: f.type || "application/octet-stream", data: b64 },
        name: f.name
      });
    } else {
      setPendingAttachment({
        tooBig: true,
        name: f.name,
        size: f.size,
        type: f.type || "unknown"
      });
    }
  }catch(e){
    clearPendingAttachment();
    alert("Photo/File read fail: " + (e && e.message ? e.message : e));
  }
}

/* ================= SEND MAIN ================= */
async function sendMain(){
  if(isMainGenerating){
    if(activeAbortCtrl){
      try{ activeAbortCtrl.abort(); }catch(e){}
      activeAbortCtrl = null;
    }
    setMainGeneratingState(false);
    return;
  }

  if(!ui.userInput) return;
  const raw = ui.userInput.value.trim();
  const att = (pendingAttach && typeof pendingAttach === "object") ? pendingAttach : null;
  if(!raw && !att) return;

  if(!currentChat()){
    ensureNewChat();
  }
  const c = currentChat();
  if(!c) return;
  currentId = c.id;

  const isImageAttach = !!(att && att.inlineData && String(att.inlineData.mimeType || "").indexOf("image/") === 0);
  const wantPhotoEdit = !!(isImageAttach && (activeTaskMode === "photo" || isPhotoEditingRequest(raw)));
  if(activeTaskMode === "photo" && !isImageAttach){
    alert("Pehle Edit Photo se photo upload karo, phir batao kaisi editing chahiye.");
    return;
  }
  if(activeTaskMode === "photo" && !raw){
    alert("Photo ke saath editing instruction bhi likho, jaise: background ko beach bana do.");
    return;
  }

  const promptForModel = isImageAttach
    ? (wantPhotoEdit
        ? raw
        : (raw || "Is photo/screenshot ko dekh kar samjho ki ismein kya error/problem hai aur uska seedha step-by-step fix/solution do."))
    : (raw || "Please inspect the attached file and give full solution.");

  const parts = [];
  if(att){
    if(att.inlineData) parts.push({ inlineData: att.inlineData });
    else if(att.tooBig) parts.push({ text: "[Attachment: " + att.name + ", " + Math.round(att.size/1024) + "KB, type " + att.type + "]" });
  }
  parts.push({ text: promptForModel });

  if(!Array.isArray(c.messages)) c.messages = [];
  c.messages.push({ role: "user", parts: parts });
  if(c.messages.length === 1 || c.title === "New Chat"){
    c.title = (raw || (att && att.name) || "Photo Chat").slice(0, 30);
  }

  renderMainMessages();

  ui.userInput.value = "";
  ui.userInput.style.height = "auto";
  clearPendingAttachment();

  const quickReply = !att ? getInstantFirstReply(raw) : "";
  if(quickReply){
    const qb = makeBubble(ui.messages, "ai");
    const qBody = getBubbleBody(qb);
    if(qBody) renderFormattedText(qBody, quickReply);
    if(qb) attachAiSpeaker(qb, function(){ return quickReply; });
    c.messages.push({ role: "model", parts: [{ text: quickReply }] });
    c.lastActive = Date.now();
    hideAiKeyboard();
    saveState();
    renderHistory();
    if(ui.messages) ui.messages.scrollTop = ui.messages.scrollHeight;
    return;
  }

  const tb = makeBubble(ui.messages, "ai");
  const tBody = getBubbleBody(tb);
  if(tb && tBody){
    tb.classList.add("rgb-streaming-bubble");
    tBody.appendChild(createRgbThinkingNode(wantPhotoEdit ? "Editing photo..." : (isImageAttach ? "Checking photo problem..." : "Thinking...")));
  }

  const abortCtrl = new AbortController();
  activeAbortCtrl = abortCtrl;
  setMainGeneratingState(true);

  let editedResult = null;
  let photoEditError = null;
  if(wantPhotoEdit){
    try{
      editedResult = await editImageWithCloudflare(att.inlineData, raw, abortCtrl.signal);
    }catch(editErr){
      photoEditError = editErr;
    }
  }

  let streamedText = "";
  let renderPending = false;

  function scheduleStreamRender(latestText){
    streamedText = latestText;
    if(renderPending) return;
    renderPending = true;
    requestAnimationFrame(function(){
      renderPending = false;
      if(!tBody) return;
      tBody.innerHTML = "";
      const statusBar = createRgbThinkingNode("Writing reply...");
      statusBar.classList.add("compact-writing");
      tBody.appendChild(statusBar);
      const liveContent = document.createElement("div");
      liveContent.className = "stream-live-content";
      liveContent.textContent = streamedText;
      tBody.appendChild(liveContent);
      if(editedResult) appendEditedImageCard(tBody, editedResult, att.name);
      if(ui.messages) ui.messages.scrollTop = ui.messages.scrollHeight;
    });
  }

  try{
    if(photoEditError) throw photoEditError;
    const contents = [];
    c.messages.slice(-6).forEach(function(m){
      if(m && m.parts) contents.push({ role: (m.role === "model" ? "model" : "user"), parts: m.parts });
    });
    if(contents.length === 0) contents.push({ role: "user", parts: [{ text: "Hello" }] });

    const answer = await geminiStreamCall(
      PERSONA + "\n\nLANGUAGE PREFERENCE: " + getLanguageInstruction(),
      contents,
      function(delta, full){
        scheduleStreamRender(full);
      },
      abortCtrl.signal
    );

    if(tb){
      tb.classList.remove("rgb-streaming-bubble");
      if(tBody){
        tBody.innerHTML = "";
        renderFormattedText(tBody, answer);
        if(editedResult) appendEditedImageCard(tBody, editedResult, att.name);
      }
      attachAiSpeaker(tb, function(){ return answer; });
    }

    const aiParts = [{ text: answer }];
    if(editedResult && editedResult.inlineData){
      aiParts.push({
        inlineData: editedResult.inlineData,
        _isEditedResult: true,
        _editLabel: editedResult.label,
        _fileName: att.name
      });
    }
    c.messages.push({ role: "model", parts: aiParts });
  }catch(e){
    const stopped = e && e.message === "Stopped";
    const finalTxt = stopped
      ? (streamedText ? streamedText + "\n\n⏹ [Stopped]" : "⏹ Generation rok di gayi.")
      : ("⚠️ " + (e && e.message ? e.message : String(e)));

    if(tb){
      tb.classList.remove("rgb-streaming-bubble");
      if(tBody){
        tBody.innerHTML = "";
        if(stopped && streamedText) renderFormattedText(tBody, finalTxt);
        else tBody.textContent = finalTxt;
        if(editedResult) appendEditedImageCard(tBody, editedResult, att.name);
      }
      attachAiSpeaker(tb, function(){ return finalTxt; });
    }

    const aiErrParts = [{ text: finalTxt }];
    if(editedResult && editedResult.inlineData){
      aiErrParts.push({
        inlineData: editedResult.inlineData,
        _isEditedResult: true,
        _editLabel: editedResult.label,
        _fileName: att.name
      });
    }
    c.messages.push({ role: "model", parts: aiErrParts });
  }finally{
    activeAbortCtrl = null;
    setMainGeneratingState(false);
  }

  c.lastActive = Date.now();
  hideAiKeyboard();
  saveState();
  renderHistory();
  if(ui.messages) ui.messages.scrollTop = ui.messages.scrollHeight;
}

/* ================= AWAY / 1-MINUTE WATCHER ================= */
function touchActivity(){
  const c = currentChat();
  if(c) c.lastActive = Date.now();
}
function startIdleWatcher(){
  ["click","keydown","touchstart","input"].forEach(function(ev){
    document.addEventListener(ev, touchActivity, { passive: true });
  });

  document.addEventListener("visibilitychange", function(){
    const c = currentChat();
    if(document.hidden){
      awaySince = Date.now();
      if(c) saveState();
    } else {
      const awayTime = awaySince ? (Date.now() - awaySince) : 0;
      awaySince = null;
      if(awayTime > IDLE_MS && c && c.messages && c.messages.length > 0){
        saveState();
        currentId = null;
        ensureNewChat();
      } else if(c){
        c.lastActive = Date.now();
      }
    }
  });

  if(idleTimer){
    clearInterval(idleTimer);
    idleTimer = null;
  }
}

/* ================= VOICE ================= */
function speakText(text){
  enableVoiceReading(text, null, null);
}

function getLastAiText(){
  const c = currentChat();
  if(!c || !Array.isArray(c.messages)) return "";
  for(let i = c.messages.length - 1; i >= 0; i--){
    const m = c.messages[i];
    if(m && (m.role === "model" || m.role === "ai")){
      const txt = (m.parts || [])
        .map(function(p){ return p && typeof p.text === "string" ? p.text : ""; })
        .join("\n")
        .trim();
      if(txt) return txt;
    }
  }
  return "";
}

function assistantIntro(){
  const line = "Main hoon RAM Bhai ka personal AI assistant! Main aapki kya madad kar sakta hun? Coding, photo/error fix, photo editing + download, mod menu logic, ya koi bhi technical sawal ho — seedha bolo!";
  ensureNewChat();
  const c = currentChat();
  if(c){
    c.messages.push({ role: "model", parts: [{ text: line }] });
    renderMainMessages(); saveState(); renderHistory();
  }
  enableVoiceReading(line, null, function(){
    if(liveSessionActive && !liveSending) startLiveMicTurn();
  });
}

/* ================= AI CUSTOM KEYBOARD 🎹 ================= */
const KB_ROW1 = ["q","w","e","r","t","y","u","i","o","p"];
const KB_ROW2 = ["a","s","d","f","g","h","j","k","l"];
const KB_ROW3 = ["z","x","c","v","b","n","m"];

function buildKeyboardRows(){
  [["1", KB_ROW1],["2", KB_ROW2],["3", KB_ROW3]].forEach(function(pair){
    const rowDiv = ui.keyboard ? ui.keyboard.querySelector('[data-row="' + pair[0] + '"]') : null;
    if(!rowDiv) return;
    rowDiv.innerHTML = "";
    pair[1].forEach(function(letter){
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "kb-key";
      btn.setAttribute("data-letter", letter);
      btn.textContent = letter.toUpperCase();
      rowDiv.appendChild(btn);
    });
  });
}

function updateLetterCase(){
  if(!ui.keyboard) return;
  ui.keyboard.querySelectorAll("[data-letter]").forEach(function(b){
    const letter = b.getAttribute("data-letter") || "";
    b.textContent = kbShift ? letter.toUpperCase() : letter;
  });
}

function openAiKeyboard(){
  if(!ui.aiKeyboard) return;
  ui.aiKeyboard.classList.remove("hidden");
  if(ui.kbBtn) ui.kbBtn.classList.add("active");
}
function hideAiKeyboard(){
  if(!ui.aiKeyboard) return;
  ui.aiKeyboard.classList.add("hidden");
  if(ui.kbBtn) ui.kbBtn.classList.remove("active");
}
function toggleAiKeyboard(){
  if(!ui.aiKeyboard) return;
  if(ui.aiKeyboard.classList.contains("hidden")) openAiKeyboard();
  else hideAiKeyboard();
}

function kbInsertChar(ch){
  if(!ui.userInput) return;
  const finalCh = kbShift ? ch.toUpperCase() : ch;
  const pos = ui.userInput.selectionStart || ui.userInput.value.length;
  ui.userInput.value = ui.userInput.value.slice(0, pos) + finalCh + ui.userInput.value.slice(pos);
  ui.userInput.style.height = "auto";
  ui.userInput.style.height = Math.min(ui.userInput.scrollHeight, 130) + "px";
  if(kbShift){ kbShift = false; updateLetterCase(); }
}

function handleKeyboardClick(e){
  const target = e.target.closest("button");
  if(!target) return;

  const letter = target.getAttribute("data-letter");
  if(letter){ kbInsertChar(letter); return; }

  const special = target.getAttribute("data-key");
  if(!special) return;

  if(special === "SHIFT"){ kbShift = !kbShift; updateLetterCase(); return; }
  if(special === "SPACE"){ kbInsertChar(" "); return; }
  if(special === "BKSP"){
    if(!ui.userInput) return;
    const val = ui.userInput.value;
    if(val.length > 0){
      ui.userInput.value = val.slice(0, -1);
      if(kbShift){ kbShift = false; updateLetterCase(); }
    }
    return;
  }
  if(special === "ENTER"){ kbInsertChar("\n"); return; }
  if(special === "ABC"){ hideAiKeyboard(); return; }
}

function handleKbChipFill(e){
  const t = e.target.closest(".kb-chip");
  if(!t || !ui.userInput) return;
  ui.userInput.value += (t.getAttribute("data-kfill") || "");
  ui.userInput.focus();
}

/* ================= ZIP PARSER (shared) ================= */
function parseZipCentral(buf){
  const u8 = new Uint8Array(buf);
  const dv = new DataView(buf);
  const len = u8.length;
  if(len < 22) return { entries: [], error: "File bahut chhoti/corrupt hai" };
  let eocd = -1;
  for(let i = len - 22; i >= Math.max(0, len - 22 - 65557); i--){
    if(dv.getUint32(i, true) === 0x06054b50){ eocd = i; break; }
  }
  if(eocd < 0) return { entries: [], error: "ZIP signature nahi mila" };
  const count = dv.getUint16(eocd + 10, true);
  let off = dv.getUint32(eocd + 16, true);
  const entries = [];
  for(let n = 0; n < count && off + 46 <= len; n++){
    if(dv.getUint32(off, true) !== 0x02014b50) break;
    const method = dv.getUint16(off + 10, true);
    const compSize = dv.getUint32(off + 20, true);
    const nameLen = dv.getUint16(off + 28, true);
    const extraLen = dv.getUint16(off + 30, true);
    const cmtLen = dv.getUint16(off + 32, true);
    const localOff = dv.getUint32(off + 42, true);
    if(off + 46 + nameLen > len) break;
    let name = "";
    for(let j = 0; j < nameLen; j++) name += String.fromCharCode(u8[off + 46 + j]);
    entries.push({ name: name, method: method, compSize: compSize, localOff: localOff });
    off += 46 + nameLen + extraLen + cmtLen;
  }
  return { entries: entries, error: null };
}

async function inflateRawU8(u8){
  if(typeof DecompressionStream === "undefined"){
    throw new Error("Browser DecompressionStream support nahi karta — Chrome/Firefox latest use karo");
  }
  const ds = new DecompressionStream("deflate-raw");
  const stream = new Blob([u8]).stream().pipeThrough(ds);
  const ab = await new Response(stream).arrayBuffer();
  return new Uint8Array(ab);
}

async function extractEntryData(buf, entry){
  if(!entry) throw new Error("Invalid entry");
  const u8 = new Uint8Array(buf);
  const dv = new DataView(buf);
  const p = entry.localOff;
  if(p + 30 > u8.length) throw new Error("Local header corrupt");
  if(dv.getUint32(p, true) !== 0x04034b50) throw new Error("Local header signature galat");
  const nameLen = dv.getUint16(p + 26, true);
  const extraLen = dv.getUint16(p + 28, true);
  const dataStart = p + 30 + nameLen + extraLen;
  const dataEnd = dataStart + entry.compSize;
  if(dataEnd > u8.length) throw new Error("Entry data range galat");
  const raw = u8.subarray(dataStart, dataEnd);
  if(entry.method === 0) return raw;
  if(entry.method === 8) return await inflateRawU8(raw);
  throw new Error("Unknown compression method: " + entry.method);
}

/* ================= STRING EXTRACTOR ================= */
function extractStrings(u8, maxStrings){
  const limit = Math.min(u8.length, SCAN_LIMIT);
  const out = [];
  let cur = "";
  for(let i = 0; i < limit; i++){
    const b = u8[i];
    if(b >= 0x20 && b < 0x7F){
      if(cur.length < 200) cur += String.fromCharCode(b);
    } else {
      if(cur.length >= 5) out.push(cur);
      cur = "";
      if(out.length >= maxStrings) break;
    }
  }
  if(cur.length >= 5 && out.length < maxStrings) out.push(cur);
  return out;
}

function categorizeStrings(strs){
  const jni = [], cpp = [], interesting = [], general = [];
  const interestingRe = /http|\x2Fdata\x2F|\.json|\.lua|\.ini|token|secret|license|key|hook|offset|il2cpp|unity|mono|GameAssembly|global-metadata|coin|gold|gem|money|level|damage|unlock/i;
  strs.forEach(function(s){
    if(/^Java_/.test(s)) jni.push(s);
    else if(/^_Z/.test(s) || s.indexOf("::") > -1) cpp.push(s);
    else if(interestingRe.test(s)) interesting.push(s);
    else general.push(s);
  });
  return { jni: jni, cpp: cpp, interesting: interesting, general: general };
}

function buildLibReport(libName, byteCount, cat, truncated){
  const L = [];
  L.push("TARGET LIB: " + libName);
  L.push("SCANNED: " + (byteCount/1024).toFixed(0) + " KB" + (truncated ? " (first 8MB)" : ""));
  L.push("");
  L.push("=== JNI EXPORTS (Java_) ===");
  L.push(cat.jni.length ? cat.jni.slice(0, 40).join("\n") : "(none)");
  L.push("");
  L.push("=== C++ SYMBOLS ===");
  L.push(cat.cpp.length ? cat.cpp.slice(0, 40).join("\n") : "(none)");
  L.push("");
  L.push("=== INTERESTING STRINGS ===");
  L.push(cat.interesting.length ? cat.interesting.slice(0, 60).join("\n") : "(none)");
  L.push("");
  L.push("=== GENERAL (sample) ===");
  L.push(cat.general.slice(0, 40).join("\n"));
  return L.join("\n");
}

/* ================= TOOL BOX (Protector) ================= */
const PROTECTORS = [
  ["libexec.so", "SecNeo/Qihoo 360"],
  ["secData0.jar", "SecNeo"],
  ["libmobisec.so", "Alibaba Sec"],
  ["libjiagu.so", "360 Jiagu"],
  ["libjiagu_art.so", "360 Jiagu ART"],
  ["libexecmain.so", "Ijiami"],
  ["ijiami.dat", "Ijiami"],
  ["libDexHelper.so", "DexProtector"],
  ["libnesec.so", "Netease"],
  ["libshell.so", "Bangcle/DexShell"]
];

function buildApkReport(fileName, size, zip){
  const lines = [];
  lines.push("FILE: " + fileName);
  lines.push("SIZE: " + (size/1048576).toFixed(2) + " MB");
  lines.push("ENTRIES: " + zip.entries.length);
  const found = [];
  zip.entries.forEach(function(en){
    PROTECTORS.forEach(function(p){
      if(en.name.indexOf(p[0]) > -1) found.push(p[1] + " -> " + en.name);
    });
  });
  lines.push("");
  lines.push("--- PROTECTION ---");
  lines.push(found.length ? found.join("\n") : "Koi famous packer detect nahi hua");
  lines.push("");
  lines.push("--- NATIVE LIBS ---");
  const libs = zip.entries.filter(function(e){ return /\.so$/i.test(e.name); }).map(function(e){ return e.name; }).slice(0, 15);
  lines.push(libs.length ? libs.join("\n") : "koi nahi");
  return lines.join("\n");
}

/* ================= TOOL BOX CHAT ================= */
async function sendTool(){
  if(!ui.toolInput) return;
  const q = ui.toolInput.value.trim();
  if(!q && !toolContext) return;

  toolChat.push({ role: "user", text: q || "Is analyzed APK ka analysis aur steps do" });
  renderToolMessages();
  ui.toolInput.value = "";

  const tb = makeBubble(ui.toolMessages, "ai");
  const tBody = getBubbleBody(tb);
  if(tb && tBody){
    tb.classList.add("rgb-streaming-bubble");
    tBody.appendChild(createRgbThinkingNode("Thinking..."));
  }

  const sys = PERSONA + "\n\nTOOL BOX MODE. Analysis report:\n" + (toolContext || "[no file analyzed]") +
    "\nExact jadx-gui, apktool, smali, aur apksigner inspection steps clean format me do.";

  const convo = toolChat.slice(-6).map(function(m){
    return (m.role === "user" ? "USER: " : "AI: ") + (m.text || "");
  }).join("\n");

  try{
    const txt = await geminiStreamCall(sys, [{ role: "user", parts: [{ text: convo + "\n\nAb jawab do:" }] }], function(delta, full){
      if(!tBody) return;
      tBody.innerHTML = "";
      const bar = createRgbThinkingNode("Writing reply...");
      bar.classList.add("compact-writing");
      tBody.appendChild(bar);
      const live = document.createElement("div");
      live.className = "stream-live-content";
      live.textContent = full;
      tBody.appendChild(live);
      if(ui.toolMessages) ui.toolMessages.scrollTop = ui.toolMessages.scrollHeight;
    }, null);

    if(tb){
      tb.classList.remove("rgb-streaming-bubble");
      if(tBody){
        tBody.innerHTML = "";
        renderFormattedText(tBody, txt);
      }
      attachAiSpeaker(tb, function(){ return txt; });
    }
    toolChat.push({ role: "model", text: txt });
  }catch(e){
    const errTxt = "⚠️ " + (e && e.message ? e.message : String(e));
    if(tb){
      tb.classList.remove("rgb-streaming-bubble");
      if(tBody) tBody.textContent = errTxt;
      attachAiSpeaker(tb, function(){ return errTxt; });
    }
  }
  saveState();
}

function renderToolMessages(){
  if(!ui.toolMessages) return;
  ui.toolMessages.innerHTML = "";
  toolChat.forEach(function(m){
    const b = makeBubble(ui.toolMessages, m.role);
    const body = getBubbleBody(b);
    const txt = m.text || "";
    if(body){
      if(m.role === "user") body.textContent = txt;
      else renderFormattedText(body, txt);
    }
    if(b && m.role !== "user" && txt.trim()){
      attachAiSpeaker(b, function(){ return txt; });
    }
  });
  ui.toolMessages.scrollTop = ui.toolMessages.scrollHeight;
}

/* ================= LIB CRACK AI ================= */
function renderCrackMessages(){
  if(!ui.crackMessages) return;
  ui.crackMessages.innerHTML = "";
  crackChat.forEach(function(m){
    const b = makeBubble(ui.crackMessages, m.role);
    const body = getBubbleBody(b);
    const txt = m.text || "";
    if(body){
      if(m.role === "user") body.textContent = txt;
      else renderFormattedText(body, txt);
    }
    if(b && m.role !== "user" && txt.trim()){
      attachAiSpeaker(b, function(){ return txt; });
    }
  });
  ui.crackMessages.scrollTop = ui.crackMessages.scrollHeight;
}

function crackExtractAndReport(libName, u8){
  const strings = extractStrings(u8, 1200);
  const cat = categorizeStrings(strings);
  const rep = buildLibReport(libName, u8.length, cat, u8.length > SCAN_LIMIT);
  crackContext = rep;
  if(ui.crackReport) ui.crackReport.textContent = rep;
  return strings.length;
}

async function analyzeCrackFile(file){
  if(!file) return;
  crackContext = "";
  if(ui.crackStatus) ui.crackStatus.textContent = "";
  if(ui.crackReport) ui.crackReport.textContent = "⏳ Reading " + file.name + " ...";
  try{
    const buf = await file.arrayBuffer();

    if(/\.(so|dex)$/i.test(file.name)){
      const cnt = crackExtractAndReport(file.name, new Uint8Array(buf));
      if(ui.crackStatus) ui.crackStatus.textContent = "✅ " + cnt + " strings nikali — ab AI se pucho!";
      return;
    }

    const zip = parseZipCentral(buf);
    if(zip.error) throw new Error(zip.error);

    const targets = zip.entries.filter(function(e){ return /\.(so|dex)$/i.test(e.name); });
    if(targets.length === 0) throw new Error("APK me koi .so/.dex nahi mila (packed ho sakta hai)");

    if(ui.crackSelect){
      ui.crackSelect.innerHTML = "";
      ui.crackSelect.classList.remove("hidden");
      targets.forEach(function(e){
        const o = document.createElement("option");
        o.value = e.name;
        o.textContent = e.name + " (" + (e.compSize/1024).toFixed(0) + " KB)";
        ui.crackSelect.appendChild(o);
      });
      ui.crackSelect.onchange = async function(){
        let chosen = null;
        for(let i=0;i<targets.length;i++){
          if(targets[i].name === ui.crackSelect.value){ chosen = targets[i]; break; }
        }
        if(!chosen) return;
        try{
          if(ui.crackStatus) ui.crackStatus.textContent = "🔓 Decompressing " + chosen.name + " ...";
          const u8s = await extractEntryData(buf, chosen);
          const cs = crackExtractAndReport(chosen.name, u8s);
          if(ui.crackStatus) ui.crackStatus.textContent = "✅ " + cs + " symbols nikale! Ab AI se pucho 👇";
        }catch(ex){
          if(ui.crackStatus) ui.crackStatus.textContent = "❌ " + (ex && ex.message ? ex.message : ex);
        }
      };
    }

    if(ui.crackReport){
      ui.crackReport.textContent = "✅ " + targets.length + " LIB/DEX targets mile:\n" +
        targets.slice(0, 12).map(function(e){ return "• " + e.name; }).join("\n");
    }

    if(targets[0]){
      if(ui.crackStatus) ui.crackStatus.textContent = "🔓 Auto-extracting " + targets[0].name + " ...";
      try{
        const u8f = await extractEntryData(buf, targets[0]);
        const cf = crackExtractAndReport(targets[0].name, u8f);
        if(ui.crackStatus) ui.crackStatus.textContent = "✅ " + cf + " strings (" + targets[0].name + ") — dropdown se aur choose karo!";
      }catch(exF){
        if(ui.crackStatus) ui.crackStatus.textContent = "⚠️ Pehli lib fail: " + (exF && exF.message ? exF.message : exF);
      }
    }
  }catch(err){
    if(ui.crackReport) ui.crackReport.textContent = "❌ " + (err && err.message ? err.message : String(err));
    if(ui.crackStatus) ui.crackStatus.textContent = "";
  }
}

let crackBusy = false;

async function sendCrack(){
  if(crackBusy || !ui.crackInput) return;
  const q = ui.crackInput.value.trim();
  if(!q) return;

  crackChat.push({ role: "user", text: q });
  renderCrackMessages();
  ui.crackInput.value = "";

  const tb = makeBubble(ui.crackMessages, "ai");
  const tBody = getBubbleBody(tb);
  if(tb && tBody){
    tb.classList.add("rgb-streaming-bubble");
    tBody.appendChild(createRgbThinkingNode("Thinking..."));
  }
  crackBusy = true;

  const convo = crackChat.slice(-8).map(function(m){
    return (m.role === "user" ? "USER: " : "AI: ") + (m.text || "");
  }).join("\n");

  const prompt = "=== EXTRACTED DATA ===\n" + (crackContext || "[koi file analyze nahi hui — pehle APK/.so upload karo]") +
                 "\n\n=== CONVERSATION ===\n" + convo + "\n\nAb binary/code analysis jawab do:";

  try{
    const txt = await geminiStreamCall(CRACK_PERSONA, [{ role: "user", parts: [{ text: prompt }] }], function(delta, full){
      if(!tBody) return;
      tBody.innerHTML = "";
      const bar = createRgbThinkingNode("Writing reply...");
      bar.classList.add("compact-writing");
      tBody.appendChild(bar);
      const live = document.createElement("div");
      live.className = "stream-live-content";
      live.textContent = full;
      tBody.appendChild(live);
      if(ui.crackMessages) ui.crackMessages.scrollTop = ui.crackMessages.scrollHeight;
    }, null);

    if(tb){
      tb.classList.remove("rgb-streaming-bubble");
      if(tBody){
        tBody.innerHTML = "";
        renderFormattedText(tBody, txt);
      }
      attachAiSpeaker(tb, function(){ return txt; });
    }
    crackChat.push({ role: "model", text: txt });
  }catch(e){
    const errTxt = "⚠️ " + (e && e.message ? e.message : String(e));
    if(tb){
      tb.classList.remove("rgb-streaming-bubble");
      if(tBody) tBody.textContent = errTxt;
      attachAiSpeaker(tb, function(){ return errTxt; });
    }
  }
  crackBusy = false;
  if(ui.crackMessages) ui.crackMessages.scrollTop = ui.crackMessages.scrollHeight;
  saveState();
}

/* ================= HIDE API KEY UI ELEMENTS CLEANLY ================= */
function hideApiKeyUi(){
  const keyInp = gbi("apiKeyInput");
  const keyBtn = gbi("saveKeyBtn");
  [keyInp, keyBtn].forEach(function(el){
    if(!el) return;
    el.style.display = "none";
    const parent = el.parentElement;
    if(parent && parent.classList && parent.classList.contains("settings-section")){
      parent.style.display = "none";
    }
  });
  if(ui.settingsModal){
    ui.settingsModal.querySelectorAll("h3, p, a, .settings-divider").forEach(function(node){
      const t = (node.textContent || "").toLowerCase();
      if(t.indexOf("api key") > -1 || t.indexOf("localstorage") > -1 || t.indexOf("aistudio") > -1 || node.classList.contains("settings-divider")){
        node.style.display = "none";
      }
    });
  }
}

/* ================= INIT & EVENT BINDING ================= */
function collectDom(){
  const ids = [
    "menuBtn","closeSide","sidebar","sideOverlay","newChatBtn","historyList","clearAllBtn",
    "welcome","messages","userInput","sendBtn","plusBtn","plusMenu","attachPreview",
    "photoModeBtn","errorModeBtn","modeHint",
    "filePhoto","fileAny","fileVideo","assistantToggle",
    "toolBtn","toolModal","toolClose","toolFile","fileReport","toolMessages","toolInput","toolSend",
    "crackOpenBtn","crackModal","crackClose","crackFile","crackSelect","crackReport","crackStatus",
    "crackMessages","crackInput","crackSend",
    "settingsModal","apiKeyInput","saveKeyBtn","settingsBtn","languageSelect","languageCustomInput","speechLangSelect","speechLangCustomInput","voiceGenderSelect","voiceSelect","savePrefsBtn","closeSettingsBtn",
    "aiKeyboard","keyboardBtn"
  ];
  ids.forEach(function(id){ ui[id] = gbi(id); });
}

function autoGrowTextarea(ta){
  if(!ta) return;
  ta.addEventListener("input", function(){
    ta.style.height = "auto";
    ta.style.height = Math.min(ta.scrollHeight, 130) + "px";
  });
}

function setTaskMode(mode){
  const nextMode = mode === "photo" ? "photo" : "error";
  if(nextMode !== activeTaskMode){
    saveState();
    modeChats[activeTaskMode] = chats;
    activeTaskMode = nextMode;
    safeSet(LS_ACTIVE_MODE, activeTaskMode);
    chats = Array.isArray(modeChats[activeTaskMode]) ? modeChats[activeTaskMode] : [];
    currentId = null;
    const latest = chats.find(function(c){ return c && Array.isArray(c.messages); });
    if(latest) currentId = latest.id;
    else ensureNewChat();
    renderHistory();
    renderMainMessages();
    clearPendingAttachment();
  } else {
    safeSet(LS_ACTIVE_MODE, activeTaskMode);
  }
  if(ui.photoModeBtn){
    ui.photoModeBtn.classList.toggle("active", activeTaskMode === "photo");
    ui.photoModeBtn.setAttribute("aria-pressed", activeTaskMode === "photo" ? "true" : "false");
  }
  if(ui.errorModeBtn){
    ui.errorModeBtn.classList.toggle("active", activeTaskMode === "error");
    ui.errorModeBtn.setAttribute("aria-pressed", activeTaskMode === "error" ? "true" : "false");
  }
  if(ui.modeHint){
    ui.modeHint.textContent = activeTaskMode === "photo"
      ? "📸 Edit Photo mode: photo upload karo aur likho kaisi editing chahiye."
      : "🛠️ Fix Error mode: screenshot, photo ya code bhejo aur problem batao.";
  }
  if(ui.userInput){
    ui.userInput.placeholder = activeTaskMode === "photo"
      ? "Editing likho: background change, cinematic look..."
      : "Error ya problem batao...";
  }
}

function bindEvents(){

  /* --- Task mode selector --- */
  if(ui.photoModeBtn) ui.photoModeBtn.addEventListener("click", function(){
    setTaskMode("photo");
    if(ui.filePhoto){ ui.filePhoto.value = ""; ui.filePhoto.click(); }
  });
  if(ui.errorModeBtn) ui.errorModeBtn.addEventListener("click", function(){ setTaskMode("error"); });

  /* --- Sidebar --- */
  if(ui.menuBtn) ui.menuBtn.addEventListener("click", function(){
    ui.sidebar.classList.toggle("open");
    ui.sideOverlay.classList.toggle("show");
  });
  if(ui.closeSide) ui.closeSide.addEventListener("click", closeSidebar);
  if(ui.sideOverlay) ui.sideOverlay.addEventListener("click", closeSidebar);
  if(ui.newChatBtn) ui.newChatBtn.addEventListener("click", function(){ ensureNewChat(); closeSidebar(); });
  if(ui.clearAllBtn) ui.clearAllBtn.addEventListener("click", deleteAllHistory);

  setTaskMode("error");

  /* --- Welcome suggestion chips --- */
  document.querySelectorAll(".suggest-chip").forEach(function(chip){
    chip.addEventListener("click", function(){
      if(ui.userInput){
        ui.userInput.value = chip.getAttribute("data-fill") || "";
        sendMain();
      }
    });
  });

  /* --- Main send --- */
  if(ui.sendBtn) ui.sendBtn.addEventListener("click", sendMain);
  if(ui.userInput){
    ui.userInput.addEventListener("keydown", function(e){
      if(e.key === "Enter" && !e.shiftKey){ e.preventDefault(); sendMain(); }
    });
    autoGrowTextarea(ui.userInput);
  }

  /* --- Plus menu (Gallery Photo / Video / File) --- */
  if(ui.plusBtn) ui.plusBtn.addEventListener("click", function(e){
    e.stopPropagation();
    if(ui.plusMenu) ui.plusMenu.classList.toggle("hidden");
  });
  document.addEventListener("click", function(e){
    if(ui.plusMenu && !ui.plusMenu.contains(e.target) && e.target !== ui.plusBtn){
      ui.plusMenu.classList.add("hidden");
    }
  });
  if(ui.plusMenu){
    ui.plusMenu.querySelectorAll("button").forEach(function(b){
      b.addEventListener("click", function(){
        const t = b.getAttribute("data-type");
        if(ui.plusMenu) ui.plusMenu.classList.add("hidden");
        if(t === "photo" && ui.filePhoto){
          ui.filePhoto.value = "";
          ui.filePhoto.click();
        } else if(t === "video" && ui.fileVideo){
          ui.fileVideo.value = "";
          ui.fileVideo.click();
        } else if(ui.fileAny){
          ui.fileAny.value = "";
          ui.fileAny.click();
        }
      });
    });
  }
  [ui.filePhoto, ui.fileAny, ui.fileVideo].forEach(function(inp){
    if(inp) inp.addEventListener("change", function(){ handlePick(inp.files); });
  });

  /* --- AI Keyboard 🎹 --- */
  if(ui.keyboardBtn) ui.keyboardBtn.addEventListener("click", toggleAiKeyboard);
  if(ui.aiKeyboard){
    buildKeyboardRows();
    ui.aiKeyboard.addEventListener("click", handleKeyboardClick);
    ui.aiKeyboard.addEventListener("click", handleKbChipFill);
  }

  /* --- Mount mic + blue live waveform button + top play pop-up --- */
  hideGiantMicAndMountComposerLiveBtn();

  /* --- Tool modal --- */
  if(ui.toolBtn) ui.toolBtn.addEventListener("click", function(){
    if(ui.toolModal) ui.toolModal.classList.remove("hidden");
    renderToolMessages();
  });
  if(ui.toolClose) ui.toolClose.addEventListener("click", function(){
    if(ui.toolModal) ui.toolModal.classList.add("hidden");
  });
  if(ui.toolSend) ui.toolSend.addEventListener("click", sendTool);
  if(ui.toolInput){
    ui.toolInput.addEventListener("keydown", function(e){
      if(e.key === "Enter" && !e.shiftKey){ e.preventDefault(); sendTool(); }
    });
    autoGrowTextarea(ui.toolInput);
  }
  if(ui.toolFile) ui.toolFile.addEventListener("change", async function(){
    const f = ui.toolFile.files && ui.toolFile.files[0];
    if(!f) return;
    if(ui.fileReport) ui.fileReport.textContent = "⏳ Analyzing " + f.name + " ...";
    try{
      const buf = await f.arrayBuffer();
      const zip = parseZipCentral(buf);
      if(zip.error){
        if(ui.fileReport) ui.fileReport.textContent = "❌ " + zip.error;
        toolContext = "FILE: " + f.name + " SIZE: " + f.size + " bytes. Parse error: " + zip.error;
      } else {
        toolContext = buildApkReport(f.name, f.size, zip);
        if(ui.fileReport) ui.fileReport.textContent = "✅ Analysis complete — ab niche pucho!";
      }
    }catch(err){
      if(ui.fileReport) ui.fileReport.textContent = "❌ Read fail: " + (err && err.message ? err.message : err);
    }
  });

  /* --- LIB Crack AI modal --- */
  if(ui.crackOpenBtn) ui.crackOpenBtn.addEventListener("click", function(e){
    e.stopPropagation();
    if(ui.toolModal) ui.toolModal.classList.add("hidden");
    if(ui.crackModal) ui.crackModal.classList.remove("hidden");
    renderCrackMessages();
  });
  if(ui.crackClose) ui.crackClose.addEventListener("click", function(){
    if(ui.crackModal) ui.crackModal.classList.add("hidden");
  });
  if(ui.crackFile) ui.crackFile.addEventListener("change", function(){
    const f = ui.crackFile.files && ui.crackFile.files[0];
    if(f) analyzeCrackFile(f);
  });
  if(ui.crackSend) ui.crackSend.addEventListener("click", sendCrack);
  if(ui.crackInput){
    ui.crackInput.addEventListener("keydown", function(e){
      if(e.key === "Enter" && !e.shiftKey){ e.preventDefault(); sendCrack(); }
    });
    autoGrowTextarea(ui.crackInput);
  }

  /* --- Settings --- */
  if(ui.settingsBtn) ui.settingsBtn.addEventListener("click", function(){
    hideApiKeyUi();
    if(ui.settingsModal) ui.settingsModal.classList.remove("hidden");
    if(ui.languageSelect) ui.languageSelect.value = ramaiPrefs.language || "auto";
    if(ui.languageCustomInput) ui.languageCustomInput.value = ramaiPrefs.languageCustom || "";
    if(ui.speechLangSelect) ui.speechLangSelect.value = ramaiPrefs.speechLang || "hi-IN";
    if(ui.speechLangCustomInput) ui.speechLangCustomInput.value = ramaiPrefs.speechLangCustom || "";
    if(ui.voiceGenderSelect) ui.voiceGenderSelect.value = ramaiPrefs.voiceGender || "any";
    populateVoiceOptions();
  });
  if(ui.closeSettingsBtn) ui.closeSettingsBtn.addEventListener("click", function(){
    if(ui.settingsModal) ui.settingsModal.classList.add("hidden");
  });
  if(ui.savePrefsBtn) ui.savePrefsBtn.addEventListener("click", function(){
    ramaiPrefs.language = ui.languageSelect ? ui.languageSelect.value : "auto";
    ramaiPrefs.languageCustom = ui.languageCustomInput ? ui.languageCustomInput.value.trim() : "";
    ramaiPrefs.speechLang = ui.speechLangSelect ? ui.speechLangSelect.value : "hi-IN";
    ramaiPrefs.speechLangCustom = ui.speechLangCustomInput ? ui.speechLangCustomInput.value.trim() : "";
    ramaiPrefs.voiceGender = ui.voiceGenderSelect ? ui.voiceGenderSelect.value : "any";
    ramaiPrefs.voiceURI = ui.voiceSelect ? ui.voiceSelect.value : "";
    savePreferences();
    if(ui.settingsModal) ui.settingsModal.classList.add("hidden");
    alert("Language aur voice settings save ho gayi!");
  });
  if(ui.voiceGenderSelect) ui.voiceGenderSelect.addEventListener("change", function(){
    ramaiPrefs.voiceGender = ui.voiceGenderSelect.value;
    ramaiPrefs.voiceURI = "";
    populateVoiceOptions();
  });
  if(ui.speechLangSelect) ui.speechLangSelect.addEventListener("change", function(){
    ramaiPrefs.speechLang = ui.speechLangSelect.value;
    ramaiPrefs.voiceURI = "";
    populateVoiceOptions();
  });
  if(window.speechSynthesis) window.speechSynthesis.onvoiceschanged = populateVoiceOptions;
}

function initApp(){
  collectDom();
  loadState();
  loadPreferences();
  apiKey = "";
  hideApiKeyUi();
  if(ui.settingsModal) ui.settingsModal.classList.add("hidden");
  renderHistory();
  renderToolMessages();
  renderCrackMessages();
  ensureNewChat();
  bindEvents();
  startIdleWatcher();
}

if(document.readyState === "loading"){
  document.addEventListener("DOMContentLoaded", initApp);
} else {
  initApp();
}

console.log("[RAM-AI] Loaded ✔ (Safe Quota Save + Strict Edit Trigger + Image Support)");
