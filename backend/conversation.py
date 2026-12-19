"""Interview history is a view of immutable evidence. Only active answers can change scope."""
import re
import uuid

from .followups import FOLLOW_UPS
from .context import DOMAINS
from .validation import add_source, decision_error

UNDECIDED = re.compile(
    r"(?:(?:i(?:['’]m| am) )?(?:not sure|unsure|undecided)|skip|decide later|i don['’]t know|"
    r"tbd|to be confirmed|maybe|no idea|haven['’]t decided)(?: yet)?[.!?]*", re.I)


def record(project, row, field, text, key, parent, kind, prompt=None):
    source = add_source(project, kind, text)
    project["sources"][-1]["prompt"] = prompt
    if row is None:
        row = dict(id=uuid.uuid4().hex)
        project["rows"].append(row)
    else:
        # The pre-edit report still references the old row for branch comparisons.
        index = project["rows"].index(row)
        row = row.copy()
        project["rows"][index] = row
    row.update(field=field, quote=text, start=0, end=len(text), source=source,
               question=key, parent=parent, status="Confirmed")
    project.setdefault("not_applicable", {}).pop(field, None)
    return row


def legacy_turn(source, row):
    """Pre-history drafts saved a prompt and combined reply, without the individual picks."""
    if not row or not row.get("question") or not source.get("prompt"):
        return None
    key = row["question"]
    question = dict(id=key, prompt=source["prompt"], field=row["field"], target=None,
                    parent=row.get("parent"), mode="text", options=[])
    choices, text = [], source["text"]
    if key == "payment-required":
        question.update(mode="yesno", options=["Yes", "No"])
        choices = ["No" if row["status"] == "Excluded" else "Yes"]
        text = re.sub(r"^Online payments are (?:required|excluded)\.\s*", "", text)
    if key == "payment-methods":
        text = text.removeprefix("Payment methods: ")
    return dict(question=question, choices=choices, details=text, kind="answer", complete=False)


def history(project, interview):
    by_source = {r["source"]:r for r in project["rows"]}
    deferred = {q["id"] for q in interview if q["deferred"]}
    turns = []
    replaced = set()
    last_review, last_deferred = {}, {}
    for source in project.get("sources", []):
        sid = source["id"]
        row = by_source.get(sid)
        turn = source.get("turn") or legacy_turn(source, row)
        if not turn:
            continue
        q = turn["question"]
        # Keep older visual decisions in their evidence records without reopening
        # retired design prompts when somebody resumes a conversation.
        if q["field"] == "Design" or q["prompt"] == "What should the redesign improve most?":
            continue
        if q["field"] == "Deliverables" and "Design files" in q["options"]:
            q = dict(q, options=[option for option in q["options"] if option != "Design files"])
            if "Design files" in turn["choices"]:
                turn = dict(turn, choices=[], details=source["text"])
        if len(q["options"]) > 4:
            q = dict(q, options=list(dict.fromkeys(turn["choices"]+list(q["options"])))[:4])
        if turn.get("replaces"):
            replaced.add(turn["replaces"])
        if turn["kind"] == "defer":
            last_deferred[q["id"]] = sid
        if turn["kind"] == "finish-field":
            last_review[q["field"]] = sid
        turns.append(dict(id=sid, question=q, kind=turn["kind"], answer=source["text"],
                          choices=turn["choices"], details=turn["details"], complete=turn["complete"],
                          edited=bool(turn.get("replaces")), voice=source["type"] == "Reviewed answer transcript"))
    for turn in turns:
        sid, q = turn["id"], turn["question"]
        row = by_source.get(sid)
        status = "past"
        if sid in replaced:
            status = "replaced"
        elif turn["kind"] == "defer":
            if q["id"] in deferred and last_deferred[q["id"]] == sid:
                status = "deferred"
        elif turn["kind"] == "finish-field":
            if q["field"] in project["reviewed"] and last_review[q["field"]] == sid:
                status = "current"
        elif row and row.get("question") == q["id"]:
            if row["status"] == "Confirmed":
                status = "current"
            elif row["status"] == "Excluded" and q["id"] == "payment-required" and turn["choices"] == ["No"]:
                status = "current"
        turn["status"] = status
    return turns


