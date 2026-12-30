# CampusGenie — Smart Campus Assistant

CampusGenie is a full-stack, ChatGPT-style AI assistant built for college students. It combines open-ended conversational help powered by Gemini with verified, college-specific Retrieval-Augmented Generation (RAG), personalized weekly study planning, real campus event lookup via controlled function calling, multimodal Notice Image Scanning, multilingual responses (**English, Hindi, Kannada**), and optional browser voice input.

---

## 1. Problem Statement & Objectives

College students routinely juggle syllabus PDFs, circulars, exam rules, event announcements, and personal study schedules spread across disconnected portals and notice boards. Generic chatbots can answer conceptual questions well, but frequently guess or fabricate institution-specific rules, dates, and venues.

**Objectives:**
1. Answer general academic, programming, and learning questions naturally via server-side Gemini integration.
2. Answer college-specific questions strictly from approved, admin-uploaded documents with genuine source citations—and explicitly abstain when no supporting source exists.
3. Generate validated, non-overlapping weekly study schedules in strict JSON format.
4. Retrieve real, active, public campus events using controlled, allowlisted function calling (`getUpcomingEvents`) with UTC storage and `Asia/Kolkata` display.
5. Make notices and chat accessible through a multimodal Notice Image Scanner, English/Hindi/Kannada responses, and optional speech-to-text input.
6. Enforce strict server-side secret isolation, role-based admin authorization, session ownership checks, file validation, and privacy-first data handling.

---

## 2. Core Features

- **Student Chat & Conversation History (`/chat`)**: Streaming SSE responses, new chat, search history, rename, delete, copy, retry, and automatic routing across General AI, College Knowledge RAG, and Campus Events.
- **College Knowledge Hub & RAG (`/knowledge`)**: Admin-only upload of `.pdf`, `.txt`, and `.md` documents (5 MB max), text extraction, chunking, Gemini embeddings (`gemini-embedding-2`), vector retrieval (MongoDB Atlas `$vectorSearch` with cosine + keyword fallback), document activation/deactivation, retry, delete, and grounded citations showing title, page, section, upload date, and excerpt.
- **AI Study Planner & Weekly Timetable (`/planner`)**: Multi-subject form with priority, exam dates, available days/slots, session/break durations, timezone selection, server-side JSON validation & overlap checking, editable sessions, regenerate, save/load/delete, and mobile-friendly timetable view.
- **Campus Events & Function Calling (`/events`)**: Student directory with search, category filters (`Academic`, `Technical`, `Cultural`, `Sports`), timeline toggle (`Upcoming`, `Past`, `All Dates`), timezone switcher (default `Asia/Kolkata`), event details panel, and AI chat lookup restricted strictly to `getUpcomingEvents`.
- **Notice Image Scanner (`/scanner`)**: PNG/JPEG/WebP upload with drag-and-drop preview (5 MB max), ephemeral server-side Gemini Vision analysis (`store: false`), extraction of visible text, headline, summary, dates/deadlines, venues, organizers, required actions, and explicit `[unclear]` reporting for blurry or missing text.
- **Multilingual & Voice Accessibility**: Synchronized **English**, **Hindi (`हिन्दी`)**, and **Kannada (`ಕನ್ನಡ`)** language selectors preserving official names/dates/course codes, plus opt-in browser Web Speech API dictation (`en-IN`, `hi-IN`, `kn-IN`) that inserts editable text for review before sending.
- **Admin Dashboard (`/admin`)**: Protected by server-side administrator session auth (`ADMIN_PASSCODE` env secret or one-time first-run setup hashed via `scrypt`). Manage both **Knowledge Documents** and **Campus Events**.
- **Settings & System Health (`/settings`)**: Light/dark theme, language preference, live backend/database health view (`/api/health`), and privacy summary.

---

## 3. Technology Stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19, TypeScript, Vite 8, Tailwind CSS v4, React Router 7, Lucide Icons |
| Backend | Node.js 22+, Express 4, TypeScript (`tsx` in dev, `node server.ts` in production) |
| AI SDK & Models | `@google/genai` (Interactions API `ai.interactions.create`), `gemini-3.5-flash-lite` (chat, RAG, planner, events tool, notice vision), `gemini-embedding-2` (embeddings) |
| Database | MongoDB Atlas (`mongodb` driver v8) with server-memory fallback when `MONGODB_URI` is unconfigured |
| Document Parsing & Uploads | `unpdf` (PDF text extraction), `multer` (bounded in-memory uploads) |
| Accessibility | Browser Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`) with manual text fallback |

---

## 4. Architecture

```text
+-------------------------------------------------------------------+
|                     React SPA (Browser Client)                    |
|  Chat · Knowledge Hub · Study Planner · Events · Scanner · Admin  |
|        Web Speech API (opt-in) · Language Selector (en/hi/kn)     |
+------------------------------+------------------------------------+
                               | HTTPS + HttpOnly Cookies + CSRF Header
                               v
