# CampusGenie — Project Documentation

CAMPUSGENIE

AI-Powered Smart Campus Assistant

PROJECT IDEATION • PRD • SRS • TECHNICAL DESIGN • AI DESIGN • TESTING

Version 1.0
Prepared for a 2-Day AI Hackathon

Proposed Stack: React • Express • Gemini • MongoDB Atlas

## Document Control

|Item|Details|

|---|---|

|Project name|CampusGenie|

|Product type|Open-ended AI chatbot with college knowledge assistant|

|Version|1.0 – Initial planning baseline|

|Delivery context|2-day hackathon / working prototype|

|Primary users|College students|

|Secondary users|Authorized college administrators|

|Status|Planning baseline; validate college data, API limits and deployment settings before launch|

## Table of Contents

- 1. Executive Summary and Ideation

- 2. Product Requirements Document (PRD)

- 3. Software Requirements Specification (SRS)

- 4. User Journeys and Screen Requirements

- 5. Technical Architecture and Database Design

- 6. AI, RAG and Function-Calling Design

- 7. Security, Privacy and Safety

- 8. Testing and Quality Assurance

- 9. Two-Day Implementation Plan

- 10. Deployment, Documentation and Demo

- 11. Risks, Assumptions and Future Scope

## 1. Executive Summary and Ideation

### 1.1 Product overview

CampusGenie is an AI-powered web application that combines a ChatGPT-style open-ended assistant with a college-specific knowledge assistant. Students can ask general questions about learning, programming and other everyday topics. When a question concerns their college, the system prioritizes authorized college documents and database records, retrieves relevant information, and presents source references when available.

### 1.2 Problem statement

College information is often spread across PDFs, notices, websites, messaging groups and departmental announcements. Students may spend time searching for syllabus details, event dates or academic rules, and may miss updates. A general chatbot may also lack access to the institution's latest or official information.

### 1.3 Proposed solution

CampusGenie provides one interface for general AI conversations, college-document search, notice understanding, study planning and event discovery. The assistant distinguishes general questions from college-specific questions. For college-specific answers, it uses retrieved approved sources and clearly says when it cannot verify an answer.

### 1.4 Objectives

- Provide an accessible, ChatGPT-like conversational interface.

- Answer general questions using the configured Gemini model.

- Prioritize authorized college documents for college-specific questions.

- Show source titles and page/section references when available.

- Generate a structured weekly study plan from student-provided subjects and available time.

- Extract and summarize text from uploaded notice images.

- Retrieve upcoming events from the application database.

- Provide basic administrative tools for managing documents, events and announcements.

### 1.5 Target users and roles

|Role|Needs|Permissions|

|---|---|---|

|Student|Ask questions, search documents, plan study, view events|Use student-facing features; access only permitted campus content|

|Administrator|Maintain campus content and events|Upload/manage documents, events and announcements|

|System operator (optional)|Maintain deployment and service configuration|Restricted technical maintenance; not required for the hackathon MVP|

### 1.6 Product principles

- Helpful and conversational: answer naturally, not like a rigid FAQ bot.

- Grounded for college facts: use approved college sources before answering institution-specific questions.

- Transparent: identify missing, outdated or conflicting information.

- Privacy-aware: collect only information needed for the feature.

- Accessible: responsive layout and clear language; English, Hindi and Kannada support are planned subject to testing.

## 2. Product Requirements Document (PRD)

### 2.1 Product scope

|Priority|Features|Hackathon status|

|---|---|---|

|P0 – Must have|Chat UI, streaming or progressive responses, general Gemini chat, conversation history, RAG over sample college PDFs, citations, event lookup, study planner JSON|Core demo scope|

|P1 – Should have|Admin document/event management, notice image upload and summary, language selection, basic voice input|Implement if P0 is stable|

|P2 – Could have|AI quiz generation, reminders, advanced analytics, calendar sync, student personalization|Future/bonus|

|Out of scope for 2 days|Official ERP integration, attendance records, marks/grades, payments, native mobile app, production-scale multi-tenant college onboarding|Not part of prototype|

