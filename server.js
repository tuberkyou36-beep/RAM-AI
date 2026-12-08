"use strict";

const express = require("express");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "";
const CLOUDFLARE_ACCOUNT_ID = process.env.CLOUDFLARE_ACCOUNT_ID || "";
const CLOUDFLARE_API_TOKEN = process.env.CLOUDFLARE_API_TOKEN || process.env.CF_API_TOKEN || "";
const CLOUDFLARE_IMAGE_MODEL = "@cf/black-forest-labs/flux-2-klein-9b";

app.use(express.json({ limit: "25mb" }));
app.use(express.urlencoded({ limit: "25mb", extended: true }));
app.use(express.static(path.join(__dirname, "public")));
app.use(express.static(__dirname));

function sanitizeContents(contents) {
  if (!Array.isArray(contents)) return [];
  return contents
    .filter((item) => item && Array.isArray(item.parts) && item.parts.length > 0)
    .map((item) => {
      const role = item.role === "model" ? "model" : "user";
      const cleanParts = [];
      for (const p of item.parts) {
        if (!p || typeof p !== "object") continue;
        if (p.inlineData && typeof p.inlineData.data === "string" && p.inlineData.data.trim()) {
          cleanParts.push({
            inlineData: {
              mimeType: p.inlineData.mimeType || "image/jpeg",
              data: p.inlineData.data.trim()
            }
          });
        } else if (typeof p.text === "string" && p.text.trim()) {
          cleanParts.push({ text: p.text });
        }
      }
      return cleanParts.length ? { role, parts: cleanParts } : null;
    })
    .filter(Boolean);
}

app.get("/health", (req, res) => {
  res.json({
    ok: true,
    hasGeminiKey: Boolean(GEMINI_API_KEY),
    hasCloudflareCredentials: Boolean(CLOUDFLARE_ACCOUNT_ID && CLOUDFLARE_API_TOKEN)
  });
});

// Generative image editing via Cloudflare Workers AI (FLUX.2 Klein 9B).
// Credentials remain server-side and are never sent to the browser.
app.post("/api/photo-edit", async (req, res) => {
  try {
    if (!CLOUDFLARE_ACCOUNT_ID || !CLOUDFLARE_API_TOKEN) {
      return res.status(503).json({
        error: "Cloudflare is not configured. Add CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN in Render Environment."
      });
    }

    const body = req.body || {};
    const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
    const image = body.image || {};
    const imageData = typeof image.data === "string" ? image.data.replace(/^data:[^,]+,/, "").trim() : "";
    const mimeType = typeof image.mimeType === "string" ? image.mimeType : "image/jpeg";

    if (!prompt) return res.status(400).json({ error: "Please describe how you want the photo edited." });
    if (prompt.length > 4000) return res.status(400).json({ error: "Editing instruction is too long (maximum 4000 characters)." });
    if (!imageData) return res.status(400).json({ error: "Photo data is missing. Please attach the photo again." });
    if (!/^image\/(jpeg|png|webp)$/.test(mimeType)) {
      return res.status(415).json({ error: "Please use a JPG, PNG, or WebP photo." });
    }

    const inputBuffer = Buffer.from(imageData, "base64");
    if (!inputBuffer.length || inputBuffer.length > 12 * 1024 * 1024) {
      return res.status(413).json({ error: "Photo is empty or too large. Please upload a smaller image (maximum 12 MB)." });
    }

    const width = Math.max(256, Math.min(1920, Number.parseInt(body.width, 10) || 1024));
    const height = Math.max(256, Math.min(1920, Number.parseInt(body.height, 10) || 768));
    const form = new FormData();
    form.append("prompt", prompt);
    form.append("input_image_0", new Blob([inputBuffer], { type: mimeType }), "ram-ai-input." + (mimeType === "image/png" ? "png" : mimeType === "image/webp" ? "webp" : "jpg"));
    form.append("width", String(width));
    form.append("height", String(height));

    const endpoint = "https://api.cloudflare.com/client/v4/accounts/" +
      encodeURIComponent(CLOUDFLARE_ACCOUNT_ID) + "/ai/run/" + CLOUDFLARE_IMAGE_MODEL;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 120000);
    let apiRes;
    try {
      apiRes = await fetch(endpoint, {
        method: "POST",
        headers: { Authorization: "Bearer " + CLOUDFLARE_API_TOKEN },
        body: form,
        signal: controller.signal
      });
    } finally {
      clearTimeout(timeout);
    }

    const rawText = await apiRes.text();
    let data = null;
    try { data = rawText ? JSON.parse(rawText) : null; } catch (_) {}
    if (!apiRes.ok || (data && data.success === false)) {
      const errors = data && Array.isArray(data.errors) ? data.errors.map(e => e.message).filter(Boolean).join("; ") : "";
      const detail = errors || (data && data.error && data.error.message) || rawText || ("Cloudflare HTTP " + apiRes.status);
      return res.status(apiRes.status || 502).json({ error: detail });
    }

    const result = data && data.result ? data.result : data;
    const imageBase64 = result && (result.image || result.output || result.data);
    if (typeof imageBase64 !== "string" || !imageBase64.trim()) {
      return res.status(502).json({ error: "Cloudflare returned no image. Please try a clearer instruction or a smaller photo." });
    }

    const cleanBase64 = imageBase64.replace(/^data:image\/[^;]+;base64,/, "");
    return res.json({
      ok: true,
      model: CLOUDFLARE_IMAGE_MODEL,
      mimeType: "image/png",
      imageBase64: cleanBase64,
      dataUrl: "data:image/png;base64," + cleanBase64
    });
  } catch (err) {
    const timedOut = err && err.name === "AbortError";
    return res.status(timedOut ? 504 : 500).json({
      error: timedOut ? "Photo editing timed out. Please try again with a smaller photo." : ((err && err.message) || "Cloudflare photo editing failed.")
    });
  }
});

