# Cost & Deployment

| | |
|---|---|
| Status | Draft v2 — nothing is provisioned |
| Rule | **EC2 is never started automatically.** No component in the system holds permission to start it. |
| Caveat | Free-tier terms and cloud prices change often. Every limit and price mentioned here is **to be re-verified** in the phase that uses it. Figures are orders of magnitude, not quotes. |

---

## 1. Environments

| Environment | Purpose | Frontend | Core API + AI service | DB | Object storage | LLM |
|---|---|---|---|---|---|---|
| **local** | Development | Vite dev server | Docker Compose (or IDE) | Postgres + pgvector container | Local filesystem | `fake` or `ollama` |
| **ci** | Tests | — | Testcontainers | Testcontainers pgvector | LocalStack or MinIO | `fake` |
| **free (normal mode)** | Always-on public demo | Vercel | Free container host | Neon (shared) | S3 bucket (shared) | Hosted (capped) |
| **aws (demo mode)** | Interview demos, AWS learning | Vercel (same deployment) | EC2 + Docker Compose | Neon (shared) | S3 bucket (shared) | Hosted (capped) |

The **free** and **aws** environments are stateless compute in front of **the same state**. The router decides which one serves a request.

---

## 2. Normal (free) mode

```
Browser ─► app.<domain> (Vercel, static SPA)
        └► api.<domain> (Cloudflare Worker router) ─► free origin (core-api) ─► free origin (ai-service)
                                                         │
                                                         ├─► Neon Postgres + pgvector
                                                         └─► S3 private bucket (scoped IAM user key)
```

### 2.1 Host candidates for the two containers (choose in Phase 6 after measuring)

| Host | Fit | Concerns to verify |
|---|---|---|
| **Render** (free web services, Docker) | Simple, deploys from an image or the repo, HTTPS included | ~512 MB RAM, sleeps after ~15 min idle, cold start up to about 1 min, monthly free instance-hours shared across services |
| Koyeb (free instance) | Docker, scale-to-zero | Small instance size, availability of the free tier |
| Google Cloud Run | Fast scale-to-zero, generous free request tier, configurable memory (1–2 GB) | Requires a billing account. Spring cold start on scale-from-zero. |
| Hugging Face Spaces (Docker, CPU basic) | Generous RAM for the **AI service** (embedding model) | Sleeps after inactivity, and its public or private setup needs care. Not suitable for the core API. |
| Oracle Cloud Always Free (ARM VM) | Plenty of resources, runs the same Compose as AWS | Signup friction. Capacity is not always available. It is a VM to maintain. |

**Provisional recommendation:** Render for both containers. Move the AI service to Cloud Run or HF Spaces if the 512 MB spike fails. Because images are portable, changing host is configuration work, not code work.

### 2.2 Cold-start strategy (free mode)

- On landing-page load, the SPA calls `GET /api/v1/health` (fire-and-forget). The core API, when it wakes, **immediately** pings the AI service's `/health` in parallel. Total wake time is then about max(core, ai) instead of core + ai.
- The SPA shows a "Waking up the server (free hosting) — up to a minute" state and retries with backoff for up to 90 s.
- **Not done:** external keep-alive pingers to defeat sleeping. They waste free-tier hours and may breach host terms.
- **Interview tip:** run AWS demo mode (warm, fast) for live interviews. Free mode exists for unscheduled visitors.

---

## 3. AWS demo mode

```
Developer laptop ── scripts/aws-demo-up.sh (manual, uses YOUR credentials)
        │   1. aws ec2 start-instances
        │   2. wait until running + status checks OK
        │   3. read new public IP → update Cloudflare DNS record aws-origin.<domain> (API token scoped to that zone)
        │   4. wait until https://aws-origin.<domain>/api/v1/health/ready == 200
        ▼
Router Worker notices AWS healthy (≤ 30 s) → traffic moves to AWS

scripts/aws-demo-down.sh
        1. POST /internal/drain on the origin (readiness → 503) — router moves traffic away
        2. wait 45 s
        3. aws ec2 stop-instances
```

### 3.1 Resources (all created manually or with a small, reviewed script in Phase 17; no Terraform required)

