"""Deterministic planning estimates for evidence-backed scope."""
from datetime import date
from decimal import Decimal, ROUND_CEILING, ROUND_FLOOR
import re
from typing import Annotated, Literal, get_args

from pydantic import BaseModel, Field, model_validator

from .conversation import record
from .answers import AMOUNT
from .deadlines import requested_date
from .validation import add_source, scope_signature

MODEL = "1.2"
DEC = Decimal
Hours = Annotated[Decimal, Field(ge=0, le=100_000, max_digits=8, decimal_places=2)]
Money = Annotated[Decimal, Field(ge=0, le=1_000_000_000, max_digits=12, decimal_places=2)]
PositiveRate = Annotated[Decimal, Field(gt=0, le=1_000_000, max_digits=9, decimal_places=2)]
Capacity = Annotated[Decimal, Field(gt=0, le=168, max_digits=5, decimal_places=2)]
Delay = Annotated[Decimal, Field(ge=0, le=260, max_digits=5, decimal_places=2)]
Percent = Annotated[Decimal, Field(ge=0, le=100, max_digits=5, decimal_places=2)]
Currency = Literal["INR", "USD", "EUR", "GBP", "CAD", "AUD"]
Complexity = Literal["simple", "standard", "complex"]
MULTIPLIERS = {"simple": DEC("0.75"), "standard": DEC("1"), "complex": DEC("1.5")}

# Planning baselines for this prototype. Values are editable at the item level.
CATALOGUE = [
    (r"\bwishlist\b", "Wishlist", 4, 8),
    (r"\b(?:size|outfit) recommendations\b", "Product recommendations", 8, 16),
    (r"\b(?:customer reviews|guest reviews|testimonials)\b", "Reviews", 5, 10),
    (r"\b(?:web\s*site|web app|landing page)\b", "Website shell", 8, 14),
    (r"\bshopping (?:cart|basket|bag)\b", "Shopping cart", 6, 12),
    (r"\b(?:stock tracking|inventory management)\b", "Inventory", 8, 16),
    (r"\b(?:back.in.stock|stock) (?:alerts?|notifications?)\b", "Stock alerts", 4, 8),
    (r"\b(?:admin panel|product management)\b", "Administration", 10, 20),
    (r"\bshipping rules\b", "Shipping rules", 5, 10),
    (r"\b(?:product filters?|size guide)\b", "Product selection", 4, 8),
    (r"\bsave custom measurements\b", "Saved measurements", 5, 10),
    (r"\b(?:newsletter|mailing list)\b", "Newsletter registration", 3, 6),
    (r"\b(?:gallery|case study pages)\b", "Gallery or case studies", 4, 8),
    (r"\b(?:availability calendar|room availability)\b", "Availability", 6, 12),
    (r"\b(?:rescheduling|online cancellations)\b", "Booking changes", 4, 8),
    (r"\b(?:appointment reminders|notifications)\b", "Notifications", 4, 8),
    (r"\b(?:menu|price list|today's specials)\b", "Menu or price list", 4, 8),
    (r"\b(?:dietary and allergen labels|opening hours and directions)\b", "Visitor information", 2, 5),
    (r"\b(?:donation form|application form|guest enquiries|custom cake requests)\b", "Request form", 5, 10),
    (r"\b(?:donation history|donation acknowledgements|campaign progress indicators|campaign updates)\b", "Campaign tools", 5, 10),
    (r"\b(?:online ordering|pickup orders)\b", "Order placement", 10, 18),
    (r"\bdoctor directory\b", "Directory", 6, 12),
    (r"^(?:(?:home|about|services|contact|returns policy) page|products|collections|contact|location|"
     r"opening hours|rooms|amenities|departments|doctors|admissions|courses|work|about|services|"
     r"campaigns|how to donate|custom cakes|visit us)[.]?$", "Content page", 2, 4),
    (r"\b(?:password recovery|password reset)\b", "Password recovery", 4, 8),
    (r"\b(?:login|log in|sign[ -]?in|registration|(?<!newsletter )sign[ -]?up)\b", "Account access", 6, 12),
    (r"\b(?:online payments?|pay online|payment gateway|accept payments?)\b", "Online payments", 12, 24),
    (r"\b(?:bookings?|(?:table |room )?reservations?|appointment requests?|book (?:an? )?(?:appointment|slot|table|room))\b", "Booking", 10, 20),
    (r"\bcontact form\b", "Contact form", 3, 6),
    (r"\blive chat\b", "Live chat", 4, 8),
    (r"\bsearch\b", "Search", 5, 10),
    (r"\bdashboard\b", "Dashboard", 8, 18),
    (r"\b(?:file uploads?|upload (?:files|images))\b", "File uploads", 6, 12),
    (r"\b(?:PDF export|export (?:report|CSV|PDF))\b", "Export", 5, 10),
    (r"\b(?:product|cake) catalog(?:ue)?\b", "Product catalogue", 8, 16),
]
EXCLUDED_WORDING = re.compile(r"\b(?:no|without|exclude[ds]?|never|out of scope|not required|not needed)\b", re.I)


