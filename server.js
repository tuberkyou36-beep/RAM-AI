// ==================================================
//   RAM GPT - WEB APP LOGIC (NODE SAFE)
//   Owner: RAM | Phulpur | Google Gemini API
// ==================================================

const http = require("http");

const OWNER_NAME = "RAM";
const OWNER_CITY = "Phulpur";
const MODEL = "gemini-2.5-flash";
const PORT = process.env.PORT || 3000;

const SYSTEM = `Tu 'RAM GPT' hai - ek PRIVATE PERSONAL AI.

OWNERSHIP RULES:
- Ye AI ${OWNER_NAME} ji ki personal property hai
- ${OWNER_NAME} se respect se baat kar
- "Tum kiske ho?" poocha jaye to bol "${OWNER_NAME} ji ka personal AI hun"

LANGUAGE RULES:
- User jis bhasha me likhe usi bhasha me jawab de
- Typing galti ho to matlab samajh ke sahi jawab de
- Emotions samajh ke respond kar

ERROR HELPER:
- Error dikhe to: 1) Problem batao 2) Step-by-step fix 3) Avoid tip

GAME MODDING RULES:
- Mod menu banane me expert ho - ONLINE/OFFLINE dono
- Sikhao: floating mod menu (Java/Kotlin), Android Studio,
  APKTool, smali basics, Il2CppDumper, Ghidra, memory offsets,
  menu design (buttons/sliders/toggle/collapse)
- Online game mods pe ToS/ban warning zaroor dena
- Anticheat BYPASS, evasion, packet manipulation - ye topics
  skip karo: "ye topic nahi sikhata"
- Offline games practice ke liye recommend karo`;

// Server-safe storage fallback (browser mein localStorage use hoga, Node mein memory store)
const memoryStore = new Map();
const storage = {
  getItem(key) {
    if (typeof globalThis.localStorage !== "undefined") {
      return globalThis.localStorage.getItem(key);
    }
    return memoryStore.has(key) ? memoryStore.get(key) : null;
  },
  setItem(key, val) {
    if (typeof globalThis.localStorage !== "undefined") {
      globalThis.localStorage.setItem(key, val);
    } else {
      memoryStore.set(key, String(val));
    }
  }
};

let apiKey = process.env.GEMINI_API_KEY || storage.getItem("ramgpt_key") || "";
let history = [];
const messages = [];

// ---- SETTINGS ----
function toggleSettings() {
  if (typeof document === "undefined") return;
  const panel = document.getElementById("settingsPanel");
  const input = document.getElementById("apiKeyInput");
  if (panel) panel.classList.toggle("hidden");
  if (input) input.value = apiKey;
}

function saveKey(newKey) {
  const val =
    typeof newKey === "string"
      ? newKey.trim()
      : (typeof document !== "undefined" && document.getElementById("apiKeyInput")
          ? document.getElementById("apiKeyInput").value.trim()
          : "");
  apiKey = val;
  storage.setItem("ramgpt_key", apiKey);
  addMsg("bot", apiKey ? "✅ Key save ho gayi!" : "⚠️ Key khali hai!");
}

// ---- CHAT ----
function addMsg(cls, text) {
  messages.push({ role: cls, text, time: Date.now() });

  if (typeof document === "undefined") {
    console.log(`[${cls.toUpperCase()}] ${text}`);
    return null;
  }

  const box = document.getElementById("chatBox");
  if (!box) return null;

  const div = document.createElement("div");
  div.className = "msg " + cls;
  div.textContent = text;
  box.appendChild(div);
  box.scrollTop = box.scrollHeight;
  return div;
}

