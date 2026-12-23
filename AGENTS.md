# Codex onboarding

Before broad code exploration, read this root README and the README for the affected app or package.

These instructions apply to Codex and all AI coding agents working in this repository. Follow the [root README](README.md), especially sections 9–22, and the [project constitution](docs/PROJECT_CONSTITUTION.md). For a workspace without a README, inspect its manifest, entry point and relevant guides. For the backend, start with [server.js](apps/backend/server.js) and [package.json](apps/backend/package.json).

## Scope and approval

1. Work on **one task at a time**. Start with read-only inspection. Check the branch, existing worktree changes, applicable instructions, documentation, implementation, consumers and tests. Reuse verified findings. Do not repeat completed work without a reason.
2. Use the [standard development task template](README.md#standard-development-task-template) for every task. Keep all fields. Mark unknown or pending items accurately. A short record in the conversation is sufficient for a small task.
3. Before implementation, explain the objective, current behavior, problem, exclusions, affected files and dependencies. Assess feasibility, security, privacy, impact and alternatives. Provide measurable acceptance criteria, test plan and rollback procedure.
4. Explain each proposed change to the founder in plain language. Name the engineering practice, why it matters, how experienced teams apply it, and the relevant trade-offs. Explain what could fail and how the founder can verify and reverse the change.
5. Wait for explicit founder approval of the plan before editing. A question or inspection request alone authorizes no edits. If scope, assumptions, risk or affected files materially change, pause and obtain renewed approval.
6. Follow the [22-step lifecycle](README.md#10-enterprise-software-development-sop) proportionately. Keep implementation, acceptance and release decisions separate. Wait for founder confirmation before starting the next task.

## Mandatory change restrictions

- **NO REDESIGN** unless explicitly approved. Preserve the current UI, theme, layout, routes, workflows and defaults outside approved changes.
- **NO FEATURE REMOVAL.** Preserve working functionality, backwards compatibility and existing data.
- Make the minimum necessary change. No unnecessary refactoring, formatting sweeps, unrelated fixes or speculative features. Report unrelated issues separately.
- No unauthorized business logic changes, including role permissions, verification, commission, tax, payment, settlement or scanning rules.
- No unauthorized dependency installation, removal or upgrades. Explain necessity and lockfile impact before requesting approval.
- No unauthorized database writes, seeds, migrations, resets, schema changes or destructive operations.
- No unauthorized production access, deployment, configuration changes or external communications.
- Preserve existing tracked, untracked and staged work. Never discard, reset, stash, clean or overwrite someone else's changes. Record a pre-edit baseline so the founder can distinguish this task's diff.
- Never create, rename, switch or delete branches without explicit permission. Obtain separate authorization for Git writes, including staging, committing, merging, pushing and tagging. Never assume approval to work on a production branch. A worktree-only documentation exception gives no authority to commit or deploy.
- Follow stricter controls for the embedded OG Agent, including [coding rules](docs/OG_AGENT_CODING_RULES.md) and [security rules](docs/OG_AGENT_SECURITY_RULES.md). General task approval does not waive registered-command limits, patch-specific approval or additional review requirements. Raise unresolved conflicts before proceeding.

## Execution and environment boundaries

- Use PowerShell commands only. Use `npm.cmd` on Windows. Never change Windows Execution Policy or disable Windows Defender or Firewall.
- The founder manually builds, runs and tests the application unless explicitly delegated. Do not start or restart services, send OTPs, run builds or execute application tests without that authorization. Provide exact PowerShell instructions and expected outcomes.
- Identify DEV, QA, STAGING or PROD and confirm the target boundaries before any action with side effects. Treat unverified environments as unavailable. Never connect development or tests to live services or production data.
- Respect least privilege. Never hardcode, read out or publish credentials, OTPs, keys, tokens, identity documents, biometric media or sensitive records. Use templates and sanitized examples. Exclude secrets from logs, diffs, reports, prompts and screenshots.
- Use synthetic test data, approved isolated services and payment sandboxes. Never weaken authentication, authorization or verification for convenience. Verify camera HTTPS, data destinations and provider settings before mobile testing. Stop on unexpected production routing or exposure.

## Review, testing and handoff

- Review the full task diff and flag unrelated changes. Check compatibility, error paths, documentation and security. For a new untracked file, include its complete contents in review. Do not stage it to make it visible.
- Provide founder-run testing instructions after implementation. Include prerequisites, steps, expected results, required regression coverage and safe rollback. Explain exactly which changes to reverse without disturbing prior work.
- Record each scenario as **PASS**, **FAIL**, **BLOCKED** or **NOT TESTED**. Never fabricate test results. Identify the executor, environment, evidence and limits. Distinguish static review, mocks, physical device testing and live verification. Never count a placeholder, skipped test or planned feature as a pass.
- Report implementation status, unresolved risks, approval status and final release status. Use the [Definition of Done](README.md#21-definition-of-done) and [production checklist](README.md#22-production-readiness-checklist). Never deploy an untested feature. Obtain founder acceptance before declaring completion.
