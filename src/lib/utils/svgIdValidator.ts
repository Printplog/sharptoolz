import { FIELD_TYPES, EXTENSIONS } from "@/components/Admin/ToolBuilder/SvgEditor/idExtensions";

/**
 * SVG ID Validation Engine
 * 
 * Formal Structure: [base_id].[type].[extension_1].[extension_2]...[track_role]
 */

export interface ValidationResult {
  valid: boolean;
  error?: string;
  parts: string[];
  baseId: string;
}

/**
 * Validates an SVG ID string against our formal DSL.
 * VS Code / IDE Grade experience.
 */
export function validateSvgId(id: string): ValidationResult {
  if (!id) {
    return { valid: false, error: "ID cannot be empty", parts: [], baseId: "" };
  }

  // Extract link URL before splitting (URLs contain dots and special chars)
  let cleanId = id;
  let hasLinkWithUrl = false;

  if (id.includes(".link_")) {
    if (!id.includes(".link_\"")) {
      return { valid: false, error: "❌ Use quotes for links: .link_\"https://...\"", parts: [], baseId: id };
    }

    const linkIndex = id.indexOf(".link_\"");
    const urlStart = linkIndex + 7; // len(".link_\"")
    const urlEnd = id.indexOf("\"", urlStart);

    if (urlEnd === -1) {
      return { valid: false, error: "❌ Missing closing quote for .link_\"...\"", parts: [], baseId: id };
    }

    // Check if there's non-quote content between link_ and "
    if (id[linkIndex + 6] !== "\"") {
      return { valid: false, error: "❌ Use quotes immediately after .link_: .link_\"https://...\"", parts: [], baseId: id };
    }

    const linkValue = id.substring(urlStart, urlEnd);
    hasLinkWithUrl = linkValue.length > 0;
    // Remove the link portion .link_"URL"
    cleanId = id.substring(0, linkIndex) + id.substring(urlEnd + 1);
  }

  // 1. Mandatory Extension Rule
  if (!cleanId.includes(".")) {
    return {
      valid: false,
      error: "💡 Add '.text' or another extension to make this an editable field!",
      parts: [],
      baseId: cleanId
    };
  }

  // Split on dots that are NOT inside parentheses — generator-rule tokens
  // (e.g. (dep_Order.Subtotal)) may contain dots and must stay one part.
  const parts = cleanId.split(/\.(?![^(]*\))/g);
  const baseId = parts[0];

  // 2. Validate Base ID
  if (!baseId) {
    return { valid: false, error: "Base ID (before the first dot) cannot be empty", parts, baseId };
  }

  // 3. Check for empty segments (double dots)
  if (parts.some(p => p === "")) {
    return { valid: false, error: "ID contains empty segments (double dots)", parts, baseId };
  }

  let typeCount = 0;
  let lastPartBase = "";

  // 4. Whitelist & Syntax Enforcement
  for (let i = 1; i < parts.length; i++) {
    const part = parts[i];
    let isWhitelisted = false;

    // ── SPECIAL: .showIf_ — conditional form field visibility ──────────
    if (part.startsWith("showIf_")) {
      const suffix = part.slice("showIf_".length);
      if (!suffix || !suffix.includes("[") || !suffix.endsWith("]")) {
        return { valid: false, error: "✍️ Use bracket syntax: .showIf_FieldId[Value] (e.g., .showIf_Status[Error])", parts, baseId };
      }
      const bracketPos = suffix.indexOf("[");
      const fieldIdPart = suffix.slice(0, bracketPos);
      const valuePart = suffix.slice(bracketPos + 1, -1);
      if (!fieldIdPart) {
        return { valid: false, error: "✍️ Missing field name in '.showIf_': use .showIf_FieldId[Value].", parts, baseId };
      }
      if (!valuePart) {
        return { valid: false, error: "✍️ Missing value in '.showIf_': use .showIf_FieldId[Value].", parts, baseId };
      }
      if (parts.slice(1, i).some(p => p.startsWith("showIf_"))) {
        return { valid: false, error: "❌ Duplicate '.showIf_' not allowed.", parts, baseId };
      }
      if (lastPartBase) {
        const showIfExt = EXTENSIONS.find(e => e.key === "showIf");
        if (showIfExt?.allowedAfter && !showIfExt.allowedAfter.includes(lastPartBase)) {
          return { valid: false, error: `❌ Extension '.showIf_...' is not allowed after '.${lastPartBase}'.`, parts, baseId };
        }
      }
      lastPartBase = "showIf";
      continue;
    }

    // ── PRIMARY CARRIERS (gen_, qrcode_, barcode_) ─────────────────────
    // These prefixes are the field-type carrier ONLY at position 1. When they
    // follow an existing field type (e.g. .barcode_ean13.gen_(rn[8])) they are a
    // generation/content rule, not a second field type. Mirrors the backend,
    // where gen_/qrcode_/barcode_ are modifier prefixes rather than VALID_TYPES.
    const carrierBase = part.includes("_") ? part.split("_")[0] : "";
    if (i > 1 && (carrierBase === "gen" || carrierBase === "qrcode" || carrierBase === "barcode")) {
      if (part.endsWith("_")) {
        return { valid: false, error: `✍️ Add a value after '${part.slice(0, -1)}' (e.g., .${part}rule).`, parts, baseId };
      }
      lastPartBase = carrierBase;
      continue;
    }

    // Check if this is a flag extension (no underscore suffix needed)
    // Examples: "tracking_id", "editable", "hide_checked", "hide_unchecked"
    const isFlagExtension = EXTENSIONS.some(ext => ext.key.toLowerCase() === part.toLowerCase());

    // For non-flag extensions, extract the base (e.g., "max_50" → "max")
    const partBase = isFlagExtension ? part : part.split("_")[0];

    // A. Check Field Types
    const fieldType = FIELD_TYPES.find(ft => ft.key.toLowerCase() === partBase.toLowerCase());
    if (fieldType) {
      isWhitelisted = true;
      typeCount++;

      // Field types must come first (after base ID)
      if (i !== 1) {
        return { valid: false, error: `❌ Field type '.${partBase}' must come immediately after the base ID.`, parts, baseId };
      }
    }

    // B. Check Extensions
    // For flag extensions, match the full part; for others, match the base
    const extension = EXTENSIONS.find(ext =>
      isFlagExtension
        ? ext.key.toLowerCase() === part.toLowerCase()
        : ext.key.toLowerCase() === partBase.toLowerCase()
    );
    if (extension) {
      isWhitelisted = true;

      // Check mustBeFirst (special case for .depends)
      if (extension.mustBeFirst && i !== 1) {
        return { valid: false, error: `❌ Extension '.${part}' must come FIRST (immediately after base ID).`, parts, baseId };
      }

      // Check allowedAfter
      if (extension.allowedAfter) {
        if (!lastPartBase) {
          return { valid: false, error: `❌ Extension '.${partBase}' must come after a field type (e.g. '.upload', '.file' or '.fixed').`, parts, baseId };
        }
        const isAllowedAfter = extension.allowedAfter?.includes(lastPartBase);
        if (!isAllowedAfter) {
          return { valid: false, error: `❌ Extension '.${part}' is not allowed after '.${lastPartBase}'.`, parts, baseId };
        }
      }

      const filterBase = partBase.toLowerCase();

      // Validate intensity value (0-100) for .grayscale_N / .invert_N
      if (
        (filterBase === "grayscale" || filterBase === "invert") &&
        part.toLowerCase() !== filterBase &&
        part.toLowerCase().startsWith(filterBase + "_")
      ) {
        const suffix = part.slice(filterBase.length + 1);
        if (suffix.length > 0) {
          if (!/^\d+$/.test(suffix)) {
            return {
              valid: false,
              error: `❌ '.${part}' intensity must be a whole number from 0 to 100 (e.g., .${filterBase}_80).`,
              parts,
              baseId,
            };
          }
          const intensity = Number(suffix);
          if (intensity < 0 || intensity > 100) {
            return {
              valid: false,
              error: `❌ '.${part}' intensity must be between 0 and 100 (e.g., .${filterBase}_80).`,
              parts,
              baseId,
            };
          }
        }
      }

      // Image filters only work on upload, file, fixed, or depends_ fields
      if (filterBase === "grayscale" || filterBase === "invert") {
        const primary = parts[1] || "";
        const primaryBase = primary.split("_")[0];
        if (!["upload", "file", "fixed"].includes(primaryBase) && !primary.startsWith("depends_")) {
          return {
            valid: false,
            error: `❌ '.${part}' can only be used on image or dependency fields (.upload, .file, .fixed, .depends_).`,
            parts,
            baseId,
          };
        }
      }

      // Check for duplicates (grayscale + grayscale_N and invert + invert_N share a family)
      if (filterBase === "grayscale" || filterBase === "invert") {
        if (parts.slice(1, i).some(p => {
          const lower = p.toLowerCase();
          return lower === filterBase || lower.startsWith(filterBase + "_");
        })) {
          return { valid: false, error: `❌ Duplicate extension '.${filterBase}' not allowed.`, parts, baseId };
        }
      } else if (isFlagExtension) {
        if (parts.slice(1, i).some(p => p.toLowerCase() === part.toLowerCase())) {
          return { valid: false, error: `❌ Duplicate extension '.${part}' not allowed.`, parts, baseId };
        }
      } else {
        if (parts.slice(1, i).some(p => p.split("_")[0] === partBase)) {
          return { valid: false, error: `❌ Duplicate extension '.${partBase}' not allowed.`, parts, baseId };
        }
      }

      // Check mustBeLast
      if (extension.mustBeLast && i !== parts.length - 1) {
        return { valid: false, error: `⚠️ Move '.${part}' to the very end of the ID.`, parts, baseId };
      }
    }

    // C. Special case for legacy track_ (if not in EXTENSIONS)
    if (!isWhitelisted && part.startsWith("track_")) {
      isWhitelisted = true;
      if (i !== parts.length - 1) {
        return { valid: false, error: `⚠️ Move '.${part}' to the very end of the ID.`, parts, baseId };
      }
    }

    if (!isWhitelisted) {
      return { valid: false, error: `❌ '.${part}' is not a valid extension.`, parts, baseId };
    }

    const def = fieldType || extension;
    if (def?.requiresValue) {
      if (part === partBase || part === partBase + "_") {
        return { valid: false, error: `✍️ Add a value for '${partBase}' (e.g., .${partBase}_value).`, parts, baseId };
      }
    }

    // Missing Values (e.g. .max_) - Catch-all for extensions that end with underscore but maybe aren't defined with requiresValue
    if (part.endsWith("_") && !part.startsWith("track_")) {
      return { valid: false, error: `✍️ Add a value after '${part.slice(0, -1)}' (e.g., .${part}50).`, parts, baseId };
    }

    lastPartBase = partBase;
  }

  // 5. Unique Type Rule
  if (typeCount > 1) {
    return { valid: false, error: "Too many field types. Pick one: .text, .textarea, .upload, etc.", parts, baseId };
  }

  // 6. Ensure at least one field type if extensions are present
  if (typeCount === 0 && parts.length > 1) {
    // Logic: if there's no explicit field type, it's treated as .text by default in parsers,
    // but strictly speaking, we want explicit IDs.
    // However, for backward compatibility, we might allow it.
    // Let's be helpful:
    // return { valid: false, error: "💡 Missing field type. Did you forget '.text'?", parts, baseId };
  }

  // 7. Validate link extension has URL
  if (id.includes(".link_") && !hasLinkWithUrl) {
    return { valid: false, error: "✍️ Add a URL after '.link_' (e.g., .link_https://example.com).", parts, baseId };
  }

  return { valid: true, parts, baseId };
}
