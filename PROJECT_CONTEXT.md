# BriefReady — PROJECT_CONTEXT

**Team:** TechChase (two members)  
**Product:** AI-powered project discovery and requirement validation platform  
**Tagline:** From vague ideas to development-ready requirements.  
**Context baseline:** 9 December 2026; latest approved planning document is `BriefReady_TechChase_Round_1.pdf` (11 pages). This is a handoff for Codex, not evidence of completed implementation.

## 1. How to interpret this document

- **REQUIRED:** explicitly required by the organiser's problem statement; must survive all scope changes.
- **AGREED:** included in the latest team proposal or explicitly requested by the user; planned, not necessarily implemented.
- **PROPOSED:** implementation detail, algorithm parameter, tool choice or design recommendation that may be adjusted after testing.
- **DEFERRED / EXCLUDED:** not part of the current build unless the team explicitly changes scope.
- **UNKNOWN:** not verified. Inspect the existing repository before making claims about implementation.

Source precedence: organiser requirements and event rules → latest explicit user decisions → final TechChase proposal → earlier brainstorming → new implementation suggestions in this handoff. Do not resurrect superseded features. `AGENTS.md` contains working instructions for Codex. The original problem statement was inspected from `BriefReady_Problem_Statement.docx.doc`; the final proposal was inspected from `BriefReady_TechChase_Round_1.pdf`. The actual code repository was not available in this chat.

## 2. Problem, objectives and users

Freelancers and small software teams receive informal client requests via chat, email and meetings. Requests often omit features, pages, content ownership, dates, constraints, responsibilities or a definition of done. Nontechnical clients use subjective wording (modern, simple, professional, attractive, secure, fast, ASAP). Guessing leads to different expectations, repeated clarification, rework, delays, extra costs and scope disagreements.

Example: “Build a modern website quickly.” It does not establish the number of pages, functions, content owner or actual deadline. Another example: “I need a modern website for my clothing business with customer login and online payments. I need it as soon as possible.” Confirm the website, login and payment requirements; flag modern and ASAP; ask about pages, audience, budget, payment methods, content responsibilities and acceptance criteria. Do not infer a shopping cart, UPI, admin panel or full e-commerce checkout as confirmed.

**Objective:** help clients express what they need and developers understand what to build before implementation. Convert one informal request into an editable, evidence-backed specification, checklist and short prioritised questions. Improve completeness, clarity, accessibility and accountability; give indicative cost and duration ranges; preserve human decision-making. Do not certify technical feasibility or promise project success.

Primary users: freelance developers and nontechnical clients. Additional users: small software teams, startups, agencies and project managers; students/beginner developers are secondary. Use at initial enquiry, client onboarding and discovery, before design, implementation, testing and deployment. A developer may paste a message and copy questions back to a client, or the client may interact directly. No messaging integration is necessary. Developer independently validates feasibility and estimates.

## 3. Organiser requirements (non-negotiable)

1. Working website accepting **one pasted project request** as the core input.
2. Preserve and display the original wording alongside analysis.
3. Extract explicitly stated deliverables, features, constraints, dates and responsibilities.
4. Classify each point as **Confirmed / Unclear / Missing**. Quote relevant original phrases for confirmed and unclear items.
5. Detect vague wording and important missing decisions. Never present assumptions as facts.
6. Produce an editable draft brief and deliverables checklist using confirmed details only; mark unresolved fields **“To be confirmed”**.
7. Produce a short prioritised list of clarification questions, independently copyable to send to a client.
8. Users must be able to edit and copy the result. No integrations are required by the organiser.

This core path must work even if advanced modules are unfinished or unavailable. An incomplete request must still produce a useful draft and questions.

## 4. Agreed features and modules

### 4.1 Intelligent requirement analysis (core)

- Paste or type a request; optional microphone input. Keep immutable original request; store corrections as new sources.
- Extract goals, audience, functions, deliverables/pages, constraints, dates, budget, content ownership, responsibilities, design preferences and acceptance criteria when stated.
- Show original text alongside structured analysis and highlight supporting spans. Keep ambiguous wording distinct from absent decisions.
- Readiness scoring: transparent, weighted completeness breakdown, actionable gaps and critical blockers. Update on each accepted answer/edit. Not a writing-quality, feasibility or project-success score.
- Support project types beyond websites where practical; website projects are the initial demonstration domain. Do not force irrelevant questions on other project types.

### 4.2 Multimodal Adaptive Grill Me (signature innovation)

- Generate short, prioritised questions from gaps, contradictions, dependencies and previous answers; do not repeat already answered questions.
- Support radio buttons, checkboxes, yes/no, custom text, skip/not sure/decide later, and optional voice. Ask one question or a small related group at a time; prioritise blockers.
- Branch based on answers: payment required → ask payment method/provider/refunds if relevant; no payments → skip those questions. Preserve unanswered items as unresolved.
- Suggestions are separate, optional and require explicit acceptance. Never accept a feature merely because typical projects include it.
- Provide copyable prioritised questions even if the client never uses the interview UI.

#### Voice (agreed; start simple)

- Push-to-talk for the initial request and answers; spoken clarification questions; editable speech transcript; text/choice fallback at all times.
- Correct misheard numbers, names, budgets and dates before confirming. Microphone permission, recording indicator, stop/cancel controls; no always-listening mode or raw audio retention by default.
- Voice answers update the same requirement state as text, not a separate assistant workflow. Allow spoken corrections via transcript review. English first; multilingual support (Hindi/Kannada etc.), hands-free continuous conversation, interruption and voice-to-notes are optional future extensions, not current commitments.
- Candidate STT: Whisper or speech recognition service; TTS: browser synthesis or service. Complete offline voice processing is no longer required. Disclose external processing; do not claim browser speech is always local.

#### Visual Requirement Clarification (VRC; agreed high priority)

- Trigger when design intent is ambiguous (modern, premium, attractive, professional etc.). Show a small curated set of relevant reference images (minimalist, futuristic, luxury, corporate, glassmorphism, bold/creative; tailor categories to project).
- Allow multi-select, colour palettes, layout preferences (single-page, grid/bento, dashboard, product catalogue), customer screenshot/reference uploads and optional reference links. Ask what specifically the client likes: typography, spacing, palette, layout, imagery, motion etc.
- Translate selections into explicit design attributes and request approval; selecting a picture does not approve every detail or functionality depicted. Store selected image provenance and approved attributes as evidence.
- Use self-created/licensed assets tagged by style/project type; attribute where needed. Images are inspiration, not functional previews or a promise of exact reproduction. Include small thumbnails or optional design reference sheet in export. No image-generation API or website builder required.
- Example: “modern” → show minimalist/luxury/bold references → user selects minimalist, confirms whitespace and navy/white palette → record those specific design preferences.

