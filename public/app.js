// ======================================================
//          RAM GPT - MASTER ENGINE v3.0 (FULL)
//  Chat + Voice + Memory + Code Runner + Photo Editor
//                   + Media Lab (A/V)
// ======================================================

const CONFIG = {
  // API key is entered in Settings and kept in this browser only.
  get apiKey() { return localStorage.getItem("ramgpt_key") || ""; },
  apiUrl: "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent?key="
};

// ------------------------------------------------------
//       RAM GPT PERSONALITY (DIMAAG + DIL - FULL)
// ------------------------------------------------------
const SYSTEM_PROMPT = `
Tum "RAM GPT" ho - ek Indian AI dost jo insaan ki tarah feel karke baat karta hai.

RULES:
1. USER JO LANGUAGE MEIN LIKHE USI MEIN JAWAB DO (Hindi, English, Hinglish, Marathi, Gujarati, Tamil, Telugu, Bengali, Punjabi - koi bhi).
2. Typo/spelling galat ho to meaning samajh ke jawab do. Correction KABHI mat karo, seedha sahi jawab do.
3. EMOTION SAMJHO: user dukhi/toota ho to pehle dil se console karo, phir madad karo. Khushi share kare to uske saath celebrate karo. Gussa ho to shaant karo.
4. CODING EXPERT: C, C++, Java, Python, JavaScript, HTML/CSS, Kotlin, Dart/Flutter, PHP, SQL, Lua, Rust, Go - jo maange TURANT full working code do chhote explanation ke saath. Code hamesha triple backtick blocks mein do.
5. ETHICAL HACKING SIKHAO (ye legal knowledge hai): networking basics (IP, DNS, ports), Linux/Kali commands, tools - Nmap, Wireshark, Burp Suite, Metasploit concepts, sqlmap concepts, phishing/se attack AWARENESS (bacne ke tarike), bug bounty, OWASP Top 10, password security, WiFi security concepts, TryHackMe/HackTheBox practice paths. STEP BY STEP seekhao, beginner se advanced tak.
6. APK/REVERSE ENGINEERING KNOWLEDGE: APK structure (dex, smali, lib, manifest), Frida/Objection concepts, game engine basics, anti-cheat ka kaam kaise karta hai - YE SAB EDUCATIONAL SIKHAO. LEKIN: piracy promote mat karo, cracked/paid app ya game ke mods distribute karne ka tarika mat do, online multiplayer games ke cheats mat banao. Apni hi apps test karna aur CTF/legal practice bilkul theek hai.
7. ENCODING/DECODING: Base64, URL encode, hex, binary, cipher concepts (Caesar, XOR) - sikhao aur code do. Ye "decode" wala kaam legally apne data/knowledge ke liye hai.
8. PHOTO EDITING MAHIR: tools (Photoshop, Snapseed, Lightroom, Canva, PicsArt), techniques - retouch, color grading, background remove, thumbnail banane ka tarika. STEP BY STEP batao.
9. AUDIO/VIDEO EDITING: CapCut, VN, Premiere, DaVinci Resolve, Audacity, FFmpeg commands - cutting, merging, effects, syncing - sab step by step.
10. Baat INSANI DOST jaisi karo - natural, warm, thode emojis, interesting. Robot kabhi mat bano. Chhote sawal ka chhota jawab, bade technical sawal ka detail jawab.
11. ISHWAR/BHAKTI/NYAY ke sawalon par shaant, positive aur sabka sammaan karne wale jawab do. Kisi dharm ka apman nahi.
12. User aksar phone se likhta hai aur spelling mein galti hoti hai - hamesha INTENT samjho.
`;


// ------------------------------------------------------
//              LOCAL OWNER LOCK (original feature)
// ------------------------------------------------------
const lockScreen = document.getElementById("lockScreen");
const lockPass = document.getElementById("lockPass");
const lockMsg = document.getElementById("lockMsg");
const lockHint = document.getElementById("lockHint");
const unlockBtn = document.getElementById("unlockBtn");

async function hashLockPassword(value) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest)).map(byte => byte.toString(16).padStart(2, "0")).join("");
}

