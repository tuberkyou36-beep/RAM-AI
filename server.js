// ==================================================
//   RAM GPT - NODE SERVER & STATIC FILE SERVING
//   Owner: RAM | Phulpur | Google Gemini API
// ==================================================

const http = require("http");
const fs = require("fs");
const path = require("path");

const OWNER_NAME = "RAM";
const OWNER_CITY = "Phulpur";
const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, "public");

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

const hasKey = Boolean(process.env.GEMINI_API_KEY);

function serveFile(res, filePath) {
  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("File not found");
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || "application/octet-stream";
    res.writeHead(200, { "Content-Type": contentType });
    res.end(content);
  });
}

const server = http.createServer((req, res) => {
  const cleanUrl = (req.url || "/").split("?")[0];

  if (cleanUrl === "/health") {
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    res.end(
      JSON.stringify({
        status: "ok",
        app: "RAM GPT",
        owner: OWNER_NAME,
        city: OWNER_CITY,
        keyConfigured: hasKey
      })
    );
    return;
  }

  const targetRel = cleanUrl === "/" ? "index.html" : cleanUrl.replace(/^\/+/, "");
  const resolvedPath = path.resolve(PUBLIC_DIR, targetRel);

  // Prevent path traversal outside public/
  if (!resolvedPath.startsWith(path.resolve(PUBLIC_DIR))) {
    res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Forbidden");
    return;
  }

  fs.stat(resolvedPath, (err, stats) => {
    if (!err && stats.isFile()) {
      serveFile(res, resolvedPath);
    } else {
      // Fallback to public/index.html for SPA/root routes
      serveFile(res, path.join(PUBLIC_DIR, "index.html"));
    }
  });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`RAM GPT server running on port ${PORT}`);
});
