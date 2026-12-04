# API Specification

| | |
|---|---|
| Style | REST, JSON, versioned under `/api/v1` |
| Base URL | `https://api.<domain>/api/v1` (the router picks the AWS or free origin and the client never knows which) |
| Docs | Generated from code with springdoc-openapi (`/v3/api-docs`, Swagger UI **disabled in prod** or behind ADMIN). This document is the design contract. |
| Status | Draft v2 — design only, nothing implemented |

---

## 1. Conventions

- **Auth header:** `Authorization: Bearer <accessToken>` (JWT, 15 min). The refresh token is an HttpOnly cookie, sent only to `/api/v1/auth/*`.
- **Guest cookie:** `rii_guest` (opaque random token, HttpOnly, Secure, SameSite=Lax, 30 days).
- **IDs:** UUIDs. **Times:** ISO-8601 UTC.
- **Pagination:** `?page=0&size=20` (max `size`=50). Responses: `{ "items": [...], "page": 0, "size": 20, "total": 37 }`.
- **Async operations** return `202 Accepted` with `{ "taskId": "…", "status": "PENDING", "pollUrl": "/api/v1/tasks/…" }` and a `Location` header.
- **Request ID:** every response carries `X-Request-Id`. Clients may send one, as a UUID only.
- **Naming:** "jobs" is ambiguous (async job vs job posting). This API uses **`job-descriptions`** for postings and **`tasks`** for async work.
- **Idempotency:** `POST` endpoints that create tasks accept an optional `Idempotency-Key` header (UUID). A repeat within 10 min returns the original task instead of a duplicate, which protects quotas from double clicks and retries.
- **Ownership:** any resource that belongs to another user returns **404**, not 403.

### 1.1 Error format (RFC 9457)

```json
{
  "type": "https://<domain>/problems/quota-exceeded",
  "title": "Monthly limit reached",
  "status": 429,
  "code": "QUOTA_EXCEEDED",
  "detail": "You have used 10 of 10 job matches this month.",
  "requestId": "6f1c…",
  "resetsAt": "2026-11-01T00:00:00Z",
  "errors": [ { "field": "text", "message": "must not be blank" } ]
}
```

`Content-Type: application/problem+json`. `detail` is written for users and never contains internals.

### 1.2 Error codes

| Code | HTTP | Meaning |
|---|---|---|
| `VALIDATION_FAILED` | 400 | Body or param validation failed (`errors[]`) |
| `UNAUTHENTICATED` | 401 | Missing, invalid or expired token |
| `FORBIDDEN` | 403 | Role not allowed (e.g. non-admin calling `/admin`) |
| `NOT_FOUND` | 404 | Does not exist, or is not yours |
| `CONFLICT` | 409 | E.g. email already registered (registration responds generically, see §2) |
| `FILE_TOO_LARGE` | 413 | Over `MAX_RESUME_SIZE_MB` |
| `UNSUPPORTED_FILE_TYPE` | 415 | Not a PDF by magic bytes |
| `PDF_EMPTY`, `PDF_CORRUPTED`, `PDF_ENCRYPTED`, `PDF_NO_TEXT_LAYER`, `PDF_TOO_MANY_PAGES`, `PDF_PROCESSING_FAILED` | 422 | See ARCHITECTURE §8 |
| `BOT_CHECK_FAILED` | 400 | Turnstile verification failed |
| `GUEST_LIMIT_REACHED` | 429 | Guest allowance used |
| `QUOTA_EXCEEDED` | 429 | Monthly per-user quota used (`resetsAt`) |
| `RATE_LIMITED` | 429 | Short-window rate limit (`Retry-After`) |
| `AI_OUTPUT_INVALID`, `AI_PROVIDER_ERROR` | 502 | The LLM failed after repair or retry |
| `AI_UNAVAILABLE`, `AI_BUDGET_EXHAUSTED`, `SERVICE_UNAVAILABLE` | 503 | |
| `AI_TIMEOUT` | 504 | |
| `INTERNAL_ERROR` | 500 | Unexpected. Logged with `requestId`. |

---

## 2. Auth — `/api/v1/auth`

