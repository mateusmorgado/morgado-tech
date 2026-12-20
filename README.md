# Mateus Morgado: Portfolio

Bilingual (DE/EN) portfolio at **[morgado.tech](https://morgado.tech)**, built without a framework or build step.

Public showcase copy of my portfolio. Private documents (certificates, transcripts, drafts) and all secrets stay out of this repo.

## What's on the site

- **Ask my AI**: a Gemini chat with structured UI answers (Google A2UI), optional replies in my cloned voice (ElevenLabs), and a live avatar.
- **Projects**: nextTram (tram departures with an Alexa skill), Kinderbuch-KI, ChecklistPro and a GIS thesis project, each with an infrastructure diagram.
- **Live cloud panel**: Cloud Run usage and health checks pulled from Google Cloud Monitoring.
- **GitHub contribution grid** and a hover preview for my GitHub profile.
- 3D hero intro, light/dark theme, DE/EN, no cookies.

## Stack

| Part | Technology |
| --- | --- |
| Frontend | Plain HTML (`index.html`), CSS in `css/`, JavaScript in `js/`, WebGL for the 3D scenes |
| API | Vercel serverless functions in `api/` (chat, voice, GitHub, cloud panel) |
| Live avatar | Node.js service on Google Cloud Run (`avatar-proxy/`), deployed with Cloud Build |
| AI | Gemini API, ElevenLabs, Google Text-to-Speech as fallback |
| Knowledge | Private Cloud Storage bucket, edited through a protected `/admin` area |
| Rate limits | Upstash Redis shared by the Vercel functions and Cloud Run (atomic Lua scripts, hashed IPs), memory fallback |
| Tests | Node's built-in test runner, run by GitHub Actions |

```mermaid
flowchart LR
  V([Visitor]) --> E[Vercel: static site]
  V -->|/api/chat| C[Gemini + A2UI]
  V -->|/api/tts| T[ElevenLabs]
  V -->|WebSocket| R[Cloud Run: avatar]
  C --> K[(Knowledge bucket)]
  C & T & R -.-> L[(Upstash Redis: rate limits)]
  R --> K
```

## Run it locally

```sh
pnpm add -g vercel
vercel dev                        # full site with the API
npx http-server@14.1.1 -p 3030    # page only, /api/* returns 404
node --test 'tests/*.test.js'     # tests, no install needed
```

The API needs environment variables (`GEMINI_API_KEY`, `ELEVENLABS_API_KEY`, and so on). The ones used are listed at the top of each file in `api/`. The avatar service is documented in `avatar-proxy/README.md`.

## Privacy

No cookies and no banner. Only language, theme and voice preferences are kept in `localStorage`. Fonts are self-hosted. Visitor data reaches Vercel (hosting, cookieless analytics) and, only when the chat, voice or avatar is used, Google and ElevenLabs.

## Contact

[mateus@morgado.tech](mailto:mateus@morgado.tech) · [GitHub](https://github.com/mateusmorgado)
