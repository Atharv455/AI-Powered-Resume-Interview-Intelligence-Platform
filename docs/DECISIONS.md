# Architecture Decision Records

Format per decision: **Problem → Requirement → Options → Selected → Reason → Trade-offs → Cost**.
Status values: *Proposed* (awaiting your approval) · *Accepted* · *Superseded*. All entries below are **Proposed** until Phase 1 sign-off.

| ID | Decision | Selected |
|---|---|---|
| ADR-001 | Overall service shape | SPA + Spring Boot core API + stateless Python AI service |
| ADR-002 | Frontend | React + Vite + Tailwind + TanStack Query |
| ADR-003 | Core backend | Java 21 + Spring Boot 3 |
| ADR-004 | AI service | Python 3.12 + FastAPI, stateless, no DB access |
| ADR-005 | Authentication | Spring Security + short JWT + rotating refresh cookie |
| ADR-006 | Database and hosting | One shared managed PostgreSQL (Neon, provisional); no RDS |
| ADR-007 | Vector storage | pgvector in the same database |
| ADR-008 | Embedding model | Local ONNX small model, pinned, same in every environment |
| ADR-009 | LLM provider | Provider abstraction: fake / Ollama / hosted |
| ADR-010 | Extraction approach | Hybrid deterministic + LLM, with grounding filter and taxonomy |
| ADR-011 | Scoring | Deterministic, versioned, two separate scores |
| ADR-012 | Guest limit | Cookie token + rotating network hash + Turnstile + global cap |
| ADR-013 | Async work | DB-backed task table + in-process executor |
| ADR-014 | Redis | Not used (for now) |
| ADR-015 | File storage | `FileStorage` abstraction; one private S3 bucket for both environments |
| ADR-016 | PDF parser | pdfplumber (MIT) |
| ADR-017 | Packaging and deployment | Multi-arch Docker images on GHCR; Compose on EC2 |
| ADR-018 | Environment switching | Cloudflare Worker router with health-based fallback |
| ADR-019 | Secrets | Env vars; SSM on AWS; gitleaks |
| ADR-020 | API errors | RFC 9457 Problem Details with stable codes |
| ADR-021 | Observability | JSON logs + request IDs + Actuator + DB-backed metrics; CloudWatch on AWS |
| ADR-022 | Repository | Monorepo |
| ADR-023 | JD file upload | Deferred (paste only) |
| ADR-024 | Bot protection | Cloudflare Turnstile |
| ADR-025 | Email | Pluggable SMTP/API sender; Mailpit locally |

---

## ADR-001 — Overall service shape

- **Problem:** The system needs secure CRUD, auth and transactions, and also NLP work: PDF layout parsing, embeddings, LLM orchestration and evals.
- **Requirement:** Demonstrate full-stack and AI engineering. Run on free tiers. Every component needs a real purpose.
- **Options:**
  1. Spring Boot monolith with Spring AI or LangChain4j and PDFBox.
  2. Python monolith (FastAPI for everything).
  3. Spring Boot core plus a stateless Python AI service.
- **Selected:** 3.
- **Reason:** Python's ecosystem for layout-aware PDF extraction, local ONNX embeddings and eval tooling is clearly stronger. Spring Security and JPA give a well-structured, typed core, and Java backend work is a stated learning goal. The boundary is meaningful: *perception* (AI service, stateless, replaceable) vs *decision and state* (core API).
- **Trade-offs:** Two deployables. An extra network hop. A contract to keep in sync (mitigated by an OpenAPI contract and contract tests). On free hosting, two services sleep and wake independently (mitigated by a parallel warm-up, see COST_AND_DEPLOYMENT §4). Option 1 would halve hosting effort, and it stays the fallback if the free tier cannot host two services.
- **Cost:** Two free-tier services instead of one. On EC2 both share one instance, so there is no extra cost.

## ADR-002 — Frontend stack

- **Problem:** A responsive dashboard with polling of async tasks, forms, charts and a public landing page.
- **Options:** React + Vite SPA, Next.js, Angular.
- **Selected:** React 18+ + Vite + TypeScript + Tailwind + TanStack Query + React Router + React Hook Form + Zod + Recharts.
- **Reason:** No server rendering is needed. The landing page is a static route and SEO is secondary. A static SPA deploys free on Vercel and keeps the backend the single source of logic. TanStack Query handles caching, retries and polling, which are core to the task model. Zod schemas mirror API validation for UX.
- **Trade-offs:** Landing-page SEO is weaker than with SSR (acceptable). More client-side state handling.
- **Cost:** $0 (Vercel Hobby, static).