| Method | Path | Purpose | Auth |
|---|---|---|---|
| POST | `/auth/register` | Create account | Public, rate-limited, Turnstile |
| POST | `/auth/login` | Log in | Public, rate-limited |
| POST | `/auth/refresh` | Rotate refresh token, new access token | Refresh cookie |
| POST | `/auth/logout` | Revoke the refresh token family | Refresh cookie |
| POST | `/auth/password-reset/request` | Email a reset link | Public, rate-limited |
| POST | `/auth/password-reset/confirm` | Set a new password | Reset token |
| POST | `/auth/verify-email` | Confirm email | Verify token |

**`POST /auth/register`**
- Request: `{ "email": "a@b.com", "password": "…", "displayName": "Asha", "acceptPrivacy": true, "turnstileToken": "…" }`
- Validation: email RFC-valid ≤ 254 characters. Password 10–128 characters, not in the breached or common list, not equal to the email. `displayName` 1–80 characters with control characters stripped. `acceptPrivacy` must be true.
- Response `201`: `{ "user": {id, email, displayName, role}, "accessToken": "…", "expiresIn": 900 }` plus `Set-Cookie: rii_refresh=…; HttpOnly; Secure; SameSite=Strict; Path=/api/v1/auth`.
- Errors: 400 `VALIDATION_FAILED`, 400 `BOT_CHECK_FAILED`, 429. **Duplicate email:** returns a generic 400 "could not register with these details", with the same timing as success, to limit account enumeration. If email verification is on, it sends a "you already have an account" email instead.

**`POST /auth/login`**
- Request: `{ "email", "password" }`. Response `200` is the same shape as register.
- Errors: 401 `UNAUTHENTICATED` with a single generic message for a wrong email or a wrong password. After 5 failures the account locks with exponential backoff (`locked_until`), and the response is still the generic 401.

**`POST /auth/refresh`**
- Request: no body. Requires the cookie plus the `X-Requested-With: rii` header (CSRF hardening).
- Response `200`: `{ "accessToken", "expiresIn" }` plus a rotated cookie.
- **Reuse detection:** if a refresh token that was already rotated is presented, the whole family is revoked → 401.

**`POST /auth/password-reset/request`**
- Request `{ "email" }` → always `202` (no enumeration). The token is valid for 30 min and single use.

**`POST /auth/password-reset/confirm`**
- Request `{ "token", "newPassword" }` → `204`. Revokes all refresh tokens for the user.

---

## 3. Guest — `/api/v1/guest`

**`POST /guest/analyses`** — start the one free analysis
- Auth: public. Turnstile is required when `TURNSTILE_ENABLED`.
- Request: `multipart/form-data` with `file` (PDF) and `turnstileToken`.
- Server order of checks (cheap first): rate limit → Turnstile → content-length → guest allowance (cookie hash plus network hash) → magic bytes → enqueue.
- Response `202`: `{ "taskId", "status": "PENDING", "pollUrl" }`. Sets the `rii_guest` cookie if it is absent.
- Errors: 400 `BOT_CHECK_FAILED`, 413, 415, 429 `GUEST_LIMIT_REACHED`, 429 `RATE_LIMITED`, 503.

**`GET /guest/analyses/{taskId}`** — poll or fetch the result
- Auth: the `rii_guest` cookie must match the task's `guest_key_hash`. Otherwise 404.
- Response `200` while running: `{ "status": "RUNNING" }`. When done:
```json
{
  "status": "SUCCEEDED",
  "expiresAt": "2026-10-04T12:00:00Z",
  "result": {
    "resumeQualityScore": {
      "total": 82, "scoringVersion": "rqs-1.0",
      "categories": [
        { "id": "IMPACT", "label": "Impact & content quality", "points": 18, "max": 25,
          "checks": [ { "id": "QUANTIFIED_BULLETS", "status": "PARTIAL",
                        "explanation": "4 of 15 bullets include a measurable result.",
                        "suggestion": "Add numbers (users, latency, %) to project bullets." } ] }
      ]
    },
    "strengths": ["Projects section with tech stacks", "Clear education section"],
    "suggestions": ["Add measurable achievements", "…"],
    "extracted": {
      "skills": [ { "name": "Java", "category": "PROGRAMMING", "evidenced": true } ],
      "education": [ { "title": "B.Tech Computer Science", "organization": "…", "endDate": "2027-05" } ],
      "experience": [], "projects": [ { "title": "…", "technologies": ["React","Spring Boot"] } ],
      "certifications": []
    },
    "qualityFlags": { "hiddenText": false, "multiColumnSuspected": false },
    "analysisMode": "deterministic",
    "unlocks": ["JD matching", "Skill gaps", "Interview questions", "Mock interview", "History"]
  }
}
```
- Contact details are **never** echoed back in the response, even though they are detected.
- Errors: 404 (unknown, expired or not your cookie). If the task failed: `200 { "status": "FAILED", "errorCode": "PDF_NO_TEXT_LAYER", "message": "…" }`.