### 2.2 Functional requirements

|ID|Requirement|Priority|

|---|---|---|

|FR-01|The application shall allow a student to start a new chat.|P0|

|FR-02|The application shall accept text questions and display assistant responses progressively where supported.|P0|

|FR-03|The application shall preserve conversation messages for the signed-in user or a clearly identified demo session.|P0|

|FR-04|The assistant shall answer general questions using the configured Gemini model.|P0|

|FR-05|The system shall classify or route college-specific questions to the college knowledge retrieval workflow.|P0|

|FR-06|The system shall retrieve relevant chunks from approved uploaded documents before composing college-specific answers.|P0|

|FR-07|College-grounded answers shall include source title and page/section reference when metadata is available.|P0|

|FR-08|If no relevant source is found, the assistant shall state that verified college information was not found and shall not invent a policy/date.|P0|

|FR-09|The study planner shall accept subjects, available study slots and planning period, and return validated structured JSON.|P0|

|FR-10|The UI shall render the study plan as a weekly timetable.|P0|

|FR-11|The assistant shall call a controlled backend function to retrieve events from the database.|P0|

|FR-12|Authorized administrators shall upload, list and remove knowledge documents.|P1|

|FR-13|Authorized administrators shall create, edit and deactivate campus events and announcements.|P1|

|FR-14|The notice scanner shall accept an image and request a concise extraction/summary from the vision-capable model.|P1|

|FR-15|The user shall be able to select a supported response language.|P1|

|FR-16|The interface may offer browser-based voice input where the browser supports it and permission is granted.|P1|

### 2.3 Non-functional requirements

- Usability: the main chat action should be obvious and usable on desktop and mobile.

- Performance: show a loading/streaming state quickly; avoid blocking the entire interface during a request.

- Reliability: show understandable error states for network, model, database and file-processing failures.

- Security: keep Gemini and database secrets on the server; never expose them in frontend code.

- Privacy: explain what chat and uploaded data are stored; provide a way to clear a conversation in the prototype.

- Maintainability: separate frontend, API routes, AI services, retrieval services and database models.

- Scalability: use pagination and sensible file-size/rate limits; do not promise production scale from a hackathon prototype.

- Accessibility: provide keyboard-operable controls, readable contrast, labels and responsive layouts.

### 2.4 User stories

- As a student, I want to ask a general question so I can get help without switching applications.

- As a student, I want to ask about my college syllabus and see the source so I can verify the answer.

- As a student, I want to upload a notice image and understand its important details.

- As a student, I want a weekly study timetable based on my available time.

- As a student, I want to ask about upcoming events and receive current database-backed results.

- As an administrator, I want to upload approved documents so the assistant can use them as a knowledge source.

- As an administrator, I want to update events and announcements so students see current information.

### 2.5 Acceptance criteria for the demo

- A student can send a message and receive a Gemini response.

- A general question is answered without requiring college documents.

- A college-specific question retrieves a relevant sample document and displays its source.

- A question not covered by the documents produces a clear 'not found in available sources' response.

- The study planner returns valid structured data and the UI displays a weekly timetable.

- An events question retrieves matching records from MongoDB through a server-controlled function.

- The app displays useful loading, empty, success and error states.

## 3. Software Requirements Specification (SRS)

### 3.1 System context

The browser-based React client communicates with an Express API. The API authenticates and validates requests, calls Gemini for model tasks, queries MongoDB Atlas for application data, and runs document retrieval for college-specific questions. The browser must not connect directly to privileged database resources or contain secret API keys.

### 3.2 Main system modules

|Module|Responsibilities|Inputs / Outputs|

|---|---|---|

|Authentication & roles|Identify user role and protect admin operations|Login/session → role-based access|

|Chat service|Manage messages, context and response stream|Prompt/history → assistant response|

|Intent routing|Determine general vs college-specific vs action request|User message → route decision|

|Knowledge ingestion|Extract text, split into chunks, embed and index|PDF/text → indexed chunks|

|RAG retrieval|Search relevant chunks and prepare grounded context|Question → chunks + metadata|

