# RAM GPT — Personal AI

## Run locally

1. Install Node.js 18 or newer.
2. Extract the ZIP archive.
3. Open a terminal in the `RAM-GPT` folder.
4. Run `npm start`.
5. Open `http://localhost:3000` in your browser.
6. On first launch, create the local owner-lock password.
7. Open Settings, enter your Gemini API key, and save it.

No npm packages are required by the local static server. The APK/ZIP analyzer loads JSZip from its CDN, so an internet connection is needed for that feature. Gemini chat also requires internet access and a valid API key.

## Included tools

- AI chat, local chat history, voice input
- HTML/JavaScript code runner
- Photo filters and image download
- Audio/video playback, speed and volume controls, video snapshots, microphone recording
- APK/ZIP structure overview
- Local owner-lock screen

## Important notes

- The owner lock is a browser-side convenience gate, not production-grade authentication. Do not expose sensitive data using this static app on a public network.
- The Gemini API key is stored in the browser's local storage. Use a private device and do not share the browser profile.
- The APK analyzer reports archive structure; it is not a full decompiler or a tool to bypass protections.
- The original `server.js` file is retained. `npm start` uses `start.js` to serve the web application because the original `server.js` contains browser-side application logic rather than a Node HTTP server.