**`GET /guest/allowance`** → `{ "remaining": 1 }`, so the landing page can show the state before upload.

---

## 4. Tasks — `/api/v1/tasks`

**`GET /tasks/{id}`** (USER, DEMO): `{ id, type, status, errorCode?, subjectId?, createdAt, finishedAt? }`. When `SUCCEEDED`, the client fetches `subjectId` from the relevant resource. Returns 404 if the task is not yours.

---

## 5. Resumes — `/api/v1/resumes` (USER, DEMO)

| Method | Path | Purpose |
|---|---|---|
| POST | `/resumes` | Upload new version (multipart `file`) → 202 task `RESUME_PROCESS`. Becomes active when READY. Quota `RESUME_UPLOAD`. |
| GET | `/resumes` | List versions: `{id, versionNo, isActive, status, originalFilename, pageCount, createdAt, qualityScore}` |
| GET | `/resumes/{id}` | Metadata + status + quality flags |
| GET | `/resumes/{id}/profile` | Extracted profile: `entries[]` grouped by type, `skills[]` (with `status`, `source`, `evidenced`, `confidence`, `needsReview`) |
| PATCH | `/resumes/{id}/entries/{entryId}` | Correct an entry (title, organization, dates, description, details). Sets `source=USER_EDITED`. |
| POST | `/resumes/{id}/entries` | Add a missing entry (`source=USER_ADDED`) |
| DELETE | `/resumes/{id}/entries/{entryId}` | Remove a wrong entry |
| PUT | `/resumes/{id}/skills/{skillSlug}` | Add or confirm a skill: `{ "evidenceEntryId"?: uuid }` |
| DELETE | `/resumes/{id}/skills/{skillSlug}` | Reject an extracted skill (kept as `REJECTED_BY_USER`) |
| GET | `/resumes/{id}/score` | Resume Quality Score (recomputed if corrections invalidated it) |
| POST | `/resumes/{id}/activate` | Make this version active |
| GET | `/resumes/{id}/file` | Stream own PDF (`Content-Type: application/pdf`, `Content-Disposition: attachment`, `Cache-Control: no-store`) |
| DELETE | `/resumes/{id}` | Delete the version, its file and its vectors → 204 |

Validation on corrections: text fields ≤ 300 characters (description ≤ 3000). Dates are `YYYY-MM` and `end ≥ start`. Skill slugs must exist in the taxonomy, or the request creates an uncategorised skill with a normalised name of at most 60 characters from `[\p{L}\p{N} .+#/-]`. Any correction invalidates cached scores and matches through `input_fingerprint`.

Errors: 413, 415, 422 (PDF codes), 429 `QUOTA_EXCEEDED`, 404, 409 (correcting while `PROCESSING`).

---

## 6. Job descriptions — `/api/v1/job-descriptions` (USER, DEMO)

| Method | Path | Purpose |
|---|---|---|
| POST | `/job-descriptions` | `{ "text": "…", "title"?: "…", "company"?: "…" }` → 202 task `JD_EXTRACT`. A duplicate (same hash) returns `200` with the existing ID. Quota `JD_ANALYSIS`. |
| GET | `/job-descriptions` | List `{id, title, company, seniority, status, createdAt, latestMatchScore?}` |
| GET | `/job-descriptions/{id}` | Structured JD: skills grouped by category with `requirementLevel`, responsibilities, years, education |
| PATCH | `/job-descriptions/{id}/skills/{skillSlug}` | `{ "requirementLevel": "REQUIRED" }` |
| PUT / DELETE | `/job-descriptions/{id}/skills/{skillSlug}` | Add or remove a JD skill |
| DELETE | `/job-descriptions/{id}` | Delete → 204 (cascades matches) |

Validation: `text` 200–15,000 characters after trimming, with NUL and control characters stripped. `title` and `company` ≤ 120 characters.

---

## 7. Matching — `/api/v1/matches` (USER, DEMO)

**`POST /matches`**
- Request `{ "resumeId": "…", "jobDescriptionId": "…" }`. Both must be owned and `READY`.
- If a cached result exists for the same `(resume, jd, scoringVersion, inputFingerprint)` → `200 { matchId }` with no quota charged. Otherwise `202` task `MATCH`, quota `MATCH`.

