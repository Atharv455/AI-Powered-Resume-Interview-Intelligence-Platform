# Project Specification — AI-Powered Resume & Interview Intelligence

| | |
|---|---|
| Status | **Draft v2 — awaiting review** (planning only, no code yet) |
| Date | 2026-10-04 |
| Related | [ARCHITECTURE](ARCHITECTURE.md) · [DATABASE_DESIGN](DATABASE_DESIGN.md) · [API_SPEC](API_SPEC.md) · [SECURITY](SECURITY.md) · [DEVELOPMENT_ROADMAP](DEVELOPMENT_ROADMAP.md) · [DECISIONS](DECISIONS.md) · [COST_AND_DEPLOYMENT](COST_AND_DEPLOYMENT.md) |

---

## 1. Product summary

A web application that tells a candidate:

1. how strong their resume is, independent of any job (**Resume Quality Score**);
2. how well it fits a specific Job Description (JD) (**Job Match Score**), using semantic matching rather than keyword matching alone;
3. which required skills are matched, partly matched or missing, ranked by priority, with evidence from the resume;
4. which interview questions they are likely to face, based on their real projects and experience and the target JD;
5. how well they answer those questions, through a text-based mock interview with rubric-based evaluation;
6. how their readiness changes over time.

**What makes it more than an LLM wrapper.** The scores are calculated by deterministic, versioned rules, not by an LLM. The LLM does language work: extracting structured data, writing questions, giving feedback on answers. Every LLM output is checked against a schema and against the source text before anyone sees it. Semantic matching uses embeddings stored in PostgreSQL/pgvector, and every "matched" claim points to the resume text that supports it.

### Target users

| User | Need |
|---|---|
| Students and early-career engineers (primary) | Understand resume quality and prepare for technical interviews |
| Job seekers targeting a specific JD | Fit analysis and a prioritised list of gaps |
| Interviewers and recruiters reviewing this portfolio (secondary) | Try the product within 60 seconds without signing up |

### Scope boundary

The first release supports **English, text-based PDF resumes for technical roles**. Everything else is listed under §9 Out of scope.

---

## 2. Requirement analysis — issues found in the brief

The brief asks for contradictions to be flagged, not resolved silently. These are the ones found. Each is resolved here or listed in §11 Open questions.

| # | Issue in the brief | Why it matters | Resolution in this spec |
|---|---|---|---|
| R1 | Guests get a "Resume score", but the ATS-style model in §12 of the brief weights *required skill coverage*, which needs a JD. Guests never supply one. | A JD-dependent score cannot be calculated for a guest. Reusing the name would make the number meaningless. | **Two separate scores.** The *Resume Quality Score* is JD-independent (guests and users). The *Job Match Score* is the ATS-style, JD-specific score (users only). See §6. |
| R2 | "Admin / Demo Account" is listed as one role. | A demo account whose credentials appear on a public page must never hold admin rights. | **Separate them.** `DEMO` is a normal user with synthetic, seeded data and tighter quotas. `ADMIN` is private. |
| R3 | "One free analysis per anonymous user" without collecting personal data | Strict per-person enforcement needs identification, such as fingerprinting or a phone number. Both conflict with the privacy requirement. | Enforced as **best effort**: one per browser token plus a small per-network daily allowance plus bot protection. The guest pipeline makes no LLM calls, so abuse costs little. See ADR-012. |
| R4 | Automatic fallback between AWS and the free environment, while EC2 must never start automatically | These are compatible only if the component that routes traffic **has no AWS credentials at all**. | The router holds zero AWS credentials, so it cannot start EC2. EC2 starts only from a manual CLI script. See ADR-018. |
| R5 | Switching environments without changing code, and possibly RDS on AWS | Separate databases per environment would split user data. An account created in AWS mode would vanish in free mode. RDS also costs money while idle and restarts itself after 7 days stopped. | **One shared PostgreSQL and one shared private object bucket** for both environments. Only the stateless compute moves. RDS is rejected (ADR-006). |
| R6 | Frontend on Vercel, backend on another domain, and cookie-based guest limit or refresh token | Browsers increasingly block third-party cookies, so a `*.vercel.app` page cannot reliably set cookies for `*.onrender.com`. | Needs a **custom domain** (`app.` and `api.` subdomains of one domain, so cookies are same-site). This is the main open question (Q1). |
| R7 | RAG over the candidate's own resume and JD | A resume and a JD together are about 3–5k tokens and fit in any modern context window. RAG over them alone is hard to justify. | RAG is justified by (a) **evidence selection and citation checks**, (b) an **approved knowledge base** of interview topics that is too large for the prompt, and (c) a measured **ablation** (with and without retrieval). See ARCHITECTURE §5.5. |
| R8 | A free-tier backend (about 512 MB RAM) running a JVM, plus Python with a local embedding model | It may not fit, and cold starts of two chained services add up. | Spike in Phase 6 with real measurements. Fallbacks are documented (ADR-008, COST_AND_DEPLOYMENT §4). |
| R9 | "Interview Readiness %" | A composite number with no definition looks arbitrary. | Explicitly defined formula, labelled "heuristic". Shows "not enough data" until a mock interview exists (§6.3). |
| R10 | Optional JD *file* upload | Adds attack surface (a second parser and format) for little value. Most JDs are copied from web pages. | **Paste-only in the MVP.** PDF JD upload can be added later by reusing the resume parser (ADR-023). |
| R11 | Scanned or image-only resumes | OCR (Tesseract) adds hundreds of MB and seconds of CPU per page, which does not fit the free tier. | Detected and rejected with a clear message. OCR is a post-MVP option. |
| R12 | "Microservices" | Two backend services do not make a microservice architecture. Claiming it in an interview invites hard questions. | Describe it as a **two-service backend**: a core API and a stateless AI service. |