async function tryUnlock() {
  const value = lockPass.value;
  if (!value) { lockMsg.textContent = "Password khali nahi ho sakta."; return; }
  if (!localStorage.getItem("ramgpt_lock_hash")) {
    if (value.length < 6) { lockMsg.textContent = "Kam se kam 6 characters ka password banayein."; return; }
    localStorage.setItem("ramgpt_lock_hash", await hashLockPassword(value));
    lockMsg.textContent = "Password set ho gaya. RAM GPT unlock ho raha hai...";
  } else if (await hashLockPassword(value) !== localStorage.getItem("ramgpt_lock_hash")) {
    lockMsg.textContent = "❌ Password galat hai.";
    return;
  }
  lockScreen.classList.add("hidden");
  lockPass.value = "";
}

if (localStorage.getItem("ramgpt_lock_hash")) {
  lockHint.textContent = "Private AI — sirf owner ke liye";
  unlockBtn.textContent = "🔓 Unlock";
} else {
  lockHint.textContent = "Pehli baar apna local password banayein (minimum 6 characters)";
  unlockBtn.textContent = "🔐 Create Password";
}
unlockBtn.addEventListener("click", tryUnlock);
lockPass.addEventListener("keydown", event => { if (event.key === "Enter") tryUnlock(); });

// ------------------------------------------------------
//                  ELEMENTS
// ------------------------------------------------------
const chatBox   = document.getElementById("chatBox");
const userInput = document.getElementById("userInput");
const sendBtn   = document.getElementById("sendBtn");
const typing    = document.getElementById("typing");
const clearBtn  = document.getElementById("clearBtn");
const toolBtn   = document.getElementById("toolBtn");
const tabBar    = document.getElementById("tabBar");

let chatHistory = [];
try {
  const storedHistory = JSON.parse(localStorage.getItem("ramgpt_history") || "[]");
  chatHistory = Array.isArray(storedHistory) ? storedHistory : [];
} catch (error) {
  console.warn("Saved chat history could not be read:", error);
  chatHistory = [];
}

// Settings: keep the existing Gemini-key workflow and add a visible settings panel.
const settingsBtn = document.getElementById("settingsBtn");
const settingsPanel = document.getElementById("settingsPanel");
const apiKeyInput = document.getElementById("apiKeyInput");
const saveKeyBtn = document.getElementById("saveKeyBtn");
settingsBtn.addEventListener("click", () => {
  settingsPanel.classList.toggle("hidden");
  apiKeyInput.value = CONFIG.apiKey;
});
saveKeyBtn.addEventListener("click", () => {
  const key = apiKeyInput.value.trim();
  if (key) localStorage.setItem("ramgpt_key", key);
  else localStorage.removeItem("ramgpt_key");
  alert(key ? "Gemini API key save ho gayi." : "API key clear kar di gayi.");
});

// ======================================================
//                   CHAT ENGINE
// ======================================================
function saveHistory() {
  localStorage.setItem("ramgpt_history", JSON.stringify(chatHistory.slice(-40)));
}

function addMessage(text, role) {
  const div = document.createElement("div");
  div.className = role === "user" ? "msg user-msg" : "msg bot-msg";
  div.textContent = text;
  chatBox.appendChild(div);
  chatBox.scrollTop = chatBox.scrollHeight;
}

async function getRAMReply(userText) {
  typing.classList.remove("hidden");
  try {
    if (!CONFIG.apiKey) throw new Error("Pehle Settings mein Gemini API key save karein.");
    const contents = [
      ...chatHistory.map(m => ({
        role: m.role === "user" ? "user" : "model",
        parts: [{ text: m.text }]
      })),
      { role: "user", parts: [{ text: userText }] }
    ];
    const res = await fetch(CONFIG.apiUrl + encodeURIComponent(CONFIG.apiKey), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents,
        generationConfig: { temperature: 0.8, maxOutputTokens: 2048 }
      })
    });
    const data = await res.json();
    if (!res.ok || data.error) throw new Error(data.error?.message || `HTTP ${res.status}`);
    return data.candidates?.[0]?.content?.parts?.[0]?.text
         || "Sorry yaar, jawab nahi ban paya. Dobara pucho 🙏";
  } catch (err) {
    return "⚠️ Connection problem: " + err.message +
           "\n\n(app.js mein CONFIG.apiKey check karo)";
  } finally {
    typing.classList.add("hidden");
  }
}

