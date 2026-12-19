# BriefReady
**Team TechChase** · Project discovery for clients, freelancers and small teams

Paste a project request, check what the client actually said, and work through the missing decisions. BriefReady turns the agreed scope into a brief, checklist and client questions that you can copy or export as a PDF. The core workflow runs without an AI key.

[Run the demo](docs/JUDGING.md#run-the-demo) · [Try the walkthrough](docs/JUDGING.md#six-minute-walkthrough) · [Architecture](docs/JUDGING.md#architecture-and-trade-offs) · [Testing](docs/USABILITY.md) · [Roadmap](docs/ROADMAP.md) · [Hosting](docs/HOSTING.md)

| Clarify a booking | Compare the budget with the estimate |
| --- | --- |
| ![A restaurant owner chooses a table reservation from four booking types](docs/images/restaurant-question.png) | ![A ₹10,000 budget compared with ₹13,000–₹25,000 of work, broken down by item](docs/images/costs.png) |

These independent examples use synthetic requests. [Compare five clothing site concepts](docs/images/fashion.png) or [see a mobile answer correction](docs/images/answer-guidance.png).

## Start locally

With Docker Compose installed, run `docker compose up --build` at the repository root. Open [BriefReady](http://127.0.0.1:5180/) when the server is ready. The local volume keeps saved drafts across container replacements. For a Python and Node setup, follow the [one-server instructions](docs/JUDGING.md#run-the-demo).

Try **Create a restaurant website with booking.** Choose **Table reservation** in Clarify, then check the wording in Export. Change the answer under Conversation history to see how the brief and follow-up questions change.

## From first request to approval

The project overview is at `/`. **Enter workspace** opens the existing app at `/workspace`. The overview respects reduced motion. Use the workspace address to open a draft directly.

Follow **Describe → Requirements → Clarify → Design → Review → Estimate → Approve → Export**. The step tracker first appears after successful analysis, with Describe checked and Requirements active. Select any step to revisit it. Describe shows the saved request. Requirements shows what BriefReady understood. Expand **Project completeness** to see the weighted breakdown from any draft step. Opening Approve lets you check the brief before you sign off. You can export a draft with open questions.

Open **Review** to include or exclude decisions before estimating. On Describe and Requirements, **Note for the developer** sits on the left, or below the main panel on phones. The initial note saves with **Analyse request**. Each step keeps its own note. Choose **Save note** after editing, or open **Additional notes for the developer** on later steps to see all saved notes. To request new work from a saved note, choose **Propose a feature from this note** and review it in Requirements. Changes after approval require a new sign-off.

Select an item under **Needs clarification** to open its question or decision. Each item shows the step where you can resolve it. **Project completeness** explains each partial or missing topic and links to the question, design, budget, evidence or review action. **Pending approval decisions** identifies the final checks. An approved brief can still contain open, non-blocking questions.

## Drafts and recovery

Use the same browser profile and address to reopen a saved draft. A failed load retries once for a connection error or a temporary gateway or storage failure. If a save is interrupted, keep the tab open, choose **Load latest revision**, and check the saved answer before trying again. Changes in an older tab cannot silently replace a newer revision.

Unsent Clarify replies and developer notes stay in that tab when switching steps. Save before refreshing or closing. Temporary demos display a storage warning. Download the brief before leaving such a demo.

## Run the discovery workspace

From the repository root, use a project Python virtual environment. Install the backend with `python -m pip install -r backend/requirements.txt` and run `python -m uvicorn backend.main:app --reload`. In a second terminal, enter `frontend`, run `npm ci`, then `npm run dev`. Open the local URL printed by Vite. The browser sends API requests through Vite to port 8000.

Local English rules may miss unfamiliar requirements or group clauses too broadly. Review source wording and correct decisions before handing off a draft. Changes to confirmed decisions update both the brief and checklist. The browser session cookie grants access to one draft for 30 days. SQLite stores drafts under `.local/` by default in development. Override the path with `BRIEFREADY_DB`. Delete a draft from the source panel. Clearing the cookie prevents resuming it. Expired drafts are purged when a new one is created.

## Forgotten Requirements Finder

Open **Requirements** after analysing a request. Select **Confirmed** to inspect evidence or edit a decision. Use **Unclear** for ambiguous wording and **Missing** for decisions still needed. **Suggested** lists optional ideas. Choose **Add** to include one or **Dismiss** to hide it without changing scope, readiness or estimates.

Open **Suggestion settings and deferred ideas** for the full Finder. The Finder compares the original wording and current decisions with local templates for online stores, bookings, portfolios and business websites. Auto can recognise multiple types. Use the project type menu to correct a match or choose a template for an unfamiliar request. This choice only filters the suggestions. The Finder also checks for missing password recovery when login is confirmed.

- **Accept** adds the displayed feature or deliverable to the brief and checklist. Review its wording in Confirmed. New features require acceptance criteria, and unpriced work needs an effort range in Estimate.
- **Reject** records an explicit exclusion. You can edit that decision in **Your project features → Excluded**.
- **Defer** saves the question under **Deferred suggestions** for the relevant project type. Revisit it later, even after reloading the draft.

Only accepting or rejecting changes the scope revision. Matching uses English keywords and can miss synonyms. The template checks are optional and never certify completeness. The Finder runs without an external service.

## Conversational Grill Me

Open **Clarify** after analysing a request. Questions show up to four primary choices. For example, a clothing site with booking offers fittings and tailoring. Choosing tailoring opens a scheduling question. A restaurant gets table and dining options. When the business is unclear, describe it in your own words. Store questions depend on evidence of online selling. A clothing catalogue alone does not imply checkout.

Try “Build a website for my shop. Maybe online payments?” Choose Yes and confirm an answer to see payment methods. You can type, select options or review a voice transcript. The interview also follows up on sign-in and booking choices. It uses local English rules, so unusual wording may need a correction in Review.

**Confirm answer** automatically completes a topic when its answers are clear and its follow-ups and review checks are resolved. Reopening a saved draft applies the same rules to previous replies. An initial request can still prompt a question about additional features, goals or deliverables. Choose **Nothing else to add** if the list is complete.

The interview catches common filler, invalid ISO dates and answers that lack timing or budget information. Correct the highlighted text or defer the question. A rejected reply leaves the revision and score unchanged. Earlier placeholder answers may now need clarification. The checks cannot determine whether every answer makes sense for a business.

Open **Project completeness** to check the score. A budget preference alone leaves the amount for **Estimate**. Sign-in, booking and payment follow-ups count toward technical constraints. Confirm the expected result for each feature in **Approve**. A 100% score still requires a separate final approval. Previously approved handoffs keep their original snapshots.

**Conversation history** displays the latest two turns. Expand the conversation to see earlier replies. Use **Edit answer** on a current reply to change its choices and details. Saving creates new evidence, updates the scope and reopens approval. Old answers remain in history. Changing a class booking to a room booking, for example, asks for confirmation rules again and retains independent decisions. Switching payments off removes previously selected methods from the brief.

**Not sure**, **Decide later** and **Skip** leave the decision open. Choose **Revisit** under **Questions for later** to answer a deferred question next. History persists in the same browser draft. Older drafts can show saved question and answer text when a linked source is available. Earlier versions did not store every selection or deferral.

## Verification and disclosures

The **Your project features** panel supports adding, editing, removing, and accepting, rejecting or deferring suggestions. Saved scratchpad entries remain under **Previous private notes** and stay out of the handoff. New drafts use only developer notes. In Review, expand each numbered expected result to edit and confirm it, or confirm all remaining results together. Approve uses the same saved decisions.

Open **Approve** to inspect evidence, resolve scope conflicts, agree on payment dependencies, and confirm observable acceptance criteria for each feature. Evidence uses zero-based Unicode code point offsets with an exclusive end. The server checks the exact quote against its stored source and flags common contextual cues in the original request. The rules cover common wording and still need human review for unfamiliar phrasing or project types.

Resolve blockers, preview the handoff, and approve the displayed revision. The server saves a timestamped snapshot of the reviewed scope and handoff. Scope and criterion edits require a new approval. The previous snapshot stays available in Approve, and draft copy actions identify unresolved blockers.

Open **Design** in step 4 to compare website concepts. Use **Your images and design settings** for uploads, links and detailed preferences. Saving inspiration keeps it as a draft. Confirm the selected design to include it in the handoff. BriefReady does not fetch the contents of reference links.

Reference uploads support still PNG, JPEG, and WebP images up to 4 MB. BriefReady stores a normalized image in private draft storage. Removing a selected image reopens its approved visual direction. Deleting a draft deletes its stored images. Avoid uploading confidential or third-party material without permission.

## Voice, estimates and export

Open **Voice input** on the request or an interview question. Hold the mouse button to talk, or press once to start and again to stop. Review and correct the transcript before inserting it into the text field. **Read question aloud** uses the browser’s speech synthesis. Voice depends on browser support, permissions, and the browser’s speech service, which may process audio or question text remotely. BriefReady stores submitted text and does not receive raw recordings. Use HTTPS or loopback and continue by typing if voice is unavailable.

Open **Estimate** to see the approximate cost and time for the confirmed work. Select **Use this budget** to accept the high end of the range. If the customer already gave one clear amount, choose **Confirm budget** to keep it or **Change budget** to enter another amount. You can set a lower limit without removing features. If work still needs pricing, BriefReady lists it separately and skips the whole-project suggestion. The customer can still set a budget. Select **Continue to approval** to review the brief.

**See costs by item** lists the most expensive work first by the upper end of its range. Shared setup and external charges count once in the total. Choosing two recognised pages counts both. If a group contains an unpriced selection, the team can supply a combined effort range. Always check custom requests for overlapping work.

Open **Project completeness → Review budget** to revisit an incomplete budget. Saving a budget confirms that topic, updates the brief and reopens any existing approval. For a project with all 100 points applicable, a partial budget earns 5 points and confirmation brings it to 10. The Estimate checkmark tracks the availability of a cost and time range for all confirmed items. With sample pricing it also requires a reviewed amount or a budget marked as inapplicable.

For a website, expand **Optional features** to add or remove extras. Changes save immediately, update the total and invalidate any previous approval. Expand **Project details and notes** for the original request, pending decisions, scope and scratchpad.

Until the team saves assumptions, the rough estimate uses sample inputs of ₹500/hour and 25 hours/week. The customer view rounds time up to whole working days based on a five-day week. Only the chosen client budget goes into the brief and PDF until the team supplies pricing. For example, a website with customer login shows a rough ₹7,000–₹13,000 range and a suggested budget of ₹13,000. Adding work recalculates the range and keeps the saved spending limit.

Expand **Developer settings and priorities** to set priorities for features and deliverables. Priority changes save immediately. **Must have**, **Should have** and **Could have** all stay in the estimate. **Won't have** excludes the item from the estimate and checklist. To bring it back, choose another priority and confirm the item under **Requirements → Unclear**.

Enter an hourly rate and productive hours per week, then save. The estimator adds the confirmed items' effort ranges and shared setup, applies the testing and revision allowance, and adds known external charges to labour cost. Sequencing adds elapsed weeks only. Scope edits recalculate the result. Edit complexity or use a custom range for unfamiliar or overlapping items. An unsupported item leaves the totals partial, and blank rates or capacity leave the corresponding result pending. The catalogue contains illustrative planning baselines. Client budget and deadline stay separate from those assumptions.

Open **Export** and select **Download PDF**. The default export contains a one-page executive summary and a detailed appendix with the current brief, questions, checklist, estimate assumptions, blockers, and approved visual references. Turn off the appendix for a summary-only PDF. Export uses the current approved snapshot or a labelled draft. Editing an estimate requires review again. ReportLab renders locally on the backend and embeds DejaVu Sans under the bundled font licence. The app displays more characters than the PDF font covers, so the PDF represents unsupported glyphs by their Unicode code points.

Run `python -m pip install -r backend/requirements-dev.txt` and `python -m pytest backend` from the root. From `frontend`, run `npm run test:e2e` with the backend virtual environment active. Browser tests build and run the local judging server and use Microsoft Edge by default. Set `BROWSER_CHANNEL=chrome` for installed Chrome.

The interface draws on [TasteSkill 2.5.1](https://github.com/Leonxlnx/taste-skill/tree/main/skills/taste-skill) for typography, shared edges, restrained interaction, and a real product workspace. Codex assisted implementation. Analysis is local by default. To enable optional AI review, set the backend environment variables in `.env.example` to an approved HTTPS chat-completions endpoint, model, and optional key. The user explicitly authorizes sending the cleaned request to the displayed host. Additional verified quotations enter review as unclear. A provider failure leaves the local draft available.

## Guided discovery and page designs

Follow the numbered prompts from request to handoff. The steps remain available to revisit decisions. Clarify offers choices based on gaps such as booking type, redesign goal and budget flexibility. Clients can clear selections, supply custom wording or defer. Check original evidence before approving, especially for mixed requests or uncertain amounts. Existing drafts keep their saved extraction.

Design presents five concepts for the requested business and style. **Generate more design options** advances to another five and **Previous five** returns to the preceding set. The local generator offers up to 40 sets. Later options recombine existing images and layout elements. Example navigation, products and actions do not enter the confirmed scope.

Change typography, colours, button shape, navigation, layout or icons on each page. **Add your own inspiration** uploads a private reference. Choose a selected upload under **Campaign image** to place it in a page. **Save as inspiration** saves a draft. **Confirm design details** records the settings in the brief.

In **Export**, leave **Include detailed appendix** checked and choose **Download PDF**. Each confirmed page gets its own full design preview at the end of the PDF, even if several pages share a photo. The browser uses the editor's desktop layout, including the navigation, typography, colours, campaign crop and buttons. Download again after confirming changes. The one-page summary omits the designs.

The browser uses [pdf-lib](frontend/public/pdf-licenses.txt) to embed the previews locally in the revision-checked PDF. Saved page settings remain available as text. Standalone reference images are listed separately. The direct PDF API without browser rendering continues to supply reference photos. If a page image fails to load, retry the detailed download or use the summary.

English keyword matching runs locally. The library has 100 WebP images created with OpenAI image generation, including clothing, bakery, jewellery, technology, dining, healthcare, education, real estate and studio artwork. Hotel and portfolio previews also use 20 locally stored photos under the [Unsplash license](https://unsplash.com/license). See the [source list](frontend/public/themes/unsplash-sources.txt). Other subjects use the original wording and purpose with sample artwork. No client description goes to an image service. Unfamiliar terms and mixed-industry requests may need manual correction.

A confirmed numeric page count or English count from one through ten starts the corresponding number of slides, up to 30. Otherwise the editor starts with one. Rename, add or remove pages as needed. Changing a preset restyles the current page. Apply style to all pages copies the current settings while preserving page names and individual campaign images. The preview uses sample content and local fonts, which can vary by device. Check contrast when choosing colors.

Use Save as inspiration before leaving to resume edits later. To resolve an unclear style request, select its original wording and confirm the design details. The brief and detailed PDF record the confirmed page settings as text. Sample content is illustrative and does not add features to the checklist.

### Reviewing a repeated request

Type or dictate a request and choose **Analyse request**. Local English rules correct common errors and expand recognised shorthand before analysis. Uncertain terms such as POS prompt clarification. **Edit cleaned request** updates the analysis. Use **View original request** when the text differs. The raw submission stays unchanged. Evidence offsets refer to the displayed analysis text. Changing business or design direction clears incompatible page designs and reopens approval. Check unusual wording manually.

For example, try “I need a website. I need a website for my burger restaurant with login and a foodie theme.” In **Unclear**, open the visual comparison and clarify who signs in. **Missing** covers details such as the sign-in method. Menu photos, allergen labels and opening hours are optional ideas under **Suggested**. Only add the ones the client wants.
