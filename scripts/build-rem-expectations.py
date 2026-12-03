"""Builds the expected monthly inflation path from the BCRA's Relevamiento de Expectativas de Mercado (REM).

The BCRA publishes every survey since 2016 in one workbook with a fixed name, linked from https://www.bcra.gob.ar/relevamiento-expectativas-mercado-rem/. See docs/rem-expectations.md for the rules and the refresh routine.
The workbook is read and written as a small file the server imports.

The workbook is untrusted input and is only parsed.

    python3 -I scripts/build-rem-expectations.py
    python3 -I scripts/build-rem-expectations.py --input-file ./rem.xlsx   # reads a saved workbook instead of downloading it
"""

import argparse
import datetime as dt
import io
import json
import math
import re
import sys
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path, PurePosixPath

REPO = Path(__file__).resolve().parent.parent
OUTPUT = REPO / "app/lib/rem-expectations.generated.json"

WORKBOOK_URL = "https://www.bcra.gob.ar/archivos/Pdfs/PublicacionesEstadisticas/informes/relevamiento-expectativas-mercado-historico.xlsx"

ALLOWED_HOSTS = {"www.bcra.gob.ar"}
MAX_DOWNLOAD_BYTES = 20_000_000

# No part of the workbook is read past this size once decompressed; the largest sheet is about 5 MB.
MAX_PART_BYTES = 50_000_000

ARGENTINA = dt.timezone(dt.timedelta(hours=-3))

SHEET = "Base de Datos Completa"

# The sheet's header row, in order. Any change fails the build, so a reshaped workbook never publishes a misread path.
COLUMNS = [
    "Fecha de pronóstico",
    "Variable",
    "Referencia",
    "Período",
    "Mediana",
    "Promedio",
    "Desvío",
    "Máximo",
    "Mínimo",
    "Percentil 90",
    "Percentil 75",
    "Percentil 25",
    "Percentil 10",
    "Cantidad de participantes",
]

VARIABLE = "Precios minoristas (IPC nivel general; INDEC)"
REFERENCE = "var. % mensual"

# The BCRA surveys at the end of each month and publishes early the next, so the newest survey is normally 35 to 40 days old. Past this age the build fails instead of committing an old path as if it were current.
MAX_SURVEY_AGE_DAYS = 75

# The REM asks for the survey's month and the six after it; fewer months means the sheet changed.
MIN_MONTHS = 6

# A monthly change outside this range cannot be a forecast and means the columns were misread.
MIN_RATE = -10.0
MAX_RATE = 100.0

MAIN_NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
REL_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
PACKAGE_REL_NS = "http://schemas.openxmlformats.org/package/2006/relationships"

EXCEL_EPOCH = dt.date(1899, 12, 30)


class InvalidWorkbook(ValueError):
    pass


def read_part(archive: zipfile.ZipFile, name: str) -> bytes:
    try:
        info = archive.getinfo(name)
    except KeyError:
        raise InvalidWorkbook(f"The workbook has no {name}.") from None

    if info.file_size > MAX_PART_BYTES:
        raise InvalidWorkbook(f"{name} is larger than {MAX_PART_BYTES} bytes.")

    data = archive.read(info)

    # Office files never declare a DTD; refusing one rules out entity expansion before the parser sees it.
    if b"<!DOCTYPE" in data[:4096].upper() or b"<!ENTITY" in data.upper():
        raise InvalidWorkbook(f"{name} declares a DTD.")

    return data


def parse_xml(archive: zipfile.ZipFile, name: str) -> ET.Element:
    return ET.fromstring(read_part(archive, name))


