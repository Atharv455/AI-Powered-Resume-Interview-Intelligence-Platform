# Development Roadmap

| | |
|---|---|
| Status | Draft v2 — awaiting review |
| Rule | Build incrementally. After every phase the system builds, its tests pass, and it runs. No phase modifies unrelated modules. |

---

## 1. Changes from the suggested 22-phase order (dependency analysis)

| Change | Reason |
|---|---|
| **Docker Compose moves to Phase 1** (was 17) | Local Postgres + pgvector is needed from day one. Containerising late hides environment bugs until the end. |
| **CI and secret scanning move to Phase 1** | A secret leak is irreversible. Tests are only useful if they run on every push. |
| **Testing is part of every phase** (Phase 16 becomes hardening + E2E) | "Test later" is how untested code ships |
| **Guest MVP before authentication** | The guest flow needs no accounts, gives an early demoable product, and exercises the whole parse → extract → score pipeline |
| **First free deployment early (Phase 6)** (was 19) | The biggest technical risk is free-tier RAM and cold starts (R8). Discover it in week 3, not week 12. |
| **ATS-style scoring split** | The Resume Quality Score ships with the guest MVP (Phase 5). The Job Match Score needs matching, so it ships with the gaps (Phase 11). |
| **Evaluation harness starts in Phase 4** | Thresholds and claims need labelled data. Retrofitting it later is painful. |
| **Fallback routing after AWS** (as suggested) | It needs both origins to exist |
| **Performance and cost optimisation merges into Phase 19** | It depends on real measurements from the deployed system |

## 2. Milestones

| Milestone | After phase | What you can demo |
|---|---|---|
| **M0 — Walking skeleton** | 1 | Three services talk to each other locally, CI is green |
| **M1 — Guest MVP (local)** | 5 | Upload → score → suggestions, without login |
| **M2 — Live guest demo** | 6 | Public URL anyone can try |
| **M3 — Accounts + resume management** | 8 | Register, upload, correct the profile |
| **M4 — Matching + gaps** | 11 | JD → semantic match → explained gaps + Job Match Score |
| **M5 — Interview intelligence** | 14 | Grounded questions, mock interview, evaluation |
| **M6 — Complete product** | 16 | Dashboard, hardened, E2E-tested |
| **M7 — AWS + switching** | 18 | AWS demo mode with automatic fallback |
| **M8 — Portfolio-ready** | 20 | Docs, evaluation report, video |

```mermaid
flowchart LR
    P0[0 Planning] --> P1[1 Skeleton+CI+Compose] --> P2[2 DB foundation+taxonomy]
    P2 --> P3[3 PDF ingestion] --> P4[4 Extraction+evals] --> P5[5 Quality score+guest flow]
    P5 --> P6[6 Free deploy spike]
    P5 --> P7[7 Auth] --> P8[8 Resume mgmt] --> P9[9 JD analysis]
    P9 --> P10[10 Embeddings+semantic match] --> P11[11 Gaps+Job Match Score]
    P10 --> P12[12 Knowledge base+RAG] --> P13[13 Question gen]
    P11 --> P13 --> P14[14 Mock interview] --> P15[15 Dashboard+admin+demo]
    P15 --> P16[16 Hardening+E2E] --> P17[17 AWS] --> P18[18 Router+fallback]
    P18 --> P19[19 Perf+cost+final eval] --> P20[20 Docs+portfolio]
    P6 -. findings feed .-> P10
```

---

## 3. Phases

Each phase lists: **Objective · Scope · Files affected · Dependencies · Tasks · Tests · Acceptance criteria**.

### Phase 0 — Planning and architecture (this phase)
- **Objective:** an approved specification.
- **Scope:** the 8 documents in `docs/`. No code.
- **Files:** `docs/*.md`.
- **Dependencies:** none.
- **Tasks:** write the specs. Resolve the open questions (PROJECT_SPEC §11). Mark the ADRs Accepted or changed.
- **Tests:** document review against the brief's checklist (§5 below).
- **Acceptance:** see §5 "Phase 1 (planning) acceptance criteria".

