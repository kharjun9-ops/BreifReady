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

Use this synthetic request in a fresh browser profile:

> Create a website. Require customer login. The design should be modern. Our budget is ₹50,000.

| Show | What to demonstrate |
|---|---|
| **1. Describe → Review** | Select **Analyse request** and check **What we understood**. Open **Require customer login** to highlight the original quote. Point out the unclear design wording and the missing decisions. Close the editor. Expand **Project completeness** to see the weights. |
| **2. Clarify** | Select **Nothing else to add** for Features, Deliverables, and Objective. Use **Decide later** on the next question and show the deferred queue. The text path is sufficient. **Read question aloud** and **Voice input** are optional. |
| **3. Design** | Select **Minimalist** as inspiration. Set **Linen and forest**, enter “Use generous spacing between sections” in **Spacing detail**, and select “The design should be modern” under the decisions this answers. Confirm design details. The agreed attributes enter Design and the thumbnail remains a reference. |
| **4. Estimate** | Show the client cost and time ranges, then open **Developer settings and priorities**. Set **INR**, **500** hourly rate, **20** productive hours per week, and **2,000** external charges. Use custom effort ranges of **10–20 hours** for login and **30–40 hours** for the website. Leave setup, allowance, and waiting time at zero. Save and show **40–60 hours**, **₹22,000–₹32,000**, and **2–3 elapsed weeks**. These are fictional planning inputs. |
| **5. Approve** | Show that approval is blocked pending the login criterion. Confirm the suggested valid and invalid sign-in behaviour, preview the handoff, acknowledge the revision, and approve. Budget and schedule remain independent of the estimate. |
| **6. Export** | Copy the brief, checklist, or questions. Download the approved PDF with the appendix. Point to the one-page summary, full details, estimate assumptions, approved design reference, and revision. Reload to show the saved draft and approval. |

Optional demonstrations use separate browser profiles. Ask about an ambiguous payment request to show conditional questions and dependency blockers. Open the same draft in two tabs, save in one, and show revision recovery in the other. Change an estimate after approval to show the new draft and the preserved snapshot. A blocked draft can be copied or downloaded with its blockers identified.

## Demonstrate the Forgotten Requirements Finder

1. In a fresh workspace, enter “Build an online store website for handmade ceramics. We already track inventory.” Open Review. The Finder should skip stock tracking.
2. Accept the returns policy page, defer shipping rules and reject the admin panel. Reload the page and open **Deferred suggestions**. Select **Revisit** to bring shipping back.
3. In Export, check the returns page in the checklist, the admin panel under exclusions and the absence of deferred shipping from confirmed work. In Review, inspect the accepted item’s evidence.
4. Use the project type menu to explore a booking site or portfolio. Changing templates keeps the client’s existing scope and filters the questions. English keywords and a limited catalogue can miss unusual requests.

## Demonstrate Conversational Grill Me

1. In a fresh workspace, enter “Build a website for my shop. Maybe online payments?” Select **Clarify**, choose **Yes** and confirm. Pick **UPI** and **Cards** in the follow-up and confirm again.
2. Reload, return to Clarify and edit the first answer to **No**. Expand the history. The original answer is marked Replaced and its payment methods are no longer active. Verify that Export omits the methods from the brief and checklist.
3. Edit the answer back to **Yes**. Verify that payment methods need a new answer. Choose **Not sure** and use **Revisit** under Questions for later.
4. For another branch, start with a website request, choose **Booking**, then **Class booking** and **Staff approval**. Edit the booking type to **Room booking**. BriefReady asks again how to confirm the booking.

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

- **Explainable Requirement Intelligence** checks original wording and highlights sources. Readiness measures completeness. Users can review the weights and change a decision.
- **Multimodal Adaptive Grill Me** derives questions from current scope. Answers, approved visual attributes, and reviewed transcripts feed the same state. The browser handles optional speech.
- **Evidence-Locked Scope Validation** applies quote and context checks, known conflict and dependency rules, reviewed acceptance criteria, and atomic revision checks. Approvals store the reviewed output and require new approval after edits.
- The one-host demo serves the built React UI and API together. SQLite provides transactional storage for browser sessions. Source and estimate history is versioned inside the saved project. The prototype uses one workspace per browser profile.

## Security and privacy for judges

| Control | What it covers |
|---|---|
| Session isolation | Random HttpOnly and SameSite browser cookies, Secure over HTTPS, server-enforced 30-day expiry, existing-draft migration, and scoped reads and writes. |
| Requests | Same-origin browser checks, a custom header on writes, bounded bodies, per-address limits on expensive actions, no caching of private API data, and defensive content headers on the built app. |
| Retention | Delete draft removes its live project, approvals, scratchpad, and uploaded references. Expired drafts become inaccessible immediately. A subsequent draft creation purges expired rows. Backup and storage retention remain the host operator’s responsibility. |
| References and exports | PNG, JPEG, and WebP uploads are decoded and rebuilt as PNG, with file and pixel limits. External reference links are stored without fetching. Private images and PDFs require the owning browser session. |
| Optional external processing | The configured HTTPS model endpoint receives the original request only after the user selects AI review and confirms. Redirects are disabled, timeouts preserve the draft, and returned quotes must match their source. Browser speech can use an external speech service. BriefReady receives submitted transcript text. |