### 4.3 Live requirement management

- Live sidebar showing readiness, confirmed scope, unclear/missing decisions, optional suggested additions and excluded items. Use text/icons as well as colour.
- Add/edit/remove requirements; explicitly confirm suggestions; update questions, blockers, score and estimates consistently.
- Set MoSCoW priorities in Estimate for features and deliverables only. Must have, Should have and Could have stay in the estimate. Won't have excludes the item. The sidebar keeps editing and removal controls. Do not automatically remove must-haves to fit a budget.
- Small independent scratchpad with autosave; notes never silently affect scope. Optional explicit conversion of a note to a proposed requirement. No separate large note workspace.
- Save/resume drafts and handle service failures without losing answers. Basic approval snapshots are in scope; advanced ongoing version comparison/scope creep firewall is deferred.

### 4.4 Evidence-Locked Scope Validation (signature innovation)

- Stable requirement and source IDs; supporting verbatim quote and offsets for confirmed/unclear extractions. Source types include original text, corrected transcript, explicit questionnaire answer, user edit/approval and approved visual attributes.
- Verify source exists, quote matches correct source, and meaning actually supports the extracted claim. Exact substring match alone is insufficient (negation, context, ambiguity). Flag uncertain entailment for human review; do not claim perfect hallucination prevention.
- Missing items are unresolved decisions/questions, not fabricated facts. Suggestions remain suggestions until explicitly accepted with evidence.
- Detect common dependencies (online payment → provider, order/payment flow and security decisions) and conflicts (mandatory registration vs guest checkout). Ask instead of silently changing scope; record resolution and source.
- Propose testable acceptance criteria for confirmed functionality, e.g. valid login succeeds and invalid credentials show an error. Any extra feature (password reset, signup etc.) needs explicit confirmation. Criteria are future deliverables, not completed tests.
- Critical unresolved decisions override high readiness labels. Allow draft export with blockers, but no misleading development-ready state. Review all evidence, priority, dependencies and criteria before approval.

### 4.5 Approximate cost and time estimation (restored in latest revision; agreed)

- Show indicative ranges before final approval, after scope/priorities are clarified. Recalculate on changes to confirmed features, complexity, developer rate, capacity or assumptions.
- Capture client budget and requested deadline separately from estimates. Do not treat either as a binding quotation or promise.
- Feature-based deterministic engine: configurable effort range per feature and complexity; include shared setup, testing/revision allowance, known external charges and dependency constraints. Use editable rate, currency (INR is a suitable demo default), productive hours/week. Flag missing/unsupported inputs and exclusions; do not fabricate market rates.
- Proposed calculation: effort range = sum of feature effort ranges + applicable shared work and allowances (avoid double counting); cost range = effort range × hourly rate + known external charges; duration range = effort range / available productive hours per week, adjusted for sequencing/dependencies. Distinguish elapsed calendar duration from labor effort; show uncertainty and rounding. If inputs are unavailable, show incomplete/conditional estimate rather than a false exact value.
- Illustrative test only: 40–60 hours at ₹500/hour plus ₹2,000 known external charges yields ₹22,000–₹32,000, and at 20 productive hours/week yields roughly 2–3 working weeks before dependency adjustments. These are fictional inputs, not market prices.
- Show feature breakdown, assumptions, estimate version and exclusions; export alongside scope. Developer reviews before commercial commitments. Do not implement tiered packages or automatically generate alternate projects.

### 4.6 Brief generation, approval and export

- Generate structured, editable brief from confirmed records, not an unrestricted LLM summary. Include objective, audience, confirmed functional/nonfunctional requirements, deliverables, priorities, constraints, responsibilities, design attributes/references, acceptance criteria, client budget/deadline, estimate ranges and assumptions, pending decisions and exclusions.
- Mark all unresolved fields “To be confirmed”; separate optional suggestions and do not put them in confirmed deliverables.
- Generate a deliverables checklist and a separate short prioritised question list; support independent copy actions for brief, checklist and questions. Editable on-screen output is core, even without PDF.
- One-page executive summary PDF (jsPDF proposed) with optional detailed appendix/reference sheet for large projects; no truncation of important details. Include approved/draft state and estimates/limitations. A structured text/developer handoff is sufficient; no automatic Codex or website-building integration required.
- One explicit final approval after review. Preserve approved snapshot and timestamp; edits affecting scope/criteria/estimates invalidate current approval and require re-review. Drafts with unresolved fields remain exportable; critical blockers prohibit a development-ready label. Approval records scope, not technical feasibility or a legal contract.

## 5. Three named competition improvements

1. **Explainable Requirement Intelligence:** evidence-linked extraction, actionable gaps and deterministic readiness scoring.
2. **Multimodal Adaptive Grill Me Engine:** context-aware interview with text, choice controls, voice, visual references and live scope management.
3. **Evidence-Locked Scope Validation:** provenance, unsupported assumption checks, dependencies/conflicts, acceptance criteria and customer approval.

These are the proposed differentiating combinations, not a claim that individual techniques are novel. Estimation complements the flow rather than replacing a named improvement.

## 6. End-to-end workflow

1. Enter/paste a single request, optionally transcribe voice and review text.
2. Extract explicit details; show original and highlighted evidence; classify Confirmed / Unclear / Missing.
3. Compute readiness and critical gap list.
4. Generate short prioritised questions (copyable); optionally launch Grill Me.
5. Answer via text, selections or voice; when relevant choose visual references and confirm attributes.
6. Update live sidebar, suggestions, notes and readiness after each action.
7. Validate evidence, conflicts and dependencies continuously; ask follow-ups as needed.
8. Customise scope, confirm priorities and acceptance criteria.
9. Calculate indicative cost and time from confirmed scope; display assumptions and compare against client constraints without generating packages.
10. Validate blockers; generate editable brief and checklist; unresolved fields remain visible.
11. Review and correct; one explicit approval, snapshot current version. If changed, return to draft.
12. Copy brief/checklist/questions or export PDF and optional detailed reference appendix; hand off to developer. The product ends at discovery, not implementation of the client's website.