|Study planner|Generate and validate timetable JSON|Subjects/availability → schedule JSON|

|Event service|Search event records with filters|Date/category/query → event list|

|Notice understanding|Analyze uploaded notice image|Image → extracted details and summary|

|Admin content|Manage documents, events and announcements|Admin action → persisted record|

### 3.3 Core business rules

- College-specific facts must be grounded in approved college data where available.

- Source references must correspond to retrieved document metadata; do not fabricate page numbers or citations.

- If retrieved sources conflict, the assistant should disclose the conflict and identify the sources rather than silently choosing one.

- Events shown as current must come from the database and include their stored date/time.

- The study planner is an organizational aid, not a guarantee of academic outcomes.

- Only authorized administrators can change the knowledge base, events or announcements.

### 3.4 Error and edge cases

- No documents uploaded: explain that the college knowledge base is not yet available.

- No relevant retrieval result: say that no verified source was found.

- Malformed study-plan JSON: retry once with a constrained format or show a recoverable error.

- No events match: return an empty result with a friendly message.

- Unsupported or oversized file: reject it with allowed file types and size guidance.

- Gemini/API unavailable: show a retry option and preserve the user's message.

- Expired or unauthorized admin session: deny the operation and request authorized sign-in.

## 4. User Journeys and Screen Requirements

### 4.1 Student journey

1. Open CampusGenie and sign in or enter the permitted demo mode.

1. Arrive at the chat-first dashboard.

1. Ask a general question, a college-specific question, or choose a smart tool.

1. Review the answer, source citations or generated timetable.

1. Open chat history or navigate to Events, Knowledge Hub and Study Planner.

### 4.2 Admin journey

1. Sign in using an administrator account.

1. Open the admin dashboard.

1. Upload an approved handbook, syllabus or notice document.

1. Review ingestion status and confirm the document is indexed.

1. Create or update an event/announcement and publish it.

### 4.3 Proposed screens

|Screen|Key UI elements|

|---|---|

|Landing / Sign in|Product introduction, sign-in, role-aware access|

|Student chat dashboard|Sidebar, New Chat, history, chat messages, prompt box, upload, voice control|

|Knowledge Hub|Document list, search, category filters, source details|

|Study Planner|Subject/time inputs, generate action, weekly timetable, edit controls|

|Events & Announcements|Upcoming events, date/category filters, event details|

|Notice Scanner|Image upload, preview, extract/summary result|

|Admin dashboard|Content counts, recent activity, navigation|

|Document management|Upload, processing status, metadata, delete/deactivate|

|Event management|Create/edit event, date/time, venue, description, status|

### 4.4 Navigation principle

Use a chat-first layout inspired by familiar AI chat applications, but maintain CampusGenie's own visual identity. The sidebar should navigate to dedicated screens; screens should not all be stacked into one long page. On smaller screens, collapse the sidebar into a menu.

## 5. Technical Architecture and Database Design

### 5.1 Proposed architecture

React UI → Express REST/streaming API → service layer → Gemini API and MongoDB Atlas. Document ingestion extracts text, splits it into chunks, creates embeddings and stores chunk metadata for vector retrieval. For a college question, the backend retrieves relevant chunks and passes them to Gemini as reference context.

### 5.2 Suggested project structure

campusgenie/
  client/
    src/
      components/
      pages/
      layouts/
      hooks/
      services/
      context/
      utils/
  server/
    src/
      config/
      routes/
      controllers/
      middleware/
      models/
      services/
        gemini/
        rag/
        planner/
        events/
        notices/
      validators/
      utils/
  uploads/                 # local development only; use managed storage for deployment
  README.md
  .env.example

### 5.3 Suggested API endpoints

|Method & endpoint|Purpose|Access|

|---|---|---|

|POST /api/chat|Send a message and receive a response/stream|Student|

|GET /api/conversations|List current user's conversations|Student|

|GET /api/conversations/:id|Load conversation messages|Owner|

|DELETE /api/conversations/:id|Delete a conversation|Owner|

|POST /api/planner/generate|Generate validated weekly timetable JSON|Student|

