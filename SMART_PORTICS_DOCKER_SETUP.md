# SMART PORTICS — Docker Infrastructure & Service Integration

Scope: the existing legacy **SmartPortX** codebase in this workspace (identity, yard, gate,
container, vessel, integration, notification + gateway + Eureka + dashboard). This is **not**
the separate HarborFlow project; no service was redesigned or renamed.

All commands below are run from `D:\D Storage\Smartport-X` in PowerShell.

---

## 1. Host prerequisites (checked 2026-11-25 / 2026-11-27)

| Item | Result |
|---|---|
| OS | Windows 11 Home Single Language, build 26300, x64 |
| RAM | 15.7 GB |
| Free disk | C: ~168 GB, D: ~202 GB |
| Virtualization | Hypervisor detected; VBS running |
| WSL2 | Repaired: WSL 3.0.5.0, kernel 6.18.58.1-1 (original install was corrupted with `REGDDB_E_CLASSNOTREG`) |
| Docker Desktop | 4.100.1 installed via winget; Docker CLI 29.9.3; Compose v5.7.1 |
| winget | v1.29.380 |
| Native PostgreSQL | **Not found** on this machine (no service, data directory, binaries or dump) |

Installation method (administrator-approved):

```powershell
# WSL platform features (elevated)
dism.exe /online /enable-feature /featurename:Microsoft-Windows-Subsystem-Linux /all /norestart
dism.exe /online /enable-feature /featurename:VirtualMachinePlatform /all /norestart
# WSL package was corrupted; repaired with the official MSI from microsoft/WSL releases
# Docker Desktop (elevated)
winget install --id Docker.DockerDesktop --exact --accept-package-agreements --accept-source-agreements
```

A Windows restart was performed. Docker daemon verification:

```powershell
docker --version
docker compose version
docker info --format '{{.ServerVersion}} | {{.OSType}} | {{.DockerRootDir}}'
```

---

## 2. Port allocation

| Service | Host binding | Container port | Notes |
|---|---|---|---|
| PostgreSQL | `127.0.0.1:5433` | 5432 | Temporary host port, named volume `smartportx-postgres-data` |
| Eureka | `127.0.0.1:8761` | 8761 | Dashboard requires basic auth; `/eureka/**` and health are open |
| Gateway | `127.0.0.1:8080` | 8080 | Only public HTTP entry point for APIs |
| Identity | `127.0.0.1:8081` | 8081 | Internal service |
| Yard | `127.0.0.1:8082` | 8082 | Internal service |
| Gate | `127.0.0.1:8083` | 8083 | Internal service |
| Container | `127.0.0.1:8084` | 8084 | Internal service |
| Vessel | `127.0.0.1:8085` | 8085 | Internal service |
| Integration | `127.0.0.1:8086` | 8086 | Internal service |
| Notification | `127.0.0.1:8087` | 8087 | Internal service |
| Dashboard | `0.0.0.0:3100` | 3000 | React/Vite build served by nginx; proxies `/api` and `/ws` to gateway |

Internal traffic uses the Compose DNS names (`postgres`, `eureka`, `identity`, `gateway`, …) on
the dedicated `smartportx-network` bridge. No fixed container IPs are used.

---

## 3. Configuration & secrets

- Copy `.env.example` → `.env` and replace every placeholder. `.env` is gitignored; it is never
  committed and `.dockerignore` prevents it entering images.
- `.env.example` contains **placeholders only**.
- Compose uses `${VAR:?message}` for all credentials, so it fails fast if a value is absent
  instead of silently falling back to a development default.
- PostgreSQL:
  - DB `smartportx`, bootstrap role `smartportx` (`DB_PASSWORD`), used only for initialisation.
  - Dedicated login role `smartportx_app` (`APP_ROLE_PASSWORD`) used by all 7 Spring services;
    it is not a superuser and has only `USAGE/CREATE` on the 7 service schemas plus
    `SELECT/INSERT/UPDATE/DELETE` on tables created there (`scripts/init-databases.sh`).
  - `POSTGRES_HOST_AUTH_METHOD=scram-sha-256` and `--auth-host=scram-sha-256` force SCRAM for
    all TCP connections.
  - Local socket auth inside the container is left at the image default so the entrypoint's
    first-boot init scripts can still connect.
- Seven schemas are created by `scripts/init-databases.sh`; tables are created by each service's
  Flyway migrations. JPA uses `ddl-auto: validate`.
- All services run with `SPRING_PROFILES_ACTIVE=docker`, `restart: unless-stopped`,
  `no-new-privileges`, all Linux capabilities dropped, CPU/memory limits and JSON-file log
  rotation tagged with the container name.