def sheet_part(archive: zipfile.ZipFile, sheet: str) -> str:
    """The archive path of the named sheet, found through the workbook's relationships."""

    workbook = parse_xml(archive, "xl/workbook.xml")
    rels = parse_xml(archive, "xl/_rels/workbook.xml.rels")

    rel_id = None

    for entry in workbook.iter(f"{{{MAIN_NS}}}sheet"):
        if entry.get("name") == sheet:
            rel_id = entry.get(f"{{{REL_NS}}}id")

    if rel_id is None:
        raise InvalidWorkbook(f'The workbook has no sheet "{sheet}".')

    for rel in rels.iter(f"{{{PACKAGE_REL_NS}}}Relationship"):
        if rel.get("Id") == rel_id:
            target = rel.get("Target") or ""
            path = (
                PurePosixPath(target.lstrip("/"))
                if target.startswith("/")
                else PurePosixPath("xl") / target
            )

            return str(path)

    raise InvalidWorkbook(f'The sheet "{sheet}" has no target in the workbook.')


def shared_strings(archive: zipfile.ZipFile) -> list[str]:
    if "xl/sharedStrings.xml" not in archive.namelist():
        return []

    root = parse_xml(archive, "xl/sharedStrings.xml")

    return [
        "".join(node.text or "" for node in item.iter(f"{{{MAIN_NS}}}t"))
        for item in root.findall(f"{{{MAIN_NS}}}si")
    ]


def cell_value(cell: ET.Element, strings: list[str]) -> str | float | None:
    kind = cell.get("t")

    if kind == "inlineStr":
        return "".join(node.text or "" for node in cell.iter(f"{{{MAIN_NS}}}t"))

    value = cell.find(f"{{{MAIN_NS}}}v")

    if value is None or value.text is None:
        return None

    if kind == "s":
        index = int(value.text)

        if not 0 <= index < len(strings):
            raise InvalidWorkbook(f"Cell {cell.get('r')}: no such shared string.")

        return strings[index]

    if kind == "str":
        return value.text

    if kind in (None, "n"):
        number = float(value.text)

        if not math.isfinite(number):
            raise InvalidWorkbook(f"Cell {cell.get('r')}: number is not finite.")

        return number

    raise InvalidWorkbook(f"Cell {cell.get('r')}: unexpected type {kind}.")


def column_index(reference: str) -> int:
    letters = re.match(r"[A-Z]+", reference)

    if letters is None:
        raise InvalidWorkbook(f"Invalid cell reference: {reference}.")

    index = 0

    for letter in letters.group():
        index = index * 26 + ord(letter) - ord("A") + 1

    return index - 1


def read_rows(workbook: bytes) -> list[list[str | float | None]]:
    """Every row of the database sheet, each padded to the header's width."""

    try:
        archive = zipfile.ZipFile(io.BytesIO(workbook))
    except zipfile.BadZipFile:
        raise InvalidWorkbook("The file is not an Excel workbook.") from None

    with archive:
        strings = shared_strings(archive)
        root = parse_xml(archive, sheet_part(archive, SHEET))

    rows = []

    for row in root.iter(f"{{{MAIN_NS}}}row"):
        values: list[str | float | None] = [None] * len(COLUMNS)

        for cell in row.findall(f"{{{MAIN_NS}}}c"):
            index = column_index(cell.get("r") or "")

            if index < len(COLUMNS):
                values[index] = cell_value(cell, strings)

        rows.append(values)

    return rows


def excel_date(value: object, label: str) -> dt.date:
    if not isinstance(value, float) or not value.is_integer():
        raise InvalidWorkbook(
            f"{label}: expected an Excel date, read {value!r}."
        )

    return EXCEL_EPOCH + dt.timedelta(days=int(value))


def rate(value: object, label: str) -> float:
    if not isinstance(value, float) or not MIN_RATE <= value <= MAX_RATE:
        raise InvalidWorkbook(f"{label}: value out of range ({value!r}).")

    return round(value, 2)


