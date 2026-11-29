# Review-3 Documentation Index

**Date:** 2026-11-29  
**Purpose:** Navigation for the Review-3 implementation, verification, deployment boundary, demonstration, viva preparation, and repository close-out evidence.  
**Evidence rule:** Historical results are preserved. Revalidated results are recorded separately with commands, dates, exit codes, and log paths.

**Current Git state:** Review-3 close-out was committed as `55d9b0f` and pushed to `origin/main`; `origin/master` was not changed. Current E2E/API revalidations and pushed CI run `46221048118` remain `FAIL` for the documented residuals; cloud deployment remains `NOT VERIFIED`.

---

## Recommended reading order

1. [Complete Audit Report](REVIEW3-COMPLETE-AUDIT-REPORT.md) — initial condition, five-criterion audit, functionality/new-feature/deployment matrices, final compliance summary.
2. [Implementation Report](REVIEW3-IMPLEMENTATION-REPORT.md) — prioritized gaps, applied fixes, changed files, integration summary, residuals.
3. [New Features Report](REVIEW3-NEW-FEATURES-REPORT.md) — selection rationale and source-level detail for vessel registration, movement history, and quota adjustment.
4. [Testing and Validation](REVIEW3-TESTING-AND-VALIDATION.md) — **test evidence and exact commands/results** for backend, frontend, browser, API/DB, health, and messaging checks.
5. [Cloud Deployment Guide](REVIEW3-CLOUD-DEPLOYMENT-GUIDE.md) — **deployment limitations**; local Compose is verified, cloud deployment is not claimed.
6. [GitHub Audit](REVIEW3-GITHUB-AUDIT.md) — branch, commit, remote, CI, credential-literal, and baseline hygiene audit.
7. [Technical Demonstration Guide](REVIEW3-TECHNICAL-DEMONSTRATION-GUIDE.md) — **technical demonstration** path, startup commands, routes, and demo boundaries.
8. [Individual Viva Preparation](REVIEW3-INDIVIDUAL-VIVA-PREPARATION.md) — **viva preparation** with 45 source-based questions and a truthful contribution script.
9. [Repository Baseline](REVIEW3-REPOSITORY-BASELINE.md) — pre-integration repository state before documentation relocation or hygiene edits.
10. [Repository Close-out Report](REVIEW3-REPOSITORY-CLOSEOUT-REPORT.md) — final status, branch/Git safety, residuals, and approval boundary.
11. [Repository Changelog](REVIEW3-REPOSITORY-CHANGELOG.md) — exact integration changes and explicit no-change list.
12. [Verification Matrix](REVIEW3-VERIFICATION-MATRIX.md) — current commands, exit codes, results, log paths, and status vocabulary.
13. [Security Findings](REVIEW3-SECURITY-FINDINGS.md) — secret-scan results, severity findings, controls, and unresolved security actions.

---

## Question-to-document map

| Need | Document |
|---|---|
| Exact test evidence | [REVIEW3-TESTING-AND-VALIDATION.md](REVIEW3-TESTING-AND-VALIDATION.md) |
| Implementation details and fix register | [REVIEW3-IMPLEMENTATION-REPORT.md](REVIEW3-IMPLEMENTATION-REPORT.md) |
| New feature architecture and integration | [REVIEW3-NEW-FEATURES-REPORT.md](REVIEW3-NEW-FEATURES-REPORT.md) |
| Technical demonstration | [REVIEW3-TECHNICAL-DEMONSTRATION-GUIDE.md](REVIEW3-TECHNICAL-DEMONSTRATION-GUIDE.md) |
| Viva preparation | [REVIEW3-INDIVIDUAL-VIVA-PREPARATION.md](REVIEW3-INDIVIDUAL-VIVA-PREPARATION.md) |
| Deployment limitations / cloud boundary | [REVIEW3-CLOUD-DEPLOYMENT-GUIDE.md](REVIEW3-CLOUD-DEPLOYMENT-GUIDE.md) |
| GitHub branch and CI audit | [REVIEW3-GITHUB-AUDIT.md](REVIEW3-GITHUB-AUDIT.md) |
| Initial/final criterion status | [REVIEW3-COMPLETE-AUDIT-REPORT.md](REVIEW3-COMPLETE-AUDIT-REPORT.md) |
| Current close-out status and residuals | [REVIEW3-REPOSITORY-CLOSEOUT-REPORT.md](REVIEW3-REPOSITORY-CLOSEOUT-REPORT.md) |
| Exact integration change register | [REVIEW3-REPOSITORY-CHANGELOG.md](REVIEW3-REPOSITORY-CHANGELOG.md) |
| Current command/exit-code/log matrix | [REVIEW3-VERIFICATION-MATRIX.md](REVIEW3-VERIFICATION-MATRIX.md) |
| Security findings and secret-scan boundary | [REVIEW3-SECURITY-FINDINGS.md](REVIEW3-SECURITY-FINDINGS.md) |

---

## Preservation note

The reports retain their original evidence IDs (`R3E-01`…`R3E-12`) and historical timestamps. Revalidated runs are appended with their own dates and log paths; historical results were not silently rewritten to appear current.

---

*End of Review-3 documentation index.*