## ADR-003 — Core backend: Java 21 + Spring Boot 3

- **Problem:** Auth, RBAC, transactions, validation and quotas need a mature framework.
- **Options:** Spring Boot, Node/NestJS, FastAPI only.
- **Selected:** Spring Boot 3 on Java 21 (virtual threads for blocking AI calls), Maven, Flyway, Spring Data JPA plus `JdbcClient` for vector SQL, Bucket4j, Resilience4j, springdoc-openapi.
- **Reason:** Strong security framework, industry relevance for interviews, and a learning goal.
- **Trade-offs:** The JVM memory footprint (~250–350 MB tuned) is tight on free tiers. Slower cold start (~10–30 s). Mitigations: `-XX:MaxRAMPercentage`, lazy init where safe, a CDS archive. GraalVM native image was considered and rejected for now because of build complexity with Hibernate and reflection.
- **Cost:** $0 beyond hosting.

## ADR-004 — AI service: Python 3.12 + FastAPI, stateless

- **Selected:** FastAPI + Pydantic v2 + uvicorn, with no database credentials.
- **Reason:** Pydantic is a natural fit for JSON-schema LLM outputs. Async I/O suits LLM calls. Keeping it stateless makes it horizontally replaceable and keeps one system of record.
- **Alternative rejected:** giving the AI service read access to the DB so it runs retrieval itself. That saves one hop but creates two writers or readers of one schema, plus coupled migrations.
- **Trade-offs:** The core API sends context bundles over HTTP, a few KB each, which is negligible.
- **Cost:** $0.

## ADR-005 — Authentication: Spring Security + JWT vs Firebase Authentication

- **Problem:** Registered users need secure accounts that work identically in both environments.
- **Requirement:** Security, complexity, learning value, deployment, maintainability, cost.

| Criterion | A. Firebase Auth | B. Spring Security + JWT |
|---|---|---|
| Security out of the box | **Strong:** managed hashing, resets, email verification, optional MFA, anomaly protection | Depends on the implementation, so the risk of mistakes is real |
| Complexity | Low for login. Medium for integration (verify ID tokens in Spring, map users into our DB, two identity stores). | Medium: hashing, tokens, rotation, reset, lockout |
| Learning value | Low. The interesting parts are hidden. | **High.** These are exactly the concepts interviewers ask about. |
| Deployment | Needs a Firebase project and service-account credentials in both environments | Nothing extra. One secret. |
| Maintainability | Vendor SDK and console config live outside the repo | All in code, all tested |
| Cost | Free at this scale | Free. An email provider is needed for resets (free tier). |
| Data ownership | Identities live at Google, with the user mapping in our DB | Single source in our DB, so account deletion cascades in one place |

- **Selected:** **B.** Short-lived JWT access token (in memory) plus an opaque rotating refresh token (HttpOnly cookie, hashed in the DB, reuse detection), Argon2id hashing.
- **Reason:** Learning and interview value, a single identity store in the shared DB (important for environment switching), no vendor coupling. The security gap compared with Firebase is closed by following SECURITY.md §2 and testing it.
- **Trade-offs:** More code to get right. No MFA or social login in the MVP. If the security tests in Phase 7 cannot be made to pass robustly, Firebase is the documented fallback, and the token verification layer is the only part that changes.
- **Cost:** $0.

## ADR-006 — Database and hosting

- **Problem:** Both environments must see the same users and data.
- **Options:**
  1. A separate DB per environment.
  2. RDS in AWS, used by both environments.
  3. One managed Postgres outside AWS (Neon / Supabase / Render Postgres), used by both.
  4. Postgres in a container on EC2.