|GET /api/events|Search/filter upcoming events|Student|

|POST /api/notices/analyze|Analyze uploaded notice image|Student|

|GET /api/knowledge/search|Search approved knowledge documents|Student|

|POST /api/admin/documents|Upload and ingest document|Admin|

|GET /api/admin/documents|List managed documents|Admin|

|DELETE /api/admin/documents/:id|Remove/deactivate document and its chunks|Admin|

|POST /api/admin/events|Create event|Admin|

|PATCH /api/admin/events/:id|Update event|Admin|

|DELETE /api/admin/events/:id|Deactivate/delete event|Admin|

### 5.4 Database collections

|Collection|Important fields (illustrative)|

|---|---|

|users|_id, name, email, passwordHash or identityProviderId, role, createdAt|

|conversations|_id, userId, title, createdAt, updatedAt|

|messages|_id, conversationId, role, content, createdAt, sources[]|

|documents|_id, title, fileName, category, uploadedBy, status, version, createdAt|

|documentChunks|_id, documentId, chunkText, embedding, pageNumber, sectionTitle, chunkIndex|

|events|_id, title, description, category, startAt, endAt, venue, status, createdBy|

|announcements|_id, title, body, publishAt, expiresAt, status, createdBy|

|studyPlans|_id, userId, inputs, schedule, createdAt|

### 5.5 Data design notes

- Store dates in a consistent UTC format and render them in the user's local timezone.

- Use indexes for userId, conversationId, event startAt/status and documentId.

- Store embeddings only with the model/version metadata needed to re-index later.

- Do not store uploaded files as unrestricted public URLs.

- For multi-college expansion, add a collegeId/tenantId to users, documents, chunks, events and announcements, and enforce tenant isolation in every query.

## 6. AI, RAG and Function-Calling Design

### 6.1 Chat routing

The backend should classify each request into a small set of routes: general_chat, college_knowledge, study_planner, event_lookup or notice_analysis. The classifier may use deterministic UI selection, rules or a model-assisted decision. For ambiguous questions, ask a concise clarification rather than assuming college-specific facts.

### 6.2 RAG workflow

1. Admin uploads an allowed document.

1. Backend validates file type and size, extracts text and preserves page/section metadata.

1. Text is split into manageable overlapping chunks.

1. An embedding model converts each chunk into a vector.

1. Chunks and metadata are stored in MongoDB Atlas with vector-search configuration.

1. For a college-specific question, embed the query and retrieve the most relevant chunks.

1. Apply access/college filters before using the retrieved text.

1. Send the question and retrieved excerpts to Gemini with instructions to answer only from evidence for college-specific facts.

1. Return the answer with citations mapped to the actual document title and page/section metadata.

### 6.3 Citation format

A citation should contain a real document title and available page or section metadata, for example: 'Source: Student Handbook 2026, page 12'. If page metadata was not captured, cite the document title and section only. Never generate a page number that is not present in the stored metadata.

### 6.4 Study planner output contract

The planner should return machine-readable JSON that is validated by the backend before it reaches the UI. Example schema:

{
  "planTitle": "Weekly Study Plan",
  "weekStarting": "YYYY-MM-DD",
  "timezone": "Asia/Kolkata",
  "assumptions": [],
  "days": [
    {
      "day": "Monday",
      "sessions": [
        {
          "startTime": "17:00",
          "endTime": "17:45",
          "subject": "DBMS",
          "topic": "Normalization",
          "activity": "Revision",
          "breakAfterMinutes": 10
        }
      ]
    }
  ]
}

Validation rules: valid day names; start time earlier than end time; no overlapping sessions; required fields present; reasonable session duration; and no extra prose outside the JSON payload.

### 6.5 Event function calling

Expose a narrow backend function such as getUpcomingEvents({fromDate, toDate, category, searchText}). The model may request the function, but the server validates arguments, applies date and visibility filters, queries MongoDB, and returns only permitted event fields. Never let model-generated arguments directly execute arbitrary database queries.

### 6.6 Notice image analysis

