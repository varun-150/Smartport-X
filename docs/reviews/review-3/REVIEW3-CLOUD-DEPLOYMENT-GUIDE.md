# SmartPortX — Review-3 Cloud Deployment Guide

> **Reconciliation note (2026-11-29):** The original statements below were written from the local `main` working tree before the GitHub default branch `master` was fetched at `ca1ec5b`. `master` contains Render blueprints (`render.backend.yaml`, `render.frontend.yaml`), deployment Dockerfiles under `deploy/`, and dashboard Render assets. These are **cloud deployment preparation artifacts only**; they do not prove a deployed environment, URL, TLS, or successful cloud smoke test. Wording such as "no cloud manifests" is therefore scoped to the original local `main` working tree. No cloud deployment is claimed.

**Date:** 2026-11-29  
**Purpose:** Report what deployment was actually verified, what is configured locally, and exactly what is required before any cloud deployment can be claimed.  
**Safety:** No cloud deployment, production change, secret disclosure, or volume/data deletion was performed.  
**Classification:** FACT = recorded command output/artifact; SOURCE-DERIVED = read from config/source; INFERENCE = reasoned from evidence; DESIGN PROPOSAL = recommended path, not completed work.

---

## 1. Deployment status summary

| Item | Status | Evidence | Class |
|---|---|---|---|
| Local Docker Compose deployment | **PASS** | 15 SmartPortX containers running; 12/12 HTTP probes returned 200 | FACT |
| Local RabbitMQ topology | **PASS** | 6 custom exchanges, 75 queues (25 primary + 50 retry/DLQ) | FACT |
| Frontend production build | **PASS** | `npm.cmd run build` succeeded after Review-3 changes | FACT |
| Backend production artifacts | **PASS** for build/test | Full reactor verification in `REVIEW3-TESTING-AND-VALIDATION.md` | FACT |
| Cloud host / cluster | **UNVERIFIED** | No cloud manifest, host, or deployed URL found | FACT |
| Ingress / TLS / DNS | **UNVERIFIED** | Compose exposes only loopback host ports; no ingress config found | FACT |
| Secret manager / production keystore | **PARTIAL** | Environment contract and fail-closed guards exist; no external secret store configured | FACT + SOURCE-DERIVED |
| CI deploy job | **UNVERIFIED** | CI workflow builds/tests; no deploy job found | FACT |
| Post-deploy smoke test | **UNVERIFIED** | No deployment target or authorization | FACT |

**FACT — bottom line:** This project is locally deployment-verified. It is **not cloud-deployed**, and no public URL is claimed.

---

## 2. Verified local deployment

### 2.1 Stack startup

From the repository root:

```powershell
docker compose up -d
```

**FACT:** `docker-compose.yml` starts seven domain services plus gateway, Eureka, PostgreSQL, RabbitMQ, dashboard, Prometheus, Grafana, and Jaeger. `docker ps` showed 15 `smartportx-*` containers plus the isolated `smartportx-audit-db-20261128` test database.

### 2.2 Health verification

**FACT (R3E-07):** These targets returned HTTP 200 at Review-3 close:

| Target | URL |
|---|---|
| Gateway | `http://localhost:8080/actuator/health` |
| Dashboard | `http://localhost:3100/` |
| Identity | `http://localhost:8081/actuator/health` |
| Yard | `http://localhost:8082/actuator/health` |
| Gate | `http://localhost:8083/actuator/health` |
| Container | `http://localhost:8084/actuator/health` |
| Vessel | `http://localhost:8085/actuator/health` |
| Integration | `http://localhost:8086/actuator/health` |
| Notification | `http://localhost:8087/actuator/health` |
| Grafana | `http://localhost:3001/` |
| Prometheus | `http://localhost:9090/-/healthy` |
| Jaeger | `http://localhost:16686/` |

### 2.3 Loopback exposure

**FACT:** `docker-compose.yml` binds host ports to `127.0.0.1` for PostgreSQL, RabbitMQ, Eureka, gateway, seven services, Prometheus, Grafana, and Jaeger. This is appropriate for a local demo and is evidence against an accidental public exposure claim.

**SOURCE-DERIVED:** `SMARTPORTX_MONITORING_ALLOWED_NETWORKS` defaults to loopback plus private Docker networks. Production ingress would need an explicit reviewed value rather than this demo default.

---

## 3. Production-oriented controls present in source

