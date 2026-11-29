# SmartPortX — Review-3 Repository Changelog

**Date:** 2026-11-29  
**Scope:** Changes made during Review-3 final repository integration and close-out.  
**Preservation rule:** Historical evidence and prior reports were not rewritten. Reconciliation notes were added where new facts required clarification.  
**Git rule:** The reviewed integration change set was committed on branch `main` as `55d9b0f0f5f30568e3a0db0d700c0cbb81fc6ad5` and pushed by fast-forward after explicit approval. No merge, force-push, history rewrite, reset, clean, branch deletion, volume removal, or deployment was performed. Baseline HEAD was `234e189985fd859bce14a0feadecfa6682139064`.

---

## 1. Phase 0 — baseline created before any change

| Change | Path | Purpose |
|---|---|---|
| Added | `docs/reviews/review-3/REVIEW3-REPOSITORY-BASELINE.md` | Record branch, HEAD, remote, branch divergence, dirty-tree counts, and remote branches before integration. |

Baseline facts: branch `main`; HEAD `234e189985fd859bce14a0feadecfa6682139064`; origin `https://github.com/varun-150/Smartport-X`; GitHub default branch `master` at `ca1ec5beaa2d7177b3c5cb94b22e9686ccd56a4b`; no local or remote tags.

---

## 2. Eight-document integration

All eight existing Review-3 documents were relocated under `docs/reviews/review-3/` and an index was added.

| Change | Paths |
|---|---|
| Added index | `docs/reviews/review-3/README.md` |
| Relocated/preserved | `REVIEW3-COMPLETE-AUDIT-REPORT.md`, `REVIEW3-IMPLEMENTATION-REPORT.md`, `REVIEW3-NEW-FEATURES-REPORT.md`, `REVIEW3-TESTING-AND-VALIDATION.md`, `REVIEW3-CLOUD-DEPLOYMENT-GUIDE.md`, `REVIEW3-GITHUB-AUDIT.md`, `REVIEW3-TECHNICAL-DEMONSTRATION-GUIDE.md`, `REVIEW3-INDIVIDUAL-VIVA-PREPARATION.md` |
| Added close-out reports | `REVIEW3-SECURITY-FINDINGS.md`, `REVIEW3-VERIFICATION-MATRIX.md`, `REVIEW3-REPOSITORY-CHANGELOG.md`, `REVIEW3-REPOSITORY-CLOSEOUT-REPORT.md` |

---

## 3. Root repository documentation and hygiene

| Change | File | Detail |
|---|---|---|
| Rewritten | `README.md` | Professional repository overview, local-run instructions, verification boundary, and explicit statement that no cloud deployment URL is claimed. |
| Rewritten | `.gitignore` | Excludes `.env`, `.env.*`, `*.pem`, `*.jks`, `*.p12`, `*.keystore`, `secrets/`, `target/`, `node_modules/`, `dist/`, `coverage/`, `test-results/`, `playwright-report/`, and `.tmp/` while explicitly keeping `.env.example`. |
| Edited | `.smartport/API-CONTRACTS.md` | Replaced truncated JWT/refresh-token documentation examples with explicit `<...not-a-real-token>` placeholders. Historical commits were not rewritten. |
| Edited | `scripts/rabbit-topology.sh` | Removed one trailing-whitespace line so `git diff --check` exits 0. No logic change. |

---

## 4. CI workflow reconciliation

`/.github/workflows/ci.yml` was rewritten to preserve the strongest checks from local `main` and GitHub default branch `master`.

| Source | Preserved behavior |
|---|---|
| Local `main` | `concurrency` group with `cancel-in-progress`; `dependency-scan` job using opt-in `sca` profile and `NVD_API_KEY` secret fallback; backend test-report artifacts. |
| `origin/master` | Backend service container with secret-or-fallback password; per-service database initialization; Java 25; dashboard E2E via Playwright; `docker-validation` job with Compose build, health checks, Eureka registration check, RabbitMQ topology/DLQ checks; Gitleaks with `fetch-depth: 0`. |
| Close-out fix | Replaced unused `for attempt in {1..N}` variables with `for _ in {1..N}` after `actionlint` reported SC2034. Final `actionlint` exit code 0. |

**FAIL:** The reconciled workflow was pushed in commit `55d9b0f`. Its GitHub run `46221048118` (`CI #122`) failed in Docker validation and dashboard E2E; backend, SCA, and Gitleaks passed. The previously verified successful run validates `master` at `ca1ec5b`. No CI fix was applied in this close-out.

---

## 5. Default-branch deployment preparation files added

These files existed on `origin/master` but not in the local `main` working tree. They were added without overwriting any existing local file.

| Category | Files |
|---|---|
| Deployment Dockerfiles | `deploy/Dockerfile.container`, `deploy/Dockerfile.eureka`, `deploy/Dockerfile.gate`, `deploy/Dockerfile.gateway`, `deploy/Dockerfile.identity`, `deploy/Dockerfile.integration`, `deploy/Dockerfile.notification`, `deploy/Dockerfile.vessel`, `deploy/Dockerfile.yard` |
| Deploy scripts | `deploy/init-schema.sh`, `deploy/start-app.sh` |
| Render blueprints | `render.backend.yaml`, `render.frontend.yaml` |
| Dashboard Render assets | `smartportx-dashboard/Dockerfile.render`, `smartportx-dashboard/nginx.render.conf` |
| Default-branch unit test | `smartportx-dashboard/src/lib/realtime.test.ts` |

