# Vajra AI

Vajra AI uses Groq for Chat, Google Gemini for Live Voice, and the existing Cloudflare Worker for Image Studio. Firebase Authentication is used for Google sign-in and email/password accounts.

## Local setup

1. Install Node.js 20 or newer.
2. Open `.env` and add your own Groq and Google AI Studio keys. `.env.example` is a template.
3. Run:

```bash
npm install
npm run dev
```

Open the local URL printed by the command (normally http://localhost:5173). The local server runs Vite and both API routes together; you do not need to sign in to Vercel.

## Chat models and web grounding

- Normal Chat uses `GROQ_CHAT_MODEL` (default: `qwen/qwen3.8-27b`).
- Current/time-sensitive factual questions can use Groq's built-in browser search.
- Browser search uses `GROQ_SEARCH_MODEL` (default: `openai/gpt-oss-120b`), which Groq currently documents as supporting its `browser_search` built-in tool.
- When search is used, the assistant is instructed to ground current claims in retrieved pages and show source links/citation markers where available.
- Creative writing, translation, coding and ordinary evergreen explanations normally skip web search.
- Image/text attachments use the normal chat route and do not trigger browser search.

Groq's built-in browser search is provider-side and requires no separate search API key. Availability, model access and usage are subject to the Groq account's model permissions and limits.

## Vercel deployment

Import this project into Vercel and add these server-side environment variables in Project Settings → Environment Variables:

- `GROQ_API_KEY` (required for Chat)
- `GROQ_CHAT_MODEL` = `qwen/qwen3.8-27b` (optional)
- `GROQ_SEARCH_MODEL` = `openai/gpt-oss-120b` (optional; required for built-in web search)
- `GEMINI_API_KEY` (required for Live Voice)
- `GEMINI_LIVE_MODEL` = `gemini-3.1-flash-live-preview` (optional)
- `VITE_IMAGE_WORKER_URL` (optional; defaults to the existing image worker URL)

Redeploy after setting environment variables. Vercel deploys `api/chat.ts`, `api/live-token.ts`, and `api/health.ts` as serverless functions. The project intentionally has no catch-all `vercel.json` rewrite: Vercel must be allowed to resolve `/api/*` to serverless functions instead of rewriting API requests to the SPA `index.html`. After deployment, open `https://YOUR-DOMAIN/api/health`; it should return JSON with `"ok": true`.

## Separation of AI systems

- Chat: Groq (`api/_lib/groq.ts`, `api/chat.ts`, `src/lib/chat.ts`).
- Live Voice: Gemini. The Live Voice token route and voice client are unchanged in this grounding update.
- Image Studio: existing Cloudflare Worker integration is unchanged.

## Image Studio

The original Cloudflare Workers AI image worker is kept under `vedant-image-worker/`. It uses the existing deployed worker URL by default. If that worker is no longer deployed, deploy it from its folder and update `VITE_IMAGE_WORKER_URL` to the new `/generate-image` URL.

## Firebase Authentication

The app uses Firebase Authentication for Google sign-in and email/password accounts. Set the following Vite environment variables in your local `.env` file and in Vercel Project Settings → Environment Variables:

- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`

In Firebase Console → Authentication → Sign-in method, enable **Google** and **Email/Password**. In Authentication → Settings → Authorized domains, add `localhost` for local development and your exact deployed Vercel domain for production. After changing Vercel environment variables, redeploy the app.

Chat history is kept separately in the current browser for each signed-in Firebase user. It is not cloud-synced between devices yet. The configured owner email `shivac917067@gmail.com` is marked with an Admin badge in the interface. The app currently has no project-editing or user-facing source-code controls; do not treat a client-side email check as server-side authorization for future privileged operations. Any future admin-only server actions must be protected with Firebase Admin SDK verified ID tokens and server-issued custom claims.

## Responsive layout

The app automatically adapts to phone, tablet, and desktop/laptop widths. On larger screens the chat-history sidebar stays visible beside the workspace; on tablet and phone it becomes a slide-out menu. Chat, Live Voice, Image Studio, login, and account controls use responsive sizing and safe-area spacing. No separate mobile/desktop build or manual display setting is required.

## Chat attachments and Send button

The chat composer enables the Send arrow when either a text prompt or a supported attachment is present. Selecting an image or supported text/code file enables the white Send arrow; clicking it submits the attachment to `/api/chat` together with the prompt. An image-only message automatically asks Vajra AI to analyze the image. Supported attachments are images and text-based files (TXT, MD, CSV, JSON, XML, JS, TS/TSX, JSX, HTML, and CSS), up to 3 MB. PDF and other binary document formats are not currently parsed by the chat endpoint.