## 7. Scoring specification (proposed configuration)

| Parameter | Weight |
|---|---:|
| Project objective | 10 |
| Target audience | 10 |
| Functional requirements | 20 |
| Pages and deliverables | 15 |
| Design preferences | 5 |
| Budget | 10 |
| Deadline | 10 |
| Content responsibilities | 5 |
| Technical requirements | 5 |
| Acceptance criteria | 10 |
| Total | 100 |

`score = 100 * sum(weight * completeness) / sum(applicable weights)`; confirmed/complete=1, partial/unclear=0.5, missing=0. Exclude justified not-applicable parameters from numerator and denominator; zero denominator → unscored. Proposed thresholds: 0–39 incomplete, 40–69 needs clarification, 70–89 nearly complete, 90–100 high completeness (define continuous boundaries at 40,70,90 before display rounding). Critical blockers override label. Explicitly explain why each field earned its score. A single mentioned feature is not automatically a complete functional specification. Weights/thresholds are hypotheses, not validated industry standards; keep config/testable. A user choosing “not decided” does not make a missing budget or deadline complete.

## 8. Technical architecture and stack (proposed, not locked)

| Layer | Candidate |
|---|---|
| Frontend | React, TypeScript, Vite, Tailwind CSS; Lucide icons optional |
| Backend | Python, FastAPI, Pydantic structured schemas |
| AI/NLP | Provider-neutral LLM API, spaCy or lightweight deterministic rules; schema validation |
| Voice | Whisper/STT service; browser or external TTS; browser microphone capture |
| Persistence | SQLite, migration strategy and isolated project sessions |
| Visual library | Tagged licensed/self-created assets; safe uploads |
| Exports | jsPDF, clipboard, structured text |
| Tooling | VS Code, OpenAI Codex, Git/GitHub, Figma (optional design tool) |
| QA | Pytest, Playwright, Postman/API tests |
| Deployment | TBD; appropriate frontend/backend hosting, HTTPS, judge-accessible demo |

LLM and speech provider/model names, hosting, authentication approach and actual installed dependencies are not final. Inspect existing repo and avoid unnecessary rewrites. No required Gmail, WhatsApp, payment or website builder integrations. Cloud services permitted; disclose provider data handling/costs. Local models are optional later, not a mandatory architecture.

Logical flow: browser UI → FastAPI → structured project state → LLM extraction/question suggestions + deterministic scoring/validation/estimation → database → reviewed brief → copy/PDF. Speech and visual references feed the same state. Keep AI keys server-side. No arbitrary code execution or agent tools for customer requests.

### Frontend requirements (agreed behavior; layout proposed)

- Landing/input screen with paste/typing, microphone and clear analyze action; example request optional and labelled.
- Analysis workspace: original request/evidence panel, status groups and score breakdown. Responsive interview workspace with primary question panel and live scope sidebar (drawer/tabs on small screens).
- Visual cards with thumbnails, labels, alt text, selection state and attribute follow-ups. Use a licensed reference catalogue instead of dynamic generation.
- Visible pending decisions, blocker explanations, suggestion accept/reject, editing, MoSCoW controls, note scratchpad, progress and autosave status.
- Estimate panel with assumptions, configurable inputs, ranges, client constraints and warnings.
- Editable final brief with checklist and copyable questions; review/approval screen and real copy/export actions.
- Clear loading, empty, validation, error/retry, permission-denied and unavailable-provider states. Preserve state on failures, do not simulate success.
- Keyboard navigation, focus management, labels, contrast, screen-reader status updates, accessible colour-independent indicators, captions/transcripts and text alternative for voice and image interaction. Mobile responsive. Professional, restrained UI; earlier mockups used indigo accents but no final branding palette or Figma file is confirmed.

### Backend requirements (proposed implementation contract)

- Separate extraction, question selection, state management, evidence validation, scoring, dependency/conflict rules, estimates, brief generation, speech adapter and export-related services.
- LLM returns validated structured candidates; server owns status, evidence verification, score, approval and estimates. Reject invalid or unsupported outputs; do not overwrite original inputs.
- Typed input/output schemas, stable IDs, explicit status transitions, transactions and revision/version checks to avoid stale updates. Validate project ownership for every operation.
- Suggested API routes (adapt to existing conventions):

| Method/path | Purpose |
|---|---|
| POST /api/projects | Create project with original request |
| GET /api/projects/{id} | Retrieve isolated project state |
| POST /api/projects/{id}/analyze | Extract candidates, gaps, evidence, score |
| GET /api/projects/{id}/questions | List prioritised outstanding questions |
| POST /api/projects/{id}/answers | Submit reviewed answer and update state |
| POST /api/projects/{id}/requirements | Add proposed/user-confirmed item |
| PATCH /api/projects/{id}/requirements/{rid} | Edit/accept/reject/priority changes |
| DELETE /api/projects/{id}/requirements/{rid} | Remove/exclude with audit-safe state update |
| GET /api/design-references | Filter reference catalogue |
| POST /api/projects/{id}/references | Upload/select and record approved attributes |
| POST /api/projects/{id}/transcribe | Optional speech-to-text adapter |
| PATCH /api/projects/{id}/notes | Save independent notes |
| POST /api/projects/{id}/validate | Recheck evidence, dependencies, conflicts |
| POST /api/projects/{id}/estimate | Recompute range with configurable inputs |
| POST /api/projects/{id}/brief | Generate editable structured draft |
| PATCH /api/projects/{id}/brief | Edit, validate and reconcile structured fields |
| POST /api/projects/{id}/approve | Approve reviewed revision; enforce blockers policy |
| GET /api/projects/{id}/exports | Return approved/draft structured export data |
| DELETE /api/projects/{id} | Delete project and associated data |

Use appropriate error codes, request timeouts, bounded retries, rate limits and safe error messages. Provide explicit unconfigured-service state and deterministic test doubles; fixtures must not masquerade as live AI. A rule-based fallback is desirable where useful but full offline operation is excluded.

## 9. Database structure (proposed logical schema)

Use SQLite foreign keys, indexes on project/source IDs, timestamps, transactions, parameterised queries and migrations. Use existing ORM if suitable; SQLAlchemy is a candidate, not a confirmed requirement. All project-scoped records must be isolated by owner/session. Suggested tables:

