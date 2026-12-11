// utils/parseSvgToFormFields.ts
import type { FormField, SelectOption } from "@/types";
import { parseBarcodeCarrier } from "./barcodeId";

const parseSvgToFormFields = (svgText: string): FormField[] => {
  const parser = new DOMParser();
  const svgDoc = parser.parseFromString(svgText, "image/svg+xml");
  const elements = Array.from(svgDoc.querySelectorAll("[id]"));

  const fieldsMap: Record<string, FormField> = {};
  const selectOptionsMap: Record<string, SelectOption[]> = {};

  for (const el of elements) {
    const id = el.getAttribute("id") || "";
    const textContent = el.textContent?.trim() || "";

    // Split on dots that are NOT inside parentheses
    const parts = id.split(/\.(?![^(]*\))/g);
    const baseId = parts[0];
    const name = baseId.replace(/_/g, " ");
    let type = "text";
    let max: number | undefined;
    let dateFormat: string | undefined;
    let maskSource: string | undefined;
    let generationRule: string | undefined;
    let symbology: string | undefined;
    let generationMode: string | undefined;
    let requiresGrayscale = false;
    let grayscaleIntensity: number | undefined;
    let requiresInvert = false;
    let invertIntensity: number | undefined;
    const svgElementId = id;

    // If it's a select option
    if (parts.some(p => p.startsWith("select_"))) {
      const selectPart = parts.find(p => p.startsWith("select_"))!;
      const value = selectPart.replace("select_", "");
      const isEditable = parts.includes("editable");
      
      const selectOption: SelectOption = {
        value,
        label: textContent || value.replace(/_/g, " "),
        svgElementId: id,
      };
      if (!selectOptionsMap[baseId]) selectOptionsMap[baseId] = [];
      selectOptionsMap[baseId].push(selectOption);

      // Initialize field if not exists to store extensions found on options
      if (!fieldsMap[baseId]) {
        fieldsMap[baseId] = {
          id: baseId,
          name,
          type: "select",
          svgElementId,
          defaultValue: "",
          currentValue: "",
        };
      }
      
      if (isEditable) {
        fieldsMap[baseId].editable = true;
      }

      continue; // we'll build this later when finalizing the map
    }

    for (const part of parts.slice(1)) {
      if (part === "grayscale") {
        requiresGrayscale = true;
        grayscaleIntensity = 100;
      } else if (part.startsWith("grayscale_")) {
        requiresGrayscale = true;
        const raw = part.slice("grayscale_".length);
        const parsed = parseInt(raw, 10);
        grayscaleIntensity = Number.isNaN(parsed) ? 100 : Math.max(0, Math.min(100, parsed));
      } else if (part === "invert") {
        requiresInvert = true;
        invertIntensity = 100;
      } else if (part.startsWith("invert_")) {
        requiresInvert = true;
        const raw = part.slice("invert_".length);
        const parsed = parseInt(raw, 10);
        invertIntensity = Number.isNaN(parsed) ? 100 : Math.max(0, Math.min(100, parsed));
      } else if (part.startsWith("mask_")) {
        maskSource = part.slice(5);
      } else if (part.startsWith("max_")) {
        max = parseInt(part.replace("max_", ""));
      } else if (part.startsWith("format_")) {
        // Extract format and replace underscores with spaces
        const rawFormat = part.replace("format_", "");
        dateFormat = rawFormat.replace(/_/g, " ");
      } else if (part.startsWith("gen_")) {
        type = "gen";
        generationRule = part.replace("gen_", "");
      } else if (part.startsWith("qrcode_")) {
        type = "qrcode";
        generationRule = part.replace("qrcode_", "");
      } else if (part.startsWith("barcode_")) {
        type = "barcode";
        // Single-carrier format: barcode_(symbology)(content rule), optional AUTO:
        const carrier = parseBarcodeCarrier(part.slice("barcode_".length));
        symbology = carrier.symbology || undefined;
        if (carrier.rule) {
          generationRule = (carrier.isAuto ? "AUTO:" : "") + carrier.rule;
        } else if (carrier.isAuto) {
          generationRule = "AUTO:";
        }
        if (carrier.isAuto) generationMode = "auto";
      } else if (
        [
          "text", "textarea", "checkbox", "date", "upload", "number",
          "email", "tel", "gen", "password", "range", "color", "file", "qrcode", "barcode", "fixed"
        ].includes(part)
        ) {
        // Only update type if it's currently the default 'text' or we're explicitly setting it to a specialized type.
        // We don't want a trailing '.text' or '.textarea' to overwrite '.qrcode_...' or '.gen_...'
        if (type === "text" || (part !== "text" && part !== "textarea")) {
          type = part;
        }
      }
    }

    if (type === "qrcode") {
      console.log(`[Parser] Found QR field: ${baseId}, rule: ${generationRule}`);
    }

    fieldsMap[baseId] = {
      id: baseId,
      name,
      type,
      svgElementId,
      defaultValue: type === "checkbox" ? false : textContent,
      currentValue: type === "checkbox" ? false : textContent,
      ...(maskSource ? { maskSource } : {}),
      ...(requiresGrayscale ? { requiresGrayscale: true as const, grayscaleIntensity: grayscaleIntensity ?? 100 } : {}),
      ...(requiresInvert ? { requiresInvert: true as const, invertIntensity: invertIntensity ?? 100 } : {}),
      ...(max ? { max } : {}),
      ...(dateFormat ? { dateFormat } : {}),
      ...(generationRule ? { generationRule } : {}),
      ...(generationMode ? { generationMode } : {}),
      ...(symbology ? { symbology } : {}),
    };
  }

  // Merge select options into form fields
  for (const id in selectOptionsMap) {
    if (!fieldsMap[id]) {
      fieldsMap[id] = {
        id,
        name: id.replace(/_/g, " "),
        type: "select",
        defaultValue: selectOptionsMap[id][0]?.value || "",
        currentValue: selectOptionsMap[id][0]?.value || "",
      };
    }
    
    fieldsMap[id].options = selectOptionsMap[id];
    // If we have options, it's definitely a select type
    fieldsMap[id].type = "select";
    
    if (!fieldsMap[id].currentValue && selectOptionsMap[id].length > 0) {
      fieldsMap[id].defaultValue = selectOptionsMap[id][0].value;
      fieldsMap[id].currentValue = selectOptionsMap[id][0].value;
    }
  }

  return Object.values(fieldsMap);
};

export default parseSvgToFormFields;
