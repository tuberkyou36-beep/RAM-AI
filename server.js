const http = require("http");
const fs = require("fs");
const path = require("path");

const OWNER_NAME = "RAM";
const OWNER_CITY = "Phulpur";
const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, "public");
const GEMINI_API_KEY = (process.env.GEMINI_API_KEY || "").trim();
const MODELS = ["gemini-2.5-flash", "gemini-3.8-flash"];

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

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon"
};

function serveFile(res, filePath) {
  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("File not found");
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { "Content-Type": MIME_TYPES[ext] || "application/octet-stream" });
    res.end(content);
  });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function callGeminiWithRetry(history) {
  if (!GEMINI_API_KEY) {
    throw new Error("Server par GEMINI_API_KEY set nahi hai.");
  }

  let lastError = "Model temporarily busy";

  for (const model of MODELS) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`;
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: SYSTEM }] },
          contents: history,
          generationConfig: { temperature: 0.8, maxOutputTokens: 2048 }
        })
      });

      const data = await response.json();

      if (response.ok && data.candidates && data.candidates[0] && data.candidates[0].content) {
        const text = (data.candidates[0].content.parts || [])
          .map((p) => p.text || "")
          .join("")
          .trim();
        if (text) return text;
      }

      const errMsg = (data.error && data.error.message) || `HTTP ${response.status}`;
      lastError = errMsg;

      const isHighDemand =
        response.status === 429 ||
        response.status === 503 ||
        /high demand|overloaded|try again/i.test(errMsg);

      if (isHighDemand && attempt === 0) {
        await sleep(1200);
        continue;
      }
      break;
    }
  }

  throw new Error(lastError);
}

const server = http.createServer(async (req, res) => {
  const cleanUrl = (req.url || "/").split("?")[0];

  if (cleanUrl === "/api/chat" && req.method === "POST") {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk.toString("utf8");
      if (body.length > 2 * 1024 * 1024) req.destroy();
    });

    req.on("end", async () => {
      try {
        const parsed = JSON.parse(body || "{}");
        const history = Array.isArray(parsed.history) ? parsed.history.slice(-20) : [];
        if (!history.length) {
          res.writeHead(400, { "Content-Type": "application/json; charset=utf-8" });
          res.end(JSON.stringify({ error: "Message khali hai." }));
          return;
        }

        const reply = await callGeminiWithRetry(history);
        res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
        res.end(JSON.stringify({ reply }));
      } catch (err) {
        res.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
        res.end(JSON.stringify({ error: err.message || "Server error" }));
      }
    });
    return;
  }

  if (cleanUrl === "/health") {
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    res.end(
      JSON.stringify({
        status: "ok",
        app: "RAM GPT",
        owner: OWNER_NAME,
        city: OWNER_CITY,
        keyConfigured: Boolean(GEMINI_API_KEY)
      })
    );
    return;
  }

  const targetRel = cleanUrl === "/" ? "index.html" : cleanUrl.replace(/^\/+/, "");
  const resolvedPath = path.resolve(PUBLIC_DIR, targetRel);

  if (!resolvedPath.startsWith(path.resolve(PUBLIC_DIR))) {
    res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Forbidden");
    return;
  }

  fs.stat(resolvedPath, (err, stats) => {
    if (!err && stats.isFile()) {
      serveFile(res, resolvedPath);
    } else {
      serveFile(res, path.join(PUBLIC_DIR, "index.html"));
    }
  });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`RAM GPT server running on port ${PORT}`);
});
