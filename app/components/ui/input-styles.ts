/** Shared focus treatment for terminal inputs and selects. */
export const fieldFocusClassName =
  "focus:border-primary-500/50 focus:outline-none transition-all";

/** The label above a calculator's field or result. */
export const fieldLabelClassName =
  "mb-2 block font-mono text-data-label text-text-200 uppercase";

/** A calculator's text input or select; a disabled one dims, as when its data is unavailable. */
export const inputClassName = `h-12 w-full border border-base-700 bg-base-950 px-3 font-mono text-body-sm text-text-100 placeholder:text-text-400 disabled:cursor-not-allowed disabled:opacity-50 ${fieldFocusClassName}`;

const resultBaseClassName =
  "flex items-center overflow-x-auto border border-base-700 bg-base-950 px-3 font-mono whitespace-nowrap";

/** A result that shares a row with the inputs, or a secondary result: the inputs' height. Results align left, like the fields. Add the text colour. */
export const resultClassName = `${resultBaseClassName} h-12 text-body-lg`;

/** A calculator's main result, on a row of its own. Add the text colour. */
export const mainResultClassName = `${resultBaseClassName} h-16 text-data-display`;

/** The line under a field or result: a hint, or the amber status when its value cannot be read. */
export const helperClassName = "mt-2 text-body-sm text-text-400";
