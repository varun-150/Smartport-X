# SmartPortX

**Distributed port logistics and container-yard orchestration**

SmartPortX is a service-oriented port operations platform built from independently deployable Spring Boot services, synchronous REST APIs, asynchronous RabbitMQ events, and a React dashboard.

> **Project status:** The repository contains application source, Docker Compose configuration, architecture records, automated CI checks, and Review-3 verification evidence. Local verification is not a cloud deployment or proof that every local change has been pushed. No live cloud deployment URL is claimed.

## Architecture

The platform consists of seven domain services plus gateway and discovery:

| Component | Responsibility | Local host port |
|---|---|---:|
| Identity | Authentication, tokens, role-based access | 8081 |
| Yard | Yard layout, allocation, optimization, metrics | 8082 |
| Gate | Gate operations, appointments, quotas | 8083 |
| Container | Container lifecycle, movements, customs state | 8084 |
| Vessel | Vessel registry, schedules, discharge planning | 8085 |
| Integration | EDIFACT, IoT simulation, customs adapters | 8086 |
| Notification | Notifications and real-time messaging | 8087 |
| Gateway | API routing, JWT validation, edge policy | 8080 |
| Eureka | Service discovery | 8761 |
| Dashboard | React + TypeScript web interface | `${DASHBOARD_PORT}` (container 3000) |

**Core technologies:** Java 25, Spring Boot 3.5.x, Spring Cloud, Maven, PostgreSQL, RabbitMQ, Eureka, Spring Cloud Gateway, React, TypeScript, Docker Compose, and GitHub Actions.

## Repository structure

| Path | Contents |
|---|---|
| `smartportx-*/` | Backend services and shared library |
| `smartportx-dashboard/` | Frontend application, unit tests, and Playwright E2E suite |
| `.smartport/` | Architecture decisions, requirements, implementation notes, and evidence |
| `config/` | Prometheus and Grafana configuration |
| `scripts/` | Database initialization, broker topology, verification, and environment validation |
| `docs/reviews/review-3/` | Review-3 audit, implementation, test, deployment, demo, viva, and close-out evidence |
| `deploy/` | Container startup and deployment-support scripts from the default branch |
| `.github/workflows/ci.yml` | Backend, frontend, Compose, runtime, and secret-scan checks |
| `docker-compose.yml` | Local multi-container environment |

## Run locally with Docker Compose

Requirements: Docker + Compose plugin, Git, and sufficient memory/disk for the application containers.

```bash
git clone https://github.com/varun-150/Smartport-X.git
cd Smartport-X
cp .env.example .env
# Replace every example credential with a local value.
docker compose up --build -d
docker compose ps
```

Open the dashboard at `http://localhost:${DASHBOARD_PORT}` (the verified Review-3 demo used `3100`). The gateway is at `http://localhost:8080` and Eureka at `http://localhost:8761`.

Stop with `docker compose down`. Use `docker compose down -v` only when intentionally removing Compose-managed data volumes.

## Build and test

Backend:

```bash
mvn -B clean verify
```

When host Java/Maven is unavailable, use the isolated Java 25 Maven container with `TEST_DB_HOST` pointed at an isolated PostgreSQL instance; never point automated tests at the live/demo database.

Dashboard:

```bash
cd smartportx-dashboard
npm ci
npm run lint
npm test
npm run build
```

Browser and safe API probes:

```bash
powershell -File scripts\run-review2-e2e.ps1
powershell -File scripts\review2-crud-probe.ps1
```

The GitHub Actions workflow runs backend verification, dashboard lint/unit tests/build and Playwright E2E, Compose validation and image builds, local service checks, dependency scanning, and secret scanning. A workflow definition alone is not proof of a passing run; check the Actions tab for the latest result. The reconciled workflow was pushed to `main` in commit `55d9b0f`; its resulting CI run `46221048118` failed in the Docker validation and dashboard E2E jobs, so CI is not yet green for this commit.

## Security notes

- Never commit `.env`, real credentials, private keys, certificates, keystores, or production secrets.
- `.env.example` contains development examples only; replace values locally.
- Identity uses RS256/JWKS. Production requires a persistent keystore supplied outside source control; the `prod` profile fails closed without it.
- Demo seeders are guarded under the `prod` profile.
- Service-side RBAC remains authoritative even when the gateway validates JWTs.
- Review CORS origins, monitoring networks, service exposure, and database/broker permissions before exposing any environment.

## Documentation

- [Architecture overview](.smartport/ARCHITECTURE-OVERVIEW.md)
- [Service catalog](.smartport/SERVICE-CATALOG.md)
- [API contracts](.smartport/API-CONTRACTS.md)
- [Implementation status](.smartport/IMPLEMENTATION-STATUS.md)
- [Evidence log](.smartport/EVIDENCE.md)
- [Security architecture](.smartport/SECURITY-ARCHITECTURE.md)
- [Deployment architecture](.smartport/DEPLOYMENT-ARCHITECTURE.md)
- [Review-3 documentation index](docs/reviews/review-3/README.md)

## Honesty rule

No status beyond verified evidence is claimed. Local Docker Compose deployment and Review-3 local verification are recorded in `docs/reviews/review-3/`. Render configuration files on the default branch are deployment preparation only; no live cloud deployment or TLS verification is claimed.
