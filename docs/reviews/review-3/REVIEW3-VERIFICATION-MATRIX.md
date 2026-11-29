# SmartPortX — Review-3 Verification Matrix

**Date:** 2026-11-29  
**Scope:** Final repository integration and close-out verification for SmartPortX maintenance.  
**Status vocabulary:** Only `PASS`, `FAIL`, `PARTIAL`, and `NOT VERIFIED` are used.  
**Evidence rule:** Historical results are preserved; current revalidations are appended with exact commands, times, exit codes where captured, and log paths. No credential, token, key, or secret value is printed.

---

## 1. Feature verification (five-point rubric)

| # | Criterion | Status | Evidence | Boundary |
|---|---|---|---|---|
| 1 | Complete Project Implementation and Functionality | **PARTIAL** | Source-level checks for all three Review-3 features; historical browser/API evidence; current runtime checks below | MQTT protocol, exhaustive CRUD, production HA/TLS, and positive live vessel/quota mutations are not proven. |
| 2 | New Feature Development and Integration | **PASS** | Vessel registration, container movement history, and admin quota adjustment are present in frontend routes, backend controllers, and tests | Positive live create/mutate intentionally avoided; verification is source + automated-test based. |
| 3 | Code Quality, Testing and Validation | **PARTIAL** | Backend `mvn -B clean verify` exit 0, 11/11 modules, 396 tests; frontend lint/test/build exit 0 with 99 tests | Current browser E2E and CRUD probe re-runs **FAIL** because the local stack's Eureka registry has only 5/8 applications. Historical PASS evidence is preserved. |
| 4 | Cloud Deployment and Infrastructure | **PARTIAL** | Local Compose verified; Render preparation files reconciled from `master` | Cloud deployment, ingress/TLS, secret manager, production profile smoke test, and deployed URL are `NOT VERIFIED`. |
| 5 | Technical Demonstration, GitHub and Individual Viva | **PARTIAL** | Demo guide, viva guide, GitHub audit, CI evidence, close-out reports, and pushed `main` commit present | The reconciled workflow's GitHub run failed; backend, SCA, and secret-scan jobs passed, while Docker validation and dashboard E2E failed. `master` remains untouched. |

---

## 2. Source-level feature checks

| ID | Check | Evidence | Status |
|---|---|---|---|
| F-01 | Vessel registration route `/vessels/new` and `ADMIN`/`TERMINAL_OP` guard | `smartportx-dashboard/src/app/index.tsx`; `features/vessels/index.tsx`; `VesselDtos.java` `@Pattern`/`@Positive` | PASS |
| F-02 | Vessel type options match backend enum | Frontend vessel form options vs `VesselType` enum | PASS |
| F-03 | Container movement endpoint `GET /api/v1/containers/{id}/movements` | `ContainerController.java`; `containerApi.movements(id)`; `MovementHistory` loading/error/empty states | PASS |
| F-04 | Unknown container movement request returns 404 | Backend integration test in container service | PASS |
| F-05 | Admin quota route `/admin/quotas` guarded by `ADMIN` | `smartportx-dashboard/src/app/index.tsx` | PASS |
| F-06 | Quota adjustment payload omits client-supplied `adjustedBy` | `buildAdjustQuotaPayload`; `QuotaController.adjust` derives attribution from `Authentication` | PASS |
| F-07 | Negative quota cap rejected with 422 | Backend gate test coverage | PASS |

---

## 3. Current revalidation evidence

