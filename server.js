'use strict';

// RAM-AI Express server — local development + Render deployment
// Requires Node.js 18+ and: npm install express

const path = require('path');
const fs = require('fs');
const express = require('express');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const PUBLIC_DIR = path.join(__dirname, 'public');
// Support both layouts: files inside /public OR directly beside server.js.
const STATIC_DIR = fs.existsSync(PUBLIC_DIR) ? PUBLIC_DIR : __dirname;
const DEFAULT_MODEL = (process.env.GEMINI_MODEL || 'gemini-3.8-flash').trim();
const REQUEST_TIMEOUT_MS = 90_000;

// The current RAM-AI frontend can attach files as base64, so allow a little
// headroom above the 5 MB attachment limit. Do not increase this without need.
app.use(express.json({ limit: '12mb' }));
app.use(express.static(STATIC_DIR, { extensions: ['html'] }));

function cleanModel(value) {
  const candidate = String(value || DEFAULT_MODEL).trim().replace(/^models\//, '');
  // Prevent URL/path injection and reject malformed model identifiers.
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,99}$/.test(candidate)) {
    return null;
  }

  // Gemini 2.0 models have been retired; route old project settings to the
  // configured current model rather than sending a known-dead model ID.
  if (candidate === 'gemini-2.0-flash' || candidate === 'gemini-2.0-flash-exp') {
    return DEFAULT_MODEL.replace(/^models\//, '');
  }
  return candidate;
}

function isValidContents(contents) {
  if (!Array.isArray(contents) || contents.length === 0) return false;
  return contents.every((item) => {
    if (!item || !['user', 'model'].includes(item.role)) return false;
    if (!Array.isArray(item.parts) || item.parts.length === 0) return false;
    return item.parts.every((part) => {
      if (!part || typeof part !== 'object') return false;
      if (typeof part.text === 'string') return true;
      const inline = part.inlineData || part.inline_data;
      return !!(
        inline &&
        typeof inline.data === 'string' &&
        typeof (inline.mimeType || inline.mime_type) === 'string'
      );
    });
  });
}

// Health check — useful for Render's service diagnostics.
app.get('/api/health', (_req, res) => {
  res.status(200).json({
    status: 'ok',
    app: 'RAM-AI',
    model: DEFAULT_MODEL.replace(/^models\//, ''),
    time: new Date().toISOString()
  });
});

// Server-side Gemini proxy. Keep GEMINI_API_KEY in Render Environment,
// never in frontend JavaScript or in a public repository.
app.post('/api/chat', async (req, res) => {
  const key = String(process.env.GEMINI_API_KEY || '').trim();
  if (!key) {
    return res.status(503).json({
      error: 'Server par GEMINI_API_KEY set nahi hai. Render > Environment mein key add karo.'
    });
  }

  const body = req.body && typeof req.body === 'object' ? req.body : {};
  if (!isValidContents(body.contents)) {
    return res.status(400).json({
      error: 'Invalid request: contents mein user/model role aur parts array zaroori hai.'
    });
  }

  const model = cleanModel(body.model);
  if (!model) {
    return res.status(400).json({ error: 'Invalid Gemini model name.' });
  }

  const payload = { contents: body.contents };
  const systemInstruction = body.system_instruction || body.systemInstruction;
  if (systemInstruction) payload.system_instruction = systemInstruction;
  if (body.generationConfig || body.generation_config) {
    payload.generationConfig = body.generationConfig || body.generation_config;
  }
  if (body.safetySettings || body.safety_settings) {
    payload.safetySettings = body.safetySettings || body.safety_settings;
  }

  const endpoint = new URL(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`
  );
  endpoint.searchParams.set('key', key);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const upstream = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal
    });

    const raw = await upstream.text();
    let data;
    try {
      data = raw ? JSON.parse(raw) : {};
    } catch (_parseError) {
      data = { error: { message: 'Gemini ne invalid JSON response diya.' } };
    }

    if (!upstream.ok) {
      return res.status(upstream.status).json({
        error: 'Gemini API request fail hua.',
        modelUsed: model,
        detail: data.error || data
      });
    }

    return res.status(200).json(data);
  } catch (err) {
    const timedOut = err && err.name === 'AbortError';
    return res.status(timedOut ? 504 : 502).json({
      error: timedOut ? 'Gemini request timeout ho gaya.' : 'Gemini server se connection nahi ho paya.',
      detail: err && err.message ? err.message : String(err)
    });
  } finally {
    clearTimeout(timeout);
  }
});

// Friendly JSON error for malformed JSON bodies.
app.use((err, _req, res, next) => {
  if (res.headersSent) return next(err);
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({ error: 'Request body valid JSON nahi hai.' });
  }
  if (err && err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request bahut badi hai. Attachment size kam karo.' });
  }
  return res.status(500).json({ error: 'Internal server error.' });
});

app.listen(PORT, HOST, () => {
  console.log(`RAM-AI server listening on ${HOST}:${PORT}`);
});