class HoursRange(BaseModel):
    low: Hours
    high: Hours

    @model_validator(mode="after")
    def ordered(self):
        if self.low > self.high:
            raise ValueError("The minimum hours must be at or below the maximum.")
        return self


class EffortInput(BaseModel):
    key: str = Field(max_length=100)
    complexity: Complexity = "standard"
    hours: HoursRange | None = None


class Assumptions(BaseModel):
    currency: Currency = "INR"
    hourly_rate: PositiveRate | None = None
    hours_per_week: Capacity | None = None
    shared_setup: HoursRange = Field(default_factory=lambda: HoursRange(low=0, high=0))
    testing_percent: Percent = DEC("0")
    external_charges: Money = DEC("0")
    sequencing_weeks: Delay = DEC("0")
    start_date: date | None = None

    @model_validator(mode="after")
    def bounded_date(self):
        if self.start_date and not 1900 <= self.start_date.year <= 2300:
            raise ValueError("Enter a project start date between 1900 and 2300.")
        return self


class EstimateEdit(BaseModel):
    revision: int
    assumptions: Assumptions
    items: list[EffortInput] = Field(default_factory=list, max_length=1500)


class BudgetEdit(BaseModel):
    revision: int
    currency: Currency
    amount: Decimal = Field(gt=0, le=1_000_000_000, max_digits=12, decimal_places=2)


def estimate_items(rows):
    by_wording = {}
    for row in sorted(rows, key=lambda item: item["field"] != "Features"):
        if row["status"] != "Confirmed" or row["field"] not in ("Features", "Deliverables"):
            continue
        normalized = " ".join(row["quote"].lower().strip(" .;").split())
        by_wording.setdefault(normalized, row)
    return list(by_wording.values())


def save_assumptions(project, state, edit):
    rows = {r["id"]: r for r in estimate_items(state["rows"])}
    new_inputs = {}
    for item in edit.items:
        if item.key not in rows or item.key in new_inputs:
            raise ValueError("Scope items changed. Reload the estimate before saving.")
        new_inputs[item.key] = dict(basis=scope_signature(rows[item.key]),
                                   complexity=item.complexity,
                                   hours=item.hours.model_dump(mode="json") if item.hours else None)
    assumptions = edit.assumptions.model_dump(mode="json")
    old = project.get("estimate_inputs", {})
    # Retain historical overrides on non-current rows, without reusing mismatched evidence.
    retained = {key: value for key, value in old.get("items", {}).items() if key not in rows}
    items = {**retained, **new_inputs}
    if old and Assumptions.model_validate(old["assumptions"]) == edit.assumptions and old.get("items") == items:
        return False
    project["estimate_inputs"] = dict(assumptions=assumptions, items=items, version=old.get("version", 0) + 1)
    return True


def budget_amount(text, currency):
    token = {"₹": "INR", "€": "EUR", "£": "GBP"}
    matches = re.findall(r"(INR|USD|EUR|GBP|CAD|AUD|₹|€|£)\s*([0-9][0-9,]*(?:\.[0-9]+)?)(?![\d,])", text, re.I)
    if len(matches) != 1 or len(re.findall(r"\d[\d,]*(?:\.\d+)?", text)) != 1:
        return None
    unit, amount = matches[0]
    # '$' alone is ambiguous. Require an explicit currency code for dollar currencies.
    if token.get(unit, unit.upper()) != currency or re.search(r"\b(?:lakh|crore|million|thousand|about|around|approx(?:imately)?|between|at least)\b|\d\s*[kKmM]\b", text, re.I):
        return None
    if not re.fullmatch(AMOUNT, amount):
        return None
    return DEC(amount.replace(",", ""))