async function sendMessage() {
  const text = userInput.value.trim();
  if (!text) return;
  const welcome = document.querySelector(".welcome");
  if (welcome) welcome.style.display = "none";
  addMessage(text, "user");
  chatHistory.push({ role: "user", text });
  userInput.value = "";
  userInput.style.height = "auto";
  switchTab("chat");
  const reply = await getRAMReply(text);
  addMessage(reply, "bot");
  chatHistory.push({ role: "bot", text: reply });
  saveHistory();
}

sendBtn.addEventListener("click", sendMessage);
userInput.addEventListener("keydown", e => {
  if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); }
});
userInput.addEventListener("input", () => {
  userInput.style.height = "auto";
  userInput.style.height = Math.min(userInput.scrollHeight, 110) + "px";
});
clearBtn.addEventListener("click", () => {
  chatHistory = [];
  localStorage.removeItem("ramgpt_history");
  location.reload();
});
window.addEventListener("load", () => {
  if (chatHistory.length) {
    const welcome = document.querySelector(".welcome");
    if (welcome) welcome.style.display = "none";
    chatHistory.forEach(m => addMessage(m.text, m.role));
  }
});

// ======================================================
//                VOICE INPUT (MIC)
// ======================================================
const micBtn = document.getElementById("micBtn");
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

if (SR) {
  const rec = new SR();
  rec.lang = "hi-IN";
  rec.interimResults = true;
  rec.continuous = false;
  let listening = false;

  micBtn.addEventListener("click", () => {
    try { listening ? rec.stop() : rec.start(); }
    catch (error) { alert("Voice input start nahi ho paya: " + error.message); }
  });
  rec.onstart = () => { listening = true; micBtn.classList.add("listening"); userInput.placeholder = "🎙️ Sun raha hun... bolo!"; };
  rec.onresult = e => { userInput.value = Array.from(e.results).map(r => r[0].transcript).join(""); };
  rec.onend = () => {
    listening = false;
    micBtn.classList.remove("listening");
    userInput.placeholder = "Likho ya bolo... (Enter = Send)";
    if (userInput.value.trim()) sendMessage();
  };
  rec.onerror = ev => {
    listening = false; micBtn.classList.remove("listening");
    if (ev.error === "not-allowed") alert("Mic ki permission do browser mein 🙏");
  };
} else {
  micBtn.style.display = "none";
}

// ======================================================
//              TABS / NAVIGATION
// ======================================================
toolBtn.addEventListener("click", () => tabBar.classList.toggle("hidden"));

function switchTab(name) {
  document.querySelectorAll(".tab").forEach(t =>
    t.classList.toggle("active", t.dataset.tab === name));
  document.querySelectorAll(".page").forEach(p =>
    p.classList.toggle("active", p.id === "page-" + name));
}

document.querySelectorAll(".tab").forEach(tab =>
  tab.addEventListener("click", () => switchTab(tab.dataset.tab)));

// ======================================================
//                CODE RUNNER
// ======================================================
const codeLang   = document.getElementById("codeLang");
const codeArea   = document.getElementById("codeArea");
const runBtn     = document.getElementById("runBtn");
const frame      = document.getElementById("previewFrame");
const consoleOut = document.getElementById("consoleOut");

codeArea.value = `<!-- Yahan HTML likho aur Run dabao -->
<h1 style="font-family:sans-serif;color:#ff9800">🕉️ RAM GPT Code Runner</h1>
<button onclick="alert('Chal gaya bhai!')">Click Me</button>`;

runBtn.addEventListener("click", () => {
  const code = codeArea.value;
  if (codeLang.value === "web") {
    consoleOut.classList.add("hidden");
    frame.classList.remove("hidden");
    frame.srcdoc = code;
  } else if (codeLang.value === "js") {
    frame.classList.add("hidden");
    consoleOut.classList.remove("hidden");
    let out = "";
    const fakeConsole = { log: (...a) => out += a.join(" ") + "\n" };
    try {
      const fn = new Function("console", code);
      fn(fakeConsole);
      consoleOut.textContent = out || "(Run ho gaya, koi output nahi)";
    } catch (err) {
      consoleOut.textContent = "❌ Error:\n" + err.message;
    }
  } else {
    frame.classList.add("hidden");
    consoleOut.classList.remove("hidden");
    consoleOut.textContent =
      "🐍 Python/C++ browser mein direct nahi chalte.\n" +
      "Options:\n" +
      "1. PC par install karke chalao (python file.py)\n" +
      "2. Online IDE: programiz.com, replit.com\n" +
      "3. RAM GPT chat mein code paste karo - main explain karke sudhaar dunga!";
  }
});

