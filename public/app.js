/* =====================================================================
   RAM-AI — app.js
   (Main Chat + History + Voice Assistant + Crack Tool Box + LIB Crack AI)
   ===================================================================== */
"use strict";

/* ================= HELPERS ================= */
function gbi(id){ return document.getElementById(id) || null; }

const el = {
  menuBtn:gbi("menuBtn"), closeSide:gbi("closeSide"), sidebar:gbi("sidebar"),
  sideOverlay:gbi("sideOverlay"), newChatBtn:gbi("newChatBtn"), historyList:gbi("historyList"),
  clearAllBtn:gbi("clearAllBtn"), welcome:gbi("welcome"), messages:gbi("messages"),
  userInput:gbi("userInput"), sendBtn:gbi("sendBtn"), plusBtn:gbi("plusBtn"), plusMenu:gbi("plusMenu"),
  attachPreview:gbi("attachPreview"), filePhoto:gbi("filePhoto"), fileAny:gbi("fileAny"),
  fileVideo:gbi("fileVideo"), assistantToggle:gbi("assistantToggle"),
  toolBtn:gbi("toolBtn"), toolModal:gbi("toolModal"), toolClose:gbi("toolClose"),
  toolFile:gbi("toolFile"), fileReport:gbi("fileReport"),
  toolMessages:gbi("toolMessages"), toolInput:gbi("toolInput"), toolSend:gbi("toolSend"),
  crackOpenBtn:gbi("crackOpenBtn"),
  settingsModal:gbi("settingsModal"), apiKeyInput:gbi("apiKeyInput"), saveKeyBtn:gbi("saveKeyBtn")
};

const cEl = {
  modal:gbi("crackModal"), close:gbi("crackClose"), file:gbi("crackFile"),
  select:gbi("crackSelect"), report:gbi("crackReport"), status:gbi("crackStatus"),
  messages:gbi("crackMessages"), input:gbi("crackInput"), send:gbi("crackSend")
};

/* Null-check warning (page chalana nahi rokti) */
Object.keys(el).forEach(function(k){ if(!el[k]) console.warn("[UI Missing]", k); });
Object.keys(cEl).forEach(function(k){ if(!cEl[k]) console.warn("[CrackTool Missing]", k); });

/* ================= STATE ================= */
const LS = { key:"ramai_gemini_key", chats:"ramai_chats", tools:"ramai_tool_history", cracks:"ramai_crack_history" };
const MODEL = "gemini-2.0-flash";
const MAX_INLINE = 5 * 1024 * 1024;   /* 5MB inline attachment limit */
const SCAN_LIMIT = 8 * 1024 * 1024;   /* lib scan limit 8MB */
const IDLE_MS = 60 * 1000;            /* 1 minute auto-archive */

const PERSONA =
"Tum 'RAM-AI' ho — Ram Bhai ka personal AI assistant. Insano ki feelings samajhte ho, dil se baat karte ho. " +
"Hamesha seedha, tez aur solid jawab do. Unreal Engine cheats, game mod menus, reverse engineering, cybersecurity " +
"(educational/legal testing), aur har programming language me expert ho — C++, Java, Python, Kotlin, Lua, smali, " +
"JavaScript, HTML sab. Hack-related help educational aur authorized-testing purpose ke liye dete ho. Kabhi bore mat karo, " +
"best code turant complete banake do, logic 100% working hona chahiye. Reply user ki language me (Hinglish preferred).";

const CRACK_PERSONA =
"Tum 'LIB-CRACK-AI' ho — RAM-AI ka special crack-engineering mode. " +
"Tumhare paas user ke uploaded .so/.dex se EXTRACTED strings aur symbols diye gaye hai. " +
"In extracted symbols/strings ko sachche evidence maan ke kaam karo: " +
"Frida hooks banao (exact Java_/JNI names use karke), smali patches suggest karo, " +
"native pseudo-code reconstruct karo (JNI signature se C/C++ logic banao), offsets/patterns batao, " +
"Il2Cpp/Unity case me global-metadata/GameAssembly ke steps do. " +
"Output: copy-paste ready code blocks + chhota explanation. Educational/authorized-testing framing. " +
"Hinglish me jawab do. Agar required symbol extract list me nahi hai to best-effort template do aur " +
"bolna ki user usi lib ko ghaur se dekhe.";

let apiKey = "";
let chats = [];
let currentId = null;
let pendingAttach = null;
let toolChat = [];
let toolContext = "";
let crackChat = [];
let crackContext = "";
let idleTimer = null;