---

## 4. Data preservation / migration note

The task description refers to an existing native PostgreSQL database with seven schemas and
137 identity users. Exhaustive inspection of C: and D: found **no native PostgreSQL
installation, service, data directory or `pg_dump` backup** on this machine. Per explicit user
approval, the database was therefore initialised from the repository's existing Flyway
migrations and demo seeders instead. Nothing was deleted, overwritten or reinitialised.

The demo seeder creates five accounts (`admin`, `ymanager`, `gator`, `toperator`, `viewer`).
Consequently the 137-user figure cannot be verified here and is reported as **NOT VERIFIED**,
not as a successful preservation.

---

## 5. Start / stop

```powershell
# First start (builds Maven reactor + dashboard image)
docker compose up -d --build

# Normal start / stop (never use -v)
docker compose up -d
docker compose stop
docker compose start

# Inspect
docker compose ps
docker compose logs -f --tail=200 <service>
```

**Never run `docker compose down -v`** and never delete the `smartportx-postgres-data` volume.

---

## 6. Database backup and restore

Backup (logical, SCRAM-authenticated):

```powershell
docker exec smartportx-postgres pg_dump -U smartportx -d smartportx -Fc -f /tmp/smartportx.backup
docker cp smartportx-postgres:/tmp/smartportx.backup .\smartportx.backup
```

Restore into a fresh, empty Docker volume (destructive to the *new* volume only — never restore
into the live volume without a fresh backup):

```powershell
# Stop the stack, create a new named volume, start only postgres, then:
docker cp .\smartportx.backup smartportx-postgres:/tmp/smartportx.backup
docker exec smartportx-postgres pg_restore -U smartportx -d smartportx --clean --if-exists /tmp/smartportx.backup
docker compose up -d
```

To restore from a native installation instead, stop the native server first, take a
`pg_dump -Fc` from it, then follow the same steps. Do not point the application at the restored
database until schema/user/record checks have passed.

---

## 7. Troubleshooting

| Symptom | Check / fix |
|---|---|
| `docker info` cannot connect | Start Docker Desktop; confirm `vmmemWSL` runs and WSL2 is healthy. |
| `wsl --status` says virtualization disabled | Ensure both optional features are enabled and a full Windows restart has completed. Reinstall the official WSL package if `REGDDB_E_CLASSNOTREG` recurs. |
| Compose fails with `required variable is not set` | Copy `.env.example` to `.env` and fill every `REPLACE_WITH_...` placeholder. |
| Service stuck `unhealthy` | `docker compose logs --tail=200 <service>`; check `DATABASE_URL`, Eureka DNS name and that Postgres/Eureka are healthy. |
| Schema/table errors | Confirm all seven schemas exist; Flyway migrations must not be edited after application. |
| Gateway 401 | Login first; only `/api/v1/auth/login`, `/refresh`, `/jwks` and actuator health/info are public. |
| Frontend blank | Confirm `DASHBOARD_PORT=3100`, nginx `/api` proxy target `gateway:8080`, and gateway health is UP. |
| WebSocket rejected | `SMARTPORTX_WEBSOCKET_ALLOWED_ORIGINS` must include the exact browser origin (`http://localhost:3100`). |

---

## 8. Verification evidence (2026-11-27)

Evidence was collected from actual HTTP responses, `docker compose ps` health state, container
healthchecks and SQL queries. No token or password value is reproduced here.

### 8.1 Commands / checks and observed results