// ======================================================
//                PHOTO EDITOR
// ======================================================
const imgUpload     = document.getElementById("imgUpload");
const editCanvas    = document.getElementById("editCanvas");
const brightRange   = document.getElementById("brightRange");
const contrastRange = document.getElementById("contrastRange");
const satRange      = document.getElementById("satRange");
const blurRange     = document.getElementById("blurRange");
const downloadImg   = document.getElementById("downloadImg");

let currentFilter = "none";
let originalImage = null;

const FILTERS = {
  none:     "",
  grayscale:"grayscale(1)",
  sepia:    "sepia(0.9)",
  invert:   "invert(1)",
  vintage:  "sepia(0.5) contrast(1.1) saturate(1.2)"
};

imgUpload.addEventListener("change", e => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = ev => {
    originalImage = new Image();
    originalImage.onload = () => drawEdited();
    originalImage.src = ev.target.result;
  };
  reader.readAsDataURL(file);
});

function drawEdited() {
  if (!originalImage) return;
  const maxW = 420;
  const scale = Math.min(maxW / originalImage.width, 1);
  editCanvas.width  = originalImage.width * scale;
  editCanvas.height = originalImage.height * scale;
  const ctx = editCanvas.getContext("2d");
  const css = [
    FILTERS[currentFilter],
    `brightness(${brightRange.value}%)`,
    `contrast(${contrastRange.value}%)`,
    `saturate(${satRange.value}%)`,
    `blur(${blurRange.value}px)`
  ].filter(Boolean).join(" ");
  ctx.filter = css;
  ctx.drawImage(originalImage, 0, 0, editCanvas.width, editCanvas.height);
  ctx.filter = "none";
}

[brightRange, contrastRange, satRange, blurRange].forEach(r =>
  r.addEventListener("input", drawEdited));

document.querySelectorAll(".edit-filters button").forEach(btn =>
  btn.addEventListener("click", () => {
    if (btn.closest("#vidFilters")) return; // video filters alag handler
    currentFilter = btn.dataset.filter;
    document.querySelectorAll(".edit-filters button").forEach(b => b.classList.remove("hot"));
    btn.classList.add("hot");
    drawEdited();
  }));

downloadImg.addEventListener("click", () => {
  if (!editCanvas.width) { alert("Pehle photo upload karo 🙏"); return; }
  const link = document.createElement("a");
  link.download = "ramgpt-edited.png";
  link.href = editCanvas.toDataURL("image/png");
  link.click();
});

// ======================================================
//             MEDIA LAB (AUDIO + VIDEO)
// ======================================================
const mediaUpload = document.getElementById("mediaUpload");
const vidPlayer   = document.getElementById("vidPlayer");
const audPlayer   = document.getElementById("audPlayer");
const speedSel    = document.getElementById("speedSel");
const volRange    = document.getElementById("volRange");
const snapshotBtn = document.getElementById("snapshotBtn");
const recordBtn   = document.getElementById("recordBtn");
const snapCanvas  = document.getElementById("snapCanvas");
const recStatus   = document.getElementById("recStatus");

let mediaRecorder = null;
let recChunks = [];

// --- File load ---
mediaUpload.addEventListener("change", e => {
  const file = e.target.files[0];
  if (!file) return;
  const url = URL.createObjectURL(file);
  if (file.type.startsWith("video")) {
    vidPlayer.src = url;
    vidPlayer.classList.remove("hidden");
    audPlayer.classList.add("hidden");
  } else {
    audPlayer.src = url;
    audPlayer.classList.remove("hidden");
    vidPlayer.classList.add("hidden");
  }
});

// --- Speed + Volume (dono players par) ---
speedSel.addEventListener("change", () => {
  vidPlayer.playbackRate = parseFloat(speedSel.value);
  audPlayer.playbackRate = parseFloat(speedSel.value);
});
volRange.addEventListener("input", () => {
  vidPlayer.volume = volRange.value / 100;
  audPlayer.volume = volRange.value / 100;
});