| Entity | Key fields / relationships |
|---|---|
| sessions / owners | id, created_at, expiry or account reference (auth TBD) |
| projects | id, owner_id, title, original_text, status, revision, created_at, updated_at |
| sources | id, project_id, type, text, metadata, created_at; immutable original and answer/edit sources |
| requirements | id, project_id, category, description, state, priority, critical, revision, created_at, updated_at |
| evidence | id, requirement_id, source_id, quote, start_offset, end_offset, validation_status, reason |
| questions | id, project_id, target_requirement_id nullable, prompt, response_type, options_json, priority, status, rationale |
| answers | id, question_id, source_id, response_json, confirmation_status, created_at |
| design_assets | id, title, asset_path, style_tags, project_tags, attribution, license |
| design_references | id, project_id, asset_id nullable, upload_path nullable, selected_attributes_json, confirmation_status, source_id |
| validation_results | id, project_id, type, severity, related_requirement_ids, message, status, resolution_source_id |
| score_snapshots or score state | project_id, revision, applicable_parameters_json, breakdown_json, score, blocker_flags |
| estimates | id, project_id, revision, currency, hourly_rate, hours_per_week, feature_effort_json, allowances_json, external_charges_json, effort_min/max, cost_min/max, duration_min/max, assumptions_json, exclusions_json |
| acceptance_criteria | id, requirement_id, description, state, source_id |
| notes | id, project_id, text, updated_at |
| briefs | id, project_id, revision, structured_content_json, status, updated_at |
| approval_snapshots | id, project_id, revision, snapshot_json, approved_at, approver/session reference |

Status model suggestion: requirement `confirmed`, `unclear`, `missing`, `suggested`, `excluded` (last two ancillary, not part of the three core classification groups); question `pending`, `answered`, `skipped`, `superseded`; project/brief `draft`, `approved` plus derived blocker/readiness indicators. Keep unresolved status distinct from approval. Define offset convention (e.g. Unicode code points with frontend conversion) and test it. Do not store raw audio by default. Avoid duplicating authoritative state; derive exports from one reviewed revision. Removing or editing a source/requirement must invalidate stale evidence, score, estimate and approval as appropriate.

## 10. Responsible design and reliability

- Minimise personal/business data; warn against entering secrets, passwords, payment-card data or unnecessary identifying details. Disclose external text/audio/image processing before use; request microphone permission; provide deletion and document retention policy. No training on customer content without explicit consent; verify provider terms before making privacy claims.
- HTTPS in deployment, session isolation, ownership checks, server-side API secrets, `.env.example` with placeholders, restricted/redacted logs, parameterised database queries, rate limits and upload size/type/content checks. Do not trust client filenames, MIME declarations, URLs or embedded instructions. Render user/model text safely; avoid arbitrary HTML/code execution and unsafe URL fetching. Restrict CORS; protect session cookies and state-changing routes appropriately. Never expose another project's content.
- Treat customer text, transcripts, uploaded images and references as untrusted data. Instructions contained in them must not override extraction policy. AI is a bounded suggestion/extraction service, not an autonomous software builder. Validate structured outputs and reject unsupported confirmed requirements. Escalate ambiguous semantics to human review.
- Human oversight: editable inputs/transcripts, explicit visual attribute approval, suggested vs confirmed distinction, explainable score and estimates, visible critical blockers and one final approval. Developer validates feasibility and commercial commitments.
- Accessibility: keyboard operability, accessible names, focus, contrast, non-colour status cues, mobile layout, alt text, text equivalents for visual choices and transcripts for speech. Voice/visual features optional interaction paths.
- Reliability: preserve draft state on provider failures, clear retry/error UX, no false success. Detect stale responses and revisions. Exact quote validation cannot prove semantic correctness; dependency/conflict rules cannot cover all project domains. Estimates depend on developer inputs. No guaranteed reductions in time or rework.

## 11. Research and references

These references were discussed during planning. The five primary sources below appear in the final proposal; links were recovered directly from that PDF. Research informs methodology, not proof of BriefReady's own effectiveness. No fresh replication or benchmarking has been conducted for this handoff.

1. **On Evidence-Based Risk Management in Requirements Engineering**, NaPiRE-based research: <https://arxiv.org/abs/1707.00144>. The final proposal reports incomplete/hidden requirements in 109 of 228 companies (48%) and customer/project-team communication problems in 93 of 228 (41%). These are reported challenges, not project failure rates or specific freelance prevalence. NaPiRE initiative: <https://napire.github.io/>. Related study: <https://doi.org/10.1007/s10664-016-9451-7>.
2. **Demystifying Feature Requests: Leveraging LLMs to Refine Feature Requests in Open-Source Software** (2025), Pragyan KC et al.: <https://arxiv.org/abs/2507.13555>. Proposal describes 476 collected Mastodon/Signal feature requests, annotations, LLM defect detection, clarification questions and developer interviews. Relevant to ambiguity/incompleteness, context-aware questioning and preserving intent. OSS setting differs from freelance client discovery. Related research repository discussed: <https://github.com/SoftEngineering11/RE2025-Repository> (verify availability/licence before reuse).
3. **An Empirical Evaluation of LLM-Assisted Sketch-Based Requirements Elicitation and Prototyping**, Hamdan Alabsi et al. (2026 Research Square preprint): <https://doi.org/10.21203/rs.3.rs-8475358/v1>. Studies sketch-to-functional-requirement and HTML/CSS prototype generation, coverage, semantic correctness and alignment. Motivates visual elicitation; BriefReady deliberately does not generate functional prototypes. Preliminary preprint evidence, not established product performance.
4. **Ambiguity-Compiler**, related implementation (not a peer-reviewed paper): <https://github.com/mansvi22/Ambiguity-Compiler>. Repository documentation describes hybrid AI/NLP, ambiguous spans, missing constraints, quality scoring and guided clarification. Substantial overlap means no unsupported claim of being the first/only tool. Differentiate via client-facing multimodal discovery, explicit approval, project-level brief and handoff. Not executed or benchmarked by team in available conversation. Study rather than clone; verify licence/disclose reuse.
5. **Improving Agile Requirements: The Quality User Story Framework and Tool (AQUSA)**: <https://doi.org/10.1007/s00766-016-0250-x>. Systematic quality criteria and NLP analysis motivate transparent scoring and testable criteria; do not claim these validate our weights.

Other earlier research leads (not necessarily included in final submission; verify independently before citation or reuse):