## Reproduce and present the evidence

From the repository root, install `backend/requirements-dev.txt`, run `python -m pytest backend -q`, then run `npm run test:e2e` from `frontend` with the Python environment active. The latter builds the app and starts the same server used for judging. Set `BROWSER_CHANNEL=chrome` to use installed Chrome in place of Edge. Tests use synthetic inputs and their own SQLite database.

The browser walkthrough saves `judge-approved.pdf` in its Playwright results directory. The estimator test also saves a draft PDF. The backend checks cover expired sessions, oversized requests, owner isolation, upload validation, stale approvals, and approval racing with an edit. Accessibility scans exercise eight views, while the keyboard check covers skip navigation, the interview, and switching views at 320px. Automated checks cover a subset of accessibility requirements. [Playwright accessibility guidance](https://playwright.dev/docs/accessibility-testing)

**Local verification on 10 December 2026.** All 28 backend tests and 11 Edge browser tests passed. The production build passed, and all three pages of the approved demo PDF were rendered and inspected. npm audit and pip-audit reported no known vulnerabilities for the checked dependencies.

**Local verification on 12 December 2026.** The production build, 29 backend tests and 13 Edge browser tests passed with the seven-step workspace. Checks included keyboard navigation at 320px, returning to the original request, expanding the score, exporting a draft or approved PDF, and clearing approval and export markers after edits.

**Local verification on 19 December 2026.** The production build, 57 backend tests and 20 Edge browser tests passed. Finder checks covered matching, exclusions, decisions across reloads, stale tabs, approval, keyboard focus and a 320px layout. The backend run reported a Starlette warning about the HTTPX test client. These results apply to the local build.

**Conversational Grill Me verification on 19 December 2026.** The production build, 63 backend tests and 22 Edge browser tests passed. Checks covered editing saved turns, reopening dependent questions, preserving unrelated replies, deferring uncertain answers, approval invalidation, keyboard focus, the mobile thread and the approved PDF walkthrough. Speech tests use a simulated browser speech service. The Starlette test client still reports its HTTPX deprecation warning.

**Automatic topic completion on 19 December 2026.** The production build, 74 backend tests and 26 Edge browser tests passed. A saved interview fixture regained full credit for five clear topics without changing the stored evidence or signed-off snapshot. The browser test confirmed the score persisted after reload, fell when an answer was deferred and returned to 100% after the user answered it. Final approval still requires an explicit decision.

## Disclosures and remaining work

- **Dependencies and assets.** FastAPI, Pydantic, Uvicorn, SQLite, Pillow, and ReportLab are on the backend. React, TypeScript, and Vite are on the frontend. Pytest, HTTPX, pypdf, Playwright, and axe are verification dependencies. The Python requirements pin direct packages and the npm lockfile records the full frontend resolution. The PDF embeds DejaVu Sans under its bundled licence. Reference thumbnails were created for Team TechChase with Codex assistance. The UI draws on [TasteSkill](https://github.com/Leonxlnx/taste-skill). [DejaVu font information](https://dejavu-fonts.github.io/)
- **Direct package licences.** The installed metadata reports MIT for FastAPI, Pydantic, React, Vite, and pytest. Uvicorn, HTTPX, and pypdf use BSD-3-Clause. ReportLab identifies a BSD licence, Pillow uses MIT-CMU, TypeScript and Playwright use Apache-2.0, and axe uses MPL-2.0. SQLite is public-domain software. Consult the package distributions for licence files and transitive packages.
- **Models and data.** The default demo applies deterministic rules and uses synthetic prompts. No trained BriefReady model or external dataset is included. Optional AI and browser speech are separate integrations. Live speech and provider behaviour depend on the configured browser or service. No independent usability study, judge feedback, or formal accessibility certification is claimed.
- **Limits.** Extraction and conflict checks cover common English patterns. User review is essential. The estimate uses configurable planning ranges. SQLite and in-process rate limits suit a single host. DejaVu lacks coverage for some scripts and emoji, which the PDF displays as code points. PDF output is not tagged for assistive technology.
- **Team contributions.** The project context confirms that both members contributed to research and planning. It records proposed frontend and backend role leads. Use actual Git history and the members’ own records for individual implementation contributions. Codex assisted with implementation and verification.
- **Judge access.** The local link works on the demo computer. Share the repository with the judges or use an organiser-approved alternative. A remote serving environment needs HTTPS, persistent database storage, a trusted proxy configuration, and an explicitly approved origin.