/* ================= STORAGE ================= */
function safeGet(k){ try{ return localStorage.getItem(k) || ""; }catch(e){ return ""; } }
function safeSet(k,v){ try{ localStorage.setItem(k,v); }catch(e){ console.warn("LS fail:", e); } }
function saveState(){
  safeSet(LS.chats, JSON.stringify(chats));
  safeSet(LS.tools, JSON.stringify(toolChat));
  safeSet(LS.cracks, JSON.stringify(crackChat));
}
function loadState(){
  try{ chats = JSON.parse(safeGet(LS.chats)) || []; }catch(e){ chats = []; }
  try{ toolChat = JSON.parse(safeGet(LS.tools)) || []; }catch(e){ toolChat = []; }
  try{ crackChat = JSON.parse(safeGet(LS.cracks)) || []; }catch(e){ crackChat = []; }
  if(!Array.isArray(chats)) chats = [];
  if(!Array.isArray(toolChat)) toolChat = [];
  if(!Array.isArray(crackChat)) crackChat = [];
}

/* ================= CHATS (MAIN) ================= */
function uid(){ return "c" + Date.now() + "_" + Math.floor(Math.random()*9999); }
function currentChat(){
  if(!currentId) return null;
  for(var i=0;i<chats.length;i++){ if(chats[i] && chats[i].id===currentId) return chats[i]; }
  return null;
}

function ensureNewChat(){
  var c = currentChat();
  if(c && c.messages.length===0) return;
  var nc = { id:uid(), title:"New Chat", messages:[], lastActive:Date.now() };
  chats.unshift(nc);
  currentId = nc.id;
  saveState(); renderHistory(); renderMessages();
}

function openChat(id){
  if(!id) return;
  currentId = id;
  var c = currentChat();
  if(c) c.lastActive = Date.now();
  saveState(); renderHistory(); renderMessages();
  if(el.sidebar) el.sidebar.classList.remove("open");
  if(el.sideOverlay) el.sideOverlay.classList.remove("show");
}

function deleteAllHistory(){
  chats = []; currentId = null; toolChat = []; crackChat = [];
  saveState(); renderHistory(); ensureNewChat();
  renderToolMessages(); renderCrackMessages();
}

function renderHistory(){
  if(!el.historyList) return;
  el.historyList.innerHTML = "";
  var done = chats.filter(function(c){ return c && c.messages && c.messages.length > 0; });
  if(done.length === 0){
    var empty = document.createElement("div");
    empty.className = "hist-item";
    empty.textContent = "Koi chat nahi hai";
    el.historyList.appendChild(empty);
    return;
  }
  done.forEach(function(c){
    var d = document.createElement("div");
    d.className = "hist-item" + (c.id===currentId ? " active" : "");
    d.textContent = (c.title || "Chat").slice(0, 40);
    d.onclick = function(){ openChat(c.id); };
    el.historyList.appendChild(d);
  });
}

/* ================= RENDERING ================= */
function makeBubble(container, role){
  if(!container) return null;
  var div = document.createElement("div");
  div.className = "msg " + (role==="user" ? "user" : "ai");
  container.appendChild(div);
  container.scrollTop = container.scrollHeight;
  return div;
}

function renderPart(part, bubble){
  if(!part || !bubble) return;
  if(typeof part.text === "string"){
    bubble.textContent += (bubble.textContent ? "\\n" : "") + part.text;
  } else if(part.inlineData && typeof part.inlineData.data === "string"){
    var mime = part.inlineData.mimeType || "image/png";
    var media = null;
    if(mime.indexOf("image") === 0){ media = document.createElement("img"); }
    else if(mime.indexOf("video") === 0){ media = document.createElement("video"); media.controls = true; }
    else {
      var s = document.createElement("div");
      s.textContent = "📎 " + mime;
      bubble.appendChild(s);
      return;
    }
    media.src = "data:" + mime + ";base64," + part.inlineData.data;
    media.style.maxWidth = "220px";
    bubble.appendChild(media);
  }
}

function renderMessages(){
  if(!el.messages) return;
  el.messages.innerHTML = "";
  var c = currentChat();
  var hasMsgs = !!(c && c.messages && c.messages.length > 0);
  if(el.welcome) el.welcome.style.display = hasMsgs ? "none" : "block";
  if(!c || !c.messages) return;
  c.messages.forEach(function(m){
    var b = makeBubble(el.messages, m.role);
    (m.parts || []).forEach(function(p){ renderPart(p, b); });
  });
  el.messages.scrollTop = el.messages.scrollHeight;
}

function renderToolMessages(){
  if(!el.toolMessages) return;
  el.toolMessages.innerHTML = "";
  toolChat.forEach(function(m){
    var b = makeBubble(el.toolMessages, m.role);
    if(b) b.textContent = m.text || "";
  });
  el.toolMessages.scrollTop = el.toolMessages.scrollHeight;
}

