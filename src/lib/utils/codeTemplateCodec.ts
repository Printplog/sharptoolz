// Codec, linter, and live preview resolver for the fullscreen QR / Barcode
// Template Editor.
//
// In the editor, admins paste arbitrary long multi-line text and drag/drop
// field placeholders like `{{First_Name}}` or generator tokens like `{{rn[6]}}`.
//
// On save, this compiles cleanly into the existing SVG ID DSL:
//   - `{{First_Name}}`        -> `(dep_First_Name)`
//   - `{{First_Name[ch1-4]}}` -> `(dep_First_Name[ch1-4])`
//   - `{{rn[6]}}`             -> `(rn[6])`
//   - literal `.`             -> `(.[1])`  (avoids SVG ID dot-splitting)
//   - literal `_`             -> `(_[1])`  (preserves literal underscores)
//   - literal ` `             -> `_`       (DSL space)
//   - literal `\n`            -> `\n`      (two-char escaped newline)

import { generateValue } from "./fieldGenerator";
import { getSymbology } from "./barcodeSymbologies";

const GENERATOR_TOKEN_RE = /^(?:rn|rc|ru|rl)\[\d+\]$|^date\[.+\]$|^env_[A-Za-z0-9_]+$|^.+\[(?:\d+|fill)\]$/;
const FIELD_TOKEN_RE = /^([A-Za-z0-9_-]+)(?:\[([^\]]+)\])?$/;

export type TemplateToken =
  | { type: "text"; raw: string }
  | {
      type: "field";
      raw: string;
      fieldName: string;
      extraction?: string;
      valid: boolean;
      suggestion?: string;
    }
  | { type: "generator"; raw: string; expr: string }
  | { type: "error"; raw: string; message: string };

export interface TemplateDiagnostic {
  severity: "error" | "warning";
  line: number;
  message: string;
  badToken?: string;
  suggestion?: string;
}

export interface TemplateLintResult {
  tokens: TemplateToken[];
  diagnostics: TemplateDiagnostic[];
  stats: {
    chars: number;
    lines: number;
    fieldCount: number;
    errorCount: number;
    warningCount: number;
  };
}

export interface PreviewSegment {
  type: "static" | "resolved" | "empty";
  text: string;
  fieldName?: string;
}

/** Simple Levenshtein distance for "Did you mean ...?" field suggestions. */
function levenshtein(a: string, b: string): number {
  const la = a.length;
  const lb = b.length;
  const dp: number[] = Array.from({ length: lb + 1 }, (_, j) => j);
  for (let i = 1; i <= la; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= lb; j++) {
      const tmp = dp[j];
      const cost = a[i - 1].toLowerCase() === b[j - 1].toLowerCase() ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = tmp;
    }
  }
  return dp[lb];
}

function findClosestField(name: string, availableFields: string[]): string | undefined {
  if (!availableFields.length) return undefined;
  let best: string | undefined;
  let bestDist = Infinity;
  for (const candidate of availableFields) {
    const d = levenshtein(name, candidate);
    if (d < bestDist) {
      bestDist = d;
      best = candidate;
    }
  }
  const threshold = Math.max(2, Math.floor(name.length * 0.4));
  return bestDist <= threshold ? best : undefined;
}

/**
 * Decode an existing SVG ID DSL rule (with or without `AUTO:` prefix) into
 * human-editable template text with `{{Field_Name}}` placeholders.
 */
export function dslToTemplateText(dslRule: string): string {
  if (!dslRule) return "";
  const raw = dslRule.startsWith("AUTO:") ? dslRule.slice(5) : dslRule;
  if (!raw) return "";

  const parts = raw.match(/([^()]+|\([^)]+\))/g) || [];
  let out = "";

  for (const part of parts) {
    if (part.startsWith("(") && part.endsWith(")")) {
      const inner = part.slice(1, -1);
      if (inner === ".[1]") {
        out += ".";
      } else if (inner === "_[1]") {
        out += "_";
      } else if (inner.startsWith("dep_")) {
        out += `{{${inner.slice(4)}}}`;
      } else if (GENERATOR_TOKEN_RE.test(inner)) {
        out += `{{${inner}}}`;
      } else {
        out += part;
      }
    } else {
      // Static DSL text: underscores -> spaces, escaped \n -> real newlines
      out += part.replace(/_/g, " ").replace(/\\n/g, "\n");
    }
  }

  return out;
}

