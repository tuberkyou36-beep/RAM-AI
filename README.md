RAM-AI UPDATED PROJECT

Files included:
- index.html
- styles.css
- app.js

Deployment:
Upload all three files into the same project/root folder on your static hosting provider. Keep the filenames unchanged. The existing Gemini API key setup remains in Settings.

Added:
- Header settings button and language/voice preferences
- AI reply language selection, including a custom language name
- Speech language selection and browser-provided voice list with male/female preference filtering
- Cloud-inspired animated live voice orb
- Photo/video attachment support in Live Chat (up to 5 MB per file in this implementation)

Compatibility notes:
- AI text language is controlled by the selected language and Gemini model capability.
- Speech voices and gender labels depend on the voices installed/provided by the user's browser/device. Some browsers do not expose reliable voice gender metadata, so Male/Female filtering is best-effort.
- Speech recognition availability and supported languages depend on browser/device permissions and installed services.
- Live photo/video is sent as inline media to Gemini; model/API MIME support and size limits still apply.
- The settings language changes AI response language; it does not translate every static button/label in the app UI.