| Resource | Configuration | Why it is justified |
|---|---|---|
| EC2 | **t4g.small** (2 vCPU ARM, 2 GB) or t3.small. Amazon Linux 2023. 20 GB gp3 encrypted. IMDSv2 required. | The JVM, Python with embeddings and Caddy need about 1.2–1.6 GB. A `micro` (1 GB) would need swap and be fragile during demos. |
| Security group | Inbound 443 only from Cloudflare IP ranges. No 22. Outbound all. | Origin protection. Session Manager replaces SSH. |
| IAM instance role | S3 prefix access, SSM parameters, CloudWatch Logs, SSM core | Least privilege (SECURITY §10) |
| IAM user `rii-free-host-s3` | Object access on `resumes/*` only | Lets the free environment use the shared bucket |
| S3 bucket | Private, Block Public Access, SSE-S3, TLS-only policy, no versioning | Resume storage for both environments |
| SSM Parameter Store | SecureString `/rii/prod/*` | Secrets without long-lived keys on EC2 |
| CloudWatch | Agent → log group (7-day retention), alarms (status check, CPU) | Learning value plus basic ops. Within free quotas. |
| AWS Budgets | Monthly budget with alerts at 25/50/80% | Protects your credits |
| **Not used** | RDS, ALB, NAT Gateway, Elastic IP, ECS, EKS, ECR | Each either bills while idle (ALB, NAT, RDS storage, EIP) or adds complexity without need |

### 3.2 Why no Elastic IP

All public IPv4 addresses are billed hourly, and an Elastic IP is billed even while the instance is stopped. Instead, the instance receives an auto-assigned public IP on each start (billed only while running), and `aws-demo-up.sh` updates DNS. Trade-off: a DNS update per start. With Cloudflare proxying, it takes effect at the edge within seconds.

### 3.3 TLS on EC2

Caddy with a **Cloudflare Origin Certificate** (free, long-lived, trusted by Cloudflare only). Cloudflare SSL mode: Full (strict). This avoids Let's Encrypt issuance on every new IP. The certificate files are stored in SSM and written at boot.

---

## 4. Memory budget (to verify in Phase 6 spike)

| Process | Estimate | Tuning |
|---|---|---|
| Spring Boot core API | 250–400 MB | `-XX:MaxRAMPercentage=70`, `-Xss512k`, small pools, Tomcat max threads 50, virtual threads for AI calls |
| AI service (FastAPI + pdfplumber + fastembed bge-small ONNX) | 200–350 MB | One uvicorn worker. Model loaded once. The PDF parse subprocess is short-lived. |
| Caddy (AWS only) | ~30 MB | — |

On a 512 MB free instance per service this is **tight but plausible**, and it must be measured, not assumed. If it fails: (1) move the AI service to a host with more RAM, (2) switch to a hosted embedding API in all environments (ADR-008), (3) consolidate the core API into one service (ADR-001 fallback).

---

## 5. Cost model

### 5.1 Fixed and near-fixed

| Item | Normal mode | AWS mode |
|---|---|---|
| Vercel (Hobby) | $0 | $0 |
| Cloudflare (DNS, Worker, Turnstile) | $0 | $0 |
| Neon (free tier) | $0 | $0 |
| Free container host | $0 | — |
| S3 (≪ 1 GB) | cents/month | (same bucket) |
| EBS 20 GB gp3 (billed **even when stopped**) | — | ~$1.5–2/month |
| Custom domain | ~$10/year (or free via the Student Pack for the first year) | same |

### 5.2 Variable

| Item | Driver | Control |
|---|---|---|
| EC2 hours + public IPv4 | Only while running | Manual start/stop. A **reminder** (not an automatic action) in `aws-demo-up.sh` prints "remember to run aws-demo-down". Optional CloudWatch alarm that *notifies* if the instance has run > 4 h. **An auto-stop alarm is allowed** if you want it, because stopping never costs money. Auto-start is never allowed. |
| LLM tokens | Registered-user actions | Quotas, max tokens, caching, daily budget breaker, provider-console spend limit |
| Data transfer | Small JSON responses | Negligible |

**Example (to recompute with current prices):** 10 demo sessions/month × 2 h on t4g.small is on the order of **$1/month** of credits, plus EBS. Compare running 24/7, which costs on the order of $15–20/month.

---

## 6. Configuration (environment variables)

Every limit is configurable. The defaults shown are proposals.

### 6.1 Core API

