# BriefReady
AI-powered project discovery and requirement validation platform developed by Team TechChase.

For the one-server local demo, setup instructions, a six-minute walkthrough, and technical disclosures, see the [BriefReady judging guide](docs/JUDGING.md).

The project overview is at `/`. **Enter workspace** opens the existing app at `/workspace`. The overview respects reduced motion. Use the workspace address to open a draft directly.

Enter the request and select **Check my request**. The tracker then starts at **Your details** and continues through **Questions → Design ideas → What’s left → Cost & time → Approve brief → Copy or save**. You can revisit any step.

The outlined circle marks your current step. Green checks show completed steps. Skipping ahead leaves unfinished steps numbered. **Brief score** shows how much detail the brief contains. Open **What’s left** to add missing details and see what still needs approval. You can copy or download a draft with open questions.

## Run the discovery workspace

From the repository root, use a project Python virtual environment. Install the backend with `python -m pip install -r backend/requirements.txt` and run `python -m uvicorn backend.main:app --reload`. In a second terminal, enter `frontend`, run `npm ci`, then `npm run dev`. Open the local URL printed by Vite. The browser sends API requests through Vite to port 8000.

Milestone 1 uses local, English, vocabulary-based extraction. It may miss unfamiliar requirements or group clauses too broadly. Review source wording and correct decisions before handing off a draft. Field completion requires explicit review. Changes to confirmed decisions update both the brief and checklist. The browser session cookie grants access to one draft for 30 days. SQLite stores drafts under `.local/`; override the path with `BRIEFREADY_DB`. Delete a draft from the source panel. Clearing the cookie prevents resuming it. Expired drafts are purged when a new one is created.

## Verification and disclosures

Open **Questions** after checking a request. The local question selector uses unresolved fields, individual unclear records, and payment dependencies. Answers become source records. A deferred question remains available for later review and copying. The **Your project features** panel supports adding, editing, removing, and explicitly accepting or rejecting suggested items. **My notes** saves independently and stays out of the interview, score, and handoff.

Open **Approve brief** to inspect evidence, resolve scope conflicts, agree on payment dependencies, and confirm observable acceptance criteria for each feature. Evidence uses zero-based Unicode code point offsets with an exclusive end. The server checks the exact quote against its stored source and flags common contextual cues in the original request. The rules cover common wording and still need human review for unfamiliar phrasing or project types.

Resolve blockers, preview the handoff, and approve the displayed revision. The server saves a timestamped snapshot of the reviewed scope and handoff. Scope and criterion edits require a new approval. The previous snapshot stays available in **Approve brief**, and draft copy actions identify unresolved blockers.

Open **Design ideas** from the workspace or a design question in **Questions**. Choose any of the six original reference thumbnails created for Team TechChase with Codex assistance, add screenshots or links, and describe the specific details to carry forward. Select **Save for later** to keep ideas, or **Confirm design details** to include them in the brief. The brief records reference provenance. URLs stay as links and BriefReady does not request their contents.

Reference uploads support still PNG, JPEG, and WebP images up to 4 MB. BriefReady stores a normalized image in private draft storage. Removing a selected image reopens its approved visual direction. Deleting a draft deletes its stored images. Avoid uploading confidential or third-party material without permission.

Open **Voice input** on the request or an interview question. Hold the mouse button to talk, or press once to start and again to stop. Review and correct the transcript before inserting it into the text field. **Read question aloud** uses the browser’s speech synthesis. Voice depends on browser support, permissions, and the browser’s speech service, which may process audio or question text remotely. BriefReady stores submitted text and does not receive raw recordings. Use HTTPS or loopback and continue by typing if voice is unavailable.

Open **Cost & time** to set priorities for features and deliverables. Priority changes save immediately. **Must have**, **Should have** and **Could have** all stay in the estimate. **Won't have** excludes the item from the estimate and checklist. To bring it back, choose another priority and confirm the item under **Your details → Unclear**.

Enter an hourly rate and hours available per week, then select **Save and update estimate**. The estimator adds the confirmed items' effort ranges and shared setup, applies the testing and revision allowance, and adds known external charges to labour cost. Sequencing adds elapsed weeks only. Scope edits recalculate the result. Edit complexity or use a custom range for unfamiliar or overlapping items. An unsupported item leaves the totals partial, and blank rates or capacity leave the corresponding result pending. The catalogue contains illustrative planning baselines. Client budget and deadline stay separate from those assumptions.

Open **Copy or save** and select **Download PDF**. The default export contains a one-page executive summary and a detailed appendix with the current brief, questions, checklist, estimate assumptions, blockers, and approved visual references. Clear **Include full project details** for a summary-only PDF. Export uses the current approved snapshot or a labelled draft. Editing an estimate requires review again. ReportLab renders locally on the backend and embeds DejaVu Sans under the bundled font licence. The app displays more characters than the PDF font covers, so the PDF represents unsupported glyphs by their Unicode code points.

Run `python -m pip install -r backend/requirements-dev.txt` and `python -m pytest backend` from the root. From `frontend`, run `npm run test:e2e` with the backend virtual environment active. Browser tests build and run the local judging server and use Microsoft Edge by default. Set `BROWSER_CHANNEL=chrome` for installed Chrome.

The interface draws on [TasteSkill 2.5.1](https://github.com/Leonxlnx/taste-skill/tree/main/skills/taste-skill) for typography, shared edges, restrained interaction, and a real product workspace. Codex assisted implementation. Analysis is local by default. To enable optional AI review, set the backend environment variables in `.env.example` to an approved HTTPS chat-completions endpoint, model, and optional key. The user explicitly authorizes sending the original request to the displayed host. Additional verified quotations enter review as unclear. A provider failure leaves the local draft available.

## Guided discovery and page designs

**Questions** offers choices based on gaps such as booking type, redesign goal and budget flexibility. Clients can clear selections, supply custom wording or defer. Check original evidence before approving, especially for mixed requests or uncertain amounts. Existing drafts keep their saved extraction.

In **Design ideas**, choose A–E to start a modern design. A confirmed numeric page count or English count from one through ten starts the corresponding number of slides, up to 30. Otherwise the editor starts with one. Rename, add or remove pages as needed. Changing a preset restyles the current page. Apply style to all pages copies the current settings while preserving page names. The preview uses sample content and local fonts, which can vary by device. Check contrast when choosing colors.

Use **Save for later** before leaving to resume edits later. To resolve an unclear style request, select its original wording and confirm the design details. The brief and detailed PDF record the confirmed page settings as text. Sample content is illustrative and does not add features to the checklist.