### Issues in the earlier draft (`../PROJECT_SPEC.md`, v1)

That draft is superseded by this one. Its main problems:

- It promised OCR in FR2.2 but excluded OCR in "Out of scope".
- It said registered users get "all guest features (no limit)" and also set monthly limits.
- It used JD-based weights for the guest score (see R1).
- It recommended Supabase, whose free projects pause after inactivity and need manual reactivation. That is bad for a portfolio that sits idle.
- It stored files as `bytea` in the database.
- It promised "99% uptime" for an environment that is manually stopped most of the time.
- It aimed for 100 concurrent users on a free tier.
- It listed "XSS protection (input sanitization)", which is the wrong layer. XSS is prevented by output encoding.

---

## 3. User flows

Diagrams are in [ARCHITECTURE.md §3](ARCHITECTURE.md#3-user-flows).

### 3.1 Guest flow

```
Landing page → "Analyze My Resume — Free" → choose PDF → (bot check) → upload
  → server validates file and checks guest allowance
  → processing (parse → detect sections → extract → score)  [async, polled]
  → results: Resume Quality Score + breakdown, strengths, suggestions, extracted preview
  → "Want a complete career analysis?" → Create Free Account / Login
```

- The guest's PDF is **never written to persistent storage**. It is processed in memory or in a temp file, then discarded.
- The guest result is kept server-side for `GUEST_RESULT_TTL_MINUTES` (default 60) so the page can poll for it, then deleted.
- If the allowance is already used, the upload is refused **before** processing, with a sign-up prompt.

### 3.2 Registered flow

```
Login → Dashboard → Resume (upload / review / correct) → Job Description (paste / review)
  → Match (semantic) → Skill gaps + Job Match Score → Interview questions
  → Mock interview (answer → evaluation → feedback → next) → Dashboard trends / history
```

### 3.3 Guest-to-user conversion (optional, Q6)

If a guest registers within the result TTL, offer "Save this analysis to your account". This imports the extracted structured data, not the PDF, which has already been deleted. The user then re-uploads the PDF to unlock matching. The MVP default is **off**.

---

## 4. Functional requirements

IDs are referenced from the roadmap and from tests. **M** = MVP and **L** = later.

### FR-1 Landing page (M)
- FR-1.1 Explains what the product does, who it is for, the main features, how the analysis works, and the AI capabilities at a high level.
- FR-1.2 Primary CTA **"Analyze My Resume — Free"** opens the upload directly, with no login.
- FR-1.3 Secondary CTAs: **Login**, **Create Free Account**.
- FR-1.4 Privacy summary: what is processed, what is stored, for how long, and which third parties receive text (the LLM provider, registered features only).
- FR-1.5 Shows the public demo account credentials (DEMO role, synthetic data).

### FR-2 Guest analysis (M)
- FR-2.1 Upload validation: PDF only, checked by magic bytes and by parsing, not by extension. Size ≤ `MAX_RESUME_SIZE_MB`. Pages ≤ `MAX_RESUME_PAGES`. Not encrypted.
- FR-2.2 Text extraction, with detection of empty, corrupted or scanned PDFs (§8 of ARCHITECTURE).
- FR-2.3 Section detection: contact, summary, education, experience, projects, skills, certifications, other.
- FR-2.4 Skill extraction against the skill taxonomy (canonical names and aliases). Unknown skill-like tokens are kept as "uncategorised".
- FR-2.5 Education, experience, project and certification detection (where present).
- FR-2.6 ATS-readability checks (§6.1, category D).
- FR-2.7 Resume Quality Score with a per-category breakdown and the reason for every point lost.
- FR-2.8 Strengths and improvement suggestions, generated by rules. LLM-written suggestions only if `GUEST_LLM_ENABLED=true`.
- FR-2.9 Guest allowance enforcement (ADR-012), and a clear message when it is used up.
- FR-2.10 A post-result panel listing what registration unlocks.

### FR-3 Accounts and authentication (M)
- FR-3.1 Register with email and password. The password policy follows NIST 800-63B: at least 10 characters, checked against a breached or common password list, and no composition rules.
- FR-3.2 Login, logout, refresh. Access token in memory. Rotating refresh token in an HttpOnly cookie.
- FR-3.3 Password reset by email. Email verification is configurable (`EMAIL_VERIFICATION_REQUIRED`, default `false` for the MVP, see Q4).
- FR-3.4 Account deletion: hard-deletes all personal data and stored files.
- FR-3.5 Data export of the user's own data as JSON (L).
- FR-3.6 Roles: `USER`, `DEMO`, `ADMIN`.

### FR-4 Resume management (M)
- FR-4.1 Upload a resume, which becomes the *active* resume. Replacing it creates a new version, and older versions are kept up to `MAX_RESUME_VERSIONS_PER_USER`.
- FR-4.2 View extracted profile: skills (by category), education, experience, projects, certifications.
- FR-4.3 **Correct** extracted data: edit, add or remove entries and skills. Corrections are stored with `source = USER_EDITED` and always override extraction. Re-extraction never re-adds a skill the user removed.
- FR-4.4 Mark skills as *evidenced* (they appear in a project or experience entry) or *listed only*.
- FR-4.5 Download own original PDF (owner only, streamed, `Content-Disposition: attachment`).
- FR-4.6 Delete a resume version, including its file, chunks and embeddings.
- FR-4.7 Resume Quality Score history across versions.

### FR-5 Job Description analysis (M)
- FR-5.1 Paste JD text, up to `MAX_JD_CHARS` (default 15,000).
- FR-5.2 Extract title, company (if present), required skills, preferred skills, technologies, minimum years of experience, education requirement, and responsibilities.
- FR-5.3 Categorise skills: Programming, Backend, Frontend, Database, Cloud, DevOps, Data/ML, Testing, Tools, Soft skills, Other.
- FR-5.4 The user can correct the required/preferred classification and add or remove skills.
- FR-5.5 Saved JD list. Duplicate paste is detected by content hash.

### FR-6 Semantic matching (M)
- FR-6.1 Resume and JD are chunked and embedded with a single, pinned embedding model.
- FR-6.2 For each JD skill or requirement, find the best supporting resume evidence using exact and alias matching, the taxonomy, and embedding similarity.
- FR-6.3 Responsibilities are aligned to experience and project chunks semantically.
- FR-6.4 Every *Matched* or *Partial* result cites the resume chunk that supports it.

### FR-7 Skill gap analysis (M)
- FR-7.1 Each JD skill is classified as **Matched / Partial / Missing** (rules in ARCHITECTURE §5.4).
- FR-7.2 Each non-matched skill gets a priority of **High / Medium / Low** from deterministic rules.
- FR-7.3 Every classification comes with an explanation, for example "Partial: resume shows *Spring MVC* (similarity 0.78), JD requires *Spring Boot*".
- FR-7.4 Skills are **never** added to the candidate's profile by this analysis. Gaps describe the JD, not the candidate.

### FR-8 Job Match Score (ATS-style) (M)
- FR-8.1 Named "ATS-style analysis" in the UI, with a disclaimer that commercial ATS algorithms are proprietary and not reproduced.
- FR-8.2 Transparent weighted model (§6.2), with a per-component explanation.
- FR-8.3 Stored with `scoring_version`, so old results stay interpretable after the weights change.

### FR-9 Interview question generation (M)
- FR-9.1 Categories: technical, resume-based, project-based, job-specific, behavioural.
- FR-9.2 Follow-ups: one follow-up and one deep follow-up per main question, generated on demand during the mock interview to save LLM calls.
- FR-9.3 Every resume-, project- or job-specific question cites the chunk IDs it is grounded in. Questions with citations that do not validate are discarded.
- FR-9.4 Number of questions per session ≤ `MAX_INTERVIEW_QUESTIONS_PER_SESSION`.
- FR-9.5 Difficulty is tagged (`FOUNDATIONAL / INTERMEDIATE / ADVANCED`), based on the JD's seniority.

### FR-10 Mock interview (M)
- FR-10.1 Text-based. One question at a time. Answers up to `MAX_ANSWER_CHARS` (default 4,000).
- FR-10.2 Evaluation rubric: **technical correctness, relevance, completeness, clarity**, each scored 0–4 with defined anchors (ARCHITECTURE §5.7).
- FR-10.3 Feedback: what was good, what was missing, one concrete improvement, and optionally an outline of a model answer.
- FR-10.4 Session summary with per-dimension averages and weakest topics.
- FR-10.5 **No** claims about confidence, emotion or personality.

### FR-11 Dashboard and analytics (M)
- FR-11.1 Tiles: Resume Quality Score, latest Job Match Score, Interview Readiness (heuristic), top 3 skill gaps.
- FR-11.2 Lists: recent analyses, interview history.
- FR-11.3 Trends: resume score by version, mock-interview score by session, match score across JDs.
- FR-11.4 "Recommended skills to learn" = High-priority gaps that recur across saved JDs.

### FR-12 Admin (M, minimal)
- FR-12.1 System health: service status, DB status, AI-service status, and which environment is serving.
- FR-12.2 Aggregate metrics only: counts of analyses per day, LLM calls, tokens and estimated cost, error rates, p95 latency.
- FR-12.3 **No** access to resume content, JD content, answers or user emails via the admin UI.

### FR-13 Usage limits (M)
- FR-13.1 All limits are configurable (COST_AND_DEPLOYMENT §6).
- FR-13.2 `GET /api/v1/usage/me` shows remaining allowance. The UI shows it before an action, not after it fails.
- FR-13.3 A global daily LLM budget acts as a circuit breaker. When it is exceeded, LLM features degrade with a clear message and deterministic features keep working.

---

## 5. Access levels

| Capability | Guest | User | Demo | Admin |
|---|---|---|---|---|
| Basic resume analysis | 1 (best-effort) | ✓ | ✓ | — |
| Save resumes and corrections | — | ✓ | ✓ (reset periodically) | — |
| JD analysis, matching, gaps | — | ✓ | ✓ (cached for seeded data) | — |
| Interview questions, mock interview | — | ✓ | ✓ (low quota) | — |
| Dashboard and history | — | ✓ | ✓ | — |
| System health, aggregate metrics | — | — | — | ✓ |
| Read any user's resume or answers | — | — | — | **✗ never** |

The admin account is intentionally *not* a superuser over candidate data. If an operator needs to inspect data for a support case, that happens through the database with an audit trail. There is no UI for it.

---

## 6. Scoring models

All scores are calculated in the core API from structured data, including the user's corrections, by pure functions. **The LLM never outputs a score that is shown as a resume or match score.** It only scores interview answers, where judgment is unavoidable (§6.4). Weights are config-backed, versioned (`scoring_version`), and will be tuned against the evaluation set. They are heuristics, not predictions of hiring outcomes, and the UI says so.

### 6.1 Resume Quality Score (JD-independent) — guests and users

| Category | Weight | Measured by (deterministic) |
|---|---|---|
| A. Section completeness | 20 | Required sections detected: contact (email or phone present, value not shown), education, skills, projects or experience. Optional: summary, certifications. |
| B. Impact and content quality | 25 | Share of bullet points that start with an action verb, share with a quantified outcome (number, %, time, scale), and bullet length within 8–35 words. Each sub-measure maps linearly to points between defined thresholds. |
| C. Skills evidence | 20 | Share of listed skills that also appear in a project or experience entry ("evidenced" vs "listed only"), and the number of distinct skill categories. |
| D. ATS readability | 20 | Text extractable, standard section headings, no multi-column garbling (heuristic: reading-order breaks), consistent date formats, length 1–2 pages, **no hidden text** (white or near-invisible or tiny fonts, detected from PDF spans), no keyword stuffing (one term > X% of tokens). |
| E. Projects and experience depth | 15 | Projects with a tech stack plus a description of ≥ 2 bullets, experience entries with dates and role. Capped, so 3 strong projects score the same as 6. |

Each check outputs `{check_id, passed|partial|failed, points_awarded, points_possible, explanation, suggestion}`. Strengths are the checks with the highest pass margin. Suggestions come from failed or partial checks.

### 6.2 Job Match Score (ATS-style, JD-specific) — users

| Component | Weight | Formula sketch |
|---|---|---|
| Required skill coverage | 40 | Σ credit(skill) / #required. credit: Matched = 1.0, Partial = 0.5, Missing = 0 |
| Preferred skill coverage | 10 | Same formula over preferred skills. If the JD has none, the weight is redistributed proportionally. |
| Evidence strength | 10 | Share of matched required skills that are *evidenced* in projects or experience, not just listed |
| Responsibility alignment | 20 | Mean over JD responsibilities of the max cosine similarity to resume experience or project chunks, mapped linearly from [τ_low, τ_high] to [0, 1] |
| Experience-level fit | 10 | Candidate years vs required years. ≥ required = 1. Otherwise a linear decrease. "Not stated in JD" = weight redistributed. Internships count at a configurable factor. |
| Education fit | 10 | Rule-based degree match (field and level). Not stated in JD = redistributed. |

**Justification for these weights.** Required-skill coverage is the most verifiable and the most decision-relevant signal, so it has the largest weight. Responsibility alignment is where semantic matching adds information beyond keywords. Evidence strength rewards demonstrated skills over keyword lists, which also makes keyword stuffing pay less. Education and experience are mostly gates for early-career roles, so their weights are lower. **Redistribution** keeps a JD that omits a requirement from silently penalising or rewarding the candidate. All of this is documented in the result payload.

### 6.3 Interview Readiness (heuristic) — users

For a target JD:

```
readiness = 0.4 × JobMatchScore + 0.6 × MockScore
MockScore  = recency-weighted mean of answer scores in the last N sessions for that JD (N=3)
```

If there is no mock session, the UI shows "Not enough data — complete one mock interview". It never shows a number made up from the match score alone. The UI labels the formula.

### 6.4 Answer evaluation score

Four rubric dimensions × 0–4 anchors, produced by the LLM with a fixed rubric and temperature 0, then validated (range, required rationale per dimension). The answer score is the unweighted mean scaled to 0–100. Consistency is measured, not assumed (ARCHITECTURE §5.8).

---

## 7. Non-functional requirements

| ID | Requirement | Target (verify in testing; these are budgets, not claims) |
|---|---|---|
| NFR-1 | Guest analysis latency (warm system) | p95 ≤ 15 s from upload to result |
| NFR-2 | Cold start (free environment) | The UI shows a "waking up the server" state. The first request is allowed to take ≤ 90 s and is never shown as an error. |
| NFR-3 | Match analysis | p95 ≤ 20 s (async) |
| NFR-4 | Answer evaluation | p95 ≤ 12 s (sync, 30 s hard timeout) |
| NFR-5 | Dashboard | p95 ≤ 1.5 s warm |
| NFR-6 | Capacity | Designed for tens of concurrent users, which is portfolio scale. Scaling paths are documented, not built. |
| NFR-7 | Availability | Free environment: best effort, with cold starts. AWS: only while manually running. No uptime SLA is claimed. |
| NFR-8 | Security | SECURITY.md is normative. OWASP ASVS L1 is the reference checklist. |
| NFR-9 | Privacy | Data minimisation. Guest files are never persisted. No raw resume text in logs. Deletion on request. |
| NFR-10 | Portability | The same container images run locally, on the free host and on EC2. Behaviour differs only through env vars. |
| NFR-11 | Accessibility | WCAG 2.1 AA target. Keyboard navigable. Charts have text equivalents. |
| NFR-12 | Responsiveness | Usable from 360 px to desktop widths |
| NFR-13 | Testability | Every LLM-dependent path is testable with a deterministic `fake` provider. No test needs network or credits. |
| NFR-14 | Cost | $0/month in free mode (excluding an optional domain). AWS spend only while EC2 runs, plus a few cents for storage. Budget alarms are set. |
| NFR-15 | Maintainability | Package-by-feature layout, OpenAPI docs generated from code, ADRs for decisions |

---

## 8. AI reliability requirements

- Structured output (JSON Schema) for every LLM call, validated with Pydantic, one repair retry, then a typed failure.
- **Grounding filter:** an extracted skill, organisation or project title must appear in the source text (normalised or fuzzy match). If it does not, it is dropped and counted as a hallucination metric.
- The output separates **facts** (extracted, with source spans) from **recommendations** (generated). The UI labels them differently.
- Low-confidence extraction is marked "please review" in the resume profile.
- Missing information is shown as *not found*, never filled in by guessing.
- No accuracy figure appears in docs or the UI unless it comes from a dated evaluation run (ARCHITECTURE §5.8).

---

## 9. Out of scope (MVP)

Paid plans · OCR for scanned PDFs · DOCX resumes · JD file upload · audio or video interviews, and any "confidence" or emotion analysis · multi-language · resume builder or editor · job board integrations · recruiter or team features · model fine-tuning · native mobile apps · automatic EC2 start (permanently out of scope).

---

## 10. Assumptions (explicit — challenge any of these)

1. A custom domain will be used (see Q1). Several design choices depend on it.
2. One shared PostgreSQL (hosted outside AWS, in the same cloud region as EC2) and one private S3 bucket serve both environments.
3. A hosted LLM API with a free tier or a small paid budget is available. Local development uses Ollama or the fake provider at zero cost.
4. Resumes are in English, text-based, ≤ 5 pages.
5. Traffic is low (portfolio scale).
6. Free-tier terms (RAM, sleep policy, quotas) change often and **will be re-verified in Phase 6** before committing to a host.
7. The developer works solo, part-time, over several weeks.

---

## 11. Open questions (need your decision)

| # | Question | Recommended default | Blocks |
|---|---|---|---|
| Q1 | Will you use a custom domain, for example a free one from the GitHub Student Developer Pack or ~₹800–1000/year? | **Yes.** It enables same-site cookies, a single API URL and the edge router. Without it, AWS/free switching becomes manual and refresh tokens are weaker. | Phases 6, 7, 18 |
| Q2 | Hosted LLM provider for the first deployment? | Decide in Phase 4 after a cost check. Candidates: Anthropic Claude Haiku-class, Google Gemini Flash-class (has a free tier), Groq-hosted open models. Local dev uses Ollama or fake. | Phase 4 |
| Q3 | Accept Cloudflare (free plan) for DNS, Turnstile and a Worker router? | Yes | Phases 5, 18 |
| Q4 | Require email verification before advanced features? | No for the MVP (less friction for demo visitors). Yes once an email provider is configured. | Phase 7 |
| Q5 | Transactional email provider for password reset? | A free tier (for example Resend or Brevo). Mailpit locally. | Phase 7 |
| Q6 | Offer guest-to-account import of the guest analysis? | No in the MVP | Phase 7 |
| Q7 | Retention for registered users' original PDFs? | Keep until the user deletes them, max `MAX_RESUME_VERSIONS_PER_USER=3`. Delete accounts inactive for 12 months after an email notice. | Phase 8 |
| Q8 | Public GitHub repo licence? | MIT. Avoid AGPL dependencies (see ADR-016). | Phase 1 |
| Q9 | Author the interview knowledge base yourself, or use openly licensed sources? | Author ~40–60 short topic notes yourself (no licence risk, and good interview talking points). | Phase 12 |
| Q10 | Is a demo account wanted on the landing page? | Yes, DEMO role, synthetic data, nightly reset. | Phase 15 |