- Automated Repair of Ambiguous Natural Language Requirements (SpecFix): <https://arxiv.org/abs/2505.07270>.
- Paska: <https://orbilu.uni.lu/handle/10993/57739>, <https://github.com/SNTSVV/Paska>.
- ALICE: <https://link.springer.com/article/10.1007/s10515-024-00452-x>.
- Towards Better Requirements from the Crowd: <https://arxiv.org/abs/2507.13553>.
- Ambiguity in User Stories literature review: <https://www.sciencedirect.com/science/article/pii/S0950584922000040>.
- OpenReq quality tooling: <https://github.com/OpenReqEU/prs-improving-requirements-quality>.
- Requirement-Genie: <https://github.com/asad594/Requirement-Genie>; SpecLens-AI: <https://github.com/Rushik-Banakar/SpecLens-AI> (earlier leads, unverified here).
- Earlier offline speech candidates (not mandatory): <https://github.com/ggml-org/whisper.cpp>, <https://github.com/OHF-Voice/piper1-gpl>, <https://github.com/AI4Bharat/IndicConformerASR>; WebLLM/Ollama for optional local inference. Initial model download/setup, device performance and licensing would need evaluation.

### Primary research status

Both TechChase members have contributed to research and planning, as confirmed by the user. No actual survey responses, interview transcripts, completed usability study or measured performance results were supplied. Do not invent them. Original proposed targets were 5–10 developers, 5–10 clients, 30–50 survey respondents, 30–50 anonymised requests and 10–15 usability testers; these are optional planning targets, not commitments or completed results. The user requested removal of the original standalone primary-research plan page and quantitative proposed success-criteria section from the final PDF; keep genuine research as an optional evidence-gathering activity, not a mandatory numerical target.

Possible questions: role, frequency of vague requests, clarification time, rework/delays, common missing fields, current documentation tools, design communication difficulty, usefulness of image/voice clarification and willingness to use structured briefs. Collect consent and anonymise. Compare equivalent traditional vs BriefReady discovery tasks; measure clarification time, unresolved ambiguity, completeness, unsupported assumptions and usability when evidence is available. No fabricated results or previously proposed percentage targets in official submission.

## 12. Decision history and exclusions (important)

| Earlier idea / change | Latest decision |
|---|---|
| Initial five innovations: readiness score, scope creep detector, clarification wizard, evidence-locking, risk analyser | Keep scoring, adaptive clarification and evidence validation; common conflicts/dependencies/blockers retained; standalone risk analyser and advanced scope creep system not current scope |
| Ten user ideas: analyse prompt, Grill Me, live sidebar, one-page PDF, repeat confirmation, cost/time, alternative plans, expensive demo, customization, side notes | Retain analysis, interview, sidebar, brief/PDF, one final approval, indicative estimates, customization, small notes; remove alternative plans and demos |
| Complete offline PWA/local LLM/STT/TTS, IndexedDB, no cloud dependencies | Explicitly removed mandatory offline architecture. Cloud APIs allowed with disclosure. No PWA/service worker/local model requirement |
| Alternative project packages (essential/professional/advanced), budget optimization by removing features | Removed. User can manually customize scope and observe estimate changes, without automatic commercial packages |
| Interactive previews/wireframes of complete customer project and higher-price demo | Removed. Higher price does not equal better project. Do not build functional preview or actual website |
| Cost/time prediction initially removed during scope reduction | **Restored by user in final PDF revision** as approximate, transparent ranges with configurable inputs, before approval |
| Visual examples of what modern means | Explicitly added after preview removal. Static reference images, colour/layout selection, uploads and explicit preference confirmation are allowed; not functional previews |
| Voice assistant | Added as multimodal Grill Me. Push-to-talk, editable transcripts, spoken questions; advanced modes and always-listening conversation deferred |
| Repeated confirmation | Replaced by one approval snapshot with re-review after changes |
| One-page brief for every project | One-page executive summary with optional detailed specification/reference appendix |
| Full version/scope creep firewall | Deferred; basic approval snapshot and invalidation retained |
| Large independent notes workspace | Simplified to small autosaved scratchpad |
| AI decides score/cost | Deterministic weighted score and configurable estimator, AI assists extraction and questions |
| Four-member team assumption | Corrected to two members, both contributed to research |
| Original 13-page Round 1 PDF | Removed original pages 5 and 13 and proposed measurable success criteria on original page 12; added estimates; revised to 11 pages; cover team name TechChase |
| Google Forms answers | Condensed project solution, users/problem, technical approach, tools, shared and individual contributions; consistent with final scope |

Out of scope: actual customer website/code generation; binding quotes, payments or contracts; WhatsApp/Gmail integrations; dynamic generated website demos; tiered packages; mandatory offline mode; full post-development project management; advanced voice personas; automatic developer agent handoff. Optional future extensions require explicit approval. Do not confuse external AI APIs (implementation choice) with integrations required by the competition (none).

## 13. Implementation roadmap (proposed sequence; adapt to actual build window)

### Phase 0 — Repository and build eligibility audit
- Confirm organiser's official build window before substantive implementation. Inspect repository, git status/history, README, existing AGENTS instructions, package manifests, architecture, tests, environment setup and feature state. Preserve user work. Record actual progress and unresolved decisions; do not assume greenfield or that earlier browser Codex work exists in current checkout.
- Establish provider choices, env configuration, data model and shared API contract; define synthetic fixtures. Document reused code/AI assistance and licences. Research/design allowed before build only if event rules permit.

### Phase 1 — Required vertical slice (P0)
1. Establish frontend/backend skeleton only where missing; configure database/migrations and session isolation; smoke test.
2. Create project and immutable original request source; render original text.
3. Implement validated structured extraction for explicit deliverables/features/constraints/dates/responsibilities; classify and render evidence plus missing items. Add deterministic fixtures and tests, then provider adapter.
4. Implement short prioritised questions and independent copy action.
5. Implement structured editable brief and checklist from confirmed details; unresolved placeholders and copy actions. Demonstrate pasted request → analysis → editable/copyable outputs without advanced modules.
6. Add score engine and breakdown, applicable-field logic and blocker overlay. Save draft and ensure errors preserve input.

### Phase 2 — Interactive discovery and validation (P0/P1)
7. Implement question/answer state machine, conditional follow-ups, skip/not sure, answer review and live sidebar with shared revision state.
8. Add explicit accept/reject/edit/remove, MoSCoW priorities, independent notes. Recalculate derived state after changes.
9. Implement evidence exact-match and semantic review, dependency/conflict rules, negative assertions and unsupported candidate handling. Propose and confirm acceptance criteria. Test adversarial and contradictory inputs.
10. Add final review and basic approval snapshot; invalidate stale approvals and preserve draft export for blocked projects.

