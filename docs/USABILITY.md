# BriefReady workflow checks

## Evidence available

No external participant has tested this version yet. The team identified three problems during its own use. These are internal observations. The checks below use synthetic projects.

| Observation | Change | How to check |
| --- | --- | --- |
| A completed step could sit beside a low score without explaining why. | Each incomplete topic explains the next decision and links to it. | In a fresh website request, open Project completeness and select the deadline question. Give a clear answer and check the points. |
| A client could mistake pricing settings for required homework. | The first view shows time, cost and budget fit. Item prices and developer inputs expand separately. | Give a ₹10,000 budget for a website, cart and online payments. Check that the sample range is ₹13,000–₹25,000 and the budget remains ₹10,000. |
| A placeholder could receive credit, and an interrupted answer could be lost. | Common filler and invalid timing receive inline guidance. Unsent interview text and notes survive step changes. | Try “banana” as a deadline. Correct the entry. Simulate a failed save and inspect the latest revision before retrying. |

## Automated scenarios

The [Edge tests](../frontend/e2e/quality.spec.ts) analyse each request, find the relevant choice inside the interview, confirm it, reload the page and check the exported brief. These runs verify persistence and expected content. They cannot show whether a first-time user finds the right control unaided.

| Synthetic request | Confirmed choice found after reload |
| --- | --- |
| Create a clothing website with booking. | Tailoring appointments |
| Create a restaurant website with booking. | Table reservation |
| Create a hospital website with booking. | Doctor consultation |
| Create a photography portfolio website. | Project gallery |
| Create a website for my business. | Contact form |

The same suite checks mobile input recovery at 360 px, a temporary read failure, an interrupted write and the price breakdown. The [full walkthrough](../frontend/e2e/judging.spec.ts) covers approval, copying and PDF download. [Backend regression checks](../backend/test_quality.py) reopen an isolated SQLite draft in a fresh process and verify that an unrelated session cannot see it.

## First-time user trial

Ask willing participants for permission to take anonymous notes. Give each person one task, a clean browser profile and the landing page. Use fictional information only. Avoid screenshots or recordings of personal data. Do not show the walkthrough. Let the participant decide when they are finished. Record any help they request and the first place they get stuck.

| Scenario | Task to give the participant |
| --- | --- |
| Clothing | You take tailoring appointments. Tell the developer what to build, choose a look and keep the project within a ₹30,000 budget. |
| Restaurant | Let guests reserve a table. Change your mind about how reservations are confirmed. Share what the developer should now build. |
| Hospital | Ask for doctor consultations. Leave one scheduling decision for later and find it again. Use fictional service details only. |
| Photography | Show a project gallery. Decide which optional features you want and check that a rejected feature stays out of the work list. |
| Small business | Ask for enquiries through a contact form. Set a deadline and budget, then download a copy to send to a developer. |

Ask what is confirmed, what still needs a decision and what the price means. Compare the explanation with the saved scope. Check the output for missing work and any unapproved extras. Record whether each task was completed independently, with help or left unfinished. Separate observations from interpretations.

| Anonymous run | Scenario and device | Outcome | First difficulty or help | Output mismatch | Next change and retest |
| --- | --- | --- | --- | --- | --- |

Leave the log empty until real trials take place. Reproduce each reported issue with a synthetic request before adding a regression test. Repeat the same task after a fix.
