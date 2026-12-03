"""Tests for the REM build. Run with `python3 -m unittest discover -s scripts`."""

import datetime as dt
import importlib.util
import io
import unittest
import zipfile
from pathlib import Path
from xml.sax.saxutils import escape

spec = importlib.util.spec_from_file_location("build_rem_expectations", Path(__file__).with_name("build-rem-expectations.py"))
assert spec is not None and spec.loader is not None
build = importlib.util.module_from_spec(spec)
spec.loader.exec_module(build)

TODAY = dt.date(2026, 12, 3)

# Excel serials: 2026-09-30 and 2026-10-30 (surveys), 2026-10-01 (the first month of the newer one).
SEPTEMBER_SURVEY = 46295
OCTOBER_SURVEY = 46325
OCTOBER_2026 = 46296


def serial(day: dt.date) -> int:
    return (day - build.EXCEL_EPOCH).days


def month_serials(first: int, count: int) -> list[int]:
    day = build.EXCEL_EPOCH + dt.timedelta(days=first)
    serials = []

    for _ in range(count):
        serials.append(serial(day))
        day = build.next_month(day)

    return serials


def monthly_row(survey: int, month: int | str, median: float = 1.8, **overrides):
    row = [survey, build.VARIABLE, build.REFERENCE, month, median, median, 0.2, 2.5, 1.2, median + 0.3, median + 0.1, median - 0.1, median - 0.3, 45]

    for index, value in overrides.items():
        row[int(index.removeprefix("c"))] = value

    return row


def survey_rows(months: int = 7) -> list[list]:
    """The October 2026 survey's path, from October 2026 on."""

    return [monthly_row(OCTOBER_SURVEY, month, 1.8 - index / 20) for index, month in enumerate(month_serials(OCTOBER_2026, months))]


def cell(column: int, row: int, value, strings: list[str]) -> str:
    reference = f"{chr(ord('A') + column)}{row}"

    if value is None:
        return ""

    if isinstance(value, str):
        if value not in strings:
            strings.append(value)

        return f'<c r="{reference}" t="s"><v>{strings.index(value)}</v></c>'

    return f'<c r="{reference}"><v>{value}</v></c>'


def workbook(rows: list[list], header=build.COLUMNS, sheet=build.SHEET, extra_parts: dict[str, str] | None = None) -> bytes:
    """A minimal .xlsx with a title row, the header and `rows`, as the BCRA lays it out."""

    strings: list[str] = []
    lines = [["Resultados del Relevamiento de Expectativas de Mercado (REM)"], header, *rows]

    sheet_rows = "".join(f'<row r="{number}">' + "".join(cell(column, number, value, strings) for column, value in enumerate(line)) + "</row>" for number, line in enumerate(lines, start=1))

    main = build.MAIN_NS
    parts = {
        "xl/workbook.xml": f'<workbook xmlns="{main}" xmlns:r="{build.REL_NS}"><sheets><sheet name="Indicadores Principales" sheetId="1" r:id="rId1"/><sheet name="{escape(sheet)}" sheetId="2" r:id="rId2"/></sheets></workbook>',
        "xl/_rels/workbook.xml.rels": f'<Relationships xmlns="{build.PACKAGE_REL_NS}"><Relationship Id="rId1" Type="worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="worksheet" Target="worksheets/sheet2.xml"/></Relationships>',
        "xl/worksheets/sheet1.xml": f'<worksheet xmlns="{main}"><sheetData/></worksheet>',
        "xl/worksheets/sheet2.xml": f'<worksheet xmlns="{main}"><sheetData>{sheet_rows}</sheetData></worksheet>',
        "xl/sharedStrings.xml": f'<sst xmlns="{main}">' + "".join(f"<si><t>{escape(text)}</t></si>" for text in strings) + "</sst>",
        **(extra_parts or {}),
    }

    buffer = io.BytesIO()

    with zipfile.ZipFile(buffer, "w") as archive:
        for name, content in parts.items():
            archive.writestr(name, content)

    return buffer.getvalue()


def build_from(rows: list[list], today: dt.date = TODAY, **options) -> dict:
    return build.build_path(build.read_rows(workbook(rows, **options)), today)