- **Selected:** 3 with **Neon** (provisional, re-verify in Phase 6), in an AWS region that matches EC2 (Neon runs on AWS regions), so latency from EC2 is low.
- **Reason:** Option 1 splits user data, so switching would break accounts. Options 2 and 4 make the free environment depend on AWS being on, which contradicts the brief. RDS also bills continuously, and a stopped RDS instance auto-starts after 7 days. Neon supports pgvector, scales to zero, and has a free tier. Supabase's free projects pause after a week of inactivity and need manual restore, which is bad for an idle portfolio. Render's free Postgres has historically expired after a limited period.
- **Trade-offs:** The DB is a third-party dependency for both environments, and the "AWS demo" is not 100% AWS. That is a deliberate choice, and it makes a good interview discussion. Neon cold start adds roughly hundreds of ms after idle. Storage is limited to the free quota (well above the estimated <100 MB for this project).
- **Cost:** $0. RDS would cost something while running and has a 12-month free tier only for eligible new accounts.

## ADR-007 — Vector storage: pgvector vs alternatives

| Criterion | **pgvector** | Chroma | Qdrant / Pinecone (managed) |
|---|---|---|---|
| Extra service to host | No | Yes (or embedded, which breaks with multiple instances) | Yes, an external vendor |
| Transactional consistency with relational data | **Yes.** Deleting a resume deletes its vectors in the same transaction. | No. Two stores to keep in sync, and erasure must hit both. | No |
| Filtering by owner | Plain SQL `WHERE resume_id = ?`, exact | Metadata filters | Payload filters |
| Scale fit | Excellent up to millions of vectors | Good | Overkill |
| Free-tier fit | Included in managed Postgres | Needs its own host and memory | Free tiers exist but add a vendor |

- **Selected:** pgvector. Exact scans for per-user data, HNSW for the global knowledge base (see DATABASE_DESIGN §3.4).
- **Trade-offs:** Fewer vector-specific features (hybrid search and re-ranking are built by hand if needed). Vector load sits on the same DB, which is negligible at this scale.
- **Cost:** $0.

## ADR-008 — Embedding model

- **Problem:** Embeddings must be comparable across environments and over time, cheap, and private enough.
- **Options:**
  1. Local `sentence-transformers` (PyTorch).
  2. Local ONNX via `fastembed` (e.g. `BAAI/bge-small-en-v1.5`, 384-dim, quantised).
  3. A hosted embedding API.
- **Selected:** 2, pinned model and version, stored per vector row.
- **Reason:** No per-call cost, no third-party exposure of resume text for embeddings, deterministic, works offline. ONNX avoids PyTorch's ~700 MB+ footprint, which matters on 512 MB free instances. A small model is enough for short skill and requirement phrases.
- **Trade-offs:** Lower quality than large hosted models (measured in evals). Memory risk on the free tier remains. **Spike in Phase 6.** If it does not fit, switch *both* environments to a hosted embedding API (one config change plus a re-embed job). A model must never differ between environments.
- **Cost:** $0, about 150–250 MB of RAM.

## ADR-009 — LLM provider abstraction

- **Problem:** Avoid lock-in, and keep tests free and deterministic.
- **Selected:** `LLMProvider` protocol with `complete_json(...)`. Implementations: `fake` (tests and CI), `ollama` (local development), and hosted adapters (Anthropic, Gemini, OpenAI-compatible such as Groq). Selected by `LLM_PROVIDER` and `LLM_MODEL`. Prompts are versioned files.
- **Reason:** Provider choice depends on cost and free-tier availability, which change. The abstraction is genuinely exercised (fake in CI, Ollama locally, hosted in prod).
- **Trade-offs:** Lowest-common-denominator features. Structured output support differs per provider, so the adapter normalises it (native JSON-schema mode where available, otherwise a JSON instruction plus validation and repair). Small local models produce weaker JSON, which is fine for development but not representative of quality, so evals run on the production model.
- **Cost:** Development $0. Production is bounded by quotas and the daily budget breaker. The provider is chosen in Phase 4 (Q2) after checking current pricing.

## ADR-010 — Extraction: hybrid with grounding

- **Selected:** Deterministic rules plus a curated skill taxonomy as the baseline (always available, used for guests). LLM extraction for registered users, merged with the baseline. A grounding filter on all outputs. User corrections override everything.
- **Reason:** Guest analysis stays free of LLM cost. Degradation is graceful when the LLM is down. Hallucinated skills are filtered mechanically, not by trusting the prompt.
- **Trade-offs:** The taxonomy needs curation (about 400 skills to start). Rules miss unusual layouts, which the user-correction UI covers.

## ADR-011 — Scoring: deterministic, versioned, two scores