/** Encode a static text slice into SVG-ID-safe DSL text. */
function encodeStaticChunk(chunk: string): string {
  let encoded = "";
  for (let i = 0; i < chunk.length; i++) {
    const ch = chunk[i];
    if (ch === "\r") continue;
    if (ch === "\n") {
      encoded += "\\n";
    } else if (ch === " ") {
      encoded += "_";
    } else if (ch === ".") {
      encoded += "(.[1])";
    } else if (ch === "_") {
      encoded += "(_[1])";
    } else {
      encoded += ch;
    }
  }
  return encoded;
}

/**
 * Compile human-editable template text (with `{{Field_Name}}` placeholders)
 * back into the SVG ID DSL rule.
 */
export function templateTextToDsl(templateText: string, isAuto: boolean): string {
  const normalized = (templateText || "").replace(/\r\n/g, "\n");
  if (!normalized) return isAuto ? "AUTO:" : "";

  let dsl = "";
  let i = 0;
  const len = normalized.length;

  while (i < len) {
    const openIdx = normalized.indexOf("{{", i);
    if (openIdx === -1) {
      dsl += encodeStaticChunk(normalized.slice(i));
      break;
    }
    if (openIdx > i) {
      dsl += encodeStaticChunk(normalized.slice(i, openIdx));
    }
    const closeIdx = normalized.indexOf("}}", openIdx + 2);
    if (closeIdx === -1) {
      // Unclosed brace — treat remainder as static text
      dsl += encodeStaticChunk(normalized.slice(openIdx));
      break;
    }

    const inner = normalized.slice(openIdx + 2, closeIdx).trim();
    if (!inner) {
      // Skip empty {{}}
    } else if (GENERATOR_TOKEN_RE.test(inner)) {
      dsl += `(${inner})`;
    } else if (inner.startsWith("dep_")) {
      dsl += `(${inner})`;
    } else {
      dsl += `(dep_${inner})`;
    }

    i = closeIdx + 2;
  }

  return isAuto ? `AUTO:${dsl}` : dsl;
}

function lineNumberAt(text: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index && i < text.length; i++) {
    if (text[i] === "\n") line++;
  }
  return line;
}

/**
 * Tokenize and lint template text against the available SVG fields and optional
 * barcode symbology.
 */
