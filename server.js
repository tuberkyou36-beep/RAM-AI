// ==================================================
//   RAM GPT - WEB APP LOGIC (NODE + EXPRESS SERVER)
//   Owner: RAM | Phulpur | Google Gemini API
// ==================================================

const express = require("express");
const path = require("path");

const app = express();
app.use(express.json({ limit: "10mb" }));
app.use(express.static(path.join(__dirname, "public")));

const OWNER_NAME = "RAM";
const OWNER_CITY = "Phulpur";
const MODEL = "gemini-2.0-flash";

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

let serverApiKey = process.env.GEMINI_API_KEY || "";
const sessions = new Map();

function getSessionHistory(sessionId = "default") {
  if (!sessions.has(sessionId)) {
    sessions.set(sessionId, []);
  }
  return sessions.get(sessionId);
}

// Backend Chat API endpoint (keeps GEMINI_API_KEY safe on server or accepts session key)
app.post("/api/chat", async (req, res) => {
  try {
    const { message, sessionId = "default", apiKey: clientKey } = req.body || {};
    const text = typeof message === "string" ? message.trim() : "";
    if (!text) {
      return res.status(400).json({ error: "Message khali nahi hona chahiye." });
    }

    const activeKey = (typeof clientKey === "string" && clientKey.trim()) || serverApiKey;
    if (!activeKey) {
      return res.status(400).json({
        error: "GEMINI_API_KEY set nahi hai. Render Environment mein GEMINI_API_KEY daalein ya Settings mein key set karein."
      });
    }

    const history = getSessionHistory(sessionId);
    history.push({ role: "user", parts: [{ text }] });

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${encodeURIComponent(activeKey)}`,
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

    const data = await response.json();
    if (!response.ok || data.error) {
      history.pop();
      return res.status(response.status || 500).json({
        error: (data.error && data.error.message) || "Gemini API request fail ho gayi."
      });
    }

    const reply =
      (data.candidates &&
        data.candidates[0] &&
        data.candidates[0].content &&
        data.candidates[0].content.parts &&
        data.candidates[0].content.parts[0] &&
        data.candidates[0].content.parts[0].text) ||
      "⚠️ Kuch galat hua...";

    history.push({ role: "model", parts: [{ text: reply }] });
    return res.json({ reply, owner: OWNER_NAME, city: OWNER_CITY });
  } catch (err) {
    return res.status(500).json({ error: "Network/Server error: " + err.message });
  }
});

// Fallback UI page if public/index.html is not present
app.get("/", (req, res) => {
  const publicIndex = path.join(__dirname, "public", "index.html");
  res.sendFile(publicIndex, (err) => {
    if (!err) return;
    res.type("html").send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>RAM GPT</title>
  <script src="https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js"></script>
  <style>
    body { font-family: sans-serif; background: #111; color: #eee; margin: 0; padding: 16px; }
    #chatBox { max-height: 55vh; overflow-y: auto; border: 1px solid #333; padding: 12px; margin-bottom: 12px; }
    .msg { margin: 8px 0; padding: 8px 12px; border-radius: 8px; white-space: pre-wrap; }
    .user { background: #2563eb; color: #fff; }
    .bot { background: #222; color: #f3f4f6; }
    .hidden { display: none; }
    #apkResult { display: none; white-space: pre-wrap; background: #1a1a1a; padding: 10px; margin-top: 10px; border: 1px solid #333; }
  </style>
</head>
<body>
  <h2>RAM GPT 🚀</h2>
  <button onclick="toggleSettings()">⚙️ Settings</button>
  <div id="settingsPanel" class="hidden">
    <input id="apiKeyInput" type="password" placeholder="Optional override Gemini API Key" />
    <button onclick="saveKey()">Save Key</button>
  </div>
  <div id="chatBox"></div>
  <input id="userInput" type="text" placeholder="Kuch bhi pucho..." />
  <button onclick="sendMessage()">Send</button>
  <div style="margin-top: 12px;">
    <label>APK Analyzer: <input id="apkFile" type="file" accept=".apk,.zip" /></label>
    <div id="apkResult"></div>
  </div>
  <script>
    const OWNER_NAME = ${JSON.stringify(OWNER_NAME)};
    let apiKey = "";
    const sessionId = "web_" + Math.random().toString(36).slice(2, 10);

    function toggleSettings() {
      document.getElementById("settingsPanel").classList.toggle("hidden");
      document.getElementById("apiKeyInput").value = apiKey;
    }

    function saveKey() {
      apiKey = document.getElementById("apiKeyInput").value.trim();
      addMsg("bot", apiKey ? "✅ Key save ho gayi!" : "⚠️ Key khali hai!");
    }

    function addMsg(cls, text) {
      const box = document.getElementById("chatBox");
      const div = document.createElement("div");
      div.className = "msg " + cls;
      div.textContent = text;
      box.appendChild(div);
      box.scrollTop = box.scrollHeight;
      return div;
    }

    async function sendMessage() {
      const input = document.getElementById("userInput");
      const text = input.value.trim();
      if (!text) return;

      addMsg("user", text);
      input.value = "";
      const botDiv = addMsg("bot", "⏳ Soch raha hun...");

      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: text, sessionId, apiKey })
        });
        const data = await res.json();
        if (!res.ok || data.error) {
          botDiv.textContent = "⚠️ Error: " + (data.error || "Kuch galat hua...");
          return;
        }
        botDiv.textContent = data.reply || "⚠️ Kuch galat hua...";
      } catch (err) {
        botDiv.textContent = "🌐 Network error! Internet check karo.\\n" + err.message;
      }
    }

    document.getElementById("apkFile").addEventListener("change", async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const result = document.getElementById("apkResult");
      result.style.display = "block";
      result.textContent = "🔍 Analyzing " + file.name + "...";

      try {
        const zip = await JSZip.loadAsync(file);
        const names = Object.keys(zip.files);

        let out = \`📦 File: \${file.name}\\n📊 Total files: \${names.length}\\n\`;
        const libs = names.filter(n => n.endsWith(".so"));
        if (libs.length) out += \`\\n🔧 Native Libs (.so):\\n\${libs.slice(0,15).map(l=>"  "+l).join("\\n")}\\n\`;
        const dex = names.filter(n => n.endsWith(".dex"));
        out += \`\\n📄 DEX: \${dex.join(", ") || "none"}\\n\`;
        const assets = names.filter(n => n.startsWith("assets/")).length;
        out += \`📁 Assets: \${assets} files\\n\`;
        const il2cpp = names.some(n => n.includes("libil2cpp"));
        const unity = names.some(n => n.toLowerCase().includes("unity"));
        out += \`\\n🎮 Engine: \${il2cpp ? "Unity (Il2Cpp)" : unity ? "Unity" : "Native/Other"}\\n\`;
        result.textContent = out;
      } catch (err) {
        result.textContent = "❌ Valid APK/ZIP nahi hai!";
      }
    });

    addMsg("bot",
\`Namaste \${OWNER_NAME} ji! 🙏
Main aapka personal AI hun - RAM GPT 🚀

• Kisi bhi bhasha me baat karo
• Error paste karo - solution milenge
• APK upload karke analyze kar sakte ho
• Mod menu banana sikhte hain (online/offline)

Shuru karein! 💬\`);
  </script>
</body>
</html>`);
  });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`RAM GPT server running on port ${PORT}`);
});