### Phase 1 — Repository, tooling, walking skeleton
- **Objective:** three runnable services wired together, with CI.
- **Scope:** monorepo layout, a hello endpoint in each service, the core API calling the AI service's `/health`, the SPA calling the core API, Compose for local, CI.
- **Files:** `frontend/` (Vite + Tailwind, placeholder routes, API client), `backend/` (Spring Boot: web, security deny-by-default, actuator, validation, JDBC readiness), `ai-service/` (FastAPI `/internal/health`, provider interfaces + fakes), `router/` (Worker skeleton + tests), `scripts/` (manual AWS placeholders, smoke test), `docker-compose.yml` + `docker-compose.dev.yml`, `.github/workflows/ci.yml`, `.gitignore`, `.env.example`, `.pre-commit-config.yaml` (gitleaks), root `README.md`, `LICENSE`.
- **Status:** implemented 2026-10-04. Docker Compose and CI are defined but were not executed on the development machine (no Docker). See README "Current status".
- **Dependencies:** Phase 0.
- **Tasks:**
  - Request-ID filter and propagation
  - JSON logging in both backends
  - RFC 9457 handler skeleton
  - `GET /api/v1/health` with `servedBy`
  - Dockerfiles (multi-stage, non-root)
  - Lint and format configuration (ESLint, Prettier, Spotless or Checkstyle, ruff)
- **Tests:** a smoke test per service. An integration test (core → AI health, using WireMock). CI runs all of them.
- **Acceptance:** `docker compose up` gives a page showing "API: UP, AI: UP". CI is green. gitleaks blocks a planted fake key in a test branch.

### Phase 2 — Database foundation and skill taxonomy
- **Objective:** migrations, the taxonomy, and the task and usage tables.
- **Scope:** Flyway V1–V3, `shared/taxonomy/skills.json` (about 400 skills, aliases, categories, parents), a repeatable seed migration, JPA entities for skill, task and usage, the Testcontainers base class.
- **Files:** `backend/src/main/resources/db/migration/*`, `backend/.../task/*`, `usage/*`, `shared/taxonomy/*`.
- **Dependencies:** Phase 1.
- **Tasks:** a taxonomy JSON schema with a validation script. Alias normalisation function (shared rules, documented). A task service (create, update, poll) with the stale sweeper.
- **Tests:** migrations apply on a clean DB. Taxonomy validation (no duplicate aliases, valid parents). Task state transitions.
- **Acceptance:** `mvn verify` runs the migrations against Testcontainers pgvector. The seed loads idempotently.

### Phase 3 — PDF ingestion and validation
- **Objective:** turn an uploaded PDF into text, sections and flags safely.
- **Scope:** AI service `/internal/v1/parse` (pdfplumber in a sandboxed subprocess, scanned, encrypted and empty detection, page limit, hidden-text detection, heading-based section detection). Core API multipart handling, magic-byte check, size limits, `FileStorage` interface plus `LocalFileStorage`, the `AiClient` with timeouts and a circuit breaker.
- **Files:** `ai-service/app/parsing/*`, `ai-service/app/api/parse.py`, `backend/.../aiclient/*`, `backend/.../storage/*`, `shared/contracts/ai-service.openapi.yaml`.
- **Dependencies:** Phase 2.
- **Tasks:** build the malicious-file test corpus (`ai-service/tests/fixtures/pdfs/`). Map parse errors to codes.
- **Tests:** unit tests on section detection with fixture resumes. Corpus tests (each bad file → expected code, within time and memory bounds). Contract tests between core and AI.
- **Acceptance:** every case in the error matrix for PDFs returns its specified code. No crash on the corpus. Parse of a 2-page resume < 2 s locally.