export function lintTemplateText(
  templateText: string,
  availableFields: string[],
  symbology?: string
): TemplateLintResult {
  const text = (templateText || "").replace(/\r\n/g, "\n");
  const fieldSet = new Set(availableFields);
  const tokens: TemplateToken[] = [];
  const diagnostics: TemplateDiagnostic[] = [];

  let fieldCount = 0;
  let i = 0;

  while (i < text.length) {
    const nextOpen = text.indexOf("{{", i);
    const nextClose = text.indexOf("}}", i);

    // Stray closing `}}` before any `{{`
    if (nextClose !== -1 && (nextOpen === -1 || nextClose < nextOpen)) {
      if (nextClose > i) {
        tokens.push({ type: "text", raw: text.slice(i, nextClose) });
      }
      const raw = "}}";
      const line = lineNumberAt(text, nextClose);
      const message = `Unexpected closing "}}" without matching "{{"`;
      tokens.push({ type: "error", raw, message });
      diagnostics.push({ severity: "error", line, message });
      i = nextClose + 2;
      continue;
    }

    if (nextOpen === -1) {
      tokens.push({ type: "text", raw: text.slice(i) });
      break;
    }

    if (nextOpen > i) {
      tokens.push({ type: "text", raw: text.slice(i, nextOpen) });
    }

    const closeIdx = text.indexOf("}}", nextOpen + 2);
    const nestedOpen = text.indexOf("{{", nextOpen + 2);

    if (closeIdx === -1 || (nestedOpen !== -1 && nestedOpen < closeIdx)) {
      const end = nestedOpen !== -1 && (closeIdx === -1 || nestedOpen < closeIdx)
        ? nestedOpen
        : text.length;
      const raw = text.slice(nextOpen, end);
      const line = lineNumberAt(text, nextOpen);
      const message = `Unclosed "{{" placeholder`;
      tokens.push({ type: "error", raw, message });
      diagnostics.push({ severity: "error", line, message });
      i = end;
      continue;
    }

    const raw = text.slice(nextOpen, closeIdx + 2);
    const inner = text.slice(nextOpen + 2, closeIdx).trim();
    const line = lineNumberAt(text, nextOpen);

    if (!inner) {
      const message = `Empty placeholder "{{}}" — drag a field here or remove it`;
      tokens.push({ type: "error", raw, message });
      diagnostics.push({ severity: "error", line, message });
    } else if (GENERATOR_TOKEN_RE.test(inner)) {
      tokens.push({ type: "generator", raw, expr: inner });
    } else {
      const cleaned = inner.startsWith("dep_") ? inner.slice(4) : inner;
      const m = cleaned.match(FIELD_TOKEN_RE);
      if (!m) {
        const message = `Invalid placeholder "${inner}"`;
        tokens.push({ type: "error", raw, message });
        diagnostics.push({ severity: "error", line, message });
      } else {
        const fieldName = m[1];
        const extraction = m[2];
        const valid = fieldSet.has(fieldName);
        const suggestion = valid ? undefined : findClosestField(fieldName, availableFields);
        fieldCount++;
        tokens.push({
          type: "field",
          raw,
          fieldName,
          extraction,
          valid,
          suggestion,
        });
        if (!valid) {
          const message = suggestion
            ? `Unknown field "${fieldName}" — did you mean "${suggestion}"?`
            : `Unknown field "${fieldName}" (not found in this SVG)`;
          diagnostics.push({
            severity: "error",
            line,
            message,
            badToken: raw,
            suggestion: suggestion
              ? `{{${suggestion}${extraction ? `[${extraction}]` : ""}}}`
              : undefined,
          });
        }
      }
    }

    i = closeIdx + 2;
  }

  // Symbology-specific warnings for 1D linear barcodes
  if (symbology && text) {
    const def = getSymbology(symbology);
    const is1D = def && def.category !== "2D";
    if (is1D && text.includes("\n")) {
      diagnostics.push({
        severity: "warning",
        line: 1,
        message: `${def.label} is a 1D barcode — multi-line text may not scan cleanly. Use a single line or switch to a 2D code (PDF417 / QR).`,
      });
    }
  }

  const lines = text ? text.split("\n").length : 0;
  const errorCount = diagnostics.filter((d) => d.severity === "error").length;
  const warningCount = diagnostics.filter((d) => d.severity === "warning").length;

  return {
    tokens,
    diagnostics,
    stats: {
      chars: text.length,
      lines,
      fieldCount,
      errorCount,
      warningCount,
    },
  };
}

/**
 * Render live preview text + highlighted segments for the Preview tab.
 */
export function renderTemplatePreview(
  templateText: string,
  fieldValues: Record<string, string>,
  availableFields: string[]
): { renderedText: string; segments: PreviewSegment[] } {
  const { tokens } = lintTemplateText(templateText, availableFields);
  const segments: PreviewSegment[] = [];
  let renderedText = "";

  for (const tok of tokens) {
    if (tok.type === "text" || tok.type === "error") {
      segments.push({ type: "static", text: tok.raw });
      renderedText += tok.raw;
    } else if (tok.type === "generator") {
      const val = generateValue(`(${tok.expr})`, fieldValues);
      segments.push({ type: "resolved", text: val, fieldName: tok.expr });
      renderedText += val;
    } else if (tok.type === "field") {
      const expr = tok.extraction
        ? `(dep_${tok.fieldName}[${tok.extraction}])`
        : `(dep_${tok.fieldName})`;
      const val = generateValue(expr, fieldValues);
      if (val) {
        segments.push({ type: "resolved", text: val, fieldName: tok.fieldName });
        renderedText += val;
      } else {
        segments.push({ type: "empty", text: `[${tok.fieldName}]`, fieldName: tok.fieldName });
      }
    }
  }

  return { renderedText, segments };
}
