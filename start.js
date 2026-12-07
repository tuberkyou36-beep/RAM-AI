// server.js - Express server (local + Render/deploy ke liye)
const path = require('path');

let express;
try { express = require('express'); }
catch (e) {
  console.log('[INFO] Express missing. Terminal me chalao: npm install');
  process.exit(1);
}

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// Health check
app.get('/api/health', function(req, res) {
  res.json({ status: 'ok', app: 'RAM-AI', time: new Date().toISOString() });
});

function pickModel(reqModel) {
  const m = String(reqModel || process.env.GEMINI_MODEL || 'gemini-3.8-flash')
    .replace(/^models\//, '')
    .trim();
  if (!m || m === 'gemini-2.0-flash' || m === 'gemini-2.0-flash-exp') {
    return 'gemini-3.8-flash';
  }
  return m;
}

// Optional server-side Gemini proxy (env me GEMINI_API_KEY ho to chalega)
app.post('/api/chat', async function(req, res) {
  try {
    const key = process.env.GEMINI_API_KEY || '';
    const body = req.body || {};
    if (!key) return res.status(400).json({ error: 'Server key nahi hai. Browser me apni key daalo.' });
    if (!body.contents || !Array.isArray(body.contents)) return res.status(400).json({ error: 'Invalid request' });

    const model = pickModel(body.model);
    const payload = { contents: body.contents };
    if (body.system_instruction) payload.system_instruction = body.system_instruction;

    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent?key=' + key, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await r.json().catch(function() { return null; });
    if (!r.ok || !data) return res.status(r.status || 500).json({ error: 'Gemini error', detail: data });
    return res.json(data);
  } catch (err) {
    return res.status(500).json({ error: 'Server fail', detail: err && err.message ? err.message : String(err) });
  }
});

app.listen(PORT, function() {
  console.log('RAM-AI live on http://localhost:' + PORT);
});