BUDGET_TERMS = {"Fixed cap", "Flexible range"}
ESTIMATE_FIRST = "Request a cost estimate first"


def budget_plan(project, currency, cost):
    """Only suggest a whole-project amount when every confirmed item has a price."""
    rows = [r for r in project["rows"] if r["field"] == "Budget" and r["status"] in ("Confirmed", "Unclear")]
    terms = [r["quote"] for r in rows if r["status"] == "Confirmed" and r["quote"] in BUDGET_TERMS]
    amounts = [r for r in rows if r["status"] != "Confirmed" or r["quote"] not in BUDGET_TERMS | {ESTIMATE_FIRST}]
    current, unit = None, currency
    if len(amounts) == 1 and amounts[0]["status"] == "Confirmed":
        for code in get_args(Currency):
            value = budget_amount(amounts[0]["quote"], code)
            if value is not None and 0 < value <= 1_000_000_000:
                current, unit = value, code
                break
    # A different currency, conflicting amounts or a range require an explicit choice.
    previous = [r["quote"] for r in amounts] if current is None else []
    suggested = None
    fit = None
    if cost and unit == currency and not previous:
        if 0 < cost["high"] <= 1_000_000_000:
            suggested = int(cost["high"])
        if current is not None:
            fit = "below" if current < cost["low"] else "covers" if current >= cost["high"] else "within"
    return dict(amount=str(current) if current is not None else None, currency=unit,
                suggested=suggested, fit=fit, previous=previous, terms=terms)


def save_budget(project, state, edit):
    plan = state["estimate"]["preview"]["budget"]
    if edit.currency != plan["currency"]:
        raise ValueError("Check the budget currency before saving.")
    unchanged = plan["amount"] is not None and edit.amount == DEC(plan["amount"])
    if unchanged and "Budget" in project["reviewed"]:
        return None
    # Retire previous amounts from live scope only. Keep evidence, history and budget terms.
    old = {r["id"] for r in state["rows"] if r["field"] == "Budget" and r["status"] != "Excluded"
           and not (r["status"] == "Confirmed" and r["quote"] in BUDGET_TERMS)
           and (not unchanged or r["quote"] == ESTIMATE_FIRST)}
    project["rows"] = [r for r in project["rows"] if r["id"] not in old]
    for key in ["field-Budget", *("clarify-" + rid for rid in old)]:
        project.get("deferred", {}).pop(key, None)
        if project.get("revisit") == key:
            project.pop("revisit")
    amount = f"{edit.amount:,.2f}".removesuffix(".00")
    text = ("₹" if edit.currency == "INR" else edit.currency + " ") + amount
    if "Budget" not in project["reviewed"]:
        project["reviewed"].append("Budget")
    if unchanged:
        # Keep the original wording and its source, including any conditions on the amount.
        return add_source(project, "Budget confirmation", text)
    return record(project, None, "Budget", text, None, None, "Customer budget")["source"]


def rounded(bounds, step):
    if bounds is None:
        return None
    return {"low": float(bounds[0].quantize(step, rounding=ROUND_FLOOR)),
            "high": float(bounds[1].quantize(step, rounding=ROUND_CEILING))}