| Variable | Example / default | Notes |
|---|---|---|
| `APP_ENV` | `local` \| `free` \| `aws` | Reported as `servedBy` |
| `APP_PUBLIC_ORIGIN` | `https://app.<domain>` | |
| `CORS_ALLOWED_ORIGINS` | `https://app.<domain>` | Comma-separated, exact |
| `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | `postgres`, `5432`, `resume_intelligence`, `app`, secret | The JDBC URL is assembled in `application.yml` |
| `POSTGRES_MIGRATION_USER`, `POSTGRES_MIGRATION_PASSWORD` | — | Optional separate Flyway user (Phase 2) |
| `STORAGE_PROVIDER` | `local` \| `s3` | |
| `STORAGE_LOCAL_DIR` | `./data/files` | |
| `S3_BUCKET`, `S3_REGION`, `S3_PREFIX` | `rii-resumes`, `ap-south-1`, `resumes/` | |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | free host only | Not set on EC2 (instance role) |
| `AI_SERVICE_URL`, `AI_SERVICE_TOKEN` | `http://ai-service:8000`, secret | |
| `AI_CONNECT_TIMEOUT_MS`, `AI_READ_TIMEOUT_MS` | 3000, 30000 | |
| `JWT_SIGNING_KEY`, `JWT_KEY_ID` | secret (256-bit), `k1` | Same in both environments |
| `JWT_ACCESS_TTL_MINUTES`, `REFRESH_TTL_DAYS` | 15, 7 | |
| `ORIGIN_SHARED_SECRET` | secret | Checked on `X-Origin-Auth` |
| `GUEST_KEY_SECRET`, `NETWORK_HASH_SECRET` | secrets | |
| `TURNSTILE_ENABLED`, `TURNSTILE_SECRET` | `true`, secret | |
| `EMAIL_PROVIDER`, `SMTP_*` / `EMAIL_API_KEY`, `EMAIL_FROM` | `smtp` (Mailpit locally) | |
| `EMAIL_VERIFICATION_REQUIRED` | `false` | Q4 |
| `MAX_RESUME_SIZE_MB` | `5` | |
| `MAX_RESUME_PAGES` | `5` | |
| `MAX_JD_CHARS` | `15000` | |
| `MAX_ANSWER_CHARS` | `4000` | |
| `MAX_RESUME_VERSIONS_PER_USER` | `3` | |
| `GUEST_RESUME_ANALYSES` | `1` | Per guest cookie |
| `GUEST_ANALYSES_PER_NETWORK_PER_DAY` | `3` | |
| `GUEST_ANALYSES_GLOBAL_PER_DAY` | `200` | |
| `GUEST_RESULT_TTL_MINUTES` | `60` | |
| `GUEST_LLM_ENABLED` | `false` | |
| `QUOTA_RESUME_UPLOADS_PER_MONTH` | `5` | |
| `QUOTA_JD_ANALYSES_PER_MONTH` | `10` | |
| `QUOTA_MATCHES_PER_MONTH` | `10` | Cached results don't count |
| `QUOTA_INTERVIEW_SESSIONS_PER_MONTH` | `5` | |
| `MAX_INTERVIEW_QUESTIONS_PER_SESSION` | `10` | |
| `QUOTA_FOLLOW_UPS_PER_SESSION` | `10` | |
| `DEMO_QUOTA_MULTIPLIER` | `0.5` | DEMO role gets reduced quotas |
| `LLM_DAILY_CALL_BUDGET` | `500` | Global breaker |
| `LLM_DAILY_COST_BUDGET_USD` | `1.00` | Global breaker (from `ai_call.est_cost`) |
| `SCORING_RQS_VERSION`, `SCORING_JMS_VERSION` | `rqs-1.0`, `jms-1.0` | Weights live in `application-scoring.yml` |
| `TASK_STALE_MINUTES` | `10` | |

### 6.2 AI service