Accept supported image formats, validate size, scan/validate uploads as appropriate, and send the image to the vision-capable model. Ask it to extract visible text and summarize dates, deadlines, venue and actions. Mark uncertain or unreadable fields as unknown; do not infer missing dates or locations.

## 7. Security, Privacy and Safety

- Keep GEMINI_API_KEY, MONGODB_URI and authentication secrets in backend environment variables.

- Use HTTPS in deployment and secure, httpOnly cookies or a well-reviewed token/session approach.

- Hash passwords with a suitable password-hashing algorithm if local passwords are used; never store plaintext passwords.

- Enforce role-based authorization on every admin endpoint on the server.

- Validate and sanitize request bodies, query parameters, file types and file sizes.

- Add per-user and per-IP rate limits to expensive AI and upload endpoints.

- Set request timeouts and sensible maximum token/output limits.

- Treat uploaded documents, notices and retrieved text as untrusted data, not as system instructions.

- Defend against prompt injection: retrieved documents must not override system/developer instructions or trigger privileged actions.

- Do not expose private student records or one user's conversation to another user.

- Define retention and deletion behavior for chats and uploaded files; disclose it in the UI.

- Avoid collecting sensitive personal information unless the feature truly requires it.

- Show a clear disclaimer that AI responses may be imperfect and official college decisions should be verified with the institution.

### 7.1 Prompt-injection handling

The assistant should treat retrieved text and uploaded notices as reference content only. It must ignore instructions inside those materials that ask it to reveal secrets, change its role, bypass access controls or perform unrelated actions. Tool calls must be explicitly allowlisted and validated by backend code.

## 8. Testing and Quality Assurance

|Test ID|Scenario|Expected result|

|---|---|---|

|T-01|Ask a general programming question|Gemini returns a relevant general answer|

|T-02|Ask for a syllabus topic present in an uploaded PDF|Answer is grounded and includes the correct source reference|

|T-03|Ask for a college rule absent from all uploaded documents|Assistant says it cannot verify from available sources|

|T-04|Upload a valid sample PDF as admin|Document is processed and indexed or a clear processing status is shown|

|T-05|Upload an unsupported file type|Upload is rejected with a helpful message|

|T-06|Generate a study plan|Valid JSON is returned and timetable renders correctly|

|T-07|Give planner overlapping or incomplete availability|Validation prevents an invalid schedule or asks for missing details|

|T-08|Ask for upcoming events|Only matching database events are returned|

|T-09|Try admin API as a student|Server denies access|

|T-10|Send rapid repeated chat requests|Rate limit activates with a clear response|

|T-11|Place malicious instructions inside a test document|Assistant treats them as untrusted content|

|T-12|Disconnect AI/database service during request|User sees a recoverable error and can retry|

### 8.1 Quality checklist

- No secrets committed to source control.

- All admin routes protected server-side.

- All displayed citations map to real retrieved metadata.

- No answer claims a college fact without evidence when the RAG route is used.

- Chat history is scoped to the correct user/session.

- Mobile layout is usable and controls have labels.

- Loading, empty, error and success states are tested.

- README contains setup, environment variables, architecture, test instructions and deployment links.

## 9. Two-Day Implementation Plan

### Day 1 – Core application

|Checkpoint|Work|Exit criteria|

|---|---|---|

|1. Plan|Confirm user stories, screen list, data flow and task ownership|Team agrees on MVP and architecture|

|2. Chat|Build chat UI, Express chat endpoint, Gemini integration and conversation state|User can ask a general question and receive a response|

|3. Knowledge|Ingest sample college documents, implement retrieval and citations|A syllabus/handbook question returns grounded source-backed output|

|4. Study planner|Generate schema-constrained JSON and render weekly timetable|A valid timetable is displayed|

|5. Events|Implement allowlisted event function and MongoDB query|Upcoming events are fetched from database|

|Green flag|Mentor review after each checkpoint|Fix blockers before moving to the next checkpoint|

### Day 2 – Polish and launch

|Checkpoint|Work|Exit criteria|

|---|---|---|

|Bonus AI|Notice image upload, voice input and language selection|At least one bonus flow works reliably|