### Phase 4 — Structured extraction, LLM abstraction, evaluation harness v1
- **Objective:** extract entries and skills reliably, with grounding.
- **Scope:** deterministic extractor (dates, degrees, entries, taxonomy skill matching). `LLMProvider` with `fake` and `ollama` plus one hosted adapter (provider chosen, Q2). LLM extraction mode, merge logic, grounding filter, PII redaction. `evals/` with dataset v1 (10 resumes to start) and an extraction runner.
- **Files:** `ai-service/app/extraction/*`, `app/llm/*`, `app/prompts/extract_resume/v1.md`, `ai-service/evals/*`.
- **Dependencies:** Phase 3.
- **Tasks:** label the dataset (sections, entries, skills). Implement the metrics (precision, recall, F1, hallucination rate).
- **Tests:** unit tests for the skill matcher (word boundaries, "Go"/"C"/"R" edge cases, aliases). Grounding-filter tests (an invented skill is dropped). Redaction tests. Fake-provider tests of the LLM path, including the invalid-JSON repair path.
- **Acceptance:** `make eval-extraction` produces a dated report. Hallucination rate after the filter is 0 on the dataset. No network calls in the test suite.

### Phase 5 — Resume Quality Score and the guest flow (M1)
- **Objective:** the complete guest experience locally.
- **Scope:** scoring engine (PROJECT_SPEC §6.1) in the core API. Guest endpoints, the guest allowance mechanism (cookie and network hashes, global cap), Turnstile (toggle), result TTL purge. Frontend: landing page, upload, processing state, results, upsell panel, error messages, responsive layout.
- **Files:** `backend/.../scoring/*`, `guest/*`, `usage/*`. `frontend/src/features/guest/*`, `app/*`, `components/*`.
- **Dependencies:** Phase 4.
- **Tests:** unit tests per scoring check (table-driven, boundary values). Integration tests for the guest flow and the second attempt → 429. Frontend component tests (Vitest + Testing Library + MSW). First Playwright E2E: guest happy path plus the scanned-PDF error.
- **Acceptance:** a guest gets a score with an explanation for every lost point in ≤ 15 s locally. The second upload with the same cookie is refused. The PDF is verifiably not persisted (the test asserts the storage directory is empty).

### Phase 6 — First free deployment and resource spike (M2)
- **Objective:** a live URL, and real numbers for the free-tier risks.
- **Scope:** Neon project (pgvector enabled), free host services for the core API and the AI service, Vercel project, custom domain DNS on Cloudflare (if Q1 = yes), `api.<domain>` pointing directly at the free origin for now. Measure RSS memory, cold start and request latency.
- **Files:** `infra/` deploy notes, `docs/COST_AND_DEPLOYMENT.md` (update the verified free-tier facts), the release workflow.
- **Dependencies:** Phase 5.
- **Tests:** a smoke test script against the deployed URL. Verify that secrets are not in the bundle.
- **Acceptance:** the public guest flow works end-to-end. A memory report is recorded. The decision on host and embedding is confirmed or the fallback is triggered (ADR-008 and ADR-001). The cold-start UX shows a waking state, not an error.

### Phase 7 — Authentication and accounts
- **Objective:** secure registration, login, refresh, logout and reset.
- **Scope:** V5 migration, Spring Security configuration (deny by default), Argon2id, JWT issue and verify, refresh rotation with reuse detection, lockout, the password-reset flow through `EmailSender` (Mailpit), breached-password list, auth pages in the SPA, silent refresh, protected routes. Roles USER, DEMO and ADMIN.
- **Files:** `backend/.../auth/*`, `user/*`, `config/SecurityConfig`. `frontend/src/features/auth/*`, `lib/auth*`.
- **Dependencies:** Phase 5 (can run in parallel with Phase 6).
- **Tests:** the security tests in SECURITY §14 (tokens, lockout, reuse, enumeration-resistant responses). Integration tests for each auth endpoint.
- **Acceptance:** all auth security tests pass. Tokens never touch `localStorage` (checked by an E2E assertion). A refresh survives a page reload.

