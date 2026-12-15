"""Cleaning raw records so the same business from two lists is stored once."""
import re

_SUFFIXES = {
    "inc", "incorporated", "llc", "l.l.c", "corp", "corporation", "co", "company",
    "ltd", "limited", "pllc", "pc", "lp", "llp",
}

US_STATES = {
    "AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DE", "DC", "FL", "GA", "HI", "ID", "IL", "IN",
    "IA", "KS", "KY", "LA", "ME", "MD", "MA", "MI", "MN", "MS", "MO", "MT", "NE", "NV", "NH",
    "NJ", "NM", "NY", "NC", "ND", "OH", "OK", "OR", "PA", "RI", "SC", "SD", "TN", "TX", "UT",
    "VT", "VA", "WA", "WV", "WI", "WY",
}


def clean(value):
    """A trimmed string, or None for blanks."""
    if value is None:
        return None
    s = " ".join(str(value).split())
    return s or None


def name_key(name):
    """A business name reduced for matching: lower case, no punctuation, no Inc/LLC."""
    s = (name or "").lower().replace("&", " and ")
    s = re.sub(r"[^a-z0-9 ]+", " ", s)
    words = [w for w in s.split() if w not in _SUFFIXES]
    return " ".join(words)


def phone(value):
    """A US phone as ten digits, or None if it is not one."""
    digits = re.sub(r"\D", "", str(value or ""))
    if len(digits) == 11 and digits.startswith("1"):
        digits = digits[1:]
    if len(digits) != 10 or digits[0] in "01" or digits[3] in "01":
        return None
    return digits


def state(value):
    """A two-letter US state, or None."""
    s = (clean(value) or "").upper()
    return s if s in US_STATES else None


def email(value):
    """A lower-cased address that looks usable, or None."""
    s = (clean(value) or "").lower()
    return s if re.fullmatch(r"[^\s@<>\"',;]+@[^\s@<>\"',;]+\.[a-z]{2,}", s) else None


def dedupe_key(name, st):
    """Two records with the same cleaned name in the same state are the same business."""
    key = name_key(name)
    return f"{key}|{st or ''}" if key else None