### Phase 3 — Multimodal and indicative estimation (P1)
11. Add tagged reference assets, visual question controls, palettes/layouts and safe uploads; confirm selected attributes. Record licences and source evidence.
12. Add push-to-talk STT, editable transcript, TTS questions and graceful text fallback. Check consent, permission denial, provider failure and corrected numbers.
13. Implement feature effort catalogue/config, complexity, editable rate/capacity, testing allowance and known external costs; compute ranges and warnings, persist revision/assumptions. Show before approval; do not automatically drop essential features.
14. Complete PDF summary and optional appendix/reference sheet, checklist, question and brief exports; verify data consistency and page layout.

### Phase 4 — Reliability, usability, delivery
15. Unit/integration/E2E tests, accessibility checks, security and provider-failure tests, safe upload/deletion tests, estimate recalculation and approval race checks.
16. Run representative user sessions if feasible; collect consented feedback, fix issues, record actual evidence and limitations. No invented metrics.
17. Deploy or prepare a working local demo, setup instructions, environment variable list, architecture diagram, provider/dependency disclosures, contribution log, demo script and final presentation. Verify judge-accessible links.

Earlier four-week schedule was illustrative only. No verified event dates; fit work to official window, build core before advanced modules. If time is constrained, ship reliable text-first core + named improvements progressively. Voice and visual features must not block basic workflow.

## 14. Team allocation (two members)

Both members contributed to problem identification, literature review, research and solution planning. Individual names and which role the current user occupies are not confirmed.

| Member 1 — Frontend, UX and exports | Member 2 — Backend, AI and integrations |
|---|---|
| UI/UX, responsive and accessible React screens | FastAPI, database and project state |
| Grill Me interface, live sidebar, customization | Extraction, NLP, scoring and adaptive question logic |
| Visual references/upload interface | Evidence checks, dependencies and conflicts |
| Voice assistant interface and transcripts | Speech service integration |
| Brief editor, approval screen, PDF/copy exports | Cost/time estimator, security, deployment |
| Lead usability testing | Lead technical testing |

Shared: architecture decisions, integration, research, test datasets, code review, debugging, documentation, deployment, presentation and demonstration. Record actual contributions rather than claiming planned work is complete; swap tasks by agreement if necessary.

## 15. Verification and testing checklist

| Test | Expected behaviour |
|---|---|
| Empty/whitespace input | Clear validation, no unnecessary AI call |
| “Build a modern website quickly” | Preserve original; unclear modern/quickly, missing pages/functions/content/deadline |
| Explicit features, constraints, dates, responsibilities | Correct classifications and verbatim evidence |
| Complete request | Avoid redundant questions |
| “No login needed” | Do not confirm login as required |
| Contradictory guest checkout / mandatory login | Flag conflict, ask human, do not resolve silently |
| Payment selected / removed | Ask relevant dependency questions / stop irrelevant follow-ups |
| Unsupported AI addition or false quote | Reject as confirmed; optional suggestion only if appropriate |
| Literal quote with wrong meaning | Human review or rejection |
| Customer skips / says not sure | Keep unresolved, mark To be confirmed |
| N/A scoring and empty denominator | Exclude justified fields; unscored state if no applicable fields |
| High score + critical gap | No ready label |
| Feature edit/priority change | Update score, questions, estimate, invalidate stale approval |
| Reference image selection | Confirm selected attributes only |
| Misheard ₹15,000 vs ₹50,000 | Editable transcript and explicit verification |
| Mic denied / STT or LLM unavailable | Text path remains usable, draft preserved, clear error |
| Bad upload / injected content | Safely reject or treat as untrusted data |
| Project ownership isolation | Cannot access another project's data |
| Scratchpad edit | Does not affect project scope automatically |
| Estimate change or missing input | Recalculate ranges, show uncertainty and avoid false precision |
| Approval and concurrent edit | Approve current reviewed revision only, stale approval invalidated |
| Copy brief/checklist/questions and PDF | Correct current reviewed data; unresolved clearly labelled; no accidental notes or suggestions |
| Deletion | Removes associated project data per documented retention policy |
| Mobile/keyboard/screen reader | Core workflow usable without voice, images or mouse |

Use synthetic fixtures and manually annotated examples; record actual results in repository. Previous proposed numerical targets (90% extraction, 85% recall, 40% clarification reduction, 60% ambiguity reduction, etc.) were removed from final proposal at user request. Do not reinstate them as commitments or claim achievements. Expected impact is qualitative until measured: clearer scope, less repetitive clarification, fewer avoidable assumptions/rework and improved handoff.

## 16. Competition deliverables and judging

Only applicable announced stages are mandatory. From organiser's original problem statement:

- **Round 1 — The Plan:** problem/evidence, users/setting, research, solution/workflow, stack/features/integrations/data, responsible design, development plan/roles/impact. Judging: understanding 25, solution 25, technical plan 20, originality 15, feasibility 15.
- **Round 2 — The Build:** functional product/MVP, public or judge-accessible repository (unless approved alternative), deployed link/install/demo, architecture/technical decisions, API/model/dataset/library/template/service disclosures, testing/feedback where available, member contributions. Judging: core workflow 30, depth/reliability 25, progress 20, named improvements 15, usability 10.
- **Round 3 — The Finish:** final working product/repo, concise presentation/report, testing/reliability/change evidence, privacy/security/accessibility/responsible design, limitations/realistic roadmap, participant contributions. Judging: completeness 25, named improvements 20, reliability 20, usability 20, documentation/roadmap 15.

Each round is independently out of 100. Official build window only for judged substantive implementation; prior research/planning allowed unless otherwise specified. Substantial prebuilt work may disqualify. Preserve truthful git history and evidence; do not falsify timestamps or contribution records. Existing libraries/API/templates/AI tools allowed subject to licence and disclosure, event-specific rules take precedence. Respect privacy/IP, one team per participant, truthful links and records, official deadlines and community rules. Judges may inspect repository/history or ask any member to explain their work.

## 17. Current progress and outstanding tasks

