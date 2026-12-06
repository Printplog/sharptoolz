// Auto-from-SVG barcode content helpers.
//
// When a barcode field is in Auto-from-SVG mode (`.barcode_AUTO:(symbology)` with
// no custom rule — parsed as `generationRule === "AUTO:"`), it automatically
// collects every editable non-image field in SVG order and formats each as
// `Label: Value`.
//
// - 2D symbologies (PDF417, QR, Data Matrix, etc.) join rows with `\n`.
// - 1D / linear / postal symbologies join entries with ` | ` on a single line.
// - Admin can override at any time via the Builder (which pre-fills these rows
//   so they can add, remove, or reorder lines).

import type { FormField } from "@/types";
import type { SvgElement } from "./parseSvgElements";
import { getSymbology } from "./barcodeSymbologies";

const ID_SPLIT = /\.(?![^(]*\))/g;

const ALLOWED_FIELD_TYPES = new Set([
  "text",
  "textarea",
  "date",
  "number",
  "email",
  "tel",
  "url",
  "gen",
  "status",
  "select",
  "checkbox",
]);

const VISUAL_SELECT_NAME_RE = /^(?:background|bg)\d*$/i;

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * True when a `select` field switches visual `<image>` / `<use>` layers
 * (e.g. `Background.select_1/2/3`) rather than text values.
 */
function isImageBackedSelect(field: FormField, svgRaw?: string): boolean {
  if ((field.type || "").toLowerCase() !== "select") return false;
  if (VISUAL_SELECT_NAME_RE.test(field.id) || VISUAL_SELECT_NAME_RE.test(field.name || "")) {
    return true;
  }
  if (!svgRaw) return false;
  const candidateId = field.options?.[0]?.svgElementId || field.svgElementId;
  if (!candidateId) return false;
  const re = new RegExp(`<(?:image|use)\\b[^>]*\\bid=["']${escapeRegex(candidateId)}["']`, "i");
  return re.test(svgRaw);
}

const EXCLUDED_SVG_MODIFIERS = new Set([
  "upload",
  "file",
  "sign",
  "fixed",
  "qrcode",
  "barcode",
  "hide",
  "hide_checked",
  "hide_unchecked",
  "depends",
]);

const EXCLUDED_SVG_PREFIXES = [
  "qrcode_",
  "barcode_",
  "depends_",
  "hide_",
  "mask_",
];

/**
 * True when a barcode or QR code field should automatically pull its content
 * from the template's editable SVG fields (i.e. `.barcode_AUTO:(symbology)` or
 * `.qrcode_AUTO:` with no custom override rule).
 */
export function isAutoFromSvgBarcode(
  field: Pick<FormField, "type" | "generationRule"> | null | undefined
): boolean {
  if (!field) return false;
  return (field.type === "barcode" || field.type === "qrcode") && field.generationRule === "AUTO:";
}

export const isAutoFromSvgCode = isAutoFromSvgBarcode;

/** Resolve a FormField's human-readable value for barcode encoding. */
export function resolveFieldDisplayValue(field: FormField): string {
  if (field.type === "select" && field.options && field.options.length > 0) {
    const selected = field.options.find(
      (opt) => String(opt.value) === String(field.currentValue)
    );
    const val = selected?.displayText ?? selected?.label ?? String(field.currentValue ?? "");
    return val.trim();
  }

  if (field.type === "checkbox") {
    return field.currentValue ? "Yes" : "";
  }

  const raw = String(field.currentValue ?? "").trim();
  if (!raw) return "";
  // Never encode raw image data URLs or blob URLs into a barcode.
  if (raw.startsWith("data:image/") || raw.startsWith("blob:")) return "";
  return raw;
}

/**
 * Return the ordered list of editable text (and text-backed select) FormFields
 * that feed an Auto-from-SVG barcode. Preserves exact SVG order.
 */
