import type { FormField } from "@/types";
import { extractFromDependency, dateFormatsOf } from "./fieldExtractor";
import { generateQrDataUrlSync } from "./qrGenerator";
import { generateBarcodeDataUrlSync } from "./barcodeGenerator";
import { isFixedAspect } from "./barcodeSymbologies";
import { applySvgImageFilter } from "./svgImageFilters";

/**
 * Optimized version that only updates specific fields instead of processing all fields
 * This is much faster when only a few fields have changed
 */
export default function updateSvgFromFormDataOptimized(
  svgRaw: string,
  allFields: FormField[],
  changedFieldIds: string[]
): string {
  if (!svgRaw || changedFieldIds.length === 0) return svgRaw;

  const parser = new DOMParser();
  const doc = parser.parseFromString(svgRaw, "image/svg+xml");

  // Build field value map for dependencies
  // For select fields, use the human-readable option text instead of the raw id,
  // so .gen and other dependency-based fields see the actual value.
  const allFieldValues: Record<string, string | number | boolean | unknown> = {};
  allFields.forEach((f) => {
    if (f.type === "select" && f.options && f.options.length > 0) {
      const selected = f.options.find(
        (opt) => String(opt.value) === String(f.currentValue)
      );
      allFieldValues[f.id] =
        selected?.displayText ?? selected?.label ?? f.currentValue ?? "";
    } else {
      allFieldValues[f.id] = f.currentValue ?? "";
    }
  });

  // Find all fields that need updating (changed fields + their dependents)
  const fieldsToUpdate = new Set<string>(changedFieldIds);

  // Add dependent fields (fields that depend on changed fields)
  allFields.forEach(field => {
    if (field.dependsOn) {
      // Extract base field name from dependency (e.g., "field_name[w1]" -> "field_name")
      const baseDependsOn = field.dependsOn.split('[')[0];
      if (changedFieldIds.includes(baseDependsOn)) {
        fieldsToUpdate.add(field.id);
      }
    }
  });

  // Only process fields that need updating
  allFields.forEach((field) => {
    if (!fieldsToUpdate.has(field.id)) {
      return; // Skip unchanged fields
    }

    // For select fields, svgElementId is not used (it's just a group, not a real SVG element)
    if ((!field.svgElementId || !doc.getElementById(field.svgElementId)) && !(field.options && field.options.length > 0)) {
      return;
    }

    // Support dependency values with extraction
    let value: string = "";

    if ("dependsOn" in field && field.dependsOn) {
      // Use extraction utility to handle dependencies with patterns
      value = extractFromDependency(field.dependsOn, allFieldValues, dateFormatsOf(allFields));
    } else {
      value = String(field.currentValue ?? "");
    }

    // Handle select fields (options)
    if (field.options && field.options.length > 0) {
      // Hide all options first
      field.options.forEach((opt) => {
        if (opt.svgElementId) {
          const optEl = doc.getElementById(opt.svgElementId);
          if (optEl) {
            // Use SVG attributes that will be preserved in serialization
            optEl.setAttribute("opacity", "0");
            optEl.setAttribute("visibility", "hidden");
            // Remove any existing display style and set it as an attribute
            optEl.removeAttribute("style");
            optEl.setAttribute("display", "none");
          }
        }
      });

      // Show only the selected option
      const selectedOption = field.options.find(
        (opt) => String(opt.value) === String(field.currentValue)
      );
      if (selectedOption?.svgElementId) {
        const selectedEl = doc.getElementById(selectedOption.svgElementId);
        if (selectedEl) {
          // Use SVG attributes that will be preserved in serialization
          selectedEl.setAttribute("opacity", "1");
          selectedEl.setAttribute("visibility", "visible");
          // Remove display attribute to show the element
          selectedEl.removeAttribute("display");
        }
      }
    } else {
      // Handle other field types
      const el = field.svgElementId ? doc.getElementById(field.svgElementId) : null;
      if (!el) return;

      switch (field.type) {
        case "upload":
        case "file":
        case "sign":
        case "qrcode":
        case "barcode": {
          const hrefNS = "http://www.w3.org/1999/xlink";
          let isImageValue = typeof value === 'string' && (value.startsWith('data:image/') || value.startsWith('blob:') || value.includes('base64'));

          if (field.type === "qrcode" && !isImageValue) {
            if (value && value.trim() !== "") {
              value = generateQrDataUrlSync(value);
              isImageValue = true;
            }
          }

          if (field.type === "barcode") {
            const baked = typeof field.barcodeImage === "string" ? field.barcodeImage : "";
            const bakedIsImage = baked && (baked.startsWith("data:image/") || baked.startsWith("blob:") || baked.includes("base64"));
            const valueIsImage = typeof value === "string" && (value.startsWith("data:image/") || value.startsWith("blob:") || value.includes("base64"));

            if (bakedIsImage) {
              value = baked;
              isImageValue = true;
            } else if (valueIsImage) {
              isImageValue = true;
            } else if (value && value.trim() !== "") {
              const barcodeData = generateBarcodeDataUrlSync(String(value), field.symbology);
              if (barcodeData) {
                value = barcodeData;
                isImageValue = true;
              }
            }
          }

          // Only update href if it is an image value
          if (isImageValue && value && value.trim() !== "") {
            let targetEl: Element = el;
            const tagName = el.tagName.toLowerCase();
            if (tagName === "use") {
              const hrefAttr = el.getAttribute("href") || el.getAttributeNS(hrefNS, "href") || "";
              if (hrefAttr.startsWith("#")) {
                const referencedId = hrefAttr.substring(1);
                const referencedEl = doc.getElementById(referencedId);
                if (referencedEl) {
                  targetEl = referencedEl as Element;
                }
              }
            }
            targetEl.setAttributeNS(hrefNS, "href", value);
            targetEl.setAttribute("href", value);
            if (field.type === "barcode") {
              const keepAspect = isFixedAspect(field.symbology);
              el.setAttribute("preserveAspectRatio", keepAspect ? "xMidYMid meet" : "none");
            }
          }
          applySvgImageFilter(doc, el, field);
          break;
        }
        case "hide": {
          // Toggle visibility based on checkbox state
          let isVisible = false;

          if (typeof value === 'boolean') {
            isVisible = value;
          } else if (typeof value === 'string') {
            const valueStr = value.toLowerCase();
            isVisible = valueStr === "true" || valueStr === "1";
          }

          el.setAttribute("opacity", isVisible ? "1" : "0");
          el.setAttribute("visibility", isVisible ? "visible" : "hidden");
          if (isVisible) {
            el.removeAttribute("display");
          } else {
            el.setAttribute("display", "none");
          }
          break;
        }
        default: {
          const tagName = el.tagName.toLowerCase();
          if (tagName === "image" || tagName === "use") {
            const isImageValue = typeof value === 'string' && (value.startsWith('data:image/') || value.startsWith('blob:') || value.includes('base64'));
            if (isImageValue && value && value.trim() !== "") {
              const hrefNS = "http://www.w3.org/1999/xlink";
              let targetEl: Element = el;
              if (tagName === "use") {
                const hrefAttr = el.getAttribute("href") || el.getAttributeNS(hrefNS, "href") || "";
                if (hrefAttr.startsWith("#")) {
                  const referencedEl = doc.getElementById(hrefAttr.substring(1));
                  if (referencedEl) targetEl = referencedEl as Element;
                }
              }
              targetEl.setAttributeNS(hrefNS, "href", value);
              targetEl.setAttribute("href", value);
            }
            applySvgImageFilter(doc, el, field);
            break;
          }
          const stringValue = value === null || value === undefined ? "" : String(value);
          const shouldSkipUpdate = !field.touched && stringValue === "";
          if (shouldSkipUpdate) {
            return;
          }
          el.textContent = stringValue;
        }
      }
    }
  });

  return new XMLSerializer().serializeToString(doc);
}