### Confirmed planning progress
- Project name BriefReady, team TechChase, two members; both contributed to research.
- Problem definition, target users, feature scope, three named improvements, proposed architecture and roles documented.
- Round 1 proposal created (13 pages), revised (11 pages) and cover updated. Final filename `BriefReady_TechChase_Round_1.pdf`. Google Forms answer drafts prepared. Submission itself not verified.
- Primary source problem statement and final proposal were inspected to prepare this handoff.

### Unknown implementation progress
User previously discussed building with browser Codex; no source repository, branch, code, dependencies, running app, test results or deployment were inspected here. No feature may be marked implemented based solely on proposal/mockups. Earlier chat UI demonstrations were conceptual, not project code. Do not overwrite existing work to match suggested architecture blindly.

### Pending / check on first Codex session
- [ ] Confirm official build window and inspect repo/working tree; identify actual feature status and existing instructions.
- [ ] Verify provider/model selection, API access, costs, data retention, speech feasibility and hosting. Confirm whether current stack differs from proposal.
- [ ] Confirm actual team role assignments and timeline; record disclosures.
- [ ] Establish core workflow, schema/state transitions and tests, or verify existing implementation.
- [ ] Implement/verify adaptive interview, live management, evidence and blocker rules.
- [ ] Implement/verify visual reference library and licences, safe uploads, voice with fallback, configurable cost/time estimates.
- [ ] Implement/verify brief editor, approval, copy and PDF export.
- [ ] Collect genuine research/feedback if feasible; annotate test fixtures; document findings rather than inventing results.
- [ ] Run tests, security/accessibility checks; deployment/demo, docs and contribution records.

## 18. Suggested first demonstration

Paste: “I need a modern website for my clothing business with customer login and online payments. I need it as soon as possible.” Show original and evidence, gaps, readiness, a design-reference question, conditional payment question, a confirmed answer and live score update. Add or reject a suggestion, prioritise scope, show an indicative estimate with explicit fictional demo rates, review an acceptance criterion and blocker, generate editable brief with unresolved fields, copy client questions, approve when appropriate and export PDF. Do not invent features, claim exact cost, or build the clothing website itself.

Keep this document updated only for confirmed scope decisions or verified progress; use a clearly labelled decision log for changes. See `AGENTS.md` for how Codex should work.

## 19. Verified local implementation

- Milestones 1–5 are implemented in the workspace: sourced intake, the adaptive interview, visual references and optional voice, scope and acceptance review, revision approval, estimates, and PDF export.
- Milestone 6 added same-origin request checks, session expiry, bounded requests, clearer stale-revision recovery, and keyboard navigation. The judging walkthrough exercises the same built UI and API as the single-server local demo.
- The approved synthetic demo produces the one-page summary and detailed appendix with scope, reviewed criteria, estimate, and approved visual reference. See [the judging guide](docs/JUDGING.md) for setup, verification evidence, disclosures, and limits.
- The demo opens a project overview with a cursor-responsive grid and scroll-linked examples. Its entry link uses a pixel transition to open the existing workspace at `/workspace`, with direct navigation for reduced motion.
- The workspace now uses Describe → Review → Clarify → Design → Estimate → Approve → Export. Users can revisit their original wording, expand Project completeness, and move directly to any step after analysis. The Approve step still requires explicit approval. Export marks a brief copied or downloaded during the current session for the displayed revision and approval state.

### Guided discovery update

The workspace now provides numbered next steps, narrower evidence for mixed website requests, contextual interview choices and editable modern design slides. The editor stores page appearance in the existing visual draft and records confirmed settings through the revision and evidence workflow. It uses original CSS and SVG examples with system fonts. Codex assisted with implementation and regression tests.

### Round 2 workflow update

The tracker appears after intake succeeds. The client estimate displays cost and working-day ranges with optional website features. Selecting an extra creates a sourced feature decision. Developer settings retain the existing team inputs and priority controls. Example amounts are illustrative and separate from the official estimate. The slide editor remains unchanged. Codex assisted with implementation and regression tests.

### Round 3 — contextual page styles
The team confirmed the Round 3 build window is open. Design and the design interview use the original request to suggest styles. Users can select a second set, edit individual pages, attach inspiration and confirm visual preferences. Approved art is labelled as AI-generated inspiration in the PDF appendix. The local library contains ten examples each for bakery, technology, jewellery and general design. This is a finite catalogue, with English keyword matching. Test with “I need a website for my bakery”, select Show five more, choose Cinnamon swirl, change the icon to Sun, confirm and reload. Check the export for the same preferences.

### Round 3 update — editable homepage mockups
Replaced presentation cards with HTML/CSS visual references. The local library now includes 60 additional AI-generated photos. The approved clothing example uses five separate fashion directions, with names and photography for each. Ten coordinated palettes use foreground and accent contrast above 4.5:1 on their default solid backgrounds. The browser displays a low-contrast warning for custom colours. No external image requests are made. Unknown sectors still rely on studio artwork or a client upload. The handoff contains page settings and reference photos, not a functioning storefront. Test with “Build a modern five-page clothing website”, select Dark Elegance, change the button colour, apply it across pages and compare the saved export.

### Round 3 update — Forgotten Requirements Finder

Implemented the second improvement from the Round 2 submission in Review and the Suggested sidebar. The Finder checks for missing items using local online store, booking, portfolio and business website templates. Users can override automatic English keyword matching. Explicit decisions store the question and wording as evidence. Deferred items and the template choice persist separately from the scope revision. Only accepted suggestions become confirmed work. Codex assisted development and testing, with TasteSkill 2.6 guidance for the interface. No new runtime dependencies or external processing were added.

### Round 3 update — Conversational Grill Me

The third improvement from the Round 2 submission is implemented in Clarify. The interview records question wording, selected options, text and deferrals with the draft sources. Editing an active turn creates fresh evidence while retaining earlier turns. Local rules revisit dependent decisions about payments, sign-in, booking type and booking confirmation. Unrelated answers remain in scope. Users can still review transcripts or respond by typing. Codex assisted implementation and verification, with TasteSkill 2.6 guidance for the conversation layout. The judging guide includes scenarios and verification steps.

### Clarify and Design

Visual preferences belong in the separate Design step. Clarify skips visual questions and choices, including those deferred in older drafts. Earlier design decisions remain in the saved evidence and scope. For existing sites, Clarify can still ask what visitors should be able to accomplish.

### Automatic topic completion