function renderCrackMessages(){
  if(!cEl.messages) return;
  cEl.messages.innerHTML = "";
  crackChat.forEach(function(m){
    var b = makeBubble(cEl.messages, m.role);
    if(b) b.textContent = m.text || "";
  });
  cEl.messages.scrollTop = cEl.messages.scrollHeight;
}

/* ================= ATTACHMENTS (PLUS MENU) ================= */
function setPendingChip(label){
  pendingAttach = label;
  if(!el.attachPreview) return;
  el.attachPreview.innerHTML = "";
  if(!label) return;
  var chip = document.createElement("div");
  chip.className = "chip";
  chip.textContent = label;
  el.attachPreview.appendChild(chip);
}

function readFileBase64(file){
  return new Promise(function(resolve, reject){
    if(!file){ reject(new Error("No file")); return; }
    var r = new FileReader();
    r.onload = function(){
      var res = String(r.result || "");
      var partsArr = res.split(",");
      resolve(partsArr.length > 1 ? partsArr[1] : "");
    };
    r.onerror = function(){ reject(new Error("Read fail")); };
    r.readAsDataURL(file);
  });
}

async function handlePick(fileList){
  if(!fileList || !fileList[0]){ setPendingChip(null); pendingAttach = null; return; }
  var f = fileList[0];
  if(!f) return;
  try{
    if(f.size <= MAX_INLINE){
      var b64 = await readFileBase64(f);
      pendingAttach = { inlineData:{ mimeType:(f.type || "application/octet-stream"), data:b64 }, name:f.name };
      setPendingChip("📎 " + f.name + " (" + Math.round(f.size/1024) + " KB)");
    } else {
      pendingAttach = { tooBig:true, name:f.name, size:f.size, type:(f.type || "unknown") };
      setPendingChip("📎 " + f.name + " (bada file — sirf details jayengi)");
    }
  }catch(e){
    setPendingChip(null); pendingAttach = null;
    alert("File read fail: " + (e && e.message ? e.message : e));
  }
}

/* ================= GEMINI CALL (MAIN CHAT) ================= */
async function callGemini(){
  if(!apiKey) throw new Error("Pehle Settings me Google API Key daalo!");
  var c = currentChat();
  var contents = [];
  if(c && c.messages){
    c.messages.slice(-16).forEach(function(m){
      if(m && m.parts) contents.push({ role:(m.role==="model"?"model":"user"), parts:m.parts });
    });
  }
  if(contents.length === 0) contents.push({ role:"user", parts:[{ text:"Hello" }] });

  var body = { system_instruction:{ parts:[{ text:PERSONA }] }, contents:contents };
  var r, data;
  try{
    r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + MODEL + ":generateContent?key=" + encodeURIComponent(apiKey), {
      method:"POST", headers:{ "Content-Type":"application/json" }, body:JSON.stringify(body)
    });
    data = await r.json().catch(function(){ return null; });
  }catch(netErr){
    throw new Error("Network fail: " + (netErr && netErr.message ? netErr.message : netErr));
  }
  if(!r.ok){
    var em = (data && data.error && data.error.message) ? data.error.message : "?";
    throw new Error("API Error " + r.status + ": " + em);
  }
  var cand = data && data.candidates && data.candidates[0];
  var out = cand && cand.content && cand.content.parts;
  if(!out || !out.length) throw new Error("Empty response (model blocked ya key invalid)");
  var texts = out.map(function(p){ return p.text || ""; });
  return texts.join("\\n").replace(/^\\\\n/gm, "\\n").trim();
}

/* ================= SEND MAIN CHAT ================= */
async function sendMain(){
  if(!el.userInput) return;
  var raw = el.userInput.value.trim();
  var att = (pendingAttach && typeof pendingAttach === "object" && !(typeof pendingAttach === "string")) ? pendingAttach : null;
  if(!raw && !att) return;

  ensureNewChat();
  var c = currentChat();
  if(!c) return;

  var parts = [];
  if(att){
    if(att.inlineData) parts.push({ inlineData:att.inlineData });
    else if(att.tooBig) parts.push({ text:"[Attachment: " + att.name + ", " + Math.round(att.size/1024) + "KB, type " + att.type + ". File badi thi, sirf details diye.]" });
  }
  if(raw) parts.push({ text:raw });

  c.messages.push({ role:"user", parts:parts });
  var ub = makeBubble(el.messages, "user");
  parts.forEach(function(p){ renderPart(p, ub); });

  el.userInput.value = "";
  el.userInput.style.height = "auto";
  setPendingChip(null);
  c.title = (raw || (att && att.name) || "Chat").slice(0, 30);

  var tb = makeBubble(el.messages, "ai");
  if(tb) tb.classList.add("typing");

  try{
    var answer = await callGemini();
    if(tb){ tb.classList.remove("typing"); tb.textContent = answer; }
    c.messages.push({ role:"model", parts:[{ text:answer }] });
  }catch(e){
    if(tb){ tb.classList.remove("typing"); tb.textContent = "⚠️ " + (e && e.message ? e.message : String(e)); }
  }
  c.lastActive = Date.now();
  saveState(); renderHistory();
}