class BuildPathTests(unittest.TestCase):
    def test_reads_the_newest_survey_in_month_order(self):
        rows = list(reversed(survey_rows())) + [monthly_row(SEPTEMBER_SURVEY, OCTOBER_2026, 2.5)]

        path = build_from(rows)

        self.assertEqual(path["survey"], "2026-10-30")
        self.assertEqual([entry["month"] for entry in path["months"]], ["2026-10", "2026-11", "2026-12", "2027-01", "2027-02", "2027-03", "2027-04"])
        self.assertEqual(path["months"][0], {"month": "2026-10", "median": 1.8, "p25": 1.7, "p75": 1.9, "participants": 45})

    def test_ignores_other_variables_and_references(self):
        rows = survey_rows() + [
            [OCTOBER_SURVEY, "Precios minoristas (IPC núcleo; INDEC)", build.REFERENCE, OCTOBER_2026, 9.0, 9.0, 0, 9, 9, 9, 9, 9, 9, 38],
            [OCTOBER_SURVEY, build.VARIABLE, "var. % i.a.; oct-27", "Próx. 12 meses", 21.8, 22, 3, 30, 12, 25, 24, 20, 19, 41],
        ]

        self.assertEqual(len(build_from(rows)["months"]), 7)

    def test_rounds_to_two_decimals(self):
        rows = survey_rows()
        rows[0] = monthly_row(OCTOBER_SURVEY, OCTOBER_2026, 1.6597493997313151, c10=1.8, c11=1.5)

        self.assertEqual(build_from(rows)["months"][0]["median"], 1.66)

    def test_refuses_changed_columns(self):
        header = [*build.COLUMNS[:4], "Media", *build.COLUMNS[5:]]

        with self.assertRaisesRegex(build.InvalidWorkbook, "columns"):
            build_from(survey_rows(), header=header)

    def test_refuses_a_missing_sheet(self):
        with self.assertRaisesRegex(build.InvalidWorkbook, "sheet"):
            build_from(survey_rows(), sheet="Base")

    def test_refuses_a_stale_survey(self):
        with self.assertRaisesRegex(build.InvalidWorkbook, "days ago"):
            build_from(survey_rows(), today=dt.date(2027, 1, 14))

    def test_refuses_a_survey_after_today(self):
        with self.assertRaisesRegex(build.InvalidWorkbook, "after today"):
            build_from(survey_rows(), today=dt.date(2026, 10, 29))

    def test_refuses_too_few_months(self):
        with self.assertRaisesRegex(build.InvalidWorkbook, "minimum"):
            build_from(survey_rows(months=5))

    def test_refuses_a_gap_between_months(self):
        rows = survey_rows()
        del rows[3]

        with self.assertRaisesRegex(build.InvalidWorkbook, "consecutive"):
            build_from(rows)

    def test_refuses_a_rate_out_of_range(self):
        rows = survey_rows()
        rows[2] = monthly_row(OCTOBER_SURVEY, rows[2][3], 180.0)

        with self.assertRaisesRegex(build.InvalidWorkbook, "out of range"):
            build_from(rows)

    def test_refuses_a_median_outside_the_quartiles(self):
        rows = survey_rows()
        rows[1] = monthly_row(OCTOBER_SURVEY, rows[1][3], 1.8, c10=1.7)

        with self.assertRaisesRegex(build.InvalidWorkbook, "percentiles"):
            build_from(rows)

    def test_refuses_a_period_written_as_text(self):
        rows = survey_rows()
        rows[0] = monthly_row(OCTOBER_SURVEY, "oct-26")

        with self.assertRaisesRegex(build.InvalidWorkbook, "Excel date"):
            build_from(rows)

    def test_refuses_a_document_type_declaration(self):
        with self.assertRaisesRegex(build.InvalidWorkbook, "DTD"):
            build.read_rows(workbook(survey_rows(), extra_parts={"xl/sharedStrings.xml": '<!DOCTYPE sst [<!ENTITY a "a">]><sst/>'}))

    def test_refuses_a_file_that_is_not_a_workbook(self):
        with self.assertRaisesRegex(build.InvalidWorkbook, "Excel"):
            build.read_rows(b"<html>Mantenimiento</html>")


if __name__ == "__main__":
    unittest.main()
