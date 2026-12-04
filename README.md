# AI-Powered Resume & Interview Intelligence Platform

A career-intelligence web application that will tell a candidate how strong their resume is, how well it fits a job description, which skills are missing, and how ready they are for the interview. Scores come from transparent, versioned rules, and AI output is validated against the candidate's own resume.

> **Status: In Development. Phase 1 of 20 complete: repository foundation and service skeleton only.**
> Product functionality (resume analysis, matching, interview practice) is **not implemented yet**.
> See [Project status](#project-status).

## Overview

An AI-powered career intelligence platform that analyzes resumes, matches candidates with job descriptions, identifies skill gaps, and generates grounded interview preparation using semantic search and AI.

Planned user journey:

```
Landing page → Upload resume → Guest basic analysis → Results
  → Register / Login → Career intelligence dashboard
  → Resume analysis → Job description matching → Skill-gap analysis
  → Interview questions → Mock interview → Answer evaluation → Progress / history
```

## Problem Statement

Candidates, especially students and early-career engineers, rarely know why a resume is weak, how well it fits a specific job, or what they will be asked in the interview. Keyword-only resume checkers miss equivalent skills ("Spring REST" vs "Spring Boot REST APIs"). Generic AI chat tools give confident feedback that is not tied to the candidate's actual resume, and they can invent experience the candidate does not have.

## Solution

A platform where:

- **Scores are deterministic.** The Resume Quality Score (job-independent) and the Job Match Score (job-specific) come from versioned, explainable rules, not from an LLM. Every lost point has an explanation.
- **Matching is semantic and evidence-based.** Exact, alias and taxonomy matches are combined with embedding similarity in PostgreSQL/pgvector. Every "matched" claim points to the resume text that supports it.
- **The LLM does language work only.** That means extraction, question writing and answer feedback. Its output is schema-validated and checked against the source text before anyone sees it.
- **Interview preparation is grounded.** Questions cite the resume, project or job-description chunks they rely on. Questions about missing skills are phrased as job-specific, never as if the candidate had that experience.

This is more than an LLM wrapper. See [PROJECT_SPEC §1](docs/PROJECT_SPEC.md).

## Architecture

```
            React SPA (Vercel)
                    │  one stable API URL: https://api.<domain>
                    ▼
        Cloudflare Worker router ── observes AWS health only; has NO AWS credentials
           │                  │
   AWS backend (EC2)     Free backend (container host)
   started MANUALLY      always available
           │                  │
           └──── Spring Boot core API ────┐
                        │                 │
                FastAPI AI service   PostgreSQL + pgvector
                (internal only)           │
                                     S3 (private objects)
```

- **Frontend:** React, Vite, Tailwind CSS. It knows a single API URL and never knows whether AWS or the free backend is serving.
- **Core API:** Spring Boot 3 on Java 21. It owns authentication, business rules, scoring and all database access.
- **AI service:** Python FastAPI. It is stateless and internal, and will handle PDF parsing, extraction, embeddings and LLM calls behind provider interfaces.
- **Router:** a Cloudflare Worker. It sends traffic to AWS when AWS is healthy and to the free backend otherwise. **It can never start EC2.** EC2 starts only when a person runs `scripts/aws-demo-up`.

This is deliberately a **two-service backend** (core API plus a stateless AI service), not a microservice architecture. The separation keeps Python-only AI tooling out of the JVM and lets the AI service be replaced, scaled or mocked independently (ADR-001).

Full design: [docs/](docs/). Start with [PROJECT_SPEC](docs/PROJECT_SPEC.md) and [ARCHITECTURE](docs/ARCHITECTURE.md). Decisions are in [DECISIONS](docs/DECISIONS.md) and the plan is in [DEVELOPMENT_ROADMAP](docs/DEVELOPMENT_ROADMAP.md).

### Repository layout

| Path | Contents |
|---|---|
| `frontend/` | React SPA: landing page, placeholder routes, API client |
| `backend/` | Spring Boot core API: health endpoints, security baseline, AI-service client |
| `ai-service/` | FastAPI service: `/internal/health`, LLM, embedding and document-parser interfaces with fake providers |
| `router/` | Cloudflare Worker routing logic and tests (not deployed) |
| `scripts/` | `aws-demo-up` / `aws-demo-down` (manual, placeholders), `smoke-test` |
| `docs/` | Specification and architecture documents |

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React, TypeScript, Vite, Tailwind CSS, React Router, Vitest |
| Core API | Java 21, Spring Boot 3, Spring Security, JWT (planned, Phase 7), Maven |
| AI service | Python 3.12, FastAPI, Pydantic, pytest, ruff |
| Data | PostgreSQL, pgvector (Phase 2 onwards), AWS S3 (Phase 8) |
| Edge | Cloudflare Worker (TypeScript) |
| Packaging and CI | Docker, Docker Compose, GitHub Actions, gitleaks |
| Hosting (planned) | Vercel (frontend), AWS EC2 (demo mode), a free container host (normal mode) |

## Core Features

| Feature | Status |
|---|---|
| Three-service walking skeleton (SPA → core API → AI service) with health and readiness checks | **Implemented** |
| Request-ID propagation, JSON logs, RFC 9457 error responses | **Implemented** |
| Deny-by-default security and exact-origin CORS | **Implemented** |
| Router logic with health-checked AWS → free fallback | **Implemented** (unit-tested, not deployed) |
| Database schema and skill taxonomy | Planned: Phase 2 |
| Resume PDF parsing and validation | Planned: Phase 3 |
| Skill extraction with grounding filter | Planned: Phase 4 |
| Resume Quality Score and guest analysis | Planned: Phase 5 |
| Authentication and accounts | Planned: Phase 7 |
| Resume management | Planned: Phase 8 |
| Job description analysis | Planned: Phase 9 |
| Semantic similarity (pgvector) | Planned: Phase 10 |
| Skill-gap analysis and Job Match Score | Planned: Phase 11 |
| Grounded, resume/project-based interview questions | Planned: Phases 12–13 |
| Mock interview and answer evaluation | Planned: Phase 14 |
| Candidate dashboard, progress history, usage limits UI | Planned: Phase 15 |

Full requirements: [PROJECT_SPEC §4](docs/PROJECT_SPEC.md).

## AI Architecture

Planned pipelines (design in [ARCHITECTURE §5](docs/ARCHITECTURE.md)):

1. **Ingestion:** validate the PDF (magic bytes, size, pages, encryption), extract text with `pdfplumber` in a sandboxed subprocess, detect sections, and flag scanned or hidden-text files.
2. **Extraction:** a deterministic rules-and-taxonomy extractor, plus optional LLM extraction on PII-redacted text. A **grounding filter** drops any skill or organisation not found in the source text.
3. **Chunk and embed:** one resume entry becomes one chunk. Every vector stores its `embedding_model`, and mixed-model comparisons are refused.
4. **Semantic matching:** exact → alias → taxonomy → embedding similarity. The Matched/Partial thresholds are calibrated on a labelled set, not guessed.
5. **Grounded generation (RAG):** retrieval over the candidate's chunks, the JD chunks and an approved knowledge base. Generated questions must cite supplied chunk IDs and are rejected if they invent facts.
6. **Answer evaluation:** a fixed, versioned rubric. The candidate's answer is treated as untrusted data.

**Provider abstraction:** `LLMProvider` and `EmbeddingProvider` interfaces. The interfaces and **fake providers are implemented** and used by all tests. Hosted and local adapters are planned (Phase 4).

**Evaluation:** an evaluation harness is planned from Phase 4. **No AI accuracy figures are claimed.** Results will be published in `docs/EVALUATION.md` only after they are measured.

## Database Architecture

Planned (design in [DATABASE_DESIGN](docs/DATABASE_DESIGN.md)). No schema exists yet; Flyway migrations start in Phase 2.

- PostgreSQL with the **pgvector** extension, one shared database for both AWS and free modes so user data never splits.
- UUID primary keys, `timestamptz` everywhere, explicit ownership through foreign keys from `app_user`, cascade delete.
- Versioned derived data: scores store `scoring_version`, vectors store `embedding_model`, generated content stores `prompt_version` and `model_id`.
- Main areas: identity, resumes (entries, skills, scores), job descriptions, `text_chunk` vectors, match results and skill gaps, interview sessions/questions/answers/evaluations, tasks and usage records.
- Files are stored in a private S3 bucket, never as database blobs.

## Security

Implemented baseline:

- `.env` and key files are git-ignored. Only `.env.example` with placeholders is committed.
- gitleaks runs in CI, with an optional pre-commit hook: `pre-commit install`.
- The backend denies every route by default. Only health endpoints are public. CORS uses an exact-origin allow-list from configuration.
- The AI service publishes no port in Compose. Future `/internal/v1/*` routes require `X-Internal-Token`.
- The router contains no AWS credentials or SDK, and a test fails the build if any appear.

Planned: Argon2id password hashing, JWT access tokens with rotating refresh tokens, IDOR tests, upload sandboxing, prompt-injection handling and rate limits. See [SECURITY](docs/SECURITY.md).

## AWS Deployment

**Planned for Phase 17. Nothing is deployed yet.**

AWS demo mode: `Vercel → Cloudflare → AWS EC2 → Docker → Spring Boot + FastAPI`.

- EC2 runs Docker Compose with Caddy in front. The security group allows 443 from Cloudflare IP ranges only, and access uses SSM Session Manager instead of SSH.
- A private S3 bucket (Block Public Access, SSE-S3), secrets in SSM Parameter Store, and a least-privilege instance role.
- CloudWatch logs and alarms, plus AWS Budgets alerts.
- `scripts/aws-demo-up` / `aws-demo-down` are the **only** way EC2 is started or stopped. They currently exist as documented placeholders that make no AWS calls.

Details: [COST_AND_DEPLOYMENT §3](docs/COST_AND_DEPLOYMENT.md).

## Free Deployment

**Planned for Phase 6. Nothing is deployed yet.**

Free mode: `Vercel → Cloudflare → Free backend → Spring Boot + FastAPI`.

- The same images run on a free container host. Only environment variables differ (`APP_ENV=local|free|aws`).
- A managed PostgreSQL with pgvector and the same private S3 bucket are shared with AWS mode.
- Free-tier memory and cold-start limits will be measured in Phase 6 before the host is finalised. Cold starts will show a "waking up" state rather than an error.

## AWS/Free Switching

**Manual AWS activation with automatic traffic fallback to the free backend when AWS is unavailable.**

- A person starts EC2 by running `scripts/aws-demo-up`. Nothing else, including the router, CI or any schedule, can start EC2.
- The Cloudflare Worker checks AWS readiness (`/api/v1/health/ready`, cached for 30 s, 1.5 s timeout). Healthy → traffic goes to AWS. Unhealthy or unreachable → traffic goes to the free backend.
- Idempotent requests that fail mid-flight on AWS are replayed on the free backend. Non-idempotent requests are not replayed.
- Responses carry `X-Served-By: aws|free`. Origins can reject traffic that bypasses the router using the `X-Origin-Auth` header.

**Status:** the routing logic and its tests are implemented in `router/`. It is not deployed. Hysteresis and drain handling are planned for Phase 18.

## Local setup

### Option A: Docker (full stack)

Prerequisites: Docker with Compose v2.

```bash
cp .env.example .env          # local placeholder values; never commit .env
docker compose up --build
```

| URL | What |
|---|---|
| http://localhost:3000 | Frontend |
| http://localhost:8080/api/v1/health | Backend liveness |
| http://localhost:8080/api/v1/health/ready | Backend readiness (checks Postgres and the AI service) |

The AI service and Postgres are not published to the host. To reach them from your machine (IDE, `psql`, FastAPI `/docs`), add the dev override, which binds them to `127.0.0.1` only:

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build
```

To check a running stack: `bash scripts/smoke-test`

### Option B: Run services directly (no Docker)

Prerequisites: JDK 21+, Python 3.12+, Node 22+ (24 recommended).

```bash
# 1. AI service
cd ai-service
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
INTERNAL_TOKEN=local-dev-token-0123456789 APP_ENV=local uvicorn app.main:app --port 8000

# 2. Backend (new terminal)
cd backend
AI_SERVICE_URL=http://localhost:8000 AI_SERVICE_TOKEN=local-dev-token-0123456789 ./mvnw spring-boot:run

# 3. Frontend (new terminal). Reads VITE_API_BASE_URL from the root .env.
cd frontend
npm install
npm run dev        # http://localhost:5173
```

Without Postgres, `/api/v1/health/ready` correctly reports `"database":"DOWN"`.

## Configuration

All configuration comes from environment variables. See [.env.example](.env.example) and [COST_AND_DEPLOYMENT §6](docs/COST_AND_DEPLOYMENT.md). The same images run locally, on the free host and on EC2. Only the variables differ, for example `APP_ENV=local|free|aws`.

## Testing

| Service | Command |
|---|---|
| Frontend | `npm run format:check && npm run lint && npm run typecheck && npm test && npm run build` |
| Router | `npm run format:check && npm run typecheck && npm test` |
| Backend | `./mvnw verify` (tests + compiler warnings as errors + Spotless format check) |
| AI service | `ruff format --check . && ruff check . && pytest` |

None of the tests need Docker, network access, cloud accounts or API keys. AI providers are fakes.

Current tests cover health endpoints, the security configuration, the AI-service client, fake providers, internal-token checks, frontend routes and API client, and the router's fallback behaviour, plus a test that fails if AWS SDK code or credentials appear in the router.

CI (`.github/workflows/ci.yml`) runs all of the above. It also runs gitleaks over the full git history, and a job that builds every image, starts Compose and runs `scripts/smoke-test`.

Planned: Testcontainers integration tests, Playwright end-to-end tests, a malicious-PDF corpus and the AI evaluation harness. See [DEVELOPMENT_ROADMAP §4](docs/DEVELOPMENT_ROADMAP.md).

## Future Enhancements

Beyond the 20-phase roadmap (out of MVP scope, see [PROJECT_SPEC §9](docs/PROJECT_SPEC.md)):

- OCR for scanned resumes
- DOCX resume support
- Job description file upload (paste-only in the MVP)
- Multi-language support
- Audio or video mock interviews
- Job board integrations

Automatic EC2 start is permanently out of scope.

## Project Status

**In Development. Phase 1 of 20 complete: repository foundation and service skeleton.**

Implemented:
- Health endpoints, with request-ID propagation, JSON logs and RFC 9457 errors.
- Security and CORS baseline.
- An AI-service client with timeouts.
- Fake LLM and embedding providers.
- Router routing logic with tests.
- Compose setup and CI definition.

**Product functionality: not implemented yet.**
- No resume parsing, AI analysis, matching, interview features or authentication.
- No database schema; Flyway migrations arrive in Phase 2.
- No deployments.

Next: Phase 2 (database foundation and skill taxonomy). See the [roadmap](docs/DEVELOPMENT_ROADMAP.md).

## License

[MIT](LICENSE)