def item_estimate(row, saved, choices=()):
    settings = saved if saved.get("basis") == scope_signature(row) else {}
    complexity = settings.get("complexity", "standard")
    override = HoursRange.model_validate(settings["hours"]) if settings.get("hours") is not None else None
    # Only sum distinct recorded selections. A partial match must never
    # silently price an entire group, and two pages may use the same baseline.
    parts = choices or [row["quote"]]
    has_details = bool(choices and ", ".join(choices) != row["quote"])
    matches = []
    for part in parts:
        candidates = [] if EXCLUDED_WORDING.search(part) else [
            (label, low, high) for pattern, label, low, high in CATALOGUE if re.search(pattern, part, re.I)
        ]
        if len(candidates) != 1:
            break
        matches.append(candidates[0])
    bounds = None
    if override:
        source = "Custom range"
        bounds = (override.low, override.high)
    elif has_details:
        source = "Additional details need review. Set a combined effort range."
    elif len(matches) == len(parts):
        # A recorded multi-select consists of distinct features. Free text may
        # describe overlapping work, so still require a combined range for it.
        scale = MULTIPLIERS[complexity]
        source = " + ".join(label for label, _, _ in matches) + " baseline"
        bounds = (sum(low for _, low, _ in matches) * scale, sum(high for _, _, high in matches) * scale)
    elif len(candidates) > 1:
        source = "Multiple capabilities. Set one combined range or split the requirement."
    else:
        source = "No catalogue match. Add an effort range."
    return dict(id=row["id"], text=row["quote"], field=row["field"], priority=row.get("priority"),
                complexity=complexity, override=override.model_dump(mode="json") if override else None,
                source=source, hours=rounded(bounds, DEC("0.1"))), bounds


# Choices are suggestions only until explicitly selected in Estimate.
EXTRAS = {
    "login": ("Customer login", r"login|log in|sign[ -]?in|registration|accounts?"),
    "booking": ("Online booking", r"book(?:ing)?s?|reservations?|appointments?"),
    "payments": ("Online payments", r"payments?|pay online|checkout"),
    "chat": ("Live chat", r"chat|chatbot"),
}


def feature_options(project):
    rows = project["rows"]
    if "Features" in project.get("not_applicable", {}):
        return []
    scope = estimate_items(rows)
    website = any(re.search(r"\b(?:web\s*site|web app|site|landing page)\b", r["quote"], re.I)
                  for r in scope)
    options = []
    for key, (label, pattern) in EXTRAS.items():
        selected = next((r for r in scope if r.get("extra") == key), None)
        # Keep existing decisions, including exclusions and unresolved requests, in Review.
        if not selected and (not website or any(re.search(r"\b(?:" + pattern + r")\b", r["quote"], re.I)
                                                for r in rows)):
            continue
        options.append(dict(key=key, label=label, selected=selected["id"] if selected else None))
    return options


def client_view(project, config, breakdown, known, effort):
    # An illustrative preview never supplies a rate to the saved estimate or PDF.
    sample = not project.get("estimate_inputs") and not config.hourly_rate and not config.hours_per_week
    rate = DEC("500") if sample else config.hourly_rate
    capacity = DEC("25") if sample else config.hours_per_week

    def price(hours, total=False):
        if hours is None:
            return dict(cost=None, days=None)
        cost = [h * rate + (config.external_charges if total else 0) for h in hours] if rate else None
        days = [(h / capacity + (config.sequencing_weeks if total else 0)) * 5 for h in hours] if capacity else None
        return dict(cost=rounded(cost, DEC("1")), days=rounded(days, DEC("0.1")))

    def contribution(bounds):
        return price([h * (1 + config.testing_percent / 100) for h in bounds] if bounds else None)

    items = {item["id"]: contribution(known.get(item["id"])) for item in breakdown}
    options = feature_options(project)
    for option in options:
        if option["selected"]:
            option.update(items[option["selected"]])
        else:
            candidate = dict(id=option["key"], field="Features", quote=option["label"])
            option.update(contribution(item_estimate(candidate, {})[1]))
    selected = [known[o["selected"]] for o in options if o["selected"] in known]
    extras = contribution([sum(pair[i] for pair in selected) for i in range(2)]) if selected else None
    total = price(effort, total=True)
    budget = budget_plan(project, config.currency, total["cost"] if len(known) == len(breakdown) else None)
    return dict(sample=sample, options=options, items=items, extras=extras, budget=budget, **total)


