# eFruitMandi Ecosystem

## 1. Company and Product Overview

Orchard Growers Private Limited develops eFruitMandi.live, an agricultural marketplace connecting growers, buyers and logistics partners. OrchardGrowers.in covers retail products and orchard services. Both products share operations tooling.

This npm-workspaces monorepo contains two customer-facing web apps, a shared operations panel, and the Express API they use. The names eFruitMandi.live and OrchardGrowers.in describe the products; repository configuration does not establish which domains or revisions are currently deployed.

**Start here** — Read [agent instructions](AGENTS.md) and the relevant application guide before work. Use the [task record](#standard-development-task-template) for proposals and the [release checklist](#22-production-readiness-checklist) for release decisions.

## 2. Project Vision and Objectives

Help growers offer lots, buyers evaluate evidence and drivers document delivery. Aim for traceability from each offer to the order, receipt, fees and settlement. Keep identity evidence private and tell users when analysis is unavailable. The [project constitution](docs/PROJECT_CONSTITUTION.md) describes intended outcomes. Verify each capability against the current implementation and test evidence.

## 3. Repository Structure

### Applications

| Workspace | Purpose | Guide |
| --- | --- | --- |
| eFruitMandi frontend | Public fruit-lot discovery and trading flows for growers, buyers, and drivers. Public profiles, rates, and editorial pages are also included. | [eFruitMandi README](apps/efruitmandi-frontend/README.md) |
| Orchard Growers frontend | Product storefront, orchard services and information, customer accounts, cart, and checkout. | [Orchard Growers README](apps/orchardgrowers-frontend/README.md) |
| Admin panel | Role-scoped operations for both products, including verification, catalog, orders, logistics, mail, and internal tools. | [Admin README](apps/admin-panel/README.md) |
| Backend | Express REST API, authentication, marketplace and storefront operations, admin APIs, workers, and data synchronization. | No dedicated backend README is present; start from [server.js](apps/backend/server.js) and [backend package scripts](apps/backend/package.json). |

### Shared packages

- [shared-config package](packages/shared-config/package.json) and [fruit-search configuration](packages/shared-config/fruitSearch.mjs): fruit names, aliases, and matching behavior shared by frontend and backend.
- [shared-types](packages/shared-types/package.json), [shared-ui](packages/shared-ui/package.json), and [shared-utils](packages/shared-utils/package.json): shared-source packages; confirm import usage before relying on them.

This repository includes no dedicated README in apps/backend or packages. Production data, enabled integrations, hosted domains, response behavior, and which worktree changes have been deployed require external verification.

The root [manifest](package.json), [lockfile](package-lock.json) and [Turbo configuration](turbo.json) define workspace tooling. The [architecture notes](docs/ARCHITECTURE.md) and [fruit intelligence index](docs/fruit-intelligence-platform/00_Master_Index.md) include design material. Use the paths in this table and current manifests when older examples differ.

## 4. System Architecture

### Shared data and main flows

The backend connects to MongoDB through Mongoose. Its User model supports grower, buyer, and driver profiles; Admin is a separate model. A Product can represent a fruit lot or an Orchard catalog product. Platform/resource filters and the shared public-lot lifecycle services control which products are returned to each marketplace. Auctions reference products; quotations connect buyers, growers, and lots; orders capture deals or storefront checkout; delivery and logistics records connect to orders and drivers. MandiRate and FruitCategory hold market-rate records and commodity categories.

Public eFruitMandi routes read published profiles, searchable marketplace data, eligible lots/auctions, mandi-rate records, and frontend-defined editorial content. Registration, profile changes, KYC, listing, offers, order management, and delivery actions use authenticated or role-restricted APIs. Orchard catalog reads are public; account pages are gated in the frontend, while checkout supports optional authentication in the API. Admin data routes enforce backend authentication and permissions in addition to the panel's route/tab checks.

The code contains adapters or routes for OTP/OAuth, file storage, payments, rate imports, and logistics. Their configuration, provider availability, and production operation are not established by repository source alone.

The [API entry point](apps/backend/server.js) also hosts Socket.IO, scheduled work and background workers. Trace write paths through route permissions, controllers, models, events and external effects. A working page alone cannot establish that a transaction completed.

### SEO and hosting shape

The eFruit frontend has Vercel routing/configuration, serverless public-page handling, prerendering, and a backend-generated sitemap. Its postbuild prerender step fetches the backend sitemap and public API data; SEO validation scripts also make HTTP requests. Orchard and Admin have Vercel SPA rewrites. The backend starts an Express server on PORT (default 5000) and reads MONGO_URI for its database connection. These files document intended wiring, not successful or current deployments.

## 5. Technology Stack

The frontends use React 18, React Router, and Vite. The backend uses Express and Mongoose with MongoDB. The repository also has shared-config, shared-types, shared-ui, and shared-utils workspaces. The shared fruit-search configuration is directly imported by marketplace search, rate, sitemap, prerender, and fruit-hub code. Other shared packages contain exported TypeScript interfaces, UI components, and helpers; current application import usage should be checked before assuming they are part of a runtime flow.

The backend runs on Node.js. Scanning uses browser media APIs, image processing with Sharp, Tesseract.js OCR and TensorFlow.js MobileNet classification. Test tooling includes Vitest, Node test scripts and workspace-specific checks. See each manifest for versions and scripts.

## 6. Application Modules

| Area | Implementation in source | Limits to preserve in planning |
|---|---|---|
| eFruitMandi | Authentication, multiple role profiles, KYC, listings, auctions, quotations, orders, delivery, receiving scans, rates and public content | Verify provider access and role eligibility independently. See section 16 for scanning gaps. |
| Orchard Growers | Storefront, services, cart, checkout, accounts and tracking | Browser cart and backend order state have different lifecycles. Check optional checkout authentication separately. |
| Admin panel (OGMP) | Personnel permissions, verification, marketplace monitoring, orders, logistics, business mail and reporting | Some panels show plans. Orchard units, invoices and sales history use browser storage. Marketplace transaction documents are separate. |
| Shared backend | Authenticated APIs, media handling, payments, notifications, jobs and data synchronization | Configured adapters and simulated payments do not establish real delivery, reconciliation or settlement. |

## 7. Development Environment

Use Windows PowerShell, Git and a Node.js version compatible with the locked workspace dependencies. The root manifest specifies `npm@11.11.0`. Use `npm.cmd` on Windows. Keep Execution Policy, Defender and Firewall intact. Check the installed versions before proposing dependency changes.

Use a local MongoDB instance bound to loopback for development. The [older setup guide](docs/development-setup.md) mentions PostgreSQL and generic migration commands. This backend uses [MongoDB through Mongoose](apps/backend/config/db.js). Root Turbo database commands alone do not establish a migration implementation.

## 8. Local Installation and Setup

These are founder-run instructions. Before installation or startup, review the target workspace, lifecycle scripts and environment boundaries in section 9. Use a clean checkout for installation. `npm.cmd ci` replaces the installed dependency tree.

```powershell
# From the repository root
node --version
npm.cmd --version
git status --short
npm.cmd ci
```

### Workspace commands

Root scripts delegate through Turbo. Use targeted commands for isolated testing. Generic development and start scripts can use different network bindings or settings.

```powershell
npm.cmd run dev
npm.cmd run build
npm.cmd run start
npm.cmd run lint
npm.cmd run test
```

## 9. Environment Configuration

| Environment | Purpose | Evidence and required boundary |
|---|---|---|
| DEV | Local development and debugging | Full external isolation and trusted multi-device HTTPS remain unverified. |
| QA | Functional, integration and regression testing | Proposed dedicated environment with resettable synthetic fixtures and isolated test providers. No running instance verified. |
| STAGING | Production-like rehearsal and founder UAT | Proposed separate database, credentials, storage, sandbox providers and release candidate. No running instance verified. |
| PROD | Approved live operations | Deployment-related files exist. Current revision, domains, infrastructure and provider state require operator verification. |

**Mandatory preflight** — Record the target, API, file and socket origins, database name, storage destination, job settings and provider modes without secret values. Separate credentials, accounts, databases and storage by environment. Stop if any target is unknown or a non-production process could reach live data or services.

- Review `MONGO_URI`, `PORT` and optional integrations such as `DATA_GOV_API_KEY`. The server also loads general environment settings. Check inherited settings, workers and scheduled imports.
- Review `VITE_API_BASE_URL`, `VITE_API_URL`, `VITE_SOCKET_URL` and `VITE_FILE_BASE_URL`. Browser configuration is public. [API origin selection](apps/efruitmandi-frontend/src/utils/apiOrigin.js) and [OTP routing](apps/efruitmandi-frontend/src/utils/msg91OtpWidget.js) can select a public endpoint from a LAN host. Require trusted HTTPS, verified same-origin routing and restricted LAN access before mobile camera tests.
- Confirm local storage or dedicated test storage, demo OTPs, simulated checkout or sandbox keys, and isolated mail, SMS, OAuth, analytics and AI. Check Cloudinary uploads, external model downloads and SEO requests explicitly. Block testing if isolation cannot be demonstrated. These are operator controls until implemented and verified in code.

## 10. Enterprise Software Development SOP

Use this sequence for every task. A small documentation fix can use one short record and a focused diff review. Authentication, KYC, payment, data and infrastructure changes need deeper review, negative tests and recovery evidence. Record why a step is inapplicable. Leave future gates pending. Do not skip approval or deploy an untested feature.

1. **Requirement identification** — Name the user, problem and desired outcome.
2. **Requirement documentation** — Open the task record with scope, exclusions and measurable acceptance criteria.
3. **Existing implementation inspection** — Read guides, current code, worktree changes, tests and known gaps.
4. **Technical feasibility assessment** — Check platform constraints and alternatives.
5. **Dependency and impact analysis** — Identify consumers, data, integrations and failure paths.
6. **Security and privacy assessment** — Identify sensitive data, permissions, external calls and mitigations.
7. **Implementation planning** — Propose the smallest change, verification steps and rollback.
8. **Founder approval** — Record the approved scope, decision, date and any conditions. Reapprove material changes.
9. **Git branch creation** — Obtain explicit branch authorization. Record the base revision and work branch or an approved worktree-only exception.
10. **Controlled implementation** — Limit edits to approved files and preserve unrelated work.
11. **Code review** — Inspect the complete diff, contracts, failure handling and security. Record reviewer and findings.
12. **Unit testing** — Exercise changed logic and edge cases.
13. **Integration testing** — Verify component boundaries, persistence and provider isolation.
14. **Functional testing** — Run the approved user scenarios.
15. **Regression testing** — Check existing workflows and affected consumers.
16. **Security testing** — Verify authorization, validation, privacy and safe failure.
17. **User Acceptance Testing (UAT)** — Founder or designated user evaluates the agreed criteria and records evidence.
18. **Release approval** — Founder authorizes a specific candidate, target, operator and release window.
19. **Controlled production deployment** — Authorized operator follows section 18.
20. **Post-deployment monitoring** — Compare smoke checks and monitored signals with the baseline.
21. **Rollback if necessary** — Follow the recorded recovery plan and verify service and data.
22. **Documentation update** — Capture final behavior, results, outstanding risks and release decision.

## 11. Git and Version Control Policy

| Branch | Intended use |
|---|---|
| `main` | Reviewed, approved production-ready code |
| `develop` | Optional integration branch if adopted |
| `feature/*` | Scoped new functionality |
| `bugfix/*` | Corrections to existing behavior |
| `hotfix/*` | Urgent production corrections with review and focused regression tests |
| `release/*` | Optional stabilization and release preparation |

Check the current branch, base commit and dirty files first. Do not create, switch, rename or delete branches without explicit approval. No unauthorized direct changes to production branches. Preserve other work and avoid history rewrites. Prefer a small reviewed pull request linked to the task, acceptance evidence and rollback plan.

Use meaningful messages such as `DOC-001 docs: document release approvals`. Exclude secrets and generated evidence containing private data. For approved releases, record a version tag, immutable revision, artifact identifier and previous known-good version. Only authorized operators may merge, push or tag. Branch protections and automation must be verified separately.

## 12. Testing and Quality Assurance Policy

Record one result per scenario, with task ID, revision, environment, device/browser, operator, date, expected and observed behavior, and sanitized evidence or blocker. The founder runs builds and tests unless explicitly delegated.

| Result | Meaning |
|---|---|
| PASS | Executed and observed the expected result |
| FAIL | Executed and observed a deviation |
| BLOCKED | A prerequisite prevented execution. Record the blocker and owner. |
| NOT TESTED | No execution evidence. Record the reason, including out-of-scope cases. |

| Test type | Minimum evidence for applicable changes |
|---|---|
| Unit | Normal, boundary and invalid inputs |
| Integration | Component interactions, persistence and provider failures |
| Functional | Complete user action and resulting state |
| Regression | Previously working adjacent journeys |
| API | Request/response contracts, status codes and authorization |
| Database | Constraints, consistency, retry behavior and recovery |
| Security | Access denial, data isolation and sensitive output checks |
| Performance | Representative workload, latency and resource use against agreed limits |
| UI/UX | Loading, errors, recovery, keyboard use and clear feedback |
| Responsive design | Layout, orientation, zoom and touch controls |
| Cross-browser | Named browser and OS versions, permissions and fallbacks |
| Multi-device | Separate users, simultaneous updates, sessions and reconnects |
| User acceptance | Founder decision against each acceptance criterion |
| Production smoke | Approved low-impact checks after release, with no real transactions or sensitive test uploads |

An authorized operator can run the following checks in an isolated environment.

```powershell
npm.cmd --workspace=apps/backend run test
npm.cmd --workspace=apps/efruitmandi-frontend run test:fruit-search
npm.cmd --workspace=apps/efruitmandi-frontend run test:seo
npm.cmd --workspace=apps/admin-panel run test -- --run
npm.cmd --workspace=apps/orchardgrowers-frontend run test -- --run
```

The [eFruitMandi manifest](apps/efruitmandi-frontend/package.json) has a placeholder general test script. The backend build script only prints a message. Check actual test counts and failures. A successful wrapper exit is insufficient. Hosted SEO validation and postbuild prerendering require approved network targets.

## 13. Security and Data Privacy Policy

- Apply least privilege, separate user and admin identities, verify role and object ownership on the server, and enforce authentication expiry, retry limits and one-time use. Validate input, upload type and size. Use HTTPS for sensitive traffic and mobile cameras.
- Use synthetic documents and consenting test participants. Minimize KYC, face video and bank data. Define collection purpose, authorized reviewers, retention, deletion and recovery before collection. Restrict access, protect stored media and backups, and keep private assets off public URLs.
- Keep secrets in approved secret storage or ignored local settings. Never expose passwords, OTPs, tokens, private keys, real documents or biometric data in source, browser configuration, logs, diffs, tickets or screenshots. Redact evidence and escalate accidental disclosure immediately.
- Assess dependency advisories and lockfile changes before release. Document impact and remediation. Obtain approval for upgrades. Keep Windows Defender and Firewall enabled.
- Use sandbox or simulated payments and isolated providers during testing. Disable unintended real messages, uploads, payouts and analytics. Follow the [authentication policy](docs/AUTHENTICATION_AND_TEST_POLICY.md) and section 19 for incidents.

## 14. API Development Standards

Document the route, method, caller, permissions, schema, error responses and side effects. Validate and normalize on the server. Return appropriate HTTP status codes and safe messages. Bound list sizes, upload sizes and timeouts. Apply retry limits and idempotency to consequential writes, particularly order, payment and webhook processing. Verify provider signatures where applicable.

Review every consumer, including mobile and admin flows. Preserve compatible aliases described in [backend compatibility notes](apps/backend/COMPAT.md). Plan breaking changes with versioning, migration, deprecation and explicit approval. Include contract, denial and duplicate-request tests.

## 15. Database Management Policy

Record the exact database, collections, schema/index changes, affected counts and recovery owner. Obtain explicit approval for migration, reset, destructive work or production access. Prefer backward-compatible changes and reversible steps. Preserve audit and financial history. Never copy production identity data into test fixtures.

Before a risky write, verify a protected backup and a successful restore rehearsal in an isolated database. Record the recovery point, acceptable downtime, validation queries and rollback decision. Rehearse on synthetic data, compare counts and invariants, and reconcile balances and references afterward. Stop on unexpected differences. A code rollback alone cannot reverse stored writes.

## 16. AI and Scanning Module Testing

Use the matrix below to plan tests against the selected revision. Only execute implemented paths. Mark absent functionality NOT TESTED with a gap note. Mark missing prerequisites BLOCKED. Never treat a plan, simulated result or model confidence as measured accuracy.

| Journey | What to test | Known boundary |
|---|---|---|
| Authentication and KYC | Register, login, switch roles, verify valid, wrong, expired and reused OTPs. Exercise rear-camera boundaries, alignment, blur, glare, OCR and mismatches. Test front-camera movement, automatic face capture, consent, video review and retry for buyer, grower and driver. | Document readiness is automatic, with manual shutter. Browser landmark support varies. Movement checks do not establish biometric identity. Test pending review, rejection, remarks and resubmission only in a verified manual-review environment. |
| Grower scanning | Capture real samples under varied lighting, test retakes, classification, storage, lot attachment and report generation. Compare counting, grading and quality results with measured samples only when available. | [MobileNet classification](apps/efruitmandi-frontend/src/utils/fruitRecognition.js) and OCR require model assets. [Provider analysis](apps/backend/services/fruitAnalysisProviderService.js) needs a configured service. [Local analysis](apps/backend/services/fruitAnalysisService.js) has placeholder stages. |
| Marketplace | Use separate grower, buyer and driver accounts. List a lot, place an offer, test counteroffers where available, accept, create a deal, simulate payment, assign logistics, record pickup, delivery and buyer receiving. Check invoices, commission, settlement and transaction records. | Verify receiving scan attachment and manual acceptance or discrepancy. Automated original-versus-receiving comparison remains unverified. Simulated payment records provide no evidence of bank transfers. |
| Admin | Compare allowed and denied roles, review submitted KYC evidence and remarks, monitor lots and orders, reconcile transaction views and check available audit records. | Validate API permissions independently of visible menus. Record missing audit coverage. |

Agree thresholds before testing. Record model and dataset versions, device, lighting, sample count and manually verified ground truth. Track correct classifications per labeled sample, absolute count error, false accepts/rejects, processing failures and median and 95th-percentile latency. Include camera denial, backgrounding, interrupted uploads, poor connectivity and simultaneous devices. Retain sanitized measurements only.

## 17. Release Management Policy

Assign an owner and version. Collect task links, reviewed diff, dependency changes, test evidence, UAT decision, residual risks, release notes, backup and rollback plan. Keep the candidate unchanged after approval. Reassess and retest changes. A failed, blocked or untested required check prevents release. An urgent fix still needs explicit approval and relevant tests.

## 18. Deployment and Rollback Procedures

1. **Prepare** — Verify the approved artifact, target, configuration differences, backup, previous revision, smoke tests, monitoring owner and stop criteria. Rehearse in an isolated production-like environment. If no suitable target exists, record the blocker.
2. **Deploy** — Only the authorized operator uses the verified hosting procedure. Record start time and exact revisions. Sequence compatible database, API and client changes. Avoid unrelated changes.
3. **Verify** — Check API health, database connectivity, public pages, protected access, key assets, sockets and job health. Compare errors and latency against the release baseline. Avoid real payments or messages.
4. **Recover** — On authorization failures, data inconsistencies, duplicate transactions or breached limits, pause rollout and contain side effects. Restore the last compatible artifact and configuration. Use a separately approved database recovery plan when required. Reconcile provider events before retries, repeat smoke checks and record the outcome.

Hosting files alone cannot identify the live deployment or recovery mechanism. Confirm both before scheduling a release.

## 19. Monitoring and Incident Management

Name a primary responder and founder contact for each release. Track availability, error rates, response times, database health, job failures, OTP failures, scan processing and payment reconciliation. Record the observation window, thresholds and escalation path. Verify actual monitoring coverage.

For suspected exposure, incorrect settlements or data loss, stop affected operations and notify the founder immediately. For degraded service, record impact and assign a responder. Keep a sanitized timeline, preserve restricted evidence, contain the issue, rotate compromised secrets through authorized operators, recover and verify. Record root cause, corrective actions, owners and due dates. Review notification obligations with the responsible lead.

## 20. Documentation and Change Management

Use one record per task in an approved issue, review or conversation. Link related decisions and update affected guides when behavior changes. Reference the [coding standard](docs/CODING_STANDARD.md) and [decision log](docs/DECISIONS.md). Keep proposed work separate from observed behavior. Record scope changes and renewed approval.

**Founder education** — Explain what changes and why, the engineering practice used, how experienced teams apply it, affected modules and dependencies, risks, alternatives, acceptance criteria, test instructions and recovery. Use plain language and a concrete example where useful.

### Standard development task template

```text
Task ID:
Task Title:
Objective:
Current Implementation Status:
Problem Statement:
Scope:
Out-of-Scope Items:
Impact Analysis (modules, dependencies, risks):
Security Considerations:
Proposed Solution (practice, rationale, alternatives):
Affected Files:
Acceptance Criteria:
Testing Plan:
Rollback Plan:
Approval Status (scope, approver, date):
Implementation Status:
Test Results (scenario, environment, expected, observed, status, evidence):
Final Release Status:
```

## 21. Definition of Done

- [ ] Approved requirements and acceptance criteria are satisfied.
- [ ] The complete change has been reviewed and findings resolved.
- [ ] Relevant checks passed with recorded evidence and existing functionality remains unaffected.
- [ ] Security, privacy and external effects have been assessed.
- [ ] Documentation and rollback instructions are current.
- [ ] The founder approved the result.

Implementation, task acceptance and production release are separate decisions. A documentation task can close without deployment.

## 22. Production Readiness Checklist

- [ ] Approved scope, reviewed revision, release version and artifact identified.
- [ ] Required QA, regression, security, performance, device tests and UAT passed.
- [ ] Dependencies, secrets, permissions, HTTPS and private media handling reviewed.
- [ ] Production configuration verified with demo OTP, simulated approvals and test payment behavior excluded.
- [ ] External integrations, financial reconciliation and duplicate-event handling verified where applicable.
- [ ] Database compatibility, backup, restore rehearsal and rollback owner confirmed.
- [ ] Monitoring, alert routing, incident contacts and smoke checks ready.
- [ ] Release notes, deployment window, operator and founder release approval recorded.

After rollout, attach smoke results, monitoring evidence and the final release or rollback decision to the task.

**License** — This project is proprietary software. All rights reserved.