| ID | Check | Command / method | Time (local) | Exit / result | Status | Evidence |
|---|---|---|---|---|---|---|
| V-01 | Backend clean verify | `docker run --rm --network smartportx-network -e TEST_DB_HOST=smartportx-audit-db-20261128 -v '<repo>:/workspace' -w /workspace maven:3.9.16-eclipse-temurin-25 mvn -B clean verify` | Finished `2026-11-29T03:02:21Z` | Exit 0; 11/11 reactor modules `SUCCESS`; `BUILD SUCCESS`; `Total time: 07:22 min` | PASS | `%TEMP%\opencode\review3-integration\backend-clean-verify.log` |
| V-02 | Backend test count | PowerShell XML aggregation over `**/target/{surefire,failsafe}-reports/TEST-*.xml` | 2026-11-29 | 59 report files; 396 tests; 0 failures; 0 errors; 0 skipped | PASS | Session command output |
| V-03 | Dashboard clean install | `npm.cmd ci` in `smartportx-dashboard` | 2026-11-29 | Exit 0; 197 packages added; 0 vulnerabilities | PASS | `%TEMP%\opencode\review3-integration\frontend-ci.log` |
| V-04 | Dashboard lint | `npm.cmd run lint` | `08:47:56` | Exit 0; 66 files; 0 warnings; 0 errors | PASS | `%TEMP%\opencode\review3-integration\frontend-lint-merged.log` |
| V-05 | Dashboard unit tests | `npm.cmd test` | `08:47:56` | Exit 0; 16 files; 99 tests passed | PASS | `%TEMP%\opencode\review3-integration\frontend-test-merged.log` |
| V-06 | Dashboard production build | `npm.cmd run build` | `08:47:56` | Exit 0; 141 modules transformed; `✓ built in 1.57s` | PASS | `%TEMP%\opencode\review3-integration\frontend-build-merged.log` |
| V-07 | Browser E2E revalidation | `powershell -File scripts\run-review2-e2e.ps1` | Started before `08:50`, completed in ~15.0 min | 2 passed; 29 failed; 4 did not run. Wrapper exit code was not captured because of a quoting defect in the background command; Playwright summary is conclusive. | FAIL | `%TEMP%\opencode\review3-integration\e2e-current.log` |
| V-08 | CRUD/API probe revalidation | `powershell -File scripts\review2-crud-probe.ps1` | `2026-11-29T08:50:45+05:30` | Exit 1; first request returned gateway 503 `Service 'identity' is unavailable`; no status distribution produced | FAIL | `%TEMP%\opencode\review3-integration\crud-probe-current.log` |
| V-09 | Compose config | `docker compose config -q` | `2026-11-29T08:55:57+05:30` | Exit 0 | PASS | `%TEMP%\opencode\review3-integration\runtime-final.log` |
| V-10 | Local service HTTP health | `curl` against 13 local endpoints | `2026-11-29T08:55:57+05:30` | 12 expected targets returned 200; Grafana `/api/health` returned 401 by design | PASS | `%TEMP%\opencode\review3-integration\runtime-final.log` |
| V-11 | RabbitMQ topology | `rabbitmqctl list_exchanges/list_queues` via compose exec | `2026-11-29T08:55:57+05:30` | 6 `smartportx.*` exchanges; 78 queues total; 50 retry/DLQ; 28 primary | PASS | `%TEMP%\opencode\review3-integration\runtime-final.log` |
| V-12 | Eureka registry completeness | Authenticated `GET /eureka/apps` | 2026-11-29 | HTTP 200; 5 application blocks/instances, not 8 | FAIL | `%TEMP%\opencode\review3-integration\eureka-runtime-diagnosis.txt` |
| V-13 | Eureka container rebuild (verification-environment repair only) | `docker compose up -d --build --no-deps --wait --wait-timeout 300 eureka` | `2026-11-29T08:51:08+05:30` | Exit 0; rebuilt and healthy, but unauthenticated Eureka PUT still returned 401 and registry did not reach 8 apps | FAIL for registry outcome | `%TEMP%\opencode\review3-integration\eureka-rebuild.log`; diagnosis file |
| V-14 | Workflow syntax/shell lint | `docker run --rm -v '<repo>:/repo:ro' -w /repo rhysd/actionlint:latest -color` | 2026-11-29 | Exit 0 after replacing unused loop variables | PASS | `%TEMP%\opencode\review3-integration\actionlint-final.log` |
| V-15 | Current source secret scan | `git ls-files --cached --others --exclude-standard` copy + Gitleaks `--no-git` | `2026-11-29T03:29` | Exit 0; 0 findings across 712 non-ignored source/report files (includes 632 tracked files) | PASS | `%TEMP%\opencode\review3-integration\gitleaks-current-source.json`; `gitleaks-tracked.json` |
| V-16 | Full-history secret scan | Gitleaks over repository history with `--redact` | 2026-11-29 | Exit 1; 10 historical documentation findings at commits `234e189` and `bbbb46d`; current tracked files clean | PARTIAL | `%TEMP%\opencode\review3-integration\gitleaks-clean.json` |
| V-17 | Worktree secret scan | Gitleaks `--no-git` over full working tree | 2026-11-29 | Exit 1; 18 findings confined to ignored `.env`, `.tmp/` snapshot, and `target/` outputs | PARTIAL | `%TEMP%\opencode\review3-integration\gitleaks-worktree.json` |
| V-18 | GitHub default-branch CI | GitHub Actions API for `master` run `46209133613` at `ca1ec5b` | Created `2026-11-29T01:00:42Z`, updated `01:08:49Z` | `success`; 4/4 jobs successful | PASS | GitHub Actions API |
| V-19 | GitHub `main` CI | GitHub Actions API for `main` run `46110348378` at `234e189` | Created `2026-11-28T05:03:30Z` | `failure` | FAIL | GitHub Actions API |
| V-20 | Reconciled CI workflow on GitHub | GitHub Actions page for branch `main` after push | 2026-11-29 | Run `46221048118` (`CI #122`) failed in 2m 31s; backend, SCA, and Gitleaks jobs succeeded; Docker validation and dashboard E2E failed | FAIL | GitHub Actions run/job pages; local `.github/workflows/ci.yml`; actionlint evidence V-14 |
| V-21 | Cloud deployment | No authorized target, environment, secret manager, ingress/TLS, pipeline, or smoke test | 2026-11-29 | Not performed | NOT VERIFIED | `REVIEW3-CLOUD-DEPLOYMENT-GUIDE.md` |
| V-22 | Git cleanliness / pushed state | `git status --porcelain --untracked-files=all`, `git rev-parse`, `git ls-remote` | 2026-11-29 | 0 working-tree entries; local `main` and `origin/main` both `55d9b0f`; `origin/master` unchanged at `ca1ec5b` | PASS | Session command output |
| V-23 | Diff whitespace check | `git -c core.safecrlf=false diff --check` | 2026-11-29 | Exit 0 after removing one trailing-whitespace line in `scripts/rabbit-topology.sh`; committed diff check also exit 0 | PASS | Session command output |
| V-24 | Reviewed commit | `git commit -m "chore: finalize Review-3 integration and verification evidence"` | `2026-11-29 09:04:38 +0530` | Exit 0; `55d9b0f0f5f30568e3a0db0d700c0cbb81fc6ad5`; 171 files changed, 11510 insertions, 1099 deletions | PASS | Session command output; `git log -1` |
| V-25 | Fast-forward push | `git push origin main` | 2026-11-29 | Exit 0; `234e189..55d9b0f  main -> main`; no force flag | PASS | Session command output; `git ls-remote origin refs/heads/main` |
| V-26 | Branch preservation | `git ls-remote origin refs/heads/main refs/heads/master` | 2026-11-29 | `main` at `55d9b0f`; `master` still at `ca1ec5b`; no branch deletion, merge, or rewrite | PASS | Session command output |

