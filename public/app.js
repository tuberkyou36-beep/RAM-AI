// ======================================================
//          RAM GPT - MASTER ENGINE v3.0 (FULL)
//  Chat + Voice + Memory + Code Runner + Photo Editor
//                   + Media Lab (A/V)
// ======================================================

const CONFIG = {
  apiKey: (typeof window !== "undefined" && window.GEMINI_API_KEY) || "",
  apiUrl: "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key="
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
//                  ELEMENTS
// ------------------------------------------------------
const chatBox   = document.getElementById("chatBox");
const userInput = document.getElementById("userInput");
const sendBtn   = document.getElementById("sendBtn");
const typing    = document.getElementById("typing");
const clearBtn  = document.getElementById("clearBtn");
const toolBtn   = document.getElementById("toolBtn");
const tabBar    = document.getElementById("tabBar");

function safeParseHistory() {
  try {
    const raw = localStorage.getItem("ramgpt_history");
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) {
    return [];
  }
}

let chatHistory = safeParseHistory();

// ======================================================
//                   CHAT ENGINE
// ======================================================
function saveHistory() {
  try {
    localStorage.setItem("ramgpt_history", JSON.stringify(chatHistory.slice(-40)));
  } catch (_) {
    // Ignore storage quota or privacy mode errors
  }
}

function addMessage(text, role) {
  if (!chatBox) return;
  const div = document.createElement("div");
  div.className = role === "user" ? "msg user-msg" : "msg bot-msg";
  div.textContent = text;
  chatBox.appendChild(div);
  chatBox.scrollTop = chatBox.scrollHeight;
}

function getActiveApiKey() {
  const inputEl = document.getElementById("apiKeyInput");
  const fromInput = inputEl && typeof inputEl.value === "string" ? inputEl.value.trim() : "";
  const fromLocal = (() => {
    try {
      return (localStorage.getItem("ramgpt_key") || "").trim();
    } catch (_) {
      return "";
    }
  })();
  return fromInput || fromLocal || (CONFIG.apiKey || "").trim();
}

async function getRAMReply(userText) {
  if (typing) typing.classList.remove("hidden");
  try {
    const activeKey = getActiveApiKey();
    if (!activeKey || activeKey === "YAHAN_APNI_API_KEY_DALO") {
      throw new Error("Gemini API key set nahi hai");
    }
    const contents = [
      { role: "user", parts: [{ text: SYSTEM_PROMPT }] },
      ...chatHistory.map(m => ({
        role: m.role === "user" ? "user" : "model",
        parts: [{ text: m.text }]
      })),
      { role: "user", parts: [{ text: userText }] }
    ];
    const res = await fetch(CONFIG.apiUrl + encodeURIComponent(activeKey), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contents })
    });
    const data = await res.json();
    if (!res.ok || data.error) {
      throw new Error((data.error && data.error.message) || `HTTP ${res.status}`);
    }
    return data.candidates?.[0]?.content?.parts?.[0]?.text
         || "Sorry yaar, jawab nahi ban paya. Dobara pucho 🙏";
  } catch (err) {
    return "⚠️ Connection problem: " + err.message +
           "\n\n(Settings mein ya CONFIG.apiKey mein apni Gemini API key check karo)";
  } finally {
    if (typing) typing.classList.add("hidden");
  }
}

async function sendMessage() {
  if (!userInput) return;
  const text = userInput.value.trim();
  if (!text) return;
  const welcomeEl = document.querySelector(".welcome");
  if (welcomeEl) welcomeEl.style.display = "none";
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

if (sendBtn) {
  sendBtn.addEventListener("click", sendMessage);
}
if (userInput) {
  userInput.addEventListener("keydown", e => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); }
  });
  userInput.addEventListener("input", () => {
    userInput.style.height = "auto";
    userInput.style.height = Math.min(userInput.scrollHeight, 110) + "px";
  });
}
if (clearBtn) {
  clearBtn.addEventListener("click", () => {
    chatHistory = [];
    try {
      localStorage.removeItem("ramgpt_history");
    } catch (_) {}
    location.reload();
  });
}
window.addEventListener("load", () => {
  if (chatHistory.length) {
    const welcomeEl = document.querySelector(".welcome");
    if (welcomeEl) welcomeEl.style.display = "none";
    chatHistory.forEach(m => addMessage(m.text, m.role));
  }
});

// ======================================================
//                VOICE INPUT (MIC)
// ======================================================
const micBtn = document.getElementById("micBtn");
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

if (SR && micBtn && userInput) {
  const rec = new SR();
  rec.lang = "hi-IN";
  rec.interimResults = true;
  rec.continuous = false;
  let listening = false;

  micBtn.addEventListener("click", () => listening ? rec.stop() : rec.start());
  rec.onstart = () => {
    listening = true;
    micBtn.classList.add("listening");
    userInput.placeholder = "🎙️ Sun raha hun... bolo!";
  };
  rec.onresult = e => {
    let transcript = "";
    for (let i = 0; i < e.results.length; i++) {
      transcript += e.results[i][0].transcript;
    }
    userInput.value = transcript;
  };
  rec.onend = () => {
    listening = false;
    micBtn.classList.remove("listening");
    userInput.placeholder = "Likho ya bolo... (Enter = Send)";
    if (userInput.value.trim()) sendMessage();
  };
  rec.onerror = ev => {
    listening = false;
    micBtn.classList.remove("listening");
    if (ev.error === "not-allowed") alert("Mic ki permission do browser mein 🙏");
  };
} else if (micBtn) {
  micBtn.style.display = "none";
}

// ======================================================
//              TABS / NAVIGATION
// ======================================================
if (toolBtn && tabBar) {
  toolBtn.addEventListener("click", () => tabBar.classList.toggle("hidden"));
}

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