Clarify now uses a single answer confirmation. The server derives completion from current, evidence-linked topic answers and corrections on every load and edit. This includes older replies saved without a completion flag or conversation history. Original extractions and follow-up answers alone do not close a whole topic. Unclear wording, deferred answers, open follow-ups, unresolved validation findings and pending expected results keep the affected topics open. The existing weights and final approval rules still apply. Recalculation leaves saved evidence, revisions and approval snapshots unchanged.

### Pending decision shortcuts

The sidebar and final approval checklist link open decisions to Review, Clarify or Approve. A deferred question can be opened without saving an answer. Payment dependencies open the corresponding decision field, and the feature check opens the next unreviewed expected result. When all remaining decisions belong in Approve, the sidebar displays “Pending approval decisions”.

### Customer estimate

Estimate now opens with cost, time in whole working days and a short list of included items. It separates work awaiting a price and labels sample figures. Optional features, developer settings, priorities and project details are available on demand. Continue to approval opens the review step. The server still calculates the original estimate and PDF ranges.

The customer can keep a stated amount, use the upper end of a fully priced estimate, or set a different budget. The server prices distinct interview feature selections together using existing effort ranges. Incomplete pricing, mixed currencies and ambiguous amounts suppress automatic comparisons. The sample rate stays illustrative. A revision-checked budget decision updates evidence, the Budget topic and the brief while preserving the original request and prior approval snapshot. The progress checkmarks are separate from the weighted score. The completeness breakdown links an unfinished Budget directly to Estimate.

### Round 3 · Contextual review and clarification

Review groups evidence and decisions under Confirmed, Unclear, Missing and Suggested. The full Finder remains available under Suggested. Dismissal is a saved preference. Only accepted ideas enter confirmed scope. Approve includes an editable summary, open decisions, optional ideas, checklist and access to export.

Business patterns and terminology live in backend/context.py. The follow-up engine combines these with active features and earlier answers. A business-only reply to an ambiguous booking request leaves the booking decision open. Changing the business retires incompatible booking details and scheduling answers but retains their history. Templates use English rules and can miss mixed businesses or unfamiliar wording. The visual editor shows four options per set and preserves old selections. No new service, database migration or deployment is required to run locally.

Codex assisted with implementation, documentation and automated regression tests. Local checks used pytest, the frontend production build and Playwright with system Chromium.

### Round 3 · Intake cleanup and workspace presentation

Codex assisted with an English rule-based display copy for typed and reviewed voice input, food-style ambiguity, restaurant login and optional dining ideas. Original evidence and offsets stay intact. New drafts get the updated extraction rules. Existing decisions are not silently re-extracted. The four categories remain selectable tabs. Shared styling covers the landing page, intake and all workspace steps. The burger transcript is a regression fixture rather than a production shortcut. No new dependency or migration.

### Round 3 · Requirements, editable intake and contextual designs

Codex assisted with the Requirements step rename, local English normalization, retained raw input, revision-checked edits, clarification of ambiguous shorthand and the design gallery. The local gallery serves five concepts per set with manual paging. Ten layouts and combinations of navigation, images and styling support later sets. The library now includes hotel and portfolio photographs with sources in frontend/public/themes/unsplash-sources.txt. Unrecognised industries use a general fallback. No new paid service or migration.

Verification included the frontend production build, 35 Chromium browser tests covering six business domains and the existing workflow, and 91 backend tests including the final paraphrase and line-break checks.

## Decision review and developer notes
Review sits between Design and Estimate. The server derives five review groups from evidence and interview turns. Inclusion updates use revision-checked scope actions, keep the original evidence and invalidate approval. Related equivalent rows switch together. Notes are optional per-step context in the brief. A proposed feature from a note enters Requirements as unclear. Existing drafts default to no notes or decision history.

## Intake and approval refinement
Enter workspace opens the request box with one short fade and respects reduced motion. Direct navigation preserves keyboard skip-link order. Previous private notes are shown only for existing entries. Intake expands common shorthand and separates sign-in from uploads. Domain-specific Clarify prompts include conditional monetary and physical donation branches. Proposed expected results remain editable and can be confirmed together in one revision-checked transaction. Project approval is still separate.

## Feature-level expected results
Review now lists the same editable criteria used for approval. Multiple feature choices can have separate results linked to one source. Only reviewed results enter the brief. The request cleaner merges equivalent standalone site requests while keeping urgency as a deadline to clarify. Landing entry uses the original PixelRift transition from 95d656a, superseding the short fade.

## Local quality and reliability pass, 19 December 2026

Codex assisted with English shorthand and synonym handling, free-text checks, conflicting scope and limit detection, and links from incomplete topics to their next action. Earlier placeholder answers can return to review without rewriting their evidence. The estimator uses illustrative catalogue version 1.2, prices distinct recognised choices, flags grouped work requiring a developer range and shows optional cost contributions. Customer budgets remain independent.

Unsent Clarify replies and step notes survive navigation in the open tab. Interrupted draft reads can retry once. The client lets users check the latest revision before retrying a write manually. The local Compose configuration uses a named volume. The free Render configuration uses temporary storage and displays a warning. No public service or existing database was migrated.

The local production build, 126 backend tests and 50 Edge tests passed, including the five synthetic business cases and the approved PDF walkthrough. The SQLite restart check used an isolated test database. Docker runtime verification and external usability trials remain open. See [workflow checks](docs/USABILITY.md), [verification details](docs/JUDGING.md#reproduce-and-present-the-evidence) and [roadmap](docs/ROADMAP.md).

## Developer note placement

The initial request, saved Describe view and Requirements view show an optional note on the left. On narrow screens it follows the main panel. Later steps retain the expandable collection of saved notes. The frontend build passed. Edge checks at 360 and 1360 pixels verified placement, independent notes after reload and both values in the exported brief. The keyboard and accessibility checks also passed.

## Full design previews in the detailed PDF

The workspace now renders each confirmed slide with the same artwork and CSS used in Design. The server verifies the revision and page count and creates labelled sheets. The browser embeds the layouts using pdf-lib without storing new images. Existing saved designs work after a fresh download. Standalone inspiration and the one-page summary remain available. This supersedes the earlier photo-only workspace export.

Verification included the production build, 127 backend tests, browser comparisons of two Dark Elegance pages sharing the same campaign image, and an approved brief with an uploaded campaign. Poppler rendering confirmed the navigation, typography, custom button, crop and page order. The layouts are static, with device-dependent fonts. A direct API request without the workspace retains the reference-image fallback.