def next_month(day: dt.date) -> dt.date:
    return dt.date(day.year + day.month // 12, day.month % 12 + 1, 1)


def build_path(rows: list[list[str | float | None]], today: dt.date) -> dict:
    """The newest survey's monthly path for headline inflation."""

    header = next(
        (index for index, row in enumerate(rows) if row[0] == COLUMNS[0]), None
    )

    if header is None:
        raise InvalidWorkbook(f'The sheet "{SHEET}" has no header row.')

    if rows[header] != COLUMNS:
        raise InvalidWorkbook(f"The columns changed: {rows[header]!r}.")

    data = [
        row for row in rows[header + 1 :] if any(value is not None for value in row)
    ]

    if not data:
        raise InvalidWorkbook("The sheet has no data rows.")

    surveys = {excel_date(row[0], "Fecha de pronóstico") for row in data}
    survey = max(surveys)

    if survey > today:
        raise InvalidWorkbook(
            f"The newest survey ({survey}) is dated after today."
        )

    if (today - survey).days > MAX_SURVEY_AGE_DAYS:
        raise InvalidWorkbook(
            f"The newest survey is from {survey}, more than {MAX_SURVEY_AGE_DAYS} days ago."
        )

    months = []

    for row in data:
        if (
            row[1] != VARIABLE
            or row[2] != REFERENCE
            or excel_date(row[0], "Fecha de pronóstico") != survey
        ):
            continue

        month = excel_date(row[3], "Período")
        label = f"{VARIABLE}, {month:%Y-%m}"

        if month.day != 1:
            raise InvalidWorkbook(f"{label}: the period is not a month.")

        median, p25, p75 = (
            rate(row[4], label),
            rate(row[11], label),
            rate(row[10], label),
        )

        if not p25 <= median <= p75:
            raise InvalidWorkbook(
                f"{label}: the median is not between the 25th and 75th percentiles."
            )

        participants = row[13]

        if (
            not isinstance(participants, float)
            or not participants.is_integer()
            or participants < 1
        ):
            raise InvalidWorkbook(
                f"{label}: invalid participant count ({participants!r})."
            )

        months.append(
            {
                "month": month,
                "median": median,
                "p25": p25,
                "p75": p75,
                "participants": int(participants),
            }
        )

    months.sort(key=lambda entry: entry["month"])

    if len(months) < MIN_MONTHS:
        raise InvalidWorkbook(
            f"The {survey} survey has {len(months)} months of monthly inflation; the minimum is {MIN_MONTHS}."
        )

    for previous, current in zip(months, months[1:]):
        if current["month"] != next_month(previous["month"]):
            raise InvalidWorkbook(
                f"The survey's months are not consecutive: {previous['month']} and {current['month']}."
            )

    return {
        "survey": survey.isoformat(),
        "months": [{**entry, "month": f"{entry['month']:%Y-%m}"} for entry in months],
    }


def check_url(url: str) -> str:
    parts = urllib.parse.urlparse(url)

    if parts.scheme != "https" or parts.hostname not in ALLOWED_HOSTS:
        raise SystemExit(f"URL not allowed: {url}")

    return url


def download() -> bytes:
    request = urllib.request.Request(
        check_url(WORKBOOK_URL), headers={"User-Agent": "TuEconomia/1.0"}
    )

    with urllib.request.urlopen(request, timeout=120) as response:
        check_url(response.geturl())
        body = response.read(MAX_DOWNLOAD_BYTES + 1)

    if len(body) > MAX_DOWNLOAD_BYTES:
        raise SystemExit(f"The workbook is larger than {MAX_DOWNLOAD_BYTES} bytes.")

    return body


def main():
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument(
        "--input-file",
        type=Path,
        help="Read a saved workbook instead of downloading it.",
    )
    args = parser.parse_args()

    today = dt.datetime.now(ARGENTINA).date()
    workbook = download() if args.input_file is None else args.input_file.read_bytes()

    try:
        path = build_path(read_rows(workbook), today)
    except (InvalidWorkbook, ET.ParseError) as error:
        raise SystemExit(f"{error} The file was not written.") from None

    OUTPUT.write_text(
        json.dumps(path, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )

    first, last = path["months"][0]["month"], path["months"][-1]["month"]
    print(
        f"REM of {path['survey']}: {len(path['months'])} months, from {first} to {last}.",
        file=sys.stderr,
    )


if __name__ == "__main__":
    main()