| Check | Evidence | Result |
|---|---|---|
| Docker CLI / Compose / daemon | `Docker 29.9.3`, `Compose v5.7.1`, `docker info` server `29.9.3`, OSType `linux`, root `/var/lib/docker` | PASS |
| WSL2 | `wsl --version` 3.0.5.0, kernel 6.18.58.1-1; `docker-desktop` distro running (`vmmemWSL`) | PASS |
| Compose validation | `docker compose config --quiet` exit 0; 15 services | PASS |
| Container health | 11 healthchecked services healthy; 4 monitoring services running without healthcheck | PASS |
| PostgreSQL valid credentials | app role `SELECT 1` → `1` | PASS |
| PostgreSQL invalid credentials | wrong password → connection rejected | PASS |
| SCRAM-SHA-256 | `SHOW password_encryption` → `scram-sha-256`; stored `rolpassword` prefix `SCRAM-SHA-256` | PASS |
| Least privilege | `rolsuper` for `smartportx_app` → `f`; only database-level `CREATE` needed for Flyway `CREATE SCHEMA IF NOT EXISTS` | PASS |
| Schemas | `information_schema.schemata` count for `smartportx_%` → `7` | PASS |
| Identity users | `SELECT count(*) FROM smartportx_identity.users` → `5` (seeded demo accounts) | PASS for seeder; 137-user claim not verifiable here |
| Eureka registration | `/eureka/apps` lists all 7 domain services + gateway `UP` (identity, notification, yard, vessel, integration, gate, container, gateway) | PASS |
| Eureka heartbeats | Self-preservation disabled, `durationInSecs=90`; registrations 172–398 s old still `UP` → leases renewed (inference) | PASS |
| Eureka dashboard access | unauthenticated `HTTP 401`; with basic auth `HTTP 200` | PASS |
| Eureka recovery after restart | `docker compose restart container` → container healthy again; `SMARTPORTX-CONTAINER=UP` | PASS |
| Gateway health | `GET /actuator/health` → `UP` | PASS |
| Frontend | `GET http://localhost:3100/` → `HTTP 200` (nginx serves built React bundle) | PASS |
| Admin login via gateway | `POST /api/v1/auth/login` → `HTTP 200`, JWT issued | PASS |
| Admin authorization | `GET /api/v1/users` with admin JWT → `HTTP 200` | PASS |
| Viewer restriction | `GET /api/v1/users` with viewer JWT → `HTTP 403` | PASS |
| Container creation | `POST /api/v1/containers` → `HTTP 201`, `TEST6880304`, id `8be3d965-4a88-4aa1-82f0-c0060ffd291a` | PASS |
| Status updates | `PUT …/{id}/status` → `AT_GATE HTTP 200`, `IN_YARD HTTP 200` (legal state-machine path) | PASS |
| Persistence before restart | SQL count for that container → `1` | PASS |
| Persistence after restart | After `docker compose restart container`, SQL status → `IN_YARD` | PASS |
| Logical backup | `pg_dump -Fc` → `backups/smartportx-docker-20261127.backup` (124.2 KB) | PASS |

### 8.2 Repairs made during deployment

- `smartportx-dashboard/src/api/vesselApi.ts`: `RawVessel` omitted the canonical fields that
  the normalisation code reads; corrected the type alias (no runtime behaviour change).
- `smartportx-dashboard/src/types/index.ts`: exported the already-defined `BlockType` from the
  barrel file.
- `scripts/init-databases.sh`: grant database-level `CREATE` to the app role, required because
  Flyway scripts start with `CREATE SCHEMA IF NOT EXISTS`.
- `docker-compose.yml`: environment-required credentials, SCRAM auth, loopback publication,
  app-role datasource, frontend port 3100, WebSocket origins and JSON-file log rotation.
- `.env` / `.env.example`: local random secrets (gitignored) and placeholder-only template.

### 8.3 Final component classification

| Component | Classification | Note |
|---|---|---|
| Docker Desktop + daemon | **VERIFIED** | CLI, Compose and daemon operational |
| WSL2 backend | **VERIFIED** | WSL 3.0.5.0, kernel running, Docker distro active |
| PostgreSQL (auth, SCRAM, volume, health) | **VERIFIED** | Valid/invalid credential tests and server settings |
| Least-privilege app role | **VERIFIED** | `rolsuper = f` |
| Seven schemas / Flyway migrations | **VERIFIED** | 7 schemas, all 7 services healthy |
| Original native database preservation / 137 users | **NOT VERIFIED** | No native PostgreSQL installation, data dir or dump exists on this machine; 5 demo users seeded instead |
| Native runtime rollback option | **BLOCKED** | No native runtime exists to keep available |
| Eureka server, dashboard, registration, heartbeats, restart recovery | **VERIFIED** | 8 services UP; auth 401/200 |
| Gateway discovery, routes, health | **VERIFIED** | Routed login, users and container requests successfully |
| Seven backend services (build, profile, DB, Eureka, health) | **VERIFIED** | All built in Docker and healthy |
| React + Vite frontend | **VERIFIED** | Build passes; nginx serves HTTP 200 on 3100 |
| Frontend authentication (browser UI flow) | **NOT VERIFIED** | API authentication through the gateway verified; no browser automation run |
| Admin login / authorization | **VERIFIED** | 200 on login and admin-only endpoint |
| Viewer restrictions | **VERIFIED** | 403 on admin-only endpoint |
| Container creation, status updates, persistence across restart | **VERIFIED** | HTTP 201/200 and SQL evidence |
| Docker Compose orchestration (network, volume, dependencies, restart policies, logs, hardening) | **VERIFIED** | `docker compose config` and running state |
| Logical backup | **VERIFIED** | Custom-format dump created and stored under `backups/` |
| Eureka admin exposure | **VERIFIED** | Dashboard bound to loopback and basic-auth protected |