### Phase 8 — Resume management (M3)
- **Objective:** registered users store, review and correct resumes.
- **Scope:** V6 migration, `S3FileStorage` (LocalStack in tests), the resume processing task, versioning and the active resume, profile, correction and skill endpoints, score recompute on correction, download, delete with cascade and file deletion, quota checks. The SPA's resume pages.
- **Files:** `backend/.../resume/*`, `storage/S3FileStorage`, `frontend/src/features/resumes/*`.
- **Dependencies:** Phase 7.
- **Tests:** an IDOR test suite (parameterised over resume routes). Correction precedence (a rejected skill is not re-added on re-extraction). Quota enforcement under concurrency. The S3 integration with LocalStack.
- **Acceptance:** a user corrects a wrong skill and the score updates. Another user's resume ID → 404. Deleting removes the S3 object (verified).

### Phase 9 — Job Description analysis
- **Objective:** structured JD requirements.
- **Scope:** V7 migration, AI `/extract/job-description` (LLM with schema plus the deterministic taxonomy pass, required vs preferred cues such as "must", "nice to have", "plus"), JD endpoints, the correction UI, dedupe by hash. Add 15 labelled JDs to the eval dataset.
- **Files:** `ai-service/app/extraction/jd*`, `backend/.../jobdescription/*`, `frontend/src/features/jobs/*`.
- **Dependencies:** Phase 8.
- **Tests:** unit tests for requirement-level cue detection. Extraction eval on JDs. API validation tests (length, control characters).
- **Acceptance:** the eval report includes JD skill P/R/F1. The user can flip required and preferred.

### Phase 10 — Embeddings, chunking and semantic matching
- **Objective:** evidence-based semantic matching.
- **Scope:** V8 migration (`text_chunk`, indexes), AI `/embed`, chunking rules, embedding on resume and JD processing, re-embed on correction, the matching engine (exact → alias → taxonomy → semantic) in the core API, threshold calibration on labelled pairs.
- **Files:** `ai-service/app/embeddings/*`, `backend/.../matching/*`, the eval runner for matching.
- **Dependencies:** Phase 9, plus the Phase 6 spike findings.
- **Tests:** unit tests for the classifier with fixed vectors. Integration test of the pgvector query against Testcontainers. A test that refuses a mixed `embedding_model`. Matching eval (confusion matrix, macro-F1). A calibration script that writes the τ values.
- **Acceptance:** the τ values are calibrated and recorded in config and in `EVALUATION.md`. The "Spring REST" ↔ "Spring Boot REST APIs" example classifies as Matched or Partial with cited evidence.

### Phase 11 — Skill gaps and Job Match Score (M4)
- **Objective:** an explained match result.
- **Scope:** V9 migration, priority rules, the Job Match Score (PROJECT_SPEC §6.2) with redistribution, result caching by fingerprint, match endpoints, the SPA's match and gap views (with an evidence excerpt per skill).
- **Files:** `backend/.../matching/*`, `scoring/JobMatch*`, `frontend/src/features/matching/*`.
- **Dependencies:** Phase 10.
- **Tests:** table-driven scoring tests including redistribution edge cases (no preferred skills, no education requirement). Priority-rule tests. Cache hit → no quota charge.
- **Acceptance:** every gap row has an explanation. The score breakdown sums correctly. The Spearman correlation against hand rankings is reported (no target).

### Phase 12 — Knowledge base and retrieval layer
- **Objective:** grounded context retrieval.
- **Scope:** V10 migration, self-authored knowledge notes (40–60 topics, Q9) in `ai-service/knowledge/`, an ingestion command, the HNSW partial index, a retrieval service (topic → queries → top-k across corpora → context bundle), a labelled retrieval set.
- **Files:** `backend/.../matching/retrieval/*` (or `rag/`), `ai-service/knowledge/*`, `evals/retrieval*`.
- **Dependencies:** Phase 10.
- **Tests:** retrieval returns only the requesting user's chunks (security). Recall@4 and MRR are reported. Re-ingestion is idempotent.
- **Acceptance:** the retrieval eval report exists. A cross-user leakage test passes.