/* ================= IDLE AUTO-ARCHIVE (1 MIN) ================= */
function touchActivity(){
  var c = currentChat();
  if(c) c.lastActive = Date.now();
}
function startIdleWatcher(){
  ["click","keydown","touchstart"].forEach(function(ev){
    document.addEventListener(ev, touchActivity, { passive:true });
  });
  if(idleTimer) clearInterval(idleTimer);
  idleTimer = setInterval(function(){
    var c = currentChat();
    if(c && c.messages && c.messages.length > 0 && (Date.now() - c.lastActive) > IDLE_MS){
      currentId = null;
      ensureNewChat(); /* purani chat already history me saved hai */
    }
  }, 15000);
}

/* ================= VOICE ASSISTANT ================= */
function speakText(text){
  try{
    if(!window.speechSynthesis || !text) return;
    window.speechSynthesis.cancel();
    var u = new SpeechSynthesisUtterance(text);
    u.lang = "hi-IN";
    u.rate = 1.02;
    window.speechSynthesis.speak(u);
  }catch(e){}
}

function assistantIntro(){
  var line = "Main hoon RAM Bhai ka personal AI assistant! Main aapki kya madad kar sakta hun? Main insano ki feelings samajhta hun, aur duniya ka koi bhi sawal ho — turant seedha jawab dunga!";
  ensureNewChat();
  var c = currentChat();
  if(c){
    c.messages.push({ role:"model", parts:[{ text:line }] });
    renderMessages(); saveState(); renderHistory();
  }
  speakText(line);
}

/* ================= SHARED ZIP PARSER ================= */
function parseZipCentral(buf){
  var u8 = new Uint8Array(buf);
  var dv = new DataView(buf);
  var len = u8.length;
  if(len < 22) return { entries:[], error:"File bahut chhoti/corrupt hai" };
  var eocd = -1;
  for(var i = len - 22; i >= Math.max(0, len - 22 - 65557); i--){
    if(dv.getUint32(i, true) === 0x06054b50){ eocd = i; break; }
  }
  if(eocd < 0) return { entries:[], error:"ZIP signature nahi mila" };
  var count = dv.getUint16(eocd + 10, true);
  var off = dv.getUint32(eocd + 16, true);
  var entries = [];
  for(var n = 0; n < count && off + 46 <= len; n++){
    if(dv.getUint32(off, true) !== 0x02014b50) break;
    var method = dv.getUint16(off + 10, true);
    var compSize = dv.getUint32(off + 20, true);
    var nameLen = dv.getUint16(off + 28, true);
    var extraLen = dv.getUint16(off + 30, true);
    var cmtLen = dv.getUint16(off + 32, true);
    var localOff = dv.getUint32(off + 42, true);
    if(off + 46 + nameLen > len) break;
    var name = "";
    for(var j = 0; j < nameLen; j++) name += String.fromCharCode(u8[off + 46 + j]);
    entries.push({ name:name, method:method, compSize:compSize, localOff:localOff });
    off += 46 + nameLen + extraLen + cmtLen;
  }
  return { entries:entries, error:null };
}

/* ================= TOOL BOX: PROTECTOR REPORT ================= */
const PROTECTORS = [
  ["libexec.so","SecNeo/Qihoo 360 packer"],
  ["secData0.jar","SecNeo packer"],
  ["libmobisec.so","Alibaba Sec packer"],
  ["libjiagu.so","Qihoo 360 Jiagu"],
  ["libjiagu_art.so","360 Jiagu (ART)"],
  ["libexecmain.so","Ijiami"],
  ["ijiami.dat","Ijiami"],
  ["libDexHelper.so","DexProtector"],
  ["libnesec.so","Netease packer"],
  ["libshell.so","Bangcle/DexShell"]
];

