import generated from "~/lib/rem-expectations.generated.json";
import type { ExpectedInflationPath } from "~/lib/inflation-path";

/** Read from the BCRA's REM workbook and validated by `scripts/build-rem-expectations.py`; no request calls the BCRA for it. */
export const getExpectedInflationPath = (): ExpectedInflationPath => generated;
