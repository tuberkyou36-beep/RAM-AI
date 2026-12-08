"use strict";

const express = require("express");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "";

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
  res.json({ ok: true, hasKey: Boolean(GEMINI_API_KEY) });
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
