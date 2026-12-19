"""Validate explicit calendar dates without assuming a locale or a missing year."""
from datetime import date
import re


_MONTHS = ("january", "february", "march", "april", "may", "june", "july", "august",
           "september", "october", "november", "december")
_NUMBER = {name: i for i, name in enumerate(_MONTHS, 1)}
_NUMBER.update({name[:3]: i for i, name in enumerate(_MONTHS, 1)})
_NUMBER["sept"] = 9
MONTH = "(?:" + "|".join(_NUMBER) + ")"
_DAY = r"\d{1,2}(?:st|nd|rd|th)?"
_YEAR = r"(?:[\s,/-]+\d{4})?"
_SEPARATOR = r"(?:\s+(?:of\s+)?|[-/])"
CALENDAR_DATE = re.compile(
    rf"\b(?:(?P<ymd>\d{{4}}[-/.]\d{{1,2}}[-/.]\d{{1,2}})"
    rf"|(?P<numeric>\d{{1,2}}[-/.]\d{{1,2}}[-/.](?:\d{{4}}|\d{{2}})|\d{{1,2}}/\d{{1,2}})"
    rf"|(?P<day_first>{_DAY}{_SEPARATOR}{MONTH}\.?{_YEAR})"
    rf"|(?P<month_first>{MONTH}\.?{_SEPARATOR}{_DAY}{_YEAR}))\b", re.I)
INVALID_DATE = "That date doesn’t exist. Check the day, month and year."
AMBIGUOUS_DATE = "Please spell out the month or use YYYY-MM-DD so the date is clear."


def calendar_dates(text):
    """Return one entry per date. Yearless dates are checked but never inferred."""
    results = []
    for match in CALENDAR_DATE.finditer(text):
        numbers = [int(n) for n in re.findall(r"\d+", match[0])]
        year = None
        if match["ymd"]:
            year, month, day = numbers
        elif match["numeric"]:
            first, second = numbers[:2]
            if len(numbers) == 3:
                if len(re.split(r"[-/.]", match[0])[-1]) != 4:
                    raise ValueError(AMBIGUOUS_DATE)
                year = numbers[2]
            if 1 <= first <= 12 and 1 <= second <= 12 and first != second:
                raise ValueError(AMBIGUOUS_DATE)
            day, month = (first, second) if first > 12 else (second, first)
        else:
            month = _NUMBER[re.search(MONTH, match[0], re.I)[0].lower()]
            day = numbers[0]
            if len(numbers) == 2:
                year = numbers[1]
        try:
            # Leap year 2000 allows a yearless Feb 29, but never Feb 30.
            parsed = date(2000 if year is None else year, month, day)
        except ValueError:
            raise ValueError(INVALID_DATE) from None
        results.append(parsed if year is not None else None)
    return results


def requested_date(text):
    """Compare only a single, specific and unqualified date with an estimate."""
    if re.search(r"\b(?:between|after|around|approximately|from|until further notice)\b", text, re.I):
        return None
    try:
        values = calendar_dates(text)
    except ValueError:
        return None
    return values[0] if len(values) == 1 else None


def standalone_deadline(text):
    # Leave milestones such as "Prototype by ..." and ranges out of conflict checks.
    value = re.sub(r"^(?:(?:our|the|my) )?(?:project (?:is )?)?"
                   r"(?:(?:first release |launch )?(?:deadline|due date|due|launch)"
                   r"(?: is)?\s*:?\s*)?(?:by |on )?", "", text.strip().rstrip("."), flags=re.I)
    return requested_date(value) if CALENDAR_DATE.fullmatch(value) else None
