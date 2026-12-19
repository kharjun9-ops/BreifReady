# BriefReady roadmap

The current release supports a single browser-owned draft, English discovery rules, opt-in external review, local design references, illustrative estimates and revision-based PDF export. These next steps are proposals within that workflow.

| Order | Work and prerequisites | Evidence needed to close it |
| --- | --- | --- |
| 1. Verify the intended host | Use a Docker-capable host with persistent storage. Keep the free temporary setup clearly labelled until durable storage is available. | Follow the [recreation check](HOSTING.md#keep-drafts-on-a-single-host). Restore a backup in isolation. Verify the same draft, uploaded image and approved PDF, plus isolation in a new browser. |
| 2. Observe first use | Run the [five tasks](USABILITY.md#first-time-user-trial) with consenting people who have never used the product. Start with the first point of confusion in each task. | Log help, errors and any mismatch between the requested and exported work. Fix reproducible blockers and retest the same task with a new participant. |
| 3. Improve coverage where it matters | Turn observed missed phrases, contradictory constraints and unpriced work into anonymous examples. Have a developer review effort ranges against completed work before changing defaults. | Each new rule has a positive, negative and ambiguous example. A new price includes its basis, handles overlapping selections and leaves unsupported work visible. Rerun revision and approval tests. |
| 4. Check accessibility and integrations | Use a screen reader, keyboard and touch device. With separate permission and synthetic text, check the configured speech service and optional model endpoint. | Complete the text workflow with the microphone denied and the provider offline. Record actual browser and assistive technology results, including PDF reading order. Keep the accessible HTML output available while PDF tagging is pending. |

Before releasing changes, rebuild the UI and run the [backend and browser suites](JUDGING.md#reproduce-and-present-the-evidence). A percentage measures how much of the brief is specified. A developer still needs to assess feasibility and agree on a price.