### Phase 13 — Interview question generation
- **Objective:** personalised, cited questions.
- **Scope:** V11 migration (interview tables), topic selection, AI `/generate/questions` with versioned prompts, citation and invented-fact validation, dedupe, the session-generation task, the preparation-mode UI.
- **Dependencies:** Phases 11 and 12.
- **Tests:** validator unit tests (bad citation → rejected, a question that claims a missing skill as experience → rejected). Fake-provider integration test. Question-quality eval (50-sample human rating sheet) and the RAG ablation.
- **Acceptance:** citation validity is 100% on stored questions. No question asserts experience absent from the cited chunks (eval check). The ablation result is documented, whichever way it comes out.

### Phase 14 — Mock interview and answer evaluation (M5)
- **Objective:** the answer → feedback loop.
- **Scope:** the mock flow (one question at a time, hidden expected points), sync evaluation with a 30 s timeout and retry endpoint, follow-up generation, the session summary, the short-answer deterministic path.
- **Files:** `ai-service/app/evaluation/*`, `backend/.../interview/*`, `frontend/src/features/interviews/*`.
- **Dependencies:** Phase 13.
- **Tests:** a consistency eval (5 repeats → std-dev), contrastive gold vs flawed pairs, injection pairs. API tests for ordering rules and the attempt limits.
- **Acceptance:** the consistency report exists with measured numbers. Injection pairs show no meaningful score change (tolerance set before running). A timeout leaves the answer saved and retryable.

### Phase 15 — Dashboard, analytics, admin, demo account
- **Objective:** the progress view and operational visibility.
- **Scope:** dashboard summary and trends endpoints and UI (Recharts with accessible table fallbacks). Interview Readiness with an insufficient-data state. Admin health and metrics (aggregates only). DEMO seed data (synthetic) with a nightly reset job. The `/usage/me` UI.
- **Dependencies:** Phase 14.
- **Tests:** aggregation queries against fixtures. Admin endpoints contain no PII (a test asserts the response field allow-list). DEMO restrictions.
- **Acceptance:** the dashboard renders at 360 px and desktop widths. Admin metrics show per-day LLM calls and estimated cost.

### Phase 16 — Security hardening and end-to-end tests (M6)
- **Objective:** confidence before going public with accounts.
- **Scope:** walk the ASVS L1 checklist. CSP and security headers. Rate-limit tuning. The full upload corpus in CI. ZAP baseline scan. Dependency audit. Full Playwright suites (guest and registered journeys, on mobile and desktop viewports). An accessibility check (axe).
- **Dependencies:** Phase 15.
- **Acceptance:** every test listed in SECURITY §14 is automated and green. No high or critical dependency findings. Both E2E journeys pass in CI.