- **Selected:** Resume Quality Score (JD-independent) and Job Match Score (ATS-style, JD-specific). Pure functions in the core API, weights in config, `scoring_version` stored. Spec in PROJECT_SPEC §6.
- **Reason:** Resolves the guest-vs-JD contradiction (R1). Explainable, reproducible, unit-testable, and immune to prompt injection.
- **Trade-offs:** Rules are less nuanced than an LLM's holistic judgment. The weights are heuristics, and this is stated in the UI.

## ADR-012 — Guest limit mechanism

| Option | Verdict |
|---|---|
| Client counter (`localStorage`) | Rejected. Trivially bypassed. |
| Signed or opaque cookie only | Weak alone. Cleared easily. |
| Raw IP limit | Rejected. Stores personal data, and NAT blocks a whole campus or office. |
| Browser fingerprinting | Rejected. Privacy-invasive, conflicts with the brief. |
| Email or phone required | Rejected. That is registration under another name. |
| **Opaque cookie (HMAC-stored) + daily-rotating hashed network allowance (N=3) + Turnstile + global daily cap** | **Selected** |

- **Trade-offs:** Determined users get a few extra analyses. That is accepted because a guest analysis has near-zero marginal cost (no LLM). The semantics are documented as "one per browser, a few per network per day".
- **Cost:** $0.

## ADR-013 — Async work

- **Options:** Synchronous long requests; a message broker (RabbitMQ or SQS); a DB task table with an in-process executor.
- **Selected:** DB `task` table, a bounded `ThreadPoolTaskExecutor` (or virtual threads with a semaphore), client polling, and a stale-task sweeper.
- **Reason:** Long calls (10–30 s) behind proxies and cold starts should not hold HTTP connections. Cloudflare limits origin responses to about 100 s. Task state in the shared DB survives router switches. No broker to host.
- **Trade-offs:** A task running on an instance that dies is marked FAILED, not resumed. There is no fan-out across instances, which is fine at one instance.
- **Cost:** $0.

## ADR-014 — Redis

- **Candidate uses:** rate limiting, caching, a queue.
- **Decision:** **Not used.** Rate limits are per-instance in memory (one active instance). Result caching lives in Postgres through unique keys (`resume_score`, `match_result`). Tasks live in Postgres.
- **Revisit when:** more than one API replica serves traffic at once, or measured DB load from caching appears.
- **Cost saved:** one more service to host and secure.

## ADR-015 — File storage

- **Selected:** a `FileStorage` interface (`put`, `get` stream, `delete`) with `LocalFileStorage` (development) and `S3FileStorage` (both deployed environments, **one private bucket**). The EC2 instance role and the free host's scoped IAM user both access it. Guest files are never stored. Integration tests use LocalStack or MinIO.
- **Alternatives:** DB `bytea` (bloats the DB and its free quota, and backups); a separate store per environment (breaks switching); Cloudflare R2 (S3-compatible, free egress, which is a fine drop-in through the same interface and the cleanest choice if AWS credits run out).
- **Trade-offs:** The free environment depends on AWS S3 and holds one long-lived scoped key.
- **Cost:** A few MB of PDFs cost cents or less per month.

## ADR-016 — PDF parser

- **Options:** PyMuPDF (fast, excellent, but **AGPL-3.0**); pdfplumber / pdfminer.six (MIT); pypdf (BSD, weaker layout information); Apache PDFBox in Java.
- **Selected:** pdfplumber.
- **Reason:** It provides character-level font, size and colour, which hidden-text and heading detection need. Its permissive licence keeps the repo MIT-licensable. AGPL would require releasing the network service's source under AGPL terms, which is possible for an open repo but restricts future use.
- **Trade-offs:** Slower than PyMuPDF (fine for ≤ 5 pages).

## ADR-017 — Packaging and deployment

- **Selected:** One Dockerfile per service (multi-stage, non-root, slim base). GitHub Actions builds **multi-arch** (amd64 and arm64) images on tags and pushes them to **GHCR**. EC2 runs `compose.aws.yml`. The free host pulls the same image tags.
- **Reason:** One artefact for every environment. Multi-arch allows Graviton (`t4g`), which is cheaper per hour. GHCR is free for public images and works with any host. ECR would tie the free host to AWS credentials.
- **Rejected:** ECS/Fargate (more cost and complexity for one instance), EKS (far more than needed), Elastic Beanstalk (hides the learning).

## ADR-018 — Environment switching (AWS ↔ free)