function buildApkReport(fileName, size, zip){
  var lines = [];
  lines.push("FILE: " + fileName);
  lines.push("SIZE: " + (size/1048576).toFixed(2) + " MB");
  lines.push("TOTAL ENTRIES: " + zip.entries.length);
  lines.push("");
  var found = [];
  zip.entries.forEach(function(en){
    PROTECTORS.forEach(function(p){
      if(en.name.indexOf(p[0]) > -1) found.push(p[1] + " -> " + en.name);
    });
  });
  var libs = zip.entries.filter(function(e){ return /\\.so$/i.test(e.name); })
                        .map(function(e){ return e.name; }).slice(0, 20);
  lines.push("--- PROTECTION DETECT ---");
  lines.push(found.length ? found.join("\\n") : "Koi famous packer detect nahi hua");
  lines.push("");
  lines.push("--- NATIVE LIBS (.so) ---");
  lines.push(libs.length ? libs.join("\\n") : "Koi native lib nahi");
  lines.push("");
  lines.push("--- SAMPLE FILES ---");
  lines.push(zip.entries.slice(0, 25).map(function(e){ return e.name; }).join("\\n"));
  return lines.join("\\n");
}

/* ================= TOOL BOX CHAT ================= */
async function sendTool(){
  if(!el.toolInput) return;
  var q = el.toolInput.value.trim();
  if(!q && !toolContext) return;

  var userMsg = q || "Is analyzed APK ka solution do";
  toolChat.push({ role:"user", text:userMsg });
  renderToolMessages();
  el.toolInput.value = "";

  var tb = makeBubble(el.toolMessages, "ai");
  if(tb) tb.classList.add("typing");

  var sys = PERSONA +
    "\\n\\nCRACK-TOOL MODE. APK/LIB analysis report:\\n" +
    (toolContext || "[koi file analyze nahi hui]") +
    "\\nAgar APK me password/packer hai to EXACT steps do: jadx-gui decompile, apktool d/b, smali edit, apksigner sign commands — copy-paste ready ho.";

  var convo = toolChat.slice(-6).map(function(m){
    return (m.role === "user" ? "USER: " : "AI: ") + (m.text || "");
  }).join("\\n");

  try{
    if(!apiKey) throw new Error("Pehle Settings me API Key daalo!");
    var r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + MODEL + ":generateContent?key=" + encodeURIComponent(apiKey), {
      method:"POST", headers:{ "Content-Type":"application/json" },
      body: JSON.stringify({
        system_instruction:{ parts:[{ text:sys }] },
        contents:[{ role:"user", parts:[{ text:"CONVERSATION:\\n" + convo + "\\n\\nAb AI ke roop me jawab do." }] }]
      })
    });
    var data = await r.json().catch(function(){ return null; });
    if(!r.ok) throw new Error("API " + r.status + ": " + ((data && data.error && data.error.message) || "?"));
    var cand = data && data.candidates && data.candidates[0];
    var txt = (cand && cand.content && cand.content.parts)
      ? cand.content.parts.map(function(p){ return p.text || ""; }).join("") : "";
    if(!txt.trim()) throw new Error("Empty AI response");
    if(tb){ tb.classList.remove("typing"); tb.textContent = txt.trim(); }
    toolChat.push({ role:"model", text:txt.trim() });
  }catch(e){
    if(tb){ tb.classList.remove("typing"); tb.textContent = "⚠️ " + (e && e.message ? e.message : String(e)); }
  }
  saveState();
}

/* ================= LIB CRACK AI: EXTRACT ================= */
async function inflateRawU8(u8){
  if(typeof DecompressionStream === "undefined"){
    throw new Error("Browser DecompressionStream support nahi karta. Chrome/Firefox latest use karo.");
  }
  var ds = new DecompressionStream("deflate-raw");
  var stream = new Blob([u8]).stream().pipeThrough(ds);
  var ab = await new Response(stream).arrayBuffer();
  return new Uint8Array(ab);
}

async function extractEntryData(buf, entry){
  if(!entry) throw new Error("Invalid entry");
  var u8 = new Uint8Array(buf);
  var dv = new DataView(buf);
  var p = entry.localOff;
  if(p + 30 > u8.length) throw new Error("Local header corrupt");
  if(dv.getUint32(p, true) !== 0x04034b50) throw new Error("Local header signature galat");
  var nameLen = dv.getUint16(p + 26, true);
  var extraLen = dv.getUint16(p + 28, true);
  var dataStart = p + 30 + nameLen + extraLen;
  var dataEnd = dataStart + entry.compSize;
  if(dataEnd > u8.length) throw new Error("Entry data range galat");
  var raw = u8.subarray(dataStart, dataEnd);
  if(entry.method === 0) return raw;
  if(entry.method === 8) return await inflateRawU8(raw);
  throw new Error("Unknown compression method: " + entry.method);
}