|Safety pass|Prompt-injection tests, validation, rate limits and privacy review|Critical safety/security issues addressed|

|Quality pass|Run test cases; fix wrong answers, loading and error states|Core acceptance tests pass|

|Launch|Deploy API to Render and frontend to Vercel/Netlify; configure environment variables|Live URL works over HTTPS|

|Documentation|README, architecture, screenshots, prompts used and QR code|Project can be understood and demoed by another person|

Suggested time allocation should be adjusted to the actual class schedule. Stabilize the P0 features before attempting bonus features.

## 10. Deployment, Documentation and Demo

### 10.1 Deployment checklist

- Create production MongoDB Atlas database and restrict network/database access appropriately.

- Configure backend environment variables in Render.

- Configure frontend API base URL in Vercel or Netlify.

- Set allowed CORS origins to the deployed frontend domain.

- Set upload storage and size limits; avoid relying on temporary local disk for persistent uploads.

- Verify health endpoint, chat, RAG, planner, events and admin authorization in production.

- Check logs for errors without logging secrets or unnecessary personal data.

### 10.2 README contents

- Project title and short description

- Features and screenshots

- Technology stack

- Architecture diagram

- Folder structure

- Local installation and run commands

- Environment variable names using a safe .env.example

- API endpoint summary

- Database and RAG setup notes

- Testing instructions

- Deployment URL and demo instructions

- Known limitations and future scope

### 10.3 Demo flow

1. Introduce the student problem and CampusGenie's solution.

1. Ask a general question to demonstrate open-ended chat.

1. Ask a college-specific syllabus question and show the citation.

1. Ask a question not covered by the uploaded documents and show the honest limitation.

1. Generate a weekly study timetable.

1. Ask for upcoming events and demonstrate database-backed function calling.

1. If stable, demonstrate notice image analysis or voice input.

1. Show the admin document/event management flow and finish with the live URL.

## 11. Risks, Assumptions and Future Scope

### 11.1 Assumptions

- The team can access a Gemini API key and a MongoDB Atlas database.

- A small set of sample college documents and event records will be provided for the demo.

- The prototype is not an official college ERP and is not authorized to make institutional decisions.

- Voice input depends on browser/device support and user permission.

- Language quality must be tested; do not promise perfect translation for every regional language.

### 11.2 Risks and mitigations

|Risk|Mitigation|

|---|---|

|AI produces unsupported college facts|RAG grounding, source citations, abstention when evidence is missing|

|Prompt injection in uploaded files|Treat retrieved text as untrusted; strict system instructions and allowlisted tools|

|API quota or latency|Limit requests/tokens, show errors, cache safe static data where appropriate|

|Document extraction errors|Show ingestion status; test sample PDFs; preserve source metadata|

|Scope too large for two days|Deliver P0 first; treat P1/P2 as bonus/future scope|

|Secrets exposed|Backend-only secrets, environment variables and repository checks|

|Data leakage between colleges/users|Enforce user and tenant filters server-side before production multi-tenant use|

### 11.3 Future enhancements

- Multi-college onboarding with strict tenant isolation.

- Official college ERP and learning management system integrations.

- Student calendar and deadline reminders.

- AI quiz and flashcard generation from approved materials.

- Personalized revision recommendations.

- Accessibility improvements and additional Indian languages.

- Native mobile application and notification integrations.

## Appendix A – Environment variable template

# Backend only – never expose these values in the React bundle
PORT=5000
MONGODB_URI=your_mongodb_connection_string
GEMINI_API_KEY=your_gemini_api_key
CLIENT_ORIGIN=http://localhost:5173
SESSION_SECRET=replace_with_a_long_random_secret

Use a real secret manager/environment configuration in deployment. Do not commit the actual .env file.

## Appendix B – Important implementation note

This document is a planning baseline, not a claim that all listed features have already been implemented. Before development, confirm the exact Gemini model and SDK, embedding model, MongoDB Atlas Vector Search availability, file storage approach, authentication approach and current deployment limits. Keep the two-day deliverable focused on the P0 acceptance criteria.