**`GET /matches/{id}`**
```json
{
  "id": "…", "overallScore": 78, "scoringVersion": "jms-1.0", "label": "ATS-style match",
  "components": [
    { "id": "REQUIRED_COVERAGE", "weight": 40, "effectiveWeight": 40, "score": 0.81,
      "explanation": "6.5 of 8 required skills covered (2 partial)." },
    { "id": "EDUCATION_FIT", "weight": 10, "effectiveWeight": 0, "score": null,
      "explanation": "JD states no education requirement — weight redistributed." }
  ],
  "skills": {
    "matched": [ { "skill": "Java", "method": "EXACT", "evidence": { "chunkId": "…", "excerpt": "Built a REST API in Java 17…" } } ],
    "partial": [ { "skill": "Spring Boot", "method": "TAXONOMY", "similarity": 0.74, "priority": "HIGH",
                   "explanation": "Resume shows Spring MVC; JD requires Spring Boot (mentioned 3×)." } ],
    "missing": [ { "skill": "Docker", "priority": "HIGH", "explanation": "Required; no related evidence found." } ]
  },
  "disclaimer": "Heuristic, transparent scoring. Commercial ATS algorithms are proprietary and not reproduced."
}
```
Excerpts are capped at 200 characters and come only from the requesting user's own resume.

**`GET /matches?jobDescriptionId=&resumeId=`** — paginated history.

---

## 8. Interviews — `/api/v1/interviews` (USER, DEMO)

| Method | Path | Purpose |
|---|---|---|
| POST | `/interviews/sessions` | `{ resumeId, jobDescriptionId?, mode: "MOCK"\|"PRACTICE", questionCount (1–MAX), categories?[] }` → 202 task `QUESTION_GEN`. Quota `INTERVIEW_SESSION`. |
| GET | `/interviews/sessions` | History list: `{id, mode, status, jobTitle, overallScore, createdAt}` |
| GET | `/interviews/sessions/{id}` | Session with questions. In MOCK mode, only questions up to the current one are returned, and `expectedPoints` is hidden until after the answer. |
| POST | `/interviews/sessions/{id}/questions/{qid}/answers` | `{ "answerText": "…" }` → **sync** evaluation (30 s timeout) → `201 { answerId, evaluation }`. Quota `ANSWER_EVAL`. Max 3 attempts per question. |
| POST | `/interviews/sessions/{id}/questions/{qid}/follow-ups` | Generate a follow-up (depth+1 ≤ 2), based on the question and the answer → `201 { question }`. Quota `FOLLOW_UP`. |
| POST | `/interviews/sessions/{id}/complete` | Finalise → `200 { summary }` |
| DELETE | `/interviews/sessions/{id}` | 204 |

Evaluation response:
```json
{
  "score": 69, "rubricVersion": "rubric-1.0",
  "dimensions": {
    "correctness":  { "score": 3, "rationale": "Correct description of JWT structure." },
    "relevance":    { "score": 4, "rationale": "…" },
    "completeness": { "score": 2, "rationale": "Did not cover token revocation." },
    "clarity":      { "score": 2, "rationale": "…" }
  },
  "good": ["…"], "missing": ["Revocation strategy", "Storage location trade-offs"],
  "improve": "Structure as: what it is → why chosen → risks → mitigation.",
  "expectedPoints": ["…"],
  "kind": "AI_FEEDBACK"
}
```
Validation: `answerText` 1–4000 characters. Answers of under 15 words skip the LLM and get deterministic low scores with a "too short to evaluate" message.

Errors: 409 (session not READY or already COMPLETED, or question out of order in MOCK mode), 429, 502/503/504. An evaluation failure keeps the answer, and the client can `POST …/answers/{answerId}/evaluation` to retry.

---

## 9. Dashboard and usage

**`GET /dashboard/summary`** (USER, DEMO)
```json
{
  "resumeQualityScore": 82,
  "latestMatch": { "matchId": "…", "jobTitle": "Backend Intern", "score": 78 },
  "interviewReadiness": { "value": 74, "formula": "0.4×match + 0.6×recent mock", "status": "OK" },
  "topGaps": [ { "skill": "Spring Boot", "priority": "HIGH", "seenInJDs": 3 } ],
  "recentAnalyses": [ … ], "recentSessions": [ … ]
}
```
If there is no mock data, `interviewReadiness.status = "INSUFFICIENT_DATA"` and `value = null`.