---

## 4. Historical evidence preserved (not rewritten)

| Evidence ID | Historical result | Status | Note |
|---|---|---|---|
| R3E-03 | Frontend clean install, lint 0/0 on 65 files, 15 files / 93 tests passed, build succeeded | PASS | Superseded by current V-03–V-06 with 16 files / 99 tests after reconciling default-branch realtime tests. |
| R3E-04 | Playwright `35 passed`; ledger 40 `PASS`, 0 `FAIL`, 0 `BLOCKED` | PASS | Retained from the earlier verified stack. Current revalidation V-07 failed for the runtime reason documented in V-12/V-13. |
| R3E-08 | Backend `BUILD SUCCESS`, 11/11 modules, 396 tests, `05:51 min`, finished `2026-11-28T22:22:37Z` | PASS | Independent of V-01/V-02 current clean verify. |
| R3E-10 | GitHub audit baseline at the time of the original review | PASS for audit scope | Current GitHub state is re-stated in the close-out report without rewriting the original audit. |
| R3E-12 | Feature implementation register | PASS for implementation scope | Re-confirmed source-level in F-01–F-07. |

---

## 5. Root cause of current E2E/API failure

1. Authenticated `GET http://localhost:8761/eureka/apps` returned HTTP 200 with only five applications: `SMARTPORTX-GATE`, `SMARTPORTX-GATEWAY`, `SMARTPORTX-INTEGRATION`, `SMARTPORTX-NOTIFICATION`, `SMARTPORTX-YARD`.
2. `SMARTPORTX-IDENTITY`, `SMARTPORTX-CONTAINER`, and `SMARTPORTX-VESSEL` emitted repeated Eureka heartbeat 401 errors.
3. Unauthenticated `PUT /eureka/apps/SMARTPORTX-PROBE` returned HTTP 401; the same request with valid local Eureka credentials passed Spring Security and reached Jersey (HTTP 405 for the invalid probe payload).
4. Rebuilding the Eureka container from current source succeeded, but the unauthenticated write still returned 401 and the registry did not reach eight applications.
5. Consequently the gateway returned HTTP 503 for `identity`, causing V-07 and V-08 to fail. No credential was changed and no additional runtime mutation was performed.