| Control | Source | Behavior | Class |
|---|---|---|---|
| JWT keystore fail-closed | `KeyRepository.java` | With `prod` profile active, missing/incomplete keystore configuration throws `IllegalStateException`; alias/entry/key checks fail startup. | SOURCE-DERIVED |
| Demo user seed guard | `DemoDataSeeder.java` | With `prod` profile active, demo users are not created even if `SEED_DEMO_USERS` is enabled; warning is logged. | SOURCE-DERIVED |
| Testimonial seed guard | `TestimonialDataSeeder.java` and compose comments | Demo/testimonial seeding is bound to explicit flags and production guard behavior. | SOURCE-DERIVED |
| Deployment environment validator | `scripts/validate-production-env.ps1` | Prints only variable names; refuses insecure development defaults when `SPRING_PROFILES_ACTIVE` indicates prod. | FACT + SOURCE-DERIVED |
| Validation skip behavior | Run without profile | `PROD_ENV_VALIDATION=SKIPPED (SPRING_PROFILES_ACTIVE is not set; assuming non-prod)`. | FACT |

**FACT:** The validator was run locally in non-prod mode and skipped safely. It was not presented as proof of a production deployment.

---

## 4. What is missing for a truthful cloud `PASS`

**FACT:** Repository search found no Kubernetes, Helm, Terraform, Render, Fly.io, Vercel, Netlify, AWS, Azure, or GCP deployment manifests, no deploy workflow, no `application-prod.yml`, no ingress/TLS configuration, no secret-manager integration, and no deployed URL.

A truthful cloud `PASS` requires, at minimum:

1. A named target environment and owner authorization.
2. Container registry and image provenance for all 11 backend modules plus dashboard.
3. Production profile configuration with real keystore and non-demo seed settings supplied by a secret manager.
4. Ingress, DNS, TLS certificates, CORS origins, and network policy.
5. Managed PostgreSQL/RabbitMQ or an equivalently supported durable deployment.
6. A deploy pipeline with approvals and rollback.
7. Dated post-deploy smoke evidence: health endpoints, login/JWKS, one read journey, one authorized non-destructive write, and observability endpoints.
8. Secret handling proof that no value is stored in the repository or logs.

**INFERENCE:** Until all eight items exist with recorded evidence, criterion 4 cannot be `PASS`; `PARTIAL` with local Compose evidence is the honest status.

---

## 5. Repeatable build/deploy-preparation commands

### 5.1 Backend verification in isolated Java 25 environment

```powershell
docker run --rm --network smartportx-network `
  -e TEST_DB_HOST=smartportx-audit-db-20261128 `
  -v 'D:\D Storage\Smartport-X:/workspace' `
  -w /workspace maven:3.9.16-eclipse-temurin-25 `
  mvn -B clean verify
```

**FACT:** `TEST_DB_HOST` points Maven tests at the isolated audit database, never the live/demo database.

### 5.2 Frontend verification

```powershell
cd smartportx-dashboard
npm.cmd ci
npm.cmd run lint
npm.cmd test
npm.cmd run build
```

### 5.3 Browser and API evidence

```powershell
powershell -File scripts\run-review2-e2e.ps1
powershell -File scripts\review2-crud-probe.ps1
```

**FACT:** The E2E harness temporarily manages the dashboard dev server and writes to `%TEMP%\smartportx-review2-e2e`. The CRUD probe writes only status codes and table counts to `%TEMP%\opencode\review2-crud\crud-probe.json`.

### 5.4 Production environment validator

```powershell
powershell -File scripts\validate-production-env.ps1
```

**FACT:** Set `SPRING_PROFILES_ACTIVE` in the deployment environment only when the environment is genuinely intended as prod. Never paste values into shell history or documentation.

---

## 6. Authorized cloud deployment procedure — not executed

**DESIGN PROPOSAL:** If the user later authorizes deployment, proceed in this order:

1. Choose the target and record it in a dated evidence file.
2. Add prod profile config and ingress/TLS manifests; keep loopback defaults for local Compose.
3. Inject secret values through the platform secret manager; rotate any demo-only credentials.
4. Add CI deploy job with manual approval, immutable image tags, and rollback notes.
5. Deploy first to staging, run the same health/probe suites, then promote only after evidence is recorded.
6. Record final status as `PASS` only after the smoke test succeeds in the target environment.

**FACT:** None of these steps was performed in Review-3.

---

## 7. Deployment evidence pointers

- Live health: `REVIEW3-COMPLETE-AUDIT-REPORT.md` R3E-07.
- Build/test: `REVIEW3-TESTING-AND-VALIDATION.md`.
- GitHub state: `REVIEW3-GITHUB-AUDIT.md`.
- Demo path: `REVIEW3-TECHNICAL-DEMONSTRATION-GUIDE.md`.

---

*End of Review-3 cloud deployment guide.*
