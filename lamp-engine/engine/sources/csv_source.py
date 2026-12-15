"""Any spreadsheet saved as CSV: a UCC filing export, a state's new-business list, a permit list,
or a list Lamp bought. config.json says where the file is and which column holds what."""
import csv
from pathlib import Path


def rows(spec, today):
    path = Path(spec["path"]).expanduser()
    if not path.exists():
        return []
    with path.open(newline="", encoding="utf-8-sig") as f:
        return list(csv.DictReader(f))
