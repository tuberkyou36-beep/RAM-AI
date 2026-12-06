// ==================================================
//   RAM GPT - WEB APP LOGIC
//   Owner: RAM | Phulpur | Google Gemini API
// ==================================================

const OWNER_NAME = "RAM";
const OWNER_CITY = "Phulpur";
const MODEL = "gemini-3.5-flash";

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

let apiKey = localStorage.getItem("ramgpt_key") || "";
let history = [];

// ---- SETTINGS ----
function toggleSettings() {
  document.getElementById("settingsPanel").classList.toggle("hidden");
  document.getElementById("apiKeyInput").value = apiKey;
}
function saveKey() {
  apiKey = document.getElementById("apiKeyInput").value.trim();
  localStorage.setItem("ramgpt_key", apiKey);
  addMsg("bot", apiKey ? "✅ Key save ho gayi!" : "⚠️ Key khali hai!");
}

// ---- CHAT ----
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

  if (!apiKey) {
    addMsg("bot", "⚠️ Pehle ⚙️ Settings me apni Gemini API key daalo!\n(aistudio.google.com se free key milti hai)");
    return;
  }

  addMsg("user", text);
  input.value = "";
  history.push({ role: "user", parts: [{ text }] });

  const loading = addMsg("bot", "⏳ Soch raha hun...");
  const botDiv = loading;

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: SYSTEM }] },
          contents: history,
          generationConfig: { temperature: 0.8, maxOutputTokens: 2048 }
        })
      });
    const data = await res.json();

    let reply = "⚠️ Kuch galat hua...";
    if (data.candidates && data.candidates[0]) {
      reply = data.candidates[0].content.parts[0].text;
    } else if (data.error) {
      reply = "⚠️ Error: " + data.error.message;
    }
    history.push({ role: "model", parts: [{ text: reply }] });
    botDiv.textContent = reply;
  } catch (err) {
    botDiv.textContent = "🌐 Network error! Internet check karo.\n" + err.message;
  }
}

// ---- APK ANALYZER ----
document.getElementById("apkFile").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const result = document.getElementById("apkResult");
  result.style.display = "block";
  result.textContent = "🔍 Analyzing " + file.name + "...";

  try {
    const zip = await JSZip.loadAsync(file);
    const names = Object.keys(zip.files);

    let out = `📦 File: ${file.name}\n📊 Total files: ${names.length}\n`;
    const libs = names.filter(n => n.endsWith(".so"));
    if (libs.length) out += `\n🔧 Native Libs (.so):\n${libs.slice(0,15).map(l=>"  "+l).join("\n")}\n`;
    const dex = names.filter(n => n.endsWith(".dex"));
    out += `\n📄 DEX: ${dex.join(", ") || "none"}\n`;
    const assets = names.filter(n => n.startsWith("assets/")).length;
    out += `📁 Assets: ${assets} files\n`;
    const il2cpp = names.some(n => n.includes("libil2cpp"));
    const unity = names.some(n => n.toLowerCase().includes("unity"));
    out += `\n🎮 Engine: ${il2cpp ? "Unity (Il2Cpp)" : unity ? "Unity" : "Native/Other"}\n`;
    result.textContent = out;
  } catch (err) {
    result.textContent = "❌ Valid APK/ZIP nahi hai!";
  }
});

// ---- WELCOME ----
addMsg("bot",
`Namaste ${OWNER_NAME} ji! 🙏
Main aapka personal AI hun - RAM GPT 🚀

• Kisi bhi bhasha me baat karo
• Error paste karo - solution milenge
• APK upload karke analyze kar sakte ho
• Mod menu banana sikhte hain (online/offline)

Shuru karein! 💬`);
