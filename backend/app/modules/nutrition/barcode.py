"""GTIN barcode validation (EAN-8, UPC-A, EAN-13, GTIN-14)."""


def normalize_gtin(raw: str) -> str | None:
    """Return the barcode digits if they form a valid GTIN, else None."""
    code = "".join(ch for ch in raw if not ch.isspace())
    if not code.isdigit() or len(code) not in (8, 12, 13, 14):
        return None
    body, check = code[:-1], int(code[-1])
    total = sum(int(d) * (3 if i % 2 == 0 else 1) for i, d in enumerate(reversed(body)))
    return code if (10 - total % 10) % 10 == check else None


def gtin_variants(code: str) -> list[str]:
    """Equivalent spellings to try: a 12-digit UPC-A is the same product as its 13-digit EAN with a leading 0."""
    if len(code) == 12:
        return [code, "0" + code]
    if len(code) == 13 and code.startswith("0"):
        return [code, code[1:]]
    return [code]
