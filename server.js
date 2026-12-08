"use strict";

const express = require("express");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: "25mb" }));
app.use(express.static(path.join(__dirname, "public")));
app.use(express.static(__dirname));

const FALLBACK_MODELS = [
  "gemini-2.5-flash",
  "gemini-2.5-flash-lite",
  "gemini-2.0-flash"
];

function getServerApiKey() {
  const key =
    process.env.GEMINI_API_KEY ||
    process.env.GOOGLE_API_KEY ||
    process.env.API_KEY ||
    "";
  return String(key).trim();
}

async function callGeminiUpstream(modelName, endpointSuffix, apiKey, payload) {
  const url =
    "https://generativelanguage.googleapis.com/v1beta/models/" +
    encodeURIComponent(modelName) +
    ":" +
    endpointSuffix +
    "&key=" +
    encodeURIComponent(apiKey);

  return fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
}

app.post("/api/chat", async (req, res) => {
  const apiKey = getServerApiKey();
  if (!apiKey) {
    return res.status(500).json({
      error: {
        message: "Server Environment Variables mein API key set nahi hai."
      }
    });
  }

  const body = req.body || {};
  const wantStream = Boolean(body.stream || req.query.stream === "1");
  const endpointSuffix = wantStream
    ? "streamGenerateContent?alt=sse"
    : "generateContent";

  const candidateModels = [];
  if (body.model && typeof body.model === "string") {
    candidateModels.push(body.model.trim());
  }
  for (const m of FALLBACK_MODELS) {
    if (!candidateModels.includes(m)) candidateModels.push(m);
  }

  const upstreamPayload = {
    contents: Array.isArray(body.contents) ? body.contents : [],
    generationConfig: body.generationConfig || {
      temperature: 0.15,
      topP: 0.9,
      maxOutputTokens: 8192
    }
  };
  if (body.system_instruction) {
    upstreamPayload.system_instruction = body.system_instruction;
  }

  let lastStatus = 500;
  let lastErrorText = JSON.stringify({
    error: { message: "Upstream request fail ho gayi." }
  });

  for (const modelName of candidateModels) {
    try {
      const upstream = await callGeminiUpstream(
        modelName,
        endpointSuffix,
        apiKey,
        upstreamPayload
      );

      if (!upstream.ok) {
        lastStatus = upstream.status;
        lastErrorText = await upstream.text();
        if (upstream.status === 404 || upstream.status === 503 || upstream.status === 429) {
          continue;
        }
        return res
          .status(upstream.status)
          .type("application/json")
          .send(lastErrorText);
      }

      if (wantStream && upstream.body) {
        res.status(200);
        res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
        res.setHeader("Cache-Control", "no-cache, no-transform");
        res.setHeader("Connection", "keep-alive");

        const reader = upstream.body.getReader();
        const decoder = new TextDecoder("utf-8");
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          res.write(decoder.decode(value, { stream: true }));
        }
        return res.end();
      }

      const dataText = await upstream.text();
      return res.status(200).type("application/json").send(dataText);
    } catch (err) {
      lastStatus = 502;
      lastErrorText = JSON.stringify({
        error: { message: err && err.message ? err.message : "Network error" }
      });
    }
  }

  return res.status(lastStatus).type("application/json").send(lastErrorText);
});

app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

app.listen(PORT, () => {
  console.log("[RAM-AI Server] Running on port " + PORT);
});