def reply(project, action, state):
    previous = None
    if action.kind == "edit-answer":
        previous = next((t for t in state["conversation"]
                         if t["id"] == action.key and t["status"] == "current"), None)
        if previous is None:
            raise ValueError("This answer is no longer current. Check the conversation.")
        q = previous["question"]
        row = next((r for r in project["rows"] if r["source"] == action.key), None)
    else:
        q = next((q for q in state["interview"] if q["id"] == action.key), None)
        if not q:
            raise ValueError("This question has changed. Review the current interview.")
        row = next((r for r in project["rows"] if r["id"] == q["target"]), None)
    key, field = q["id"], q["field"]
    deferred = project.setdefault("deferred", {})
    project.pop("revisit", None)
    if action.kind == "revisit":
        if key not in deferred:
            raise ValueError("This question is already open.")
        deferred.pop(key)
        project["revisit"] = key
        return

    snapshot = {k:v for k,v in q.items() if k != "deferred"}
    turn = dict(question=snapshot, choices=[], details="", complete=False, kind="answer")
    if previous:
        turn["replaces"] = previous["id"]
        source = next(s for s in project["sources"] if s["id"] == previous["id"])
        turn["original_row"] = source.get("turn", {}).get("original_row")
    elif row:
        # Restore an unclear extraction if its clarification is later withdrawn.
        turn["original_row"] = row.copy()

    def note(kind, text, event):
        add_source(project, kind, text)
        project["sources"][-1].update(prompt=q["prompt"], turn=dict(turn, kind=event))

    text = action.text.strip()
    choices = list(dict.fromkeys(action.choices))
    undecided = UNDECIDED.fullmatch(text)
    if action.kind == "defer" or undecided:
        reason = text if action.kind == "defer" else "Not sure"
        if reason not in ("Skip", "Not sure", "Decide later"):
            raise ValueError("Choose a deferral reason.")
        if previous:
            if row:
                project["rows"].remove(row)
                if turn.get("original_row"):
                    project["rows"].append(turn["original_row"])
            if field in project["reviewed"]:
                project["reviewed"].remove(field)
        deferred[key] = reason
        note("Deferred question", text if undecided else reason, "defer")
        return

    deferred.pop(key, None)
    if action.kind == "finish-field":
        matches = [r for r in state["rows"] if r["field"] == field and r["status"] != "Excluded"]
        if not key.startswith("field-") or not matches or any(r["status"] != "Confirmed" for r in matches):
            raise ValueError("Review the individual requirements before completing this field.")
        project["reviewed"].append(field)
        note("field review", "Nothing else to add", "finish-field")
        return

    # Older clients can submit an explicit booking label when the new prompt is open-ended.
    if key == "booking-kind" and not q["options"] and len(choices)==1 and choices[0] in FOLLOW_UPS[key][3]:
        text = (choices[0]+" "+text).strip()
        choices = []
    # A saved multi-select reply may include a fifth option from an older draft.
    if previous and key=="field-Features" and "Customer login" in choices and "Customer login" not in q["options"]:
        choices.remove("Customer login")
        text = ("Customer login, "+text).strip(", ")
    if any(c not in q["options"] for c in choices) or (q["mode"] != "multi" and len(choices)>1):
        raise ValueError("Choose a listed answer or enter your own wording.")
    if not choices and not text:
        raise ValueError("Enter or select an answer.")
    if text and (choices or q["mode"] != "yesno"):
        error = decision_error(field, text, choices=choices, question=key)
        if error:
            raise ValueError(error)
    # A business name alone supplies context, not a booking decision.
    if key == "booking-kind" and not q["options"] and any(
        re.fullmatch(r"(?:an? |my |our )?(?:" + pattern + r")(?: website)?[.!]?", text, re.I)
        for pattern in DOMAINS.values()
    ):
        key, field = "business-domain", "Other"
        q = dict(q, id=key, field=field, parent=None, topic="Business type")
        turn["question"] = q
    if key == "payment-required":
        if not choices and text.lower().strip(".! ") in ("yes", "no"):
            choices, text = [text.lower().strip(".! ").capitalize()], ""
        if not choices:
            raise ValueError("Choose Yes or No for online payments, or select Not sure.")
        answer = ("Online payments are required." if choices == ["Yes"] else "Online payments are excluded.")
        if text:
            answer += " " + text
    else:
        answer = ", ".join([*choices, *([text] if text else [])])
        if key in FOLLOW_UPS:
            answer = FOLLOW_UPS[key][0] + ": " + answer
    if len(answer) > 12000:
        raise ValueError("Shorten this answer to 12,000 characters including your choices.")
    mode = "Reviewed answer transcript" if action.input_mode == "voice" else "Questionnaire answer"
    saved = record(project, row, field, answer, key, q["parent"], mode, q["prompt"])
    if key == "payment-required":
        if choices == ["No"]:
            saved.update(status="Excluded", priority="Won't have")
        elif saved.get("priority") == "Won't have":
            saved.pop("priority")
    if previous and field in project["reviewed"]:
        project["reviewed"].remove(field)
    if key.startswith("field-") and action.complete and field not in project["reviewed"]:
        project["reviewed"].append(field)
    turn.update(choices=choices, details=text, complete=action.complete)
    project["sources"][-1]["turn"] = turn