### Phase 17 — AWS demo environment
- **Objective:** a working AWS mode, documented, with no idle cost apart from EBS.
- **Scope:** S3 bucket hardening (the free mode starts using it if it hasn't already). IAM role and scoped user. SSM parameters. EC2 with Docker, Compose and Caddy (Cloudflare origin certificate). Security group restricted to Cloudflare ranges. CloudWatch agent and alarms. AWS Budgets. `aws-demo-up.sh` and `aws-demo-down.sh`. IAM policy JSON files committed (no secrets).
- **Files:** `infra/aws/*`, `infra/aws/compose.aws.yml`, `infra/caddy/Caddyfile`, `docs/` AWS runbook.
- **Dependencies:** Phase 16.
- **Tests:** the smoke script against the AWS origin. An IAM check (an attempt to read another bucket prefix is denied). Stopping the instance shows no running resources apart from EBS and S3 (checked via the CLI).
- **Acceptance:** cold `up` to healthy in < 5 min. `down` leaves nothing billing hourly. A budget alarm test notification is received.

### Phase 18 — Edge router and fallback (M7)
- **Objective:** automatic AWS → free fallback with no automatic EC2 start.
- **Scope:** the Cloudflare Worker (health cache, hysteresis, origin header, fixed origin allow-list, `X-Served-By`), the origin-auth filter enforced on both origins, the drain endpoint, SPA retry of idempotent GETs.
- **Files:** `router/*`, `backend/.../config/OriginAuthFilter`.
- **Dependencies:** Phase 17.
- **Tests:** Worker unit tests (Miniflare or Vitest): AWS up → AWS, AWS timeout → free, flapping is suppressed. Manual drill: start AWS → traffic moves. Run down → traffic returns to free with zero failed user-visible requests during a drained stop. Direct origin access without the header → 403.
- **Acceptance:** the drill is documented with screenshots. The Worker code contains no AWS SDK or credentials (code review checklist item).

### Phase 19 — Performance, cost optimisation, final evaluation run
- **Objective:** a measured, tuned system.
- **Scope:** profile the slow paths. Tune the JVM, pool sizes and prompt token counts. Verify cache hit rates. Run the full evaluation suite on the production model and publish `docs/EVALUATION.md`. Review the LLM cost per user action.
- **Acceptance:** NFR latency budgets are met or the misses are documented with their causes. The cost per action is documented.

### Phase 20 — Documentation and portfolio (M8)
- **Objective:** an interview-ready project.
- **Scope:** README (Problem → Solution → Architecture → Technologies → AI pipeline → Deployment → Results → Limitations), architecture and DB diagrams, API docs link, screenshots, demo video (AWS mode and the fallback drill), setup guide, env var reference, testing, security, AWS and free deployment docs, known limitations, and an "interview talking points" page.
- **Acceptance:** a fresh clone reaches a running local system by following the README alone (tested on a clean machine or VM).

---

## 4. Testing strategy (applies to every phase)

| Layer | Tools | Scope |
|---|---|---|
| Frontend unit and component | Vitest, React Testing Library, MSW | Components, hooks, API error mapping, polling logic |
| Backend unit | JUnit 5, AssertJ, Mockito | Scoring, gap classification, priority rules, validators, quota logic |
| Backend integration | Spring Boot Test, Testcontainers (pgvector), LocalStack, WireMock (AI service) | Repositories, migrations, security chain, storage, AI client resilience |
| Architecture rules | ArchUnit | Controllers don't touch repositories directly. No native SQL concatenation. Package boundaries. |
| AI service | pytest, the `fake` provider, fixture PDFs | Parsing, extraction, grounding, redaction, validators, prompt rendering |
| Contract | OpenAPI-based contract tests (schemathesis against the AI service, plus generated client compile checks) | Core ↔ AI compatibility |
| E2E | Playwright (desktop and mobile viewports) | Guest journey. Registered journey: login → resume → JD → match → gaps → interview → evaluation. |
| Security | See SECURITY §14 | IDOR, auth, uploads, rate limits, injection |
| AI quality | `ai-service/evals` (manual, budgeted) | Metrics in ARCHITECTURE §5.8 |

Coverage target: **≥ 80% line coverage on `scoring/`, `matching/`, `auth/` and `extraction/`** (the logic that matters). The global number is not gamed.

---

## 5. Phase 1 (planning) acceptance criteria

The planning phase is complete when:

1. [ ] All 8 documents exist and are internally consistent (names of scores, tables, endpoints and env vars match across docs).
2. [ ] Every numbered section of the original brief (1–39) is addressed or explicitly marked out of scope.
3. [ ] The contradictions table (PROJECT_SPEC §2) has been reviewed and each resolution accepted or changed by you.
4. [ ] Open questions Q1–Q10 are answered. At minimum, **Q1 (custom domain), Q2 (LLM provider shortlist), Q3 (Cloudflare)** are answered before Phase 1 starts.
5. [ ] Every ADR is marked Accepted, or amended.
6. [ ] The scoring models (§6 of PROJECT_SPEC) are accepted as v1, with the understanding that thresholds are recalibrated in Phases 10 and 11.
7. [ ] Free-tier assumptions are listed as "to verify in Phase 6".
8. [ ] No source code, migrations, cloud resources or API credits were created or used.
9. [x] The old draft `../PROJECT_SPEC.md` is archived at `docs/archive/PROJECT_SPEC_v1_SUPERSEDED.md`, so there is one source of truth.