if (codeArea) {
  codeArea.value = `<!-- Yahan HTML likho aur Run dabao -->
<h1 style="font-family:sans-serif;color:#ff9800">🕉️ RAM GPT Code Runner</h1>
<button onclick="alert('Chal gaya bhai!')">Click Me</button>`;
}

if (runBtn && codeArea && codeLang && frame && consoleOut) {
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
      const fakeConsole = { log: (...a) => { out += a.join(" ") + "\n"; } };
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
}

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
  none:      "",
  grayscale: "grayscale(1)",
  sepia:     "sepia(0.9)",
  invert:    "invert(1)",
  vintage:   "sepia(0.5) contrast(1.1) saturate(1.2)"
};

if (imgUpload) {
  imgUpload.addEventListener("change", e => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      originalImage = new Image();
      originalImage.onload = () => drawEdited();
      originalImage.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  });
}

function drawEdited() {
  if (!originalImage || !editCanvas) return;
  const maxW = 420;
  const scale = Math.min(maxW / originalImage.width, 1);
  editCanvas.width  = Math.round(originalImage.width * scale);
  editCanvas.height = Math.round(originalImage.height * scale);
  const ctx = editCanvas.getContext("2d");
  if (!ctx) return;
  const css = [
    FILTERS[currentFilter] || "",
    brightRange ? `brightness(${brightRange.value}%)` : "",
    contrastRange ? `contrast(${contrastRange.value}%)` : "",
    satRange ? `saturate(${satRange.value}%)` : "",
    blurRange ? `blur(${blurRange.value}px)` : ""
  ].filter(Boolean).join(" ");
  ctx.filter = css || "none";
  ctx.drawImage(originalImage, 0, 0, editCanvas.width, editCanvas.height);
  ctx.filter = "none";
}

[brightRange, contrastRange, satRange, blurRange].forEach(r => {
  if (r) r.addEventListener("input", drawEdited);
});

document.querySelectorAll(".edit-filters button").forEach(btn =>
  btn.addEventListener("click", () => {
    if (btn.closest("#vidFilters")) return; // video filters alag handler
    currentFilter = btn.dataset.filter || "none";
    document.querySelectorAll(".edit-filters button").forEach(b => b.classList.remove("hot"));
    btn.classList.add("hot");
    drawEdited();
  }));

if (downloadImg && editCanvas) {
  downloadImg.addEventListener("click", () => {
    if (!editCanvas.width) { alert("Pehle photo upload karo 🙏"); return; }
    const link = document.createElement("a");
    link.download = "ramgpt-edited.png";
    link.href = editCanvas.toDataURL("image/png");
    link.click();
  });
}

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
if (mediaUpload && vidPlayer && audPlayer) {
  mediaUpload.addEventListener("change", e => {
    const file = e.target.files && e.target.files[0];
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
}

// --- Speed + Volume (dono players par) ---
if (speedSel) {
  speedSel.addEventListener("change", () => {
    const rate = parseFloat(speedSel.value) || 1;
    if (vidPlayer) vidPlayer.playbackRate = rate;
    if (audPlayer) audPlayer.playbackRate = rate;
  });
}
if (volRange) {
  volRange.addEventListener("input", () => {
    const vol = (parseFloat(volRange.value) || 0) / 100;
    if (vidPlayer) vidPlayer.volume = vol;
    if (audPlayer) audPlayer.volume = vol;
  });
}

// --- Video Filters ---
document.querySelectorAll("#vidFilters button").forEach(btn =>
  btn.addEventListener("click", () => {
    if (!vidPlayer) return;
    document.querySelectorAll("#vidFilters button").forEach(b => b.classList.remove("hot"));
    btn.classList.add("hot");
    const rawFilter = btn.dataset.vf || "none";
    vidPlayer.style.filter = rawFilter === "none" ? "" : (FILTERS[rawFilter] || rawFilter);
  }));

// --- Video se Photo (Snapshot) ---
if (snapshotBtn && vidPlayer && snapCanvas) {
  snapshotBtn.addEventListener("click", () => {
    if (!vidPlayer.videoWidth) { alert("Pehle video upload karo 🙏"); return; }
    snapCanvas.width  = vidPlayer.videoWidth;
    snapCanvas.height = vidPlayer.videoHeight;
    const ctx = snapCanvas.getContext("2d");
    if (!ctx) return;
    ctx.filter = vidPlayer.style.filter || "none";
    ctx.drawImage(vidPlayer, 0, 0);
    ctx.filter = "none";
    snapCanvas.classList.remove("hidden");
    const link = document.createElement("a");
    link.download = "ramgpt-snapshot.png";
    link.href = snapCanvas.toDataURL("image/png");
    link.click();
  });
}

// --- Mic Recording ---
if (recordBtn && audPlayer && vidPlayer) {
  recordBtn.addEventListener("click", async () => {
    if (mediaRecorder && mediaRecorder.state === "recording") {
      mediaRecorder.stop();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaRecorder = new MediaRecorder(stream);
      recChunks = [];
      mediaRecorder.ondataavailable = e => {
        if (e.data && e.data.size > 0) recChunks.push(e.data);
      };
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
        if (recStatus) recStatus.classList.add("hidden");
        recordBtn.textContent = "🎙️ Recording Start";
        recordBtn.classList.remove("active");
      };
      mediaRecorder.start();
      if (recStatus) recStatus.classList.remove("hidden");
      recordBtn.textContent = "⏹️ Recording Stop";
      recordBtn.classList.add("active");
    } catch (err) {
      alert("Mic permission do browser mein 🙏 (" + err.message + ")");
    }
  });
}

// Init
switchTab("chat");
