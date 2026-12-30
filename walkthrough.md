# Security Summary

**Reviewed Files**: Full codebase (`src/`, `server/src/`, `server.ts`, `.env.example`, `package.json`, `bun.lock`)
**Issues Resolved**: 4

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Response Header Hygiene | `server/src/middleware/security.ts` | 5 | Incoming `X-Request-Id` headers were reflected verbatim into responses without format checks. | Low | Fixed | Restricted `X-Request-Id` reflection to safe alphanumeric/hyphen/underscore IDs (8–64 chars), defaulting to a generated UUID. |
| Database Error Handling | `server/src/services/chat/conversationStore.ts`, `plannerStore.ts`, `ragStore.ts` | Store DB helpers | When `MONGODB_URI` was set but Atlas was unreachable, connection errors could surface as `500` errors instead of structured unavailability. | Medium | Fixed | Wrapped connection checks across all stores to fail closed with `503 DATABASE_UNAVAILABLE` while keeping server-memory fallback when `MONGODB_URI` is unset. |
| RAG Citation Grounding | `server/src/services/rag/ragRetrievalService.ts` | 207 | If the model supplied only out-of-range `usedRefs` citation numbers, retrieval fell back to attaching match `0`. | Medium | Fixed | Added strict validation so non-empty but invalid `usedRefs` trigger abstention instead of attaching a fallback citation. |
| Endpoint Rate Limiting | `server/src/routes/adminEventRoutes.ts`, `sessionRoutes.ts` | Route definitions | Admin event mutations and session switching lacked explicit per-minute request throttling. | Low | Fixed | Added sliding-window `createRateLimiter` middleware to admin event mutations and session switch/clear endpoints. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| API Keys & Secrets | `server/src/config/env.ts`, `server/src/services/gemini/geminiClient.ts` | `GEMINI_API_KEY`, `MONGODB_URI`, `SESSION_SECRET`, and `ADMIN_PASSCODE` are read strictly on the server; client bundle scan found zero keys. |
| Authentication & Sessions | `server/src/middleware/session.ts`, `adminAuth.ts` | Uses HMAC-SHA256 signed `HttpOnly` session cookies, `scrypt` password hashing with timing-safe comparison, and `Origin` / `X-Requested-With` CSRF protection. |
| User & Admin Isolation | `conversationStore.ts`, `plannerStore.ts`, `ragStore.ts`, `eventStore.ts` | Conversations and study plans verify `userId === sessionUser.id`; admin routes require `requireAdminSession`; `admin_only` docs and non-public/inactive events are excluded from student queries. |
| File Upload Validation | `documentValidator.ts`, `noticeValidator.ts` | Enforces 5 MB limits, allowlisted extensions/MIMEs, and magic-byte header verification (`%PDF-`, PNG, JPEG, WebP); notices stay strictly in memory with `store: false`. |
| AI & Database Safety | `ragRetrievalService.ts`, `noticeScannerService.ts`, `eventAssistantService.ts` | Wraps document excerpts as untrusted data, rejects non-allowlisted tools (`getUpcomingEvents` only), clamps tool limits, escapes search regex, and validates JSON schemas server-side. |
| Dependency Audit | `package.json`, `bun.lock` | `bun audit` checked 279 packages with zero known vulnerabilities found. |

## PoC Verification

### 1. Invalid `X-Request-Id` Header Reflection Blocked
#### Summary
| Field | Value |
|---|---|
| Issue Type | Unvalidated response header reflection |
| Impact | Low |
| Affected File | `server/src/middleware/security.ts:4-11` |
| Test Scenario | `GET /api/health` with header `X-Request-Id: evil header<>!!;` |

#### How It Was Fixed
Validated incoming `x-request-id` against `/^[a-zA-Z0-9_-]{8,64}$/` before echoing it, generating a fresh `crypto.randomUUID()` when absent or malformed.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Malformed header enters `securityHeaders` | Input checked at `security.ts:7` |
| 2 | Fails `SAFE_REQUEST_ID.test(incomingId)` | Replaced with `crypto.randomUUID()` |
| 3 | `GET /api/health` response verified | **Handled Safely** (UUID returned) |

#### Conclusion
**Fix Verified** - Arbitrary client header values cannot be reflected into `X-Request-Id`.

---

### 2. Unreachable MongoDB Fail-Closed Handling
#### Summary
| Field | Value |
|---|---|
| Issue Type | Inconsistent `503` handling across data stores |
| Impact | Medium |
| Affected File | `conversationStore.ts`, `plannerStore.ts`, `ragStore.ts`, `eventStore.ts` |
| Test Scenario | Calling each store with `MONGODB_URI="mongodb://127.0.0.1:29999/campusgenie_unreachable"` |

#### How It Was Fixed
Added explicit `mongodbUri` checks and `try/catch` handling around `connectToDatabase()` in all 4 data stores so connection failures throw `AppError(..., 503, 'DATABASE_UNAVAILABLE')`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Configured unreachable URI triggers store query | `connectToDatabase()` fails |
| 2 | Store `getDb*` catches driver error | Throws `AppError` (`503 DATABASE_UNAVAILABLE`) |
| 3 | Executed Node probe across all 4 stores | **Handled Safely** (all 4 threw `503 DATABASE_UNAVAILABLE`) |

#### Conclusion
**Fix Verified** - Configured database outages fail closed with consistent `503` errors across every module.

---

### 3. Rate Limiting Enforcement on Session & Admin Event Endpoints
#### Summary
| Field | Value |
|---|---|
| Issue Type | Unthrottled mutation endpoints |
| Impact | Low |
| Affected File | `server/src/routes/sessionRoutes.ts`, `adminEventRoutes.ts` |
| Test Scenario | Sending 35 rapid `POST /api/session/switch` requests from test IP `203.0.113.77` |

#### How It Was Fixed
Attached `createRateLimiter` middleware (`30 req/min`) to `/api/session/switch`, `/api/session/clear`, and `/api/admin/events` mutation routes.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Requests 1–30 pass sliding-window bucket | `rateLimit.ts` records timestamps |
| 2 | Request 31 hits `>= maxRequests` | Sets `Retry-After` and returns `429 RATE_LIMITED` |
| 3 | Live HTTP burst test executed | **Handled Safely** (`429` + `Retry-After` observed) |

#### Conclusion
**Fix Verified** - Repeated rapid requests are throttled cleanly with `429` responses.