app.post("/api/chat", async (req, res) => {
  try {
    if (!GEMINI_API_KEY) {
      return res.status(500).json({
        error: "GEMINI_API_KEY environment variable missing on Render"
      });
    }

    const body = req.body || {};
    const model = body.model || "gemini-2.5-flash";
    const cleanContents = sanitizeContents(body.contents);

    if (!cleanContents.length) {
      return res.status(400).json({ error: "Empty contents array" });
    }

    const sysText =
      body.systemPrompt ||
      (body.system_instruction &&
        body.system_instruction.parts &&
        body.system_instruction.parts[0] &&
        body.system_instruction.parts[0].text) ||
      "";

    const geminiBody = {
      contents: cleanContents,
      generationConfig: Object.assign(
        {
          temperature: 0.25,
          topP: 0.9,
          maxOutputTokens: 4096
        },
        body.generationConfig || {}
      )
    };

    if (sysText) {
      geminiBody.system_instruction = { parts: [{ text: sysText }] };
    }

    const url =
      "https://generativelanguage.googleapis.com/v1beta/models/" +
      encodeURIComponent(model) +
      ":generateContent?key=" +
      encodeURIComponent(GEMINI_API_KEY);

    const apiRes = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(geminiBody)
    });

    const rawText = await apiRes.text();
    let data = null;
    try {
      data = rawText ? JSON.parse(rawText) : null;
    } catch (e) {
      data = null;
    }

    if (!apiRes.ok) {
      const detail =
        (data && data.error && data.error.message) ||
        rawText ||
        "Gemini HTTP " + apiRes.status;
      return res.status(apiRes.status).json({ error: detail });
    }

    const replyText =
      (data &&
        data.candidates &&
        data.candidates[0] &&
        data.candidates[0].content &&
        Array.isArray(data.candidates[0].content.parts) &&
        data.candidates[0].content.parts.map((pt) => pt.text || "").join("\n").trim()) ||
      "";

    return res.json({
      reply: replyText,
      text: replyText,
      candidates: (data && data.candidates) || []
    });
  } catch (err) {
    return res.status(500).json({
      error: (err && err.message) || "Server error in /api/chat"
    });
  }
});

app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

app.listen(PORT, () => {
  console.log("RAM-AI server running on port " + PORT);
});
