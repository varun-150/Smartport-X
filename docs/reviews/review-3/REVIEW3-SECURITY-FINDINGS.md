# SmartPortX — Review-3 Security Findings

**Date:** 2026-11-29  
**Scope:** Repository source, workflow configuration, local working tree, Git history, CI workflow, and local runtime configuration. No credential value, access token, refresh token, private key, or certificate is reproduced here.  
**Rule:** Findings are classified CRITICAL / HIGH / MEDIUM / LOW / INFORMATIONAL. No production secret or credential was rotated.

---

## 1. Scan methods and evidence

| Method | Command | Result | Evidence |
|---|---|---|---|
| Gitleaks history scan | `docker run --rm -v <repo>:/repo:ro -v <out>:/out zricethezav/gitleaks:v8.24.3 detect --source /repo --no-banner --redact --report-format json --report-path /out/gitleaks-clean.json` | Exit 1; 10 historical documentation findings | `%TEMP%\opencode\review3-integration\gitleaks-clean.json` |
| Gitleaks worktree scan | Same command with `--no-git` | Exit 1; 18 findings, all in ignored local artifacts | `%TEMP%\opencode\review3-integration\gitleaks-worktree.json` |
| Gitleaks tracked-file scan | `git ls-files` copied to a temporary directory, then Gitleaks `--no-git` over that directory | Exit 0; 0 findings in 632 tracked files | `%TEMP%\opencode\review3-integration\gitleaks-tracked.json` |
| Gitleaks current-source scan | `git ls-files --cached --others --exclude-standard` copied to a temporary directory, then Gitleaks `--no-git` | Exit 0; 0 findings in 712 non-ignored files, including the new close-out reports | `%TEMP%\opencode\review3-integration\gitleaks-current-source.json` |
| Workflow lint | `docker run --rm -v <repo>:/repo:ro -w /repo rhysd/actionlint:latest -color` | Exit 0 after fixing unused loop variables | `%TEMP%\opencode\review3-integration\actionlint-final.log` |
| Credential-keyword source scan | Local read-only pattern scan over source/config/docs | 39 literal hits, all in CI examples, tests, docs, or ignored snapshot files | Session evidence only |

**FACT:** The GitHub default branch CI run `46209133613` at `ca1ec5b` completed on 2026-11-29 with all four jobs successful, including `Secret scan (Gitleaks)`.

---

## 2. Findings

| ID | Severity | Finding | Evidence / scope | Disposition |
|---|---|---|---|---|
| SEC-01 | **MEDIUM** | An ignored local `.env` file contains credential literals used by the local Compose stack. | Gitleaks worktree scan: `/repo/.env` lines 8, 10, 13, 15, 16, 17. It is excluded by `.gitignore` and is not staged or committed. | Preserved locally as required. No value printed. Never stage `.env`. |
| SEC-02 | **LOW** | Ten Gitleaks `generic-api-key` findings exist in historical commits of `.smartport/API-CONTRACTS.md`. The matched strings were truncated JWT/refresh-token examples ending in `...`, not usable secrets. | Lines 423, 424, 465, 477, 478 at commits `234e189` and `bbbb46d`. | Current working-tree documentation was changed to explicit `<...not-a-real-token>` placeholders. Historical commits were not rewritten. |
| SEC-03 | **LOW** | Five Gitleaks worktree findings remain in an ignored historical snapshot under `.tmp/audit-20261128/tracked-snapshot/`. | `.tmp/` is excluded by `.gitignore`; not staged. | Leave ignored. Do not commit `.tmp/`. |
| SEC-04 | **LOW** | Eight Gitleaks worktree findings are in generated Surefire XML under `target/surefire-reports/`. | `target/` is excluded by `.gitignore`; not staged. | Leave ignored. Clean build outputs are regenerated after verification. |
| SEC-05 | **LOW** | CI uses hardcoded throwaway credentials for ephemeral containers and demo E2E users. | `.github/workflows/ci.yml` dashboard job. These are CI-only values, not production secrets. | Preserved from the default branch workflow. Production deployments must inject secrets from a secret manager. |
| SEC-06 | **LOW** | GitHub Actions uses tag-pinned third-party actions (`actions/*@v4`, `gitleaks/gitleaks-action@v2`) and has no explicit `permissions:` block. | `.github/workflows/ci.yml`. | Audited, not changed. SHA pinning and least-privilege permissions are recommended hardening, not a reproducible defect in this task. |
| SEC-07 | **INFORMATIONAL** | Render blueprints on the default branch use `sync: false` environment variables and contain no deployed URL or secret value. | `render.backend.yaml`, `render.frontend.yaml`. | Classified as cloud deployment preparation only. No deployment is claimed. |
| SEC-08 | **INFORMATIONAL** | Eureka UI returns HTTP 401 for unauthenticated requests; the authenticated `/eureka/apps` endpoint is reachable. | Local runtime check at `http://localhost:8761`. | Expected behavior for the configured security posture. |
| SEC-09 | **INFORMATIONAL** | Three long-running local services emitted Eureka heartbeat 401 errors; the authenticated registry lists five application services, not eight. | `smartportx-identity`, `smartportx-container`, `smartportx-vessel` logs. | Operational residual. Rebuilding the Eureka container from current source exited 0 but did not change the behavior; no credential or source authorization rule was changed. Recorded in the verification matrix. |

---

## 3. Positive security controls verified

| Control | Evidence | Verdict |
|---|---|---|
| `.env` and local secrets excluded | `.gitignore` excludes `.env`, `.env.*`, `*.pem`, `*.jks`, `*.p12`, `*.keystore`, `secrets/`; `.env.example` is explicitly kept | PASS |
| Build/test/browser artifacts excluded | `.gitignore` excludes `target/`, `node_modules/`, `dist/`, `coverage/`, `test-results/`, `playwright-report/` | PASS |
| No private-key block in scanned source | Credential-keyword scan and Gitleaks produced no private-key finding | PASS |
| JWT secret handling | RS256/JWKS remains service-side; production keystore fail-closed behavior preserved from Review-2 | PASS (source-level) |
| Service-side authorization | `ADMIN`/`TERMINAL_OP` checks present in vessel, gate, and container controllers; client-supplied `adjustedBy` omitted | PASS |
| Secret scanning in CI | `security-scan` job runs Gitleaks on push/PR; latest default-branch run succeeded; the `main` run `46221048118` also completed this job successfully even though other jobs failed | PASS |
| Current tracked change set | Gitleaks over 632 tracked files and 712 total non-ignored files: exit 0, 0 findings | PASS |
| Workflow syntax and shell lint | `actionlint` exit 0 after replacing unused loop variables | PASS |

---

## 4. Unresolved security actions requiring authorization

1. Rotate any real local development credentials only if they were shared outside the machine; no rotation was performed here.
2. Pin GitHub Actions to commit SHAs and add an explicit least-privilege `permissions:` block if repository policy requires it.
3. Provide cloud secrets through a managed secret store at deployment time; no cloud deployment was performed.
4. Investigate the local Eureka heartbeat 401 residual before claiming eight-service registration in this specific long-running stack.

---

## 5. Conclusion

**FINDING SUMMARY:** No CRITICAL or HIGH repository secret exposure was found in the current tracked change set. MEDIUM/LOW findings are limited to ignored local artifacts, historical documentation examples, CI-only throwaway values, and workflow hardening recommendations. No secret value is reproduced in this report.

---

*End of security findings.*