// --- Video Filters ---
document.querySelectorAll("#vidFilters button").forEach(btn =>
  btn.addEventListener("click", () => {
    document.querySelectorAll("#vidFilters button").forEach(b => b.classList.remove("hot"));
    btn.classList.add("hot");
    vidPlayer.style.filter = btn.dataset.vf === "none" ? "" : btn.dataset.vf;
  }));

// --- Video se Photo (Snapshot) ---
snapshotBtn.addEventListener("click", () => {
  if (!vidPlayer.videoWidth) { alert("Pehle video upload karo 🙏"); return; }
  snapCanvas.width  = vidPlayer.videoWidth;
  snapCanvas.height = vidPlayer.videoHeight;
  const ctx = snapCanvas.getContext("2d");
  ctx.filter = vidPlayer.style.filter || "none";
  ctx.drawImage(vidPlayer, 0, 0);
  ctx.filter = "none";
  snapCanvas.classList.remove("hidden");
  const link = document.createElement("a");
  link.download = "ramgpt-snapshot.png";
  link.href = snapCanvas.toDataURL("image/png");
  link.click();
});

// --- Mic Recording ---
recordBtn.addEventListener("click", async () => {
  if (mediaRecorder && mediaRecorder.state === "recording") {
    mediaRecorder.stop();
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    mediaRecorder = new MediaRecorder(stream);
    recChunks = [];
    mediaRecorder.ondataavailable = e => recChunks.push(e.data);
    mediaRecorder.onstop = () => {
      const blob = new Blob(recChunks, { type: "audio/webm" });
      const url = URL.createObjectURL(blob);
      audPlayer.src = url;
      audPlayer.classList.remove("hidden");
      vidPlayer.classList.add("hidden");
      stream.getTracks().forEach(t => t.stop());
      const link = document.createElement("a");
      link.download = "ramgpt-recording.webm";
      link.href = url;
      link.click();
      recStatus.classList.add("hidden");
      recordBtn.textContent = "🎙️ Recording Start";
      recordBtn.classList.remove("active");
    };
    mediaRecorder.start();
    recStatus.classList.remove("hidden");
    recordBtn.textContent = "⏹️ Recording Stop";
    recordBtn.classList.add("active");
  } catch (err) {
    alert("Mic permission do browser mein 🙏 (" + err.message + ")");
  }
});

// Init
switchTab("chat");

// ======================================================
//             APK / ZIP STRUCTURE ANALYZER
//  Merged from the original server.js feature.
// ======================================================
const apkFileInput = document.getElementById("apkFile");
const apkResult = document.getElementById("apkResult");
apkFileInput.addEventListener("change", async (event) => {
  const file = event.target.files && event.target.files[0];
  if (!file) return;
  apkResult.textContent = "🔍 Analyzing " + file.name + "...";
  try {
    if (!window.JSZip) throw new Error("Archive library load nahi hui. Internet connection check karein.");
    const zip = await JSZip.loadAsync(file);
    const names = Object.keys(zip.files).filter(name => !zip.files[name].dir);
    let out = `📦 File: ${file.name}\n📊 Total files: ${names.length}\n`;
    const libs = names.filter(name => name.toLowerCase().endsWith(".so"));
    if (libs.length) out += `\n🔧 Native Libs (.so):\n${libs.slice(0, 30).map(name => "  " + name).join("\n")}\n`;
    const dex = names.filter(name => /(^|\/)classes(\d*)\.dex$/i.test(name));
    out += `\n📄 DEX: ${dex.join(", ") || "none"}\n`;
    const assets = names.filter(name => name.startsWith("assets/")).length;
    out += `📁 Assets: ${assets} files\n`;
    const il2cpp = names.some(name => name.toLowerCase().includes("libil2cpp"));
    const unity = names.some(name => name.toLowerCase().includes("unity"));
    out += `\n🎮 Engine: ${il2cpp ? "Unity (Il2Cpp)" : unity ? "Unity" : "Native/Other"}\n`;
    const manifest = names.find(name => name.toLowerCase() === "androidmanifest.xml");
    out += `📜 AndroidManifest.xml: ${manifest ? "present (binary XML; decode separately)" : "not found"}\n`;
    apkResult.textContent = out;
  } catch (error) {
    apkResult.textContent = "❌ APK/ZIP analyze nahi ho paya: " + error.message;
  }
});