export function getAutoBarcodeSourceFields(
  fields: FormField[],
  selfId?: string,
  svgRaw?: string
): FormField[] {
  const seen = new Set<string>();
  const result: FormField[] = [];

  for (const field of fields) {
    if (!field || !field.id) continue;
    if (selfId && field.id === selfId) continue;
    if (seen.has(field.id)) continue;

    const fieldType = (field.type || "text").toLowerCase();
    if (!ALLOWED_FIELD_TYPES.has(fieldType)) continue;

    // Skip image-backed select switchers (e.g. <image id="Background.select_1">)
    if (isImageBackedSelect(field, svgRaw)) continue;

    // Skip derived dependency mirrors (e.g. duplicate name on the back of a card)
    if (field.dependsOn) continue;

    // Skip conditionally hidden fields when their showIf condition isn't met
    if (field.showIf) {
      const target = fields.find((f) => f.id === field.showIf?.fieldId);
      const targetVal = target ? String(target.currentValue ?? "") : "";
      if (targetVal !== String(field.showIf.value)) continue;
    }

    seen.add(field.id);
    result.push(field);
  }

  return result;
}

/**
 * Build the live barcode text from the template's editable fields in SVG order.
 * Each non-empty field becomes `Label: Value`.
 * 2D codes join with `\n`; 1D / postal codes join with ` | `.
 */
export function buildAutoBarcodeText(
  fields: FormField[],
  symbology?: string,
  selfId?: string,
  svgRaw?: string
): string {
  const sourceFields = getAutoBarcodeSourceFields(fields, selfId, svgRaw);
  const entries: string[] = [];

  for (const field of sourceFields) {
    const val = resolveFieldDisplayValue(field);
    if (!val) continue;
    const label = (field.name || field.id.split(".")[0].replace(/_/g, " ")).trim();
    entries.push(label ? `${label}: ${val}` : val);
  }

  const is2D = getSymbology(symbology)?.category === "2D";
  return entries.join(is2D ? "\n" : " | ");
}

/**
 * Stable signature of all source field values for React memo/effect tracking.
 */
export function getAutoBarcodeDependencySignature(
  fields: FormField[],
  selfId?: string,
  svgRaw?: string
): string {
  return getAutoBarcodeSourceFields(fields, selfId, svgRaw)
    .map((f) => `${f.id}=${resolveFieldDisplayValue(f)}`)
    .join("|");
}

export interface AutoSvgBarcodeRow {
  label: string;
  fieldId: string;
}

/**
 * Extract the ordered list of editable non-image fields from raw admin
 * `SvgElement[]` — used to show matched field count in `BarcodeSettings` and
 * to pre-fill `QRCodeBuilder` rows when overriding an Auto-from-SVG barcode.
 */
export function getAutoBarcodeRowsFromSvgElements(
  allElements: SvgElement[],
  currentElementId?: string
): AutoSvgBarcodeRow[] {
  const currentBaseId = currentElementId
    ? currentElementId.split(ID_SPLIT)[0]
    : undefined;
  const seen = new Set<string>();
  const rows: AutoSvgBarcodeRow[] = [];

  for (const el of allElements) {
    const id = (el.id || "").trim();
    if (!id || !id.includes(".")) continue;

    const parts = id.split(ID_SPLIT);
    const baseId = parts[0];
    if (!baseId || baseId === currentBaseId || seen.has(baseId)) continue;

    const modifiers = parts.slice(1);
    const isExcluded = modifiers.some(
      (mod) =>
        EXCLUDED_SVG_MODIFIERS.has(mod) ||
        EXCLUDED_SVG_PREFIXES.some((prefix) => mod.startsWith(prefix))
    );
    if (isExcluded) continue;

    // Skip all <image>/<use> elements (including image-backed select switchers
    // like `<image id="Background.select_1">`) — only text fields & text selects belong in barcodes.
    const tag = (el.tag || "").toLowerCase();
    if (tag === "image" || tag === "use") continue;
    if (VISUAL_SELECT_NAME_RE.test(baseId)) continue;

    seen.add(baseId);
    rows.push({
      label: baseId.replace(/_/g, " "),
      fieldId: baseId,
    });
  }

  return rows;
}