def calculate(project, findings, blockers):
    stored = project.get("estimate_inputs", {})
    config = Assumptions.model_validate(stored.get("assumptions", {}))
    rows = estimate_items(project["rows"])
    unknown, breakdown, known = [], [], {}
    answers = {s["id"]: s["turn"] for s in project.get("sources", []) if s.get("turn")}
    for row in rows:
        answer = answers.get(row.get("source"), {})
        choices = answer.get("choices", []) if answer.get("question", {}).get("mode") == "multi" else []
        item, bounds = item_estimate(row, stored.get("items", {}).get(row["id"], {}), choices)
        breakdown.append(item)
        if bounds is None:
            unknown.append(row["id"])
        else:
            known[row["id"]] = bounds

    effort = None
    if known:
        setup = (config.shared_setup.low, config.shared_setup.high)
        allowance = DEC(1) + config.testing_percent / 100
        effort = tuple((sum(item[i] for item in known.values()) + setup[i]) * allowance for i in range(2))
    cost = tuple(hours * config.hourly_rate + config.external_charges for hours in effort) if effort and config.hourly_rate else None
    duration = tuple(hours / config.hours_per_week + config.sequencing_weeks for hours in effort) if effort and config.hours_per_week else None

    dependencies = [f["title"] for f in findings if f["category"] == "Dependency" and not f["resolved"]]
    warnings = []
    if not rows:
        warnings.append("Confirm a feature or deliverable to start an estimate.")
    if unknown:
        warnings.append(f"{len(unknown)} confirmed scope item(s) need an effort range. Totals cover items with a range.")
    if not config.hourly_rate:
        warnings.append("Enter an hourly rate to calculate cost.")
    if not config.hours_per_week:
        warnings.append("Enter productive hours per week to calculate duration.")
    if dependencies:
        warnings.append("Timing remains conditional on unresolved dependencies: " + ", ".join(dependencies) + ".")
    if blockers and not dependencies:
        warnings.append("Scope still has blocking decisions. Review it before relying on these ranges.")

    client = {field.lower(): [r["quote"] for r in project["rows"] if r["field"]==field and r["status"]=="Confirmed"]
              for field in ("Budget", "Deadline")}
    complete_scope = not unknown and not blockers
    preview = client_view(project, config, breakdown, known, effort)
    plan = preview["budget"]
    budget = DEC(plan["amount"]) if plan["amount"] and plan["currency"] == config.currency else None
    deadline = requested_date(client["deadline"][0]) if len(client["deadline"]) == 1 else None
    comparison = {}
    if budget is not None and cost and complete_scope:
        comparison["budget"] = ("Above the stated budget" if cost[0] > budget else
                                "Within the stated budget" if cost[1] <= budget else "The upper estimate exceeds the stated budget")
    if deadline and config.start_date and duration and complete_scope:
        days = DEC((deadline - config.start_date).days)
        comparison["deadline"] = ("Estimated finish falls after the requested deadline" if duration[0] * 7 > days else
                                  "Estimated range fits the requested deadline" if duration[1] * 7 <= days else "The upper duration may miss the requested deadline")
    excluded = list(dict.fromkeys(r["quote"] for r in project["rows"] if r["status"] == "Excluded"))
    return dict(preview=preview,
                model=MODEL, revision=project.get("revision", 0), assumptions_version=stored.get("version", 0),
                assumptions=config.model_dump(mode="json"), items=breakdown, warnings=warnings,
                effort=rounded(effort, DEC("0.1")), cost=rounded(cost, DEC("1")), duration=rounded(duration, DEC("0.1")),
                client=client, comparison=comparison, excluded=excluded,
                status="partial" if unknown and effort else "conditional" if warnings and effort else "complete" if effort else "unavailable")


def range_text(value, unit, pending="To be confirmed"):
    if value is None:
        return pending
    return f"{value['low']:,.1f}".removesuffix(".0") + " - " + f"{value['high']:,.1f}".removesuffix(".0") + " " + unit


def estimate_lines(estimate):
    assumptions = estimate["assumptions"]
    return [
        f"Indicative estimate ({estimate['status']}, model {estimate['model']}, assumptions v{estimate['assumptions_version']})",
        "Effort: " + range_text(estimate["effort"], "hours"),
        "Cost: " + range_text(estimate["cost"], assumptions["currency"]),
        "Duration: " + range_text(estimate["duration"], "elapsed weeks"),
        *estimate["warnings"],
    ]