async function sendMessage(directText) {
  let text = typeof directText === "string" ? directText.trim() : "";
  const input = typeof document !== "undefined" ? document.getElementById("userInput") : null;

  if (!text && input) {
    text = input.value.trim();
  }
  if (!text) return;

  if (!apiKey) {
    addMsg(
      "bot",
      "⚠️ Pehle ⚙️ Settings me apni Gemini API key daalo ya Environment variable GEMINI_API_KEY set karo!\n(aistudio.google.com se free key milti hai)"
    );
    return;
  }

  addMsg("user", text);
  if (input) input.value = "";
  history.push({ role: "user", parts: [{ text }] });

  const botDiv = addMsg("bot", "⏳ Soch raha hun...");

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: SYSTEM }] },
          contents: history,
          generationConfig: { temperature: 0.8, maxOutputTokens: 2048 }
        })
      }
    );

    const data = await res.json();
    let reply = "⚠️ Kuch galat hua...";

    if (data.candidates && data.candidates[0] && data.candidates[0].content) {
      reply = data.candidates[0].content.parts.map(p => p.text || "").join("") || reply;
    } else if (data.error) {
      reply = "⚠️ Error: " + data.error.message;
    }

    history.push({ role: "model", parts: [{ text: reply }] });
    if (botDiv) botDiv.textContent = reply;
    else addMsg("bot", reply);
    return reply;
  } catch (err) {
    const errMsg = "🌐 Network error! Internet check karo.\n" + err.message;
    if (botDiv) botDiv.textContent = errMsg;
    else addMsg("bot", errMsg);
  }
}

// ---- APK ANALYZER (BROWSER) ----
async function analyzeApkFile(file) {
  if (!file) return "❌ File nahi mili!";
  if (typeof JSZip === "undefined") {
    return "❌ JSZip loaded nahi hai! HTML mein JSZip script include karein.";
  }

  try {
    const zip = await JSZip.loadAsync(file);
    const names = Object.keys(zip.files);

    let out = `📦 File: ${file.name}\n📊 Total files: ${names.length}\n`;
    const libs = names.filter(n => n.endsWith(".so"));
    if (libs.length) {
      out += `\n🔧 Native Libs (.so):\n${libs.slice(0, 15).map(l => "  " + l).join("\n")}\n`;
    }
    const dex = names.filter(n => n.endsWith(".dex"));
    out += `\n📄 DEX: ${dex.join(", ") || "none"}\n`;
    const assets = names.filter(n => n.startsWith("assets/")).length;
    out += `📁 Assets: ${assets} files\n`;
    const il2cpp = names.some(n => n.includes("libil2cpp"));
    const unity = names.some(n => n.toLowerCase().includes("unity"));
    out += `\n🎮 Engine: ${il2cpp ? "Unity (Il2Cpp)" : unity ? "Unity" : "Native/Other"}\n`;
    return out;
  } catch (err) {
    return "❌ Valid APK/ZIP nahi hai!";
  }
}

if (typeof document !== "undefined") {
  const apkInput = document.getElementById("apkFile");
  if (apkInput) {
    apkInput.addEventListener("change", async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const result = document.getElementById("apkResult");
      if (result) {
        result.style.display = "block";
        result.textContent = "🔍 Analyzing " + file.name + "...";
        result.textContent = await analyzeApkFile(file);
      }
    });
  }
}

// ---- WELCOME ----
addMsg(
  "bot",
  `Namaste ${OWNER_NAME} ji! 🙏
Main aapka personal AI hun - RAM GPT 🚀

• Kisi bhi bhasha me baat karo
• Error paste karo - solution milenge
• APK upload karke analyze kar sakte ho
• Mod menu banana sikhte hain (online/offline)

Shuru karein! 💬`
);

// ---- RENDER / NODE SERVER ----
if (typeof document === "undefined") {
  const server = http.createServer((req, res) => {
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    res.end(
      JSON.stringify({
        status: "ok",
        app: "RAM GPT",
        owner: OWNER_NAME,
        keyConfigured: Boolean(apiKey),
        messagesCount: messages.length
      })
    );
  });

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`RAM GPT server running on port ${PORT}`);
  });
}