| Variable | Example / default |
|---|---|
| `INTERNAL_TOKEN` | secret, min. 16 chars (Compose maps it from `AI_SERVICE_TOKEN`) |
| `LLM_PROVIDER` | `fake` \| `ollama` \| `anthropic` \| `gemini` \| `openai_compatible` |
| `LLM_MODEL`, `LLM_API_KEY`, `LLM_BASE_URL` | per provider |
| `LLM_TIMEOUT_SECONDS`, `LLM_MAX_OUTPUT_TOKENS`, `LLM_TEMPERATURE` | `45`, `1500`, `0.2` (evaluation forces 0) |
| `LLM_PRICE_INPUT_PER_MTOK`, `LLM_PRICE_OUTPUT_PER_MTOK` | Used only to *estimate* cost for the breaker. Update when prices change. |
| `EMBEDDING_PROVIDER`, `EMBEDDING_MODEL`, `EMBEDDING_DIM` | `local_onnx`, `BAAI/bge-small-en-v1.5`, `384` |
| `PDF_PARSE_TIMEOUT_SECONDS`, `PDF_PARSE_MEMORY_MB` | `15`, `256` |
| `MIN_CHARS_PER_PAGE` | `200` |
| `TAXONOMY_PATH` | `/app/shared/taxonomy/skills.json` |
| `PROMPTS_DIR` | `/app/prompts` |

### 6.3 Frontend (build time; public values only)

| Variable | Value |
|---|---|
| `VITE_API_BASE_URL` | `https://api.<domain>`, an origin only (the client appends `/api/v1`). **The same for AWS and free modes**, because the router hides the difference. Locally: `http://localhost:8080`. |
| `VITE_TURNSTILE_SITE_KEY` | public site key |

### 6.4 Router Worker

| Variable | Value |
|---|---|
| `AWS_BACKEND_URL` | `https://aws-origin.<domain>` (unset = always free) |
| `FREE_BACKEND_URL` | `https://<free-host-url>` |
| `ORIGIN_SHARED_SECRET` | secret |
| `HEALTH_TTL_SECONDS`, `HEALTH_TIMEOUT_MS` | `30`, `1500` |

The Worker has **no** AWS variables.

---

## 7. CI/CD

| Workflow | Trigger | Steps |
|---|---|---|
| `ci.yml` | PR and push | Path-filtered jobs: frontend (lint, typecheck, Vitest, build, bundle secret scan); backend (Maven verify with Testcontainers, ArchUnit, dependency-check); ai-service (ruff, pytest with the fake provider, pip-audit); gitleaks; contract tests |
| `release.yml` | Tag `v*` | Build multi-arch images → GHCR (`:vX.Y.Z` and `:sha`), SBOM |
| Frontend deploy | Vercel Git integration | Production on `main`. Previews on PRs (pointed at a mock or dev API). |
| Free host deploy | Manual "deploy image tag" (host dashboard or deploy hook) | Pin to an explicit tag, never `latest` |
| AWS deploy | Manual: `aws-demo-up.sh --tag vX.Y.Z` (pulls the tag via `docker compose pull`) | Only while EC2 is running |

DB migrations run once per release from the core API on startup (Flyway). Because both environments share the DB, **both must run the same release**. The release checklist upgrades the free host first, then AWS at the next demo. Migrations must be backward-compatible with the previous release (expand → migrate → contract).

---

## 8. Cost-control strategy (summary)

1. **No LLM for guests.** The public, unauthenticated path costs only CPU.
2. **Deterministic scoring.** The headline numbers never need an LLM call.
3. **Quotas per user** and a **global daily budget breaker**, plus a provider-side spend cap.
4. **Caching by content:** `resume_score` and `match_result` are keyed by input fingerprint and scoring version. Duplicate JD paste is detected by hash.
5. **Lazy generation:** follow-ups only on request. Questions only for the requested count.
6. **Local embeddings** (no per-call cost).
7. **Bounded prompts:** retrieval keeps context small, `max_output_tokens` is set, and inputs are truncated.
8. **Zero-cost development and CI:** the `fake` provider and Ollama.
9. **AWS only when demoing:** manual start/stop, no idle-billing services, no EIP, budget alarms.
10. **Free tiers verified per phase**, with portable images so moving host costs nothing.

---

## 9. Operational runbooks (to be written in Phase 17–18)

- `aws-demo-up` / `aws-demo-down` (above).
- **Secret rotation:** add the new key → deploy both environments → switch the signer `kid` → remove the old key after max(token TTLs).
- **Release:** tag → images → migrate (free host) → smoke test → AWS on the next start.
- **Incident:** both origins down → status message from the router. LLM provider down → AI features degrade, deterministic features keep working.
- **Credits exhausted:** keep free mode. Move storage to R2 if desired (ADR-015). AWS mode stays documented with screenshots and a recorded demo video.