function extractStrings(u8, maxStrings){
  var limit = Math.min(u8.length, SCAN_LIMIT);
  var out = [];
  var cur = "";
  for(var i = 0; i < limit; i++){
    var b = u8[i];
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
  var jni = [], cpp = [], interesting = [], general = [];
  strs.forEach(function(s){
    if(/^Java_/.test(s)) jni.push(s);
    else if(/^_Z/.test(s) || s.indexOf("::") > -1) cpp.push(s);
    else if(/http|\\/data\\/|\\.json|\\.lua|\\.ini|token|secret|license|key|hook|offset|il2cpp|unity|mono|GameAssembly|global-metadata|coin|gold|gem|money|level|damage|unlock/i.test(s)) interesting.push(s);
    else general.push(s);
  });
  return { jni:jni, cpp:cpp, interesting:interesting, general:general };
}

function buildLibReport(libName, byteCount, cat, truncated){
  var L = [];
  L.push("TARGET LIB: " + libName);
  L.push("SCANNED BYTES: " + (byteCount/1024).toFixed(0) + " KB" + (truncated ? " (first 8MB)" : ""));
  L.push("");
  L.push("=== JNI EXPORTS (Java_ methods) ===");
  L.push(cat.jni.length ? cat.jni.slice(0, 40).join("\\n") : "(none)");
  L.push("");
  L.push("=== C++ MANGLED / NAMESPACED SYMBOLS ===");
  L.push(cat.cpp.length ? cat.cpp.slice(0, 40).join("\\n") : "(none)");
  L.push("");
  L.push("=== INTERESTING STRINGS (paths/keys/game-data) ===");
  L.push(cat.interesting.length ? cat.interesting.slice(0, 60).join("\\n") : "(none)");
  L.push("");
  L.push("=== OTHER STRINGS (sample) ===");
  L.push(cat.general.slice(0, 50).join("\\n"));
  return L.join("\\n");
}

function crackSetStatus(s){
  if(cEl.status) cEl.status.textContent = s || "";
}
function crackShowReport(text){
  if(cEl.report) cEl.report.textContent = text;
}

function extractAndReport(libName, u8){
  var strings = extractStrings(u8, 1200);
  var cat = categorizeStrings(strings);
  var rep = buildLibReport(libName, u8.length, cat, u8.length > SCAN_LIMIT);
  crackContext = rep;
  crackShowReport(rep);
  return strings.length;
}

async function analyzeCrackFile(file){
  if(!file) return;
  crackContext = "";
  crackSetStatus("");
  crackShowReport("⏳ Reading " + file.name + " ...");
  try{
    var buf = await file.arrayBuffer();

    /* Direct .so / .dex file */
    if(/\\.(so|dex)$/i.test(file.name)){
      var u8direct = new Uint8Array(buf);
      var cnt = extractAndReport(file.name, u8direct);
      crackSetStatus("✅ " + cnt + " strings nikali — ab niche AI se pucho!");
      return;
    }

    /* APK / ZIP */
    var zip = parseZipCentral(buf);
    if(zip.error) throw new Error(zip.error);

    var targets = zip.entries.filter(function(e){ return /\\.(so|dex)$/i.test(e.name); });
    if(targets.length === 0) throw new Error("APK me koi .so/.dex nahi mila (packer-protected ho sakta hai)");

    if(cEl.select){
      cEl.select.innerHTML = "";
      cEl.select.classList.remove("hidden");
      targets.forEach(function(e){
        var o = document.createElement("option");
        o.value = e.name;
        o.textContent = e.name + "  (" + (e.compSize/1024).toFixed(0) + " KB)";
        cEl.select.appendChild(o);
      });
      cEl.select.onchange = async function(){
        var chosen = null;
        for(var i=0;i<targets.length;i++){
          if(targets[i].name === cEl.select.value){ chosen = targets[i]; break; }
        }
        if(!chosen) return;
        try{
          crackSetStatus("🔓 Decompressing " + chosen.name + " ...");
          var u8sel = await extractEntryData(buf, chosen);
          var cntSel = extractAndReport(chosen.name, u8sel);
          crackSetStatus("✅ " + cntSel + " strings/code symbols nikale! Ab AI se pucho 👇");
        }catch(ex){
          crackSetStatus("❌ Extract fail: " + (ex && ex.message ? ex.message : ex));
        }
      };
    }

    crackShowReport(
      "✅ " + zip.entries.length + " entries mile\\n" +
      targets.length + " LIB/DEX targets — dropdown se select karo:\\n" +
      targets.slice(0, 15).map(function(e){ return " • " + e.name; }).join("\\n")
    );

    /* First target auto-extract */
    if(targets[0]){
      crackSetStatus("🔓 Auto-extracting pehli lib ...");
      try{
        var u8first = await extractEntryData(buf, targets[0]);
        var cntFirst = extractAndReport(targets[0].name, u8first);
        crackSetStatus("✅ " + cntFirst + " strings nikali (" + targets[0].name + ") — aur libs dropdown se choose karo!");
      }catch(exFirst){
        crackSetStatus("⚠️ Pehli lib extract nahi hui: " + (exFirst && exFirst.message ? exFirst.message : exFirst));
      }
    }
  }catch(err){
    crackShowReport("❌ " + (err && err.message ? err.message : String(err)));
    crackSetStatus("");
  }
}

/* ================= LIB CRACK AI CHAT ================= */
let crackBusy = false;

async function sendCrack(){
  if(crackBusy || !cEl.input) return;
  var q = cEl.input.value.trim();
  if(!q) return;

  crackChat.push({ role:"user", text:q });
  renderCrackMessages();
  cEl.input.value = "";

  var tb = makeBubble(cEl.messages, "ai");
  if(tb) tb.classList.add("typing");
  crackBusy = true;

  var convo = crackChat.slice(-8).map(function(m){
    return (m.role === "user" ? "USER: " : "AI: ") + (m.text || "");
  }).join("\\n");

  try{
    if(!apiKey) throw new Error("Pehle main app ki Settings me API Key daalo!");
    var prompt = "=== EXTRACTED DATA FROM LIB ===\\n" +
      (crackContext || "[koi file analyze nahi hui — pehle APK/.so upload karo]") +
      "\\n\\n=== CONVERSATION ===\\n" + convo +
      "\\n\\nAb crack-engineer banke final jawab do:";

    var r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + MODEL + ":generateContent?key=" + encodeURIComponent(apiKey), {
      method:"POST", headers:{ "Content-Type":"application/json" },
      body: JSON.stringify({
        system_instruction:{ parts:[{ text:CRACK_PERSONA }] },
        contents:[{ role:"user", parts:[{ text:prompt }] }]
      })
    });
    var data = await r.json().catch(function(){ return null; });
    if(!r.ok) throw new Error("API " + r.status + ": " + ((data && data.error && data.error.message) || "?"));
    var cand = data && data.candidates && data.candidates[0];
    var txt = (cand && cand.content && cand.content.parts)
      ? cand.content.parts.map(function(p){ return p.text || ""; }).join("") : "";
    if(!txt.trim()) throw new Error("Empty AI response");
    if(tb){ tb.classList.remove("typing"); tb.textContent = txt.trim(); }
    crackChat.push({ role:"model", text:txt.trim() });
  }catch(e){
    if(tb){ tb.classList.remove("typing"); tb.textContent = "⚠️ " + (e && e.message ? e.message : String(e)); }
  }
  crackBusy = false;
  if(cEl.messages) cEl.messages.scrollTop = cEl.messages.scrollHeight;
  saveState();
}