**INFERENCE:** The local runtime's effective Eureka security behavior is inconsistent with the source-level `permitAll` intent for `/eureka/**`. This is a residual to resolve in a separate authorized runtime-fix task; it does not invalidate the historical PASS evidence but prevents claiming a current browser/API PASS.

---

## 5A. Pushed CI run failure detail

**FACT:** GitHub Actions run `46221048118` (`CI #122`) for commit `55d9b0f` on `main` finished with status `Failure` in `2m 31s`. The run page reported three errors: two in `Docker Compose config & image builds` (steps 3 and 9) and one in `Dashboard lint, build & E2E tests` (step 9). `Backend build & tests`, `Backend SCA (OWASP Dependency-Check)`, and `Secret scan (Gitleaks)` succeeded. Artifacts `backend-test-reports` and `gitleaks-results.sarif` were produced. Full log text requires GitHub sign-in and was not retrieved.

**INFERENCE:** In the reconciled workflow, Docker job step 3 is `Validate Compose configuration` and step 9 is `Stop test stack`. The local `docker-compose.yml` contains 48 `${VAR:?}` guards, while the Docker validation job does not create the throwaway CI `.env` that the dashboard job creates; this plausibly explains both Docker errors. Dashboard job step 9 is `Start backend services (Docker Compose)`; its exact failure cause is unavailable without authenticated logs, and the documented Eureka 5/8 residual remains a plausible contributor. No CI fix was applied in this close-out.

---

## 6. Summary

- **PASS:** feature source checks, backend clean verify, dashboard lint/test/build, Compose config, local HTTP health, RabbitMQ topology, workflow lint, current-source secret scan, current default-branch CI, reviewed commit/fast-forward push, clean working tree, branch preservation.
- **FAIL:** current browser E2E, current CRUD/API probe, Eureka registry completeness, historical `main` CI run, and pushed reconciled CI run `46221048118`.
- **PARTIAL:** full-history/worktree secret scans, rubric criteria 1, 3, 4, 5.
- **NOT VERIFIED:** cloud deployment.

---

*End of verification matrix.*