All copied files were normalized to UTF-8 without BOM so lint does not report irregular whitespace.

**Boundary:** These are cloud deployment preparation artifacts only. No cloud deployment, URL, TLS configuration, secret manager integration, or smoke test is claimed.

---

## 6. Realtime implementation reconciliation

Adding `origin/master`'s `realtime.test.ts` exposed a divergence between branch implementations:

| Step | Result |
|---|---|
| Added `realtime.test.ts` from `master` | Build initially failed because `topicAllowed` was not exported locally. |
| Exported local `topicAllowed` | Unit tests then failed because local `TOPIC_ROLES` did not support dynamic container/yard/gate topics expected by the default-branch test. |
| Temporarily adopted `origin/master` `realtime.tsx` | Default-branch test passed, but the existing local `realtime.test.tsx` failed because static subscriptions and latest-token CONNECT headers were missing. |
| Final merged implementation | `smartportx-dashboard/src/lib/realtime.tsx` now combines dynamic topic authorization, latest Bearer token on CONNECT, static authorized topics, and exact dynamic subscriptions. |
| Revalidation | Lint exit 0 (66 files, 0 warnings/0 errors); tests exit 0 (16 files, 99 tests); build exit 0. |

No behavior was fabricated: the merged implementation retains explicit connection states and does not invent messages when connectivity is unavailable.

---

## 7. Documentation corrections

| File | Change |
|---|---|
| Seven Review-3 reports | Added a dated reconciliation note clarifying that “no cloud manifests” claims were scoped to the original local `main` tree; `master` contains Render/deploy preparation files only. Reports affected: Complete Audit, Implementation, New Features, Cloud Deployment Guide, GitHub Audit, Technical Demonstration Guide, Individual Viva Preparation. |
| `REVIEW3-TECHNICAL-DEMONSTRATION-GUIDE.md` | Corrected stale backend log pointer to historical `review3-backend-verify-final2.log` and added close-out log `review3-integration\backend-clean-verify.log`. |
| `REVIEW3-GITHUB-AUDIT.md` | Corrected CI command from `mvn -B -ntp verify` to `mvn -B clean verify`. |
| `REVIEW3-CLOUD-DEPLOYMENT-GUIDE.md` | Corrected documented backend command to `mvn -B clean verify`. |
| `REVIEW3-INDIVIDUAL-VIVA-PREPARATION.md` | Corrected command and pointed current revalidation to `REVIEW3-VERIFICATION-MATRIX.md`. |
| All report indexes | Updated to include the new close-out reports and verify current status counts. |

---

## 8. Security and verification actions

| Action | Detail |
|---|---|
| Gitleaks history scan | 10 findings in historical documentation examples at `234e189` and `bbbb46d`; current tracked documentation was changed to placeholders. History was not rewritten. |
| Gitleaks tracked-file scan | Exit 0; 0 findings across 632 tracked working-tree files. |
| Gitleaks worktree scan | Exit 1; findings limited to ignored `.env`, `.tmp/` snapshot, and `target/` reports. |
| Workflow lint | `actionlint` exit 0 after fix. |
| Eureka runtime repair attempt | `docker compose up -d --build --no-deps --wait --wait-timeout 300 eureka` exit 0; no repository change. Did not resolve the 5/8 registry residual. |
| No secret rotation | No credential, token, private key, or `.env` value was printed, committed, or rotated. |

---

## 9. Preserved working-tree state before commit

Two tracked generated Playwright artifacts were deleted in the reviewed working tree and were included as deletions in the integration commit:

- `smartportx-dashboard/test-results/login-Public-login-smoke-r-65dcf-n-in-form-without-a-backend/error-context.md`
- `smartportx-dashboard/test-results/login-Public-login-smoke-s-255dc-lidation-on-an-empty-submit/error-context.md`

These are test-run outputs, not source. They were preserved as pre-existing deletions rather than restored, overwritten, or treated as new changes. Before staging, default `git status --porcelain` reported 147 entries (89 modified, 2 deleted, 56 untracked directory/file entries); with `--untracked-files=all`, 171 entries were visible (89 modified, 2 deleted, 80 untracked files). After commit and push, the working tree has 0 entries.

---

## 10. Explicitly not done

- No `git merge`, `git reset`, `git clean`, force-push, history rewrite, or branch deletion.
- No production or cloud deployment.
- No volume removal, data deletion, or destructive database operation.
- No SmartPortX/HarborFlow rename, merge, or artifact crossover.
- No rewriting of historical review evidence.
- No claim of positive live vessel registration or positive live quota mutation.
- No claim of MQTT protocol proof, 80%+ coverage, or deployed URL.

---

## 11. Post-approval Git actions

| Action | Exact result |
|---|---|
| `git fetch origin` | Exit 0; local HEAD unchanged at `234e189`; `origin/main` unchanged at `234e189` before commit. |
| `git add -A` | Exit 0; staged the reviewed non-ignored change set; staged secret/key file count 0; staged `diff --check` exit 0. |
| `git commit -m "chore: finalize Review-3 integration and verification evidence"` | Exit 0; commit `55d9b0f0f5f30568e3a0db0d700c0cbb81fc6ad5`; 171 files changed, 11510 insertions, 1099 deletions. |
| `git push origin main` | Exit 0; `234e189..55d9b0f  main -> main`; fast-forward only; no force flag. |
| Verification after push | Local `main` and `origin/main` both `55d9b0f`; `origin/master` still `ca1ec5b`; `git status --porcelain --untracked-files=all` 0 entries. |

---

*End of repository changelog.*