/* ================= INIT ================= */
function initApp(){
  loadState();
  apiKey = safeGet(LS.key);
  if(!apiKey && el.settingsModal) el.settingsModal.classList.remove("hidden");
  renderHistory();
  renderToolMessages();
  renderCrackMessages();
  ensureNewChat();
  bindAllEvents();
  startIdleWatcher();
}

/* ================= EVENTS ================= */
function bindAllEvents(){

  /* --- Sidebar --- */
  if(el.menuBtn) el.menuBtn.onclick = function(){
    if(el.sidebar) el.sidebar.classList.toggle("open");
    if(el.sideOverlay) el.sideOverlay.classList.toggle("show");
  };
  if(el.closeSide) el.closeSide.onclick = function(){
    if(el.sidebar) el.sidebar.classList.remove("open");
    if(el.sideOverlay) el.sideOverlay.classList.remove("show");
  };
  if(el.sideOverlay) el.sideOverlay.onclick = function(){
    if(el.sidebar) el.sidebar.classList.remove("open");
    if(el.sideOverlay) el.sideOverlay.classList.remove("show");
  };
  if(el.newChatBtn) el.newChatBtn.onclick = ensureNewChat;
  if(el.clearAllBtn) el.clearAllBtn.onclick = deleteAllHistory;

  /* --- Main input --- */
  if(el.sendBtn) el.sendBtn.onclick = sendMain;
  if(el.userInput){
    el.userInput.addEventListener("keydown", function(e){
      if(e.key === "Enter" && !e.shiftKey){ e.preventDefault(); sendMain(); }
    });
    el.userInput.addEventListener("input", function(){
      el.userInput.style.height = "auto";
      el.userInput.style.height = Math.min(el.userInput.scrollHeight, 140) + "px";
    });
  }

  /* --- Plus menu --- */
  if(el.plusBtn) el.plusBtn.onclick = function(e){
    e.stopPropagation();
    if(el.plusMenu) el.plusMenu.classList.toggle("hidden");
  };
  document.addEventListener("click", function(e){
    if(el.plusMenu && !el.plusMenu.contains(e.target) && e.target !== el.plusBtn){
      el.plusMenu.classList.add("hidden");
    }
  });
  if(el.plusMenu){
    var pbtns = el.plusMenu.querySelectorAll("button");
    for(var pi = 0; pi < pbtns.length; pi++){
      pbtns[pi].onclick = function(){
        var t = this.getAttribute("data-type");
        if(el.plusMenu) el.plusMenu.classList.add("hidden");
        if(t === "photo" && el.filePhoto) el.filePhoto.click();
        else if(t === "video" && el.fileVideo) el.fileVideo.click();
        else if(el.fileAny) el.fileAny.click();
      };
    }
  }
  [el.filePhoto, el.fileAny, el.fileVideo].forEach(function(inp){
    if(inp) inp.onchange = function(){ handlePick(inp.files); };
  });

  /* --- Voice assistant --- */
  if(el.assistantToggle) el.assistantToggle.onclick = assistantIntro;

  /* --- Tool modal --- */
  if(el.toolBtn) el.toolBtn.onclick = function(){
    if(el.toolModal) el.toolModal.classList.remove("hidden");
    renderToolMessages();
  };
  if(el.toolClose) el.toolClose.onclick = function(){
    if(el.toolModal) el.toolModal.classList.add("hidden");
  };
  if(el.toolSend) el.toolSend.onclick = sendTool;
  if(el.toolInput) el.toolInput.addEventListener("keydown", function(e){
    if(e.key === "Enter" && !e.shiftKey){ e.preventDefault(); sendTool(); }
  });
  if(el.toolFile) el.toolFile.onchange = async function(){
    var f = el.toolFile.files && el.toolFile.files[0];
    if(!f) return;
    if(el.fileReport) el.fileReport.textContent = "⏳ Analyzing " + f.name + " ...";
    try{
      var buf = await f.arrayBuffer();
      var zip = parseZipCentral(buf);
      if(zip.error){
        if(el.fileReport) el.fileReport.textContent = "❌ " + zip.error;
        toolContext = "FILE: " + f.name + " SIZE: " + f.size + " bytes. Parse error: " + zip.error;
      } else {
        toolContext = buildApkReport(f.name, f.size, zip);
        if(el.fileReport) el.fileReport.textContent = "✅ Analysis complete — ab niche pucho!";
      }
    }catch(err){
      if(el.fileReport) el.fileReport.textContent = "❌ Read fail: " + (err && err.message ? err.message : err);
    }
  };

  /* --- LIB Crack AI --- */
  if(cEl.openBtn !== undefined && el.crackOpenBtn) el.crackOpenBtn.onclick = function(e){
    e.stopPropagation();
    if(el.toolModal) el.toolModal.classList.add("hidden"); /* tool box band, crack modal kholo */
    if(cEl.modal) cEl.modal.classList.remove("hidden");
    renderCrackMessages();
  };
  if(cEl.close) cEl.close.onclick = function(){
    if(cEl.modal) cEl.modal.classList.add("hidden");
  };
  if(cEl.file) cEl.file.onchange = function(){
    var f = cEl.file.files && cEl.file.files[0];
    if(f) analyzeCrackFile(f);
  };
  if(cEl.send) cEl.send.onclick = sendCrack;
  if(cEl.input) cEl.input.addEventListener("keydown", function(e){
    if(e.key === "Enter" && !e.shiftKey){ e.preventDefault(); sendCrack(); }
  });
  if(cEl.input) cEl.input.addEventListener("input", function(){
    cEl.input.style.height = "auto";
    cEl.input.style.height = Math.min(cEl.input.scrollHeight, 140) + "px";
  });

  /* --- Settings / API key --- */
  if(el.saveKeyBtn) el.saveKeyBtn.onclick = function(){
    var v = ((el.apiKeyInput && el.apiKeyInput.value) || "").trim();
    if(!v){ alert("Key khali hai!"); return; }
    apiKey = v;
    safeSet(LS.key, v);
    if(el.settingsModal) el.settingsModal.classList.add("hidden");
    assistantIntro();
  };
}

/* ================= GO! ================= */
initApp();
console.log("[RAM-AI] Fully loaded ✔ (Main + ToolBox + LIB Crack AI)");