+-------------------------------------------------------------------+
|                  Express Backend (server.ts :3000)                |
|  Security Headers · Rate Limiter · Session Auth · Admin Auth      |
|  Validators (Chat, Docs, Planner, Events, Notice Images)          |
+-------+----------------+----------------+-----------------+-------+
        |                |                |                 |
        v                v                v                 v
+---------------+ +--------------+ +--------------+ +---------------+
|  Gemini API   | | RAG Pipeline | | Event Tools  | | Notice Vision |
| (@google/genai| | unpdf +      | | Allowlisted  | | Ephemeral     |
| Interactions) | | Embeddings   | | UTC -> IST   | | store: false  |
+-------+-------+ +------+-------+ +------+-------+ +---------------+
        |                |                |
        +----------------+----------------+
                         v
+-------------------------------------------------------------------+
|              MongoDB Atlas (or Server Memory Fallback)            |
|  conversations · messages · documents · documentChunks            |
|  studyPlans · events · adminConfig                                |
+-------------------------------------------------------------------+
```

**Production Serving:** In production (`NODE_ENV=production`), `server.ts` serves the compiled Vite SPA from `dist/` and mounts all API routes under `/api/*` on a single port (`PORT`, default `3000`). No separate reverse proxy is required for single-service deployments such as Google AI Studio / Cloud Run.

---

## 5. Folder Structure

```text
.
├── .env.example                 # Template for server-side environment variables
├── index.html                   # HTML entry point & fonts
├── metadata.json                # AI Studio applet metadata
├── package.json                 # Scripts (dev, build, start, lint, clean)
├── server.ts                    # Express entry point (Vite middleware in dev, dist/ in prod)
├── server/src/
│   ├── config/
│   │   ├── database.ts          # MongoDB Atlas connection & health check
│   │   └── env.ts               # Server-only environment configuration
│   ├── controllers/             # Route handlers (chat, knowledge, planner, events, scanner, admin, session, health)
│   ├── middleware/              # session, adminAuth, rateLimit, security headers, errorHandler
│   ├── models/types.ts          # Shared TypeScript interfaces & collection names
│   ├── routes/                  # Modular Express routers mounted at /api
│   ├── services/
│   │   ├── chat/                # Conversation & message persistence store
│   │   ├── events/              # UTC events store & Gemini function calling assistant
│   │   ├── gemini/              # Shared Gemini client & streaming chat service
│   │   ├── planner/             # Study plan generator & persistence store
│   │   ├── rag/                 # Private storage, extraction, chunking, embeddings, retrieval
│   │   ├── scanner/             # Ephemeral Gemini Vision notice scanner
│   │   └── healthService.ts     # Safe system health payload
│   └── validators/              # Strict server-side input & file validation
└── src/
    ├── App.tsx                  # Client routes
    ├── layouts/AppShell.tsx     # Responsive sidebar, mobile drawer, header & language selector
    ├── context/                 # Preferences, Session, Conversations providers
    ├── hooks/                   # useSpeechRecognition.ts
    ├── pages/                   # Chat, Knowledge, Planner, Events, Scanner, Admin, Settings, NotFound
    ├── components/              # BrandMark, ErrorBoundary, chat/*, planner/*, admin/*, ui/*
    ├── services/apiClient.ts    # Typed API client with credentials & CSRF header
    └── types/                   # Frontend TypeScript types
```

---

## 6. Database Design (MongoDB Atlas)

When `MONGODB_URI` is configured, CampusGenie persists data in the following collections inside `MONGODB_DB_NAME` (default `campusgenie`):

| Collection | Key Fields | Purpose |
| --- | --- | --- |
| `conversations` | `_id`, `userId`, `title`, `lastInteractionId`, `createdAt`, `updatedAt` | User-scoped chat threads |
| `messages` | `_id`, `conversationId`, `userId`, `role`, `content`, `answerMode`, `sources[]`, `createdAt` | Messages & verified citation snapshots |
| `documents` | `_id`, `title`, `category`, `accessScope` (`approved_campus` \| `admin_only`), `isActive`, `status`, `storageKey`, `version`, `createdAt` | Managed college document metadata |
| `documentChunks` | `_id`, `documentId`, `chunkText`, `embedding[]`, `embeddingModel`, `pageNumber`, `sectionTitle`, `chunkIndex` | Chunked text & vectors for RAG |
| `studyPlans` | `_id`, `userId`, `inputs`, `schedule`, `createdAt`, `updatedAt` | Saved personal weekly timetables |
| `events` | `_id`, `title`, `description`, `category`, `startAt` (UTC `Date`), `endAt`, `venue`, `status`, `isPublic`, `createdBy` | Official campus events |
| `adminConfig` | `_id`, `salt`, `hash`, `createdAt` | One-time `scrypt`-hashed admin credential if `ADMIN_PASSCODE` env is unset |

### Optional Atlas Vector Search Index
Create a Vector Search index named **`document_chunks_vector_index`** on the `documentChunks` collection:

```json
{
  "fields": [
    {
      "type": "vector",
      "path": "embedding",
      "numDimensions": 768,
      "similarity": "cosine"
    },
    {
      "type": "filter",
      "path": "documentId"
    }
  ]
}
```
If this index is not yet created, CampusGenie automatically falls back to exact cosine similarity plus keyword overlap over authorized documents.

---

## 7. RAG Workflow

1. **Upload & Validation (Admin only)**: Verifies `requireAdminSession`, 5 MB limit, extension/MIME allowlist (`.pdf`, `.txt`, `.md`), and magic-byte header (`%PDF-` for PDFs).
2. **Private Storage**: Raw files are written to `private_uploads/` using UUID storage keys with path-traversal confinement—never exposed over public static routes.
3. **Extraction & Chunking**: Extracts text (preserving page numbers and section headings where available) and splits into meaningful chunks.
4. **Embedding & Storage**: Computes vector embeddings using `gemini-embedding-2` and stores chunks in `documentChunks`.
5. **Pre-Retrieval Access Control**: Filters strictly to `isActive: true`, `status: 'indexed'`, and `accessScope: 'approved_campus'` *before* vector search so `admin_only` or deactivated documents can never leak into answers.
6. **Grounded Generation & Abstention**: Wraps excerpts in `<untrusted_document_excerpt>` tags, instructs Gemini to ignore embedded prompt injections, surfaces conflicting document versions/dates, validates returned `usedRefs` indices strictly, and abstains (`"I could not verify this from the college documents currently available."`) when evidence is missing or invalid.

---

## 8. API Summary

| Method & Endpoint | Auth | Rate Limit | Description |
| --- | --- | --- | --- |
| `GET /api/health` | Public | — | Safe service, AI key presence, and DB health status |
| `GET /api/session` | Public | — | Initializes or returns signed student session |
| `POST /api/session/switch` | CSRF | 30/min | Switches between synthetic demo student accounts |
| `POST /api/session/clear` | CSRF | 30/min | Clears student session cookie |
| `POST /api/chat` | Session | 15/min | General AI, College RAG, or Campus Events chat (SSE or JSON) |
| `GET /api/conversations` | Session | — | Lists & searches caller's conversations |
| `GET/PATCH/DELETE /api/conversations/:id` | Session (Owner) | — | Reads, renames, or deletes caller's conversation & messages |
| `GET /api/knowledge/documents` | Session | — | Lists active, approved campus documents |
| `POST /api/planner/generate` | Session | 15/min | Generates & validates strict JSON weekly study plan |
| `GET/POST /api/planner/plans` | Session | — | Lists or saves user's study plans |
| `GET/PUT/DELETE /api/planner/plans/:id` | Session (Owner) | — | Reads, updates, or deletes user's study plan |
| `GET /api/events` & `/api/events/:id` | Session | — | Lists/searches active public events (UTC stored, IST/TZ formatted) |
| `POST /api/scanner/analyze` | Session | 15/min | Ephemeral multimodal notice image scan (`multipart/form-data`) |
| `GET /api/admin/auth/status` | Public | — | Reports admin auth state & whether first-run setup is needed |
| `POST /api/admin/auth/setup` \| `login` | CSRF | 15/min | One-time `scrypt` setup or passcode login |
| `POST /api/admin/auth/logout` | CSRF | — | Clears admin session cookie |
| `GET/POST/PATCH/DELETE /api/admin/documents*` | Admin | 20/min (upload/retry) | Manages uploaded Knowledge Hub documents |
| `GET/POST/PATCH/DELETE /api/admin/events*` | Admin | 30/min (mutations) | Creates, edits, archives, or deletes campus events |

---

## 9. Environment Variables

Configure these strictly in **server-side secrets** (never prefix secrets with `VITE_`). See `.env.example`:

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `GEMINI_API_KEY` | Yes (for AI) | — | Server-side Gemini API key |
| `MONGODB_URI` | Recommended | — | MongoDB Atlas connection string (`mongodb+srv://...`). Unset uses ephemeral server-memory storage. |
| `MONGODB_DB_NAME` | No | `campusgenie` | Target MongoDB database name |
| `ADMIN_PASSCODE` | Recommended | — | Server-side admin password (overrides any first-run claimed hash) |
| `APP_URL` | Platform | — | Deployed application origin URL |
| `PORT` | No | `3000` | HTTP server port |
| `SESSION_SECRET` | Optional (Prod) | Random per boot | HMAC-SHA256 cookie signing secret (set in production to keep sessions valid across restarts) |

---

## 10. Local Setup

```bash
# 1. Install dependencies
npm install

# 2. Create local env file from template (do NOT commit .env)
cp .env.example .env
# Edit .env to set GEMINI_API_KEY, and optionally MONGODB_URI and ADMIN_PASSCODE

# 3. Start development server (Express + Vite middleware on http://localhost:3000)
npm run dev

# 4. Typecheck & build for production
npm run lint
npm run build

# 5. Run production server
NODE_ENV=production npm start
```

---

## 11. Deployment Guide

### Option A: Google AI Studio Publish (Recommended)
1. Open **Settings > Secrets** in Google AI Studio and set:
   - `GEMINI_API_KEY` (already managed by AI Studio if configured)
   - `MONGODB_URI` and `MONGODB_DB_NAME` (from MongoDB Atlas)
   - `ADMIN_PASSCODE` (strong password for Admin Dashboard)
2. In **MongoDB Atlas > Network Access**, restrict access to the cloud hosting egress IPs (or use an authenticated least-privilege database user with `readWrite` on `campusgenie` only).
3. Click **Publish** in Google AI Studio to deploy the full-stack app (`npm run build` + `node server.ts` on port `3000`).
4. Verify `GET <deployed-url>/api/health` returns `status: "ok"`, `aiConfigured: true`, and `database.status: "connected"`.

### Option B: Google Cloud Run / Render
1. Ensure Node.js `>= 22.14` runtime.
2. **Build Command:** `npm ci && npm run build` (or `bun install --frozen-lockfile && bun run build`).
3. **Start Command:** `node server.ts` with `NODE_ENV=production` and `PORT` injected by the host.
4. Set `GEMINI_API_KEY`, `MONGODB_URI`, `MONGODB_DB_NAME`, `ADMIN_PASSCODE`, `SESSION_SECRET`, and `APP_URL` in the host's encrypted Secrets/Environment panel.
5. Configure the platform **Health Check Path** to `/api/health`.
6. Note: On ephemeral container filesystems (Cloud Run / Render free tier), uploaded original files stored in `private_uploads/` do not survive container restarts; indexed chunks and embeddings stored in MongoDB Atlas remain intact.

---

## 12. 3–5 Minute Final Demo Script

1. **General AI Chat (0:30)**: On `/chat`, ask *"Explain B-Tree indexing in databases with a short example."* Point out the streaming response and `General AI` label.
2. **College-Specific Question with Citations (0:45)**: Ensure an approved syllabus/handbook (e.g., `CS301` attendance rules) is uploaded under `/admin`. Ask *"What is the minimum attendance requirement for CS301?"* Show the `College-Verified` label and expand the citation card showing document title, page/section, upload date, and excerpt.
3. **Unsupported College Question (0:30)**: Ask *"What is the fee for a campus drone parking permit?"* Show that CampusGenie honestly abstains (`"I could not verify this from the college documents currently available."`) with zero fabricated citations.
4. **AI Study Planner (0:45)**: Open `/planner`, enter 2 subjects with priority and evening availability, click **Generate Study Plan**, show the structured non-overlapping timetable, edit a session, and save it.
5. **Campus Events & Function Calling (0:45)**: Open `/admin` → **Campus Events** to publish a real upcoming event (IST input stored in UTC). Switch to `/events` to show search/category filters and timezone conversion, then ask in `/chat`: *"What upcoming campus events are scheduled?"*
6. **Notice Image Scanner & Languages (0:45)**: Open `/scanner`, upload a photo of a campus notice, switch output language to Hindi (`हिन्दी`) or Kannada (`ಕನ್ನಡ`), click **Analyze Notice**, and show structured dates, venues, required actions, and preserved course codes.
7. **Privacy & Security Summary (0:30)**: Switch to **Demo Student B** in the sidebar to demonstrate isolated chat history/study plans, show `/settings` health status without exposing secrets, and note that notice images are never saved to disk.

---

## 13. Security, Privacy & Data Handling

- **No Client Secrets**: `GEMINI_API_KEY` and `MONGODB_URI` stay strictly server-side; production bundle checked clean.
- **Role-Based Admin Access**: Admin endpoints enforce `HttpOnly`, HMAC-signed `cg_admin_session` cookies and `scrypt` passcode verification.
- **CSRF & Header Protection**: State-changing cookie routes verify `Origin`/`Host` or `X-Requested-With: CampusGenie`; responses include `X-Content-Type-Options: nosniff`, `Referrer-Policy`, tightened `Permissions-Policy`, and sanitized `X-Request-Id`.
- **Upload & Image Safety**: Strict 5 MB caps, extension/MIME checks, and magic-byte header validation. Notice Scanner images are processed ephemerally in RAM with `store: false`.
- **Data Stored**: Only minimal synthetic session identifiers, user conversations, saved personal study plans, admin-uploaded knowledge documents, and public/managed campus events. No student phone numbers, personal emails, or real academic transcripts are collected.
- **AI Safety**: Document excerpts and notice images are treated strictly as untrusted data; tool calls are restricted to the allowlisted `getUpcomingEvents` handler with validated plain-text inputs.

---

## 14. Testing Summary

| Check | Status | Notes |
| --- | --- | --- |
| Clean Production Build (`npm run build`) | **PASS** | Verified with Vite production build |
| TypeScript Check (`npm run lint` / `tsc --noEmit`) | **PASS** | Zero errors |
| Production Server Startup (`NODE_ENV=production node server.ts`) | **PASS** | Tested startup, SPA serving, and `/api/health` on isolated port |
| Dependency Audit (`bun audit`) | **PASS** | 279 packages checked, 0 vulnerabilities |
| General Chat, RAG, Citations & Abstention | **PASS** | Verified live against running API |
| Study Planner JSON Validation & Events Tool Calling | **PASS** | Verified strict validation, IST/UTC conversion, and `getUpcomingEvents` |
| Notice Scanner (`en`, `hi`, `kn`) & Upload Signatures | **PASS** | Clear, blurry, missing-field, spoofed, oversized, and injection images verified |
| Auth, Session Isolation, Admin Protection & Rate Limiting | **PASS** | `401` student-to-admin blocks, `403` cross-user isolation & CSRF, `429` throttling |
| Secret Exposure Scan (`src/`, `server/src/`, `dist/`) | **PASS** | Zero API keys or DB URIs in client code or bundles |
| Configured DB Outage Fail-Closed (`503`) | **PASS** | All 4 stores throw `503 DATABASE_UNAVAILABLE` on unreachable `MONGODB_URI` |
| Live MongoDB Atlas Persistence & Vector Search | **NOT RUN** | `MONGODB_URI` intentionally unconfigured until final connection |
| Interactive Desktop/Mobile Browser & Hardware Mic | **NOT RUN** | Requires interactive browser session with viewport/Web Speech API |
| Published External Live URL | **NOT RUN** | Deployment must be triggered via the AI Studio **Publish** panel |

---

## 15. Known Limitations & Future Scope

- **Known Limitations**:
  - Data uses in-memory server storage until `MONGODB_URI` is configured in Secrets; restart resets in-memory data.
  - Student accounts use a synthetic demo switcher (`Demo Student A` / `Demo Student B`) rather than institutional SSO.
  - Original document binaries saved to `private_uploads/` are local to the container filesystem; indexed text/vectors live in MongoDB Atlas.
  - Browser voice input relies on Web Speech API support (Chromium-based browsers work best) and degrades gracefully to manual typing elsewhere.
  - Screenshots are not bundled automatically in this repo and should be captured from the deployed preview with synthetic demo data before final submission.
- **Future Scope**:
  - Full campus SSO / OAuth student authentication (with email domain verification).
  - Persistent cloud object storage (e.g., GCS/S3) for original PDF files across scaled container instances.
  - Multi-language UI label translation alongside translated AI responses.
  - Push/calendar reminders for upcoming campus events and study planner sessions.
  - Automated Playwright visual regression tests for desktop and mobile viewports.