- **Problem:** Prefer AWS when it is running, fall back to free automatically, and **never** start EC2 automatically.
- **Options:**

| Option | Pros | Cons |
|---|---|---|
| A. Manual: change `VITE_API_BASE_URL` and redeploy | Simplest | Rebuild per switch, no fallback |
| B. Client-side probe (SPA probes an ordered list of backends) | No extra infrastructure | Each browser waits on a timeout when AWS is off. Cookies and CORS across two API hosts. Logic in the client. |
| C. DNS switch (scripted CNAME change) | Simple, clean | Not automatic. Cached by TTL. |
| D. **Cloudflare Worker router at `api.<domain>`** | One stable API URL, first-party cookies, central health cache, fallback in about 1 s, free tier | Needs a custom domain on Cloudflare and one small extra component |
| E. Paid load balancer with health checks (Cloudflare LB or AWS ALB) | Production-grade | Monthly cost. An ALB also bills while EC2 is stopped. |

- **Selected:** **D**, with **C** used inside it: the `aws-demo-up` script updates the AWS origin DNS record to the new public IP. If Q1 (custom domain) is declined, fall back to **A**.
- **Safety property:** the Worker has **no AWS credentials**. It can only observe health. EC2 starts only when the developer runs `scripts/aws-demo-up.sh` locally with their own credentials.
- **Limitations and security implications:**
  - Up to the health TTL (30 s) of failed requests right after EC2 stops. Mitigated by running `aws-demo-down` to flip a "drain" flag first (the origin starts failing readiness, the router moves away), and by the SPA retrying idempotent GETs once.
  - Non-idempotent requests in flight are not retried automatically. Idempotency keys make a user retry safe.
  - Both environments share the JWT key and DB credentials, so a compromise of either environment compromises both.
  - Origins must reject traffic that bypasses the router (`X-Origin-Auth`, plus the Cloudflare-IP security group on AWS).
  - The router must only forward to its two hard-coded origins, never to a URL taken from the request (no open proxy).
  - Flapping is prevented by hysteresis: 2 consecutive failures to mark down, 1 success to mark up, plus the TTL.
- **Cost:** $0 (Worker free tier). A domain costs about $10/year unless obtained free.

## ADR-019 — Secrets

See SECURITY §9. `.env.example` is committed. Platform secret stores are used for hosts. SSM Parameter Store SecureString on AWS (standard tier, free). gitleaks pre-commit and CI. Cost $0.

## ADR-020 — API error format

RFC 9457 Problem Details with a stable machine `code`, user-safe `detail` and `requestId`. The SPA maps `code` to messages. Rejected alternative: ad-hoc `{error: "..."}` shapes. Cost $0.

## ADR-021 — Observability

- **Selected:** JSON structured logs, request-ID propagation, Actuator health, Micrometer in-process, admin metrics from DB tables (`ai_call`, `task`, `usage_record`). CloudWatch Logs and alarms only in AWS mode. Sentry is optional and off by default.
- **Rejected:** a Prometheus and Grafana stack. Hosting it costs more than the app. It can be shown locally with Compose as an optional profile if desired.
- **Cost:** $0 within free quotas.

## ADR-022 — Repository: monorepo

- **Selected:** one repository with `frontend/`, `backend/`, `ai-service/`, `router/`, `scripts/`, `shared/` (later), `infra/` (later), `docs/`. CI runs each service as an independent job; path filters can be added once CI time matters.
- **Reason:** One place for interviewers to read. Atomic changes to the contract and both sides. Shared taxonomy and contracts.
- **Trade-offs:** CI configuration is slightly more complex.

## ADR-023 — JD file upload deferred

Paste-only in the MVP (R10). A PDF JD can reuse the resume parser later at low cost. DOCX would need another parser and adds attack surface.

## ADR-024 — Bot protection: Cloudflare Turnstile

Free, privacy-preserving (no image puzzles, no ad tracking), simple server-side verification. Applied to guest upload and registration only. Toggle `TURNSTILE_ENABLED` (off in local development and tests). Alternative: hCaptcha or reCAPTCHA (more tracking, worse UX).

## ADR-025 — Email delivery

`EmailSender` interface. Mailpit (SMTP capture) locally. A free-tier transactional provider in deployed environments (decision Q5). Without a configured provider, password reset is disabled and the UI says so, rather than failing silently.
