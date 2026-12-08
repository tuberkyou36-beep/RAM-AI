# RAM-AI — Render deployment notes

## Included integration
- Existing Gemini chat endpoint remains at `/api/chat`.
- Generative photo editing is routed through `/api/photo-edit` to Cloudflare Workers AI `@cf/black-forest-labs/flux-2-klein-9b`.
- Cloudflare credentials are read only by `server.js`; they are never placed in browser JavaScript.
- `start.js` is retained as a compatibility entry point and loads the same `server.js` implementation.

## Render settings
- Runtime: Node
- Build command: `npm install`
- Start command: `npm start` (equivalent to `node server.js`)

## Render Environment Variables
Add these under the Render service's Environment settings:

| Key | Value |
|---|---|
| `GEMINI_API_KEY` | Existing Gemini API key used by RAM-AI chat |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare Account ID |
| `CLOUDFLARE_API_TOKEN` | Cloudflare Workers AI API token |

The Cloudflare token must have Workers AI permissions for the account (Cloudflare's REST API setup currently specifies Workers AI - Read and Workers AI - Edit for a custom token). Do not put either Cloudflare value in `app.js`, `index.html`, or any public file.

## Health check
After deployment, open `/health`. It should return `ok: true`, plus booleans indicating whether Gemini and Cloudflare credentials are present. It does not expose the secret values and does not prove that the remote model call succeeded.

## Photo edit test
1. Open the deployed RAM-AI site.
2. Attach a JPG, PNG, or WebP photo.
3. Type a clear instruction, for example: `Change the background to a professional studio portrait, keep the person's face and identity consistent, natural lighting.`
4. Send it and wait for the generated image card.

The FLUX.2 Klein input image is resized in the browser to a maximum 512-pixel side before upload. Output is requested up to 1024 pixels on the longest side. Model usage may incur Cloudflare Workers AI charges. The live model call must be tested after adding valid credentials in Render.
