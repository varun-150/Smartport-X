# SmartPortX

**Distributed port logistics and container-yard orchestration**

SmartPortX is a service-oriented port operations platform built around independently deployable Spring Boot services, synchronous REST APIs, asynchronous RabbitMQ events, and a React dashboard.

> **Project status:** The repository contains the application source, Docker Compose environment, architecture records, and automated CI checks. Local Review-3 verification was reported separately by the project owner; those results should not be interpreted as a cloud deployment or as proof that every local change has been pushed to this repository. No live cloud deployment is claimed here.

## Architecture

The platform is organized as eight domain services, supported by shared infrastructure:

| Component | Responsibility | Local port |
|---|---|---:|
| Identity | Authentication, tokens, and role-based access | 8081 |
| Yard | Yard layout, allocation, optimization, and metrics | 8082 |
| Gate | Gate operations and appointments | 8083 |
| Container | Container lifecycle and movement records | 8084 |
| Vessel | Vessel registry, schedules, and discharge planning | 8085 |
| Integration | External-system, EDIFACT, and IoT integration | 8086 |
| Notification | Notifications and real-time messaging | 8087 |
| Gateway | API routing and edge security | 8080 |
| Eureka | Service discovery | 8761 |
| Dashboard | React + TypeScript web interface | 3000 |

**Core technologies:** Java 25, Spring Boot 3.5.x, Spring Cloud, Maven, PostgreSQL 17, RabbitMQ, Netflix Eureka, Spring Cloud Gateway, React, TypeScript, Docker Compose, and GitHub Actions.

## Repository structure

| Path | Contents |
|---|---|
| `smartportx-*/` | Backend services and shared library |
| `smartportx-dashboard/` | Frontend application, tests, and build configuration |
| `.smartport/` | Architecture decisions, requirements, implementation notes, and evidence |
| `config/` | Prometheus and Grafana configuration |
| `scripts/` | Database initialization, broker topology, and environment validation |
| `docs/` | Supporting technical and research documentation |
| `deploy/` | Container startup and service deployment support |
| `.github/workflows/ci.yml` | Automated backend, frontend, Compose, and secret-scan checks |
| `docker-compose.yml` | Local multi-container environment |

## Run locally with Docker Compose

Requirements:
- Docker Desktop or Docker Engine with the Compose plugin
- Git
- Sufficient memory and disk space for the application containers

1. Clone the repository.
2. Create a local environment file from the template.
3. Replace the example credentials with local values.
4. Start the stack.

```bash
git clone https://github.com/varun-150/Smartport-X.git
cd Smartport-X
cp .env.example .env
# Edit .env and replace every example credential.
docker compose up --build -d
docker compose ps
```

Open the dashboard at [http://localhost:3000](http://localhost:3000). The API gateway is available at [http://localhost:8080](http://localhost:8080), and Eureka at [http://localhost:8761](http://localhost:8761), subject to the configured local environment.

To stop the stack:

```bash
docker compose down
```

Use `docker compose down -v` only when you intentionally want to remove the Compose-managed data volumes.

## Build and test

Backend:

```bash
mvn -B clean verify
```

Dashboard:

```bash
cd smartportx-dashboard
npm ci
npm run lint
npm test
npm run build
```

The GitHub Actions workflow runs backend verification, dashboard lint/tests/build, Docker Compose validation and image builds, local service checks, and a Gitleaks secret scan. Check the repository's **Actions** tab for the result of the latest run; a workflow definition alone is not evidence of a passing run.

## Security notes

- Never commit `.env`, real credentials, private keys, certificates, keystores, or production secrets.
- Treat values in `.env.example` as development examples only. Replace them before starting a local environment.
- Production JWT signing keys must be persistent and provisioned outside source control. Do not use ephemeral development keys in production.
- Use a secret manager and TLS for production deployments.
- Review service exposure, allowed origins, trusted proxy networks, and database/broker permissions before exposing any environment publicly.

## Documentation

Start with:
- [Architecture overview](.smartport/ARCHITECTURE-OVERVIEW.md)
- [Service catalog](.smartport/SERVICE-CATALOG.md)
- [API contracts](.smartport/API-CONTRACTS.md)
- [Implementation status](.smartport/IMPLEMENTATION-STATUS.md)
- [Evidence log](.smartport/EVIDENCE.md)
- [Security architecture](.smartport/SECURITY-ARCHITECTURE.md)
- [Deployment architecture](.smartport/DEPLOYMENT-ARCHITECTURE.md)

Architecture and status documents describe design intent and recorded evidence; verify current workflow results and runtime state before making operational or production-readiness claims.
