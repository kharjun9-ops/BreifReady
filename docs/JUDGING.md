# BriefReady judging guide

## Run the demo

Prerequisites are Python 3.11 or later, Node.js 22.12 or later, and a current browser. Use a clean clone and a virtual environment. These commands build the UI and start one same-origin server.

```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install -r backend/requirements.txt
Set-Location frontend
npm ci
npm run build
Set-Location ..
python -m backend.judge_demo
```

Open [the local judging demo](http://127.0.0.1:5180/) and select **Enter workspace**, or go directly to [the workspace](http://127.0.0.1:5180/workspace). On Bash or zsh, activate with `source .venv/bin/activate`. The demo binds to this computer and uses `.local/judge-demo.sqlite3`. Start a clean browser profile to show a fresh intake. The primary demo uses local rules with no credentials. Use the optional voice controls only when the browser offers them and the speaker consents.

## Six-minute walkthrough

Use a fresh browser profile for each example. The [browser walkthrough](../frontend/e2e/judging.spec.ts) starts with this synthetic request.

> Create a website. Require customer login. The design should be modern. Our budget is ₹50,000.

| Step | What to demonstrate |
|---|---|
| 1. Describe | Enter the request and choose **Analyse request**. |
| 2. Requirements | Select the login requirement. Check **Source matched** and the highlighted words. Close the editor. Open **Project completeness** to see how to finish each topic. |
| 3. Clarify | Choose **Nothing else to add** for features, deliverables and objective. Choose **Decide later** on the next question. The deferred question stays visible. |
| 4. Design | Open **Your images and design settings**. Select the linen palette and enter “Use generous spacing between sections” in **Spacing detail**. Check the original design sentence and choose **Confirm design details**. |
| 5. Review | Inspect what is included and find the expected sign-in result. Leave that result for the approval demonstration. The same result can be confirmed here. |
| 6. Estimate | Show the sample range and **See costs by item**. In **Developer settings and priorities**, use INR, ₹500 per hour, 20 hours per week, ₹2,000 in charges, 10–20 hours for login and 30–40 for the website. Keep other allowances at zero. Save. These illustrative inputs yield 40–60 hours, ₹22,000–₹32,000 and 2–3 weeks. The stated ₹50,000 budget is unchanged. |
| 7. Approve | Inspect the brief and confirm the proposed sign-in result. Acknowledge the review and approve the displayed revision. Deferred non-blocking decisions remain visible. This approves the scope, with no claim that the client's product has been built or tested. |
| 8. Export | Reload, return to Export, copy the brief, checklist and questions, then download the approved PDF with its appendix. Check the revision and pricing. An edit to the scope returns the current version to draft. |

## Demonstrate the Forgotten Requirements Finder

1. Enter “I need an online store for my retail business.” Open **Requirements → Suggested → Suggestion settings and deferred ideas**.
2. Move from **Returns policy page** to **Shipping rules** and defer it. Reject **Admin panel**, go back to the returns page and accept it.
3. Reload, reopen the Finder and revisit shipping under **Deferred suggestions**. Check that accepting the returns page put it in the checklist. An excluded admin panel and a deferred shipping rule stay outside confirmed work.

## Demonstrate Conversational Grill Me

1. Enter “Build a website for my shop. Maybe online payments?” Open **Clarify**, select **Yes** and confirm. Choose **UPI** and **Cards** in the follow-up and confirm again.
2. Reload, return to Clarify and edit the first answer to **No**. Expand the history. Check that the original answer is marked replaced and the methods have left the current brief.
3. Change it back to **Yes**. Select **Not sure** for the methods. Use **Revisit** under **Questions for later** to resume.
4. In a separate draft, compare a restaurant and a clothing website with booking. Ask for a table reservation in one and a tailoring appointment in the other. Both interview paths are covered by [automated scenarios](USABILITY.md).

## Architecture and trade-offs

```mermaid
flowchart LR
    A[Browser workspace] --> B[FastAPI session and request checks]
    B --> C[Evidence, interview and review rules]
    C --> D[SQLite draft, sources and revision]
    C --> E[Deterministic estimator]
    C -. explicit opt-in .-> F[Optional HTTPS model service]
    D --> G[Reviewed handoff and PDF]
    E --> G
```

- **Explainable Requirement Intelligence** checks exact quotations against the cleaned request or a saved decision. The raw submission remains available. Readiness measures completeness. Users can review the weights and change a decision.
- **Multimodal Adaptive Grill Me** derives questions from current scope. Answers, approved visual attributes, and reviewed transcripts feed the same state. The browser handles optional speech.
- **Evidence-Locked Scope Validation** applies quote and context checks, known conflict and dependency rules, reviewed acceptance criteria, and atomic revision checks. Approvals store the reviewed output and require new approval after edits.
- The one-host demo serves the built React UI and API together. SQLite provides transactional storage for browser sessions. Source and estimate history is versioned inside the saved project. The prototype uses one workspace per browser profile.
- Detailed exports use ReportLab for the brief, page labels and attribution. For a confirmed design the workspace requests one sheet per saved slide. The server checks the revision and page count. The browser renders the same React artwork at desktop width, then inserts each preview with [pdf-lib 1.17.1 and its dependencies](../frontend/public/pdf-licenses.txt). No screenshot upload is needed. The preview is a static image and fonts depend on the device. A summary-only export skips this work.

## Security and privacy for judges

| Control | What it covers |
|---|---|
| Session isolation | Random HttpOnly and SameSite browser cookies, Secure over HTTPS, server-enforced 30-day expiry, existing-draft migration, and scoped reads and writes. |
| Requests | Same-origin browser checks, a custom header on writes, bounded bodies, per-address limits on expensive actions, no caching of private API data, and defensive content headers on the built app. |
| Retention | Delete draft removes its live project, approvals, scratchpad, and uploaded references. Expired drafts become inaccessible immediately. A subsequent draft creation purges expired rows. Backup and storage retention remain the host operator’s responsibility. |
| References and exports | PNG, JPEG, and WebP uploads are decoded and rebuilt as PNG, with file and pixel limits. External reference links are stored without fetching. Private images and PDFs require the owning browser session. |
| Optional external processing | The configured HTTPS model endpoint receives the cleaned request only after the user selects AI review and confirms. Redirects are disabled, timeouts preserve the draft, and returned quotes must match their source. Browser speech can use an external speech service. BriefReady receives submitted transcript text. |

## Reproduce and present the evidence

**Latest local run on 19 December 2026** · 127 backend tests passed. The TypeScript check and Vite production build passed. All 54 Microsoft Edge tests passed with two workers. Run `python -m pytest backend -q` at the root, then `npm run build` and `npx playwright test --timeout 60000` in `frontend`. The Starlette test client reported a deprecation warning about HTTPX.

The [design export checks](../frontend/e2e/design-pdf.spec.ts) compare the PDF images with two different editor layouts that share a photo. They also cover a client upload in an approved brief and a separate one-page summary. Step navigation waits for pending saves. A delayed budget edit test checks that Export shows the updated draft.

The draft and approved PDF samples each contained three pages with extractable text. The approved example included the expected 22,000–32,000 INR range. The browser tests exercised the five [business examples](USABILITY.md), duplicate save prevention after a lost response, conflicting dates and the temporary storage warning. A fresh backend process also recovered a saved SQLite draft. The Compose and Render files passed YAML parsing and storage setting checks. Docker was unavailable for container testing. External usability trials and live speech or model calls remain unverified.

From the repository root, install `backend/requirements-dev.txt`, run `python -m pytest backend -q`, then run `npm run test:e2e` from `frontend` with the Python environment active. The latter builds the app and starts the same server used for judging. Set `BROWSER_CHANNEL=chrome` to use installed Chrome in place of Edge. Tests use synthetic inputs and their own SQLite database.

The browser walkthrough saves `judge-approved.pdf` in its Playwright results directory. The estimator test also saves a draft PDF. The backend checks cover expired sessions, oversized requests, owner isolation, upload validation, stale approvals, and approval racing with an edit. Accessibility scans exercise eight views, while the keyboard check covers skip navigation, the interview, and switching views at 320px. Automated checks cover a subset of accessibility requirements. [Playwright accessibility guidance](https://playwright.dev/docs/accessibility-testing)

**Local verification on 10 December 2026.** All 28 backend tests and 11 Edge browser tests passed. The production build passed, and all three pages of the approved demo PDF were rendered and inspected. npm audit and pip-audit reported no known vulnerabilities for the checked dependencies.

**Local verification on 12 December 2026.** The production build, 29 backend tests and 13 Edge browser tests passed with the earlier seven-step workspace. Checks included keyboard navigation at 320px, returning to the original request, expanding the score, exporting a draft or approved PDF, and clearing approval and export markers after edits.

**Local verification on 19 December 2026.** The production build, 57 backend tests and 20 Edge browser tests passed. Finder checks covered matching, exclusions, decisions across reloads, stale tabs, approval, keyboard focus and a 320px layout. The backend run reported a Starlette warning about the HTTPX test client. These results apply to the local build.

**Conversational Grill Me verification on 19 December 2026.** The production build, 63 backend tests and 22 Edge browser tests passed. Checks covered editing saved turns, reopening dependent questions, preserving unrelated replies, deferring uncertain answers, approval invalidation, keyboard focus, the mobile thread and the approved PDF walkthrough. Speech tests use a simulated browser speech service. The Starlette test client still reports its HTTPX deprecation warning.

**Automatic topic completion on 19 December 2026.** The production build, 74 backend tests and 26 Edge browser tests passed. A saved interview fixture regained full credit for five clear topics without changing the stored evidence or signed-off snapshot. The browser test confirmed the score persisted after reload, fell when an answer was deferred and returned to 100% after the user answered it. Final approval still requires an explicit decision.

See the [workflow checks and first-use test plan](USABILITY.md) and [prioritised roadmap](ROADMAP.md) for the remaining verification work.

## Disclosures and remaining work

- **Dependencies and assets.** FastAPI, Pydantic, Uvicorn, SQLite, Pillow, and ReportLab are on the backend. React, TypeScript, and Vite are on the frontend. Pytest, HTTPX, pypdf, Playwright, and axe are verification dependencies. The Python requirements pin direct packages and the npm lockfile records the full frontend resolution. The PDF embeds DejaVu Sans under its bundled licence. The design library includes 100 OpenAI-generated images and 20 locally stored [Unsplash photos with attribution](../frontend/public/themes/unsplash-sources.txt). The UI draws on [TasteSkill](https://github.com/Leonxlnx/taste-skill). [DejaVu font information](https://dejavu-fonts.github.io/)
- **Direct package licences.** The installed metadata reports MIT for FastAPI, Pydantic, React, Vite, and pytest. Uvicorn, HTTPX, and pypdf use BSD-3-Clause. ReportLab identifies a BSD licence, Pillow uses MIT-CMU, TypeScript and Playwright use Apache-2.0, and axe uses MPL-2.0. SQLite is public-domain software. Consult the package distributions for licence files and transitive packages.
- **Models and data.** The default demo applies deterministic rules and uses synthetic prompts. No trained BriefReady model or external dataset is included. Optional AI and browser speech are separate integrations. Live speech and provider behaviour depend on the configured browser or service. No independent usability study, judge feedback, or formal accessibility certification is claimed.
- **Limits.** Extraction and conflict checks cover common English patterns. User review is essential. The estimate uses configurable planning ranges. SQLite and in-process rate limits suit a single host. DejaVu lacks coverage for some scripts and emoji, which the PDF displays as code points. PDF output is not tagged for assistive technology.
- **Team contributions.** The project context confirms that both members contributed to research and planning. It records proposed frontend and backend role leads. Use actual Git history and the members’ own records for individual implementation contributions. Codex assisted with implementation and verification.
- **Judge access.** The local link works on the demo computer. Share the repository with the judges or use an organiser-approved alternative. A remote serving environment needs HTTPS, persistent database storage, a trusted proxy configuration, and an explicitly approved origin.

