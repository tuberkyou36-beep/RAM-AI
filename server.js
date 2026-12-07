// server.js - Express server (local run + Render deploy ke liye)
const path = require('path');

let express;
try {
  express = require('express');
} catch (e) {
  console.log('[INFO] Express missing. Run: npm install');
  process.exit(1);
}

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', app: 'RAM-AI', time: new Date().toISOString() });
});

function resolveModel(requestedModel) {
  const envModel = (process.env.GEMINI_MODEL || '').trim();
  let model = (requestedModel || envModel || 'gemini-3.8-flash').trim();

  // "models/" prefix ho to hata dein taaki URL clean rahe
  model = model.replace(/^models\//, '');

  // Purane unavailable model ko naye model par map karein
  if (model === 'gemini-2.0-flash' || model === 'gemini-2.0-flash-exp') {
    return envModel ? envModel.replace(/^models\//, '') : 'gemini-3.8-flash';
  }

  return model;
}

// Optional: server-side Gemini proxy (env me key rakho to ye use hoga)
app.post('/api/chat', async (req, res) => {
  try {
    const key = (process.env.GEMINI_API_KEY || '').trim();
    const body = req.body || {};

    if (!key) {
      return res.status(400).json({ error: 'Server key nahi hai. Browser me apni Google API key daalo.' });
    }
    if (!body.contents || !Array.isArray(body.contents)) {
      return res.status(400).json({ error: 'Invalid request' });
    }

    const model = resolveModel(body.model);
    const payload = { contents: body.contents };
    if (body.system_instruction) payload.system_instruction = body.system_instruction;
    if (body.generationConfig) payload.generationConfig = body.generationConfig;

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;

    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    const data = await r.json().catch(() => null);
    if (!r.ok || !data) {
      return res.status(r.status || 500).json({
        error: 'Gemini error',
        modelUsed: model,
        detail: data
      });
    }

    return res.json(data);
  } catch (err) {
    return res.status(500).json({
      error: 'Server fail',
      detail: err && err.message ? err.message : String(err)
    });
  }
});

app.listen(PORT, () => {
  console.log(`✅ RAM-AI live on http://localhost:${PORT}`);
});