**`GET /dashboard/trends?metric=resume|match|interview&from=&to=`** → `{ points: [ {t, value, refId} ] }`

**`GET /usage/me`** → `{ "period": "2026-10", "limits": { "MATCH": {"used": 3, "limit": 10, "resetsAt": "…"} , … }, "aiAvailable": true }`

**`GET /me`**, **`PATCH /me`** (`displayName`), **`DELETE /me`** (`{ "password": "…" }` re-auth → 202, async hard delete), **`GET /me/export`** (L).

---

## 10. Admin — `/api/v1/admin` (ADMIN only)

| Method | Path | Returns |
|---|---|---|
| GET | `/admin/health` | Per-component status, DB latency, AI-service status, serving environment, build version |
| GET | `/admin/metrics?days=7` | Aggregates only: analyses/day by type, task failure rate by `error_code`, LLM calls/tokens/est. cost per day, p50/p95 AI latency, quota rejections, active users (count only) |

No endpoint returns user content. Admin role is assigned only by direct DB migration or seed, never through the API.

---

## 11. Health — public

| Method | Path | Returns |
|---|---|---|
| GET | `/api/v1/health` | Liveness, never touches dependencies: `{ "status": "UP", "service": "backend", "servedBy": "aws\|free\|local", "version": "0.1.0" }` (no internals) |
| GET | `/api/v1/health/ready` | 200 if DB reachable and AI service reachable and not draining, else 503. Used by the router. Rate-limited. |
| POST | `/internal/drain` | Sets this instance to draining (readiness → 503) before a manual EC2 stop. Requires `X-Ops-Token` (separate secret), and is blocked at the router so it is reachable only directly on the origin by the operator. |

---

## 12. Internal AI service API — `/internal/v1` (not public)

Auth: `X-Internal-Token` (shared secret, constant-time comparison). In AWS mode the service is also network-isolated on the Docker network. Each call propagates `X-Request-Id`. The contract lives in `shared/contracts/ai-service.openapi.yaml` and is verified by contract tests on both sides.

| Method | Path | Request → Response |
|---|---|---|
| POST | `/parse` | PDF bytes (`application/pdf`, ≤ limit) → `{ pages, text, sections[{type, heading, text, span}], spans?, flags{noTextLayer, hiddenText[], multiColumn, encrypted}, parserVersion }` or a 422 error code |
| POST | `/extract/resume` | `{ sections, mode: deterministic\|llm }` → `{ entries[], skills[{slug?, name, category, evidenceSpan, confidence}], meta{promptVersion, model, tokens, groundingRejections} }` |
| POST | `/extract/job-description` | `{ text }` → `{ title?, seniority, minYears?, education?, skills[{name, level, mentions, inTitle, context}], responsibilities[] , meta }` |
| POST | `/embed` | `{ texts[≤64], kind: "passage"\|"query" }` → `{ model, dim, vectors[][] }` |
| POST | `/generate/questions` | `{ topics[], context[{chunkId, sourceType, text}], counts, difficulty }` → `{ questions[{category, difficulty, text, expectedPoints[], citedChunkIds[]}], rejected, meta }` |
| POST | `/generate/follow-up` | `{ question, answer, context[] }` → `{ question, meta }` |
| POST | `/evaluate/answer` | `{ question, expectedPoints, referenceNotes[], answer }` → `{ dimensions, good, missing, improve, meta }` |
| POST | `/suggest/resume` | `{ failedChecks[], redactedSections }` → `{ suggestions[] , meta }` (only when LLM suggestions are enabled) |
| GET | `/internal/health` | `{ "status": "UP", "service": "ai-service", "version": "0.1.0" }`. The only unauthenticated AI-service route (liveness only, no data). |

`meta` on every response carries `{provider, model, promptVersion, inputTokens, outputTokens, latencyMs, status}`. The core API stores it in `ai_call`.

---

## 13. Rate limits (defaults, configurable)

| Scope | Limit |
|---|---|
| Anonymous, per IP hash | 60 req/min overall; `POST /guest/analyses` 5/hour; `/auth/login` 10/min; `/auth/register` 5/hour; password reset 3/hour |
| Authenticated, per user | 120 req/min overall; AI-backed POSTs 10/min |
| `/health/ready` | 30/min per IP hash |
