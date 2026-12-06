import { describe, it, expect } from "vitest";
import type { FormField } from "@/types";
import type { SvgElement } from "./parseSvgElements";
import {
  buildAutoBarcodeText,
  getAutoBarcodeRowsFromSvgElements,
  isAutoFromSvgBarcode,
} from "./barcodeAutoContent";
import { generateAutoFields } from "./fieldGenerator";
import { validateSvgId } from "./svgIdValidator";

const makeField = (overrides: Partial<FormField>): FormField => ({
  id: "Field",
  name: "Field",
  type: "text",
  defaultValue: "",
  currentValue: "",
  ...overrides,
});

describe("barcodeAutoContent", () => {
  it("recognizes Auto-from-SVG barcode and QR code fields", () => {
    expect(isAutoFromSvgBarcode({ type: "barcode", generationRule: "AUTO:" })).toBe(true);
    expect(isAutoFromSvgBarcode({ type: "qrcode", generationRule: "AUTO:" })).toBe(true);
    expect(isAutoFromSvgBarcode({ type: "barcode", generationRule: "AUTO:(dep_Name)" })).toBe(false);
    expect(isAutoFromSvgBarcode({ type: "qrcode", generationRule: "AUTO:(dep_Name)" })).toBe(false);
    expect(isAutoFromSvgBarcode({ type: "barcode", generationRule: undefined })).toBe(false);
    expect(isAutoFromSvgBarcode({ type: "qrcode", generationRule: undefined })).toBe(false);
  });

  it("builds multi-line Label: Value text in SVG order for 2D codes (PDF417)", () => {
    const fields: FormField[] = [
      makeField({ id: "First_Name", name: "First Name", currentValue: "John" }),
      makeField({ id: "Photo", name: "Photo", type: "upload", currentValue: "data:image/png;base64,abc" }),
      makeField({ id: "Last_Name", name: "Last Name", currentValue: "Doe" }),
      makeField({ id: "Signature", name: "Signature", type: "sign", currentValue: "data:image/png;base64,sig" }),
      makeField({ id: "Empty_Field", name: "Empty Field", currentValue: "" }),
      makeField({
        id: "State",
        name: "State",
        type: "select",
        currentValue: "AL",
        options: [{ value: "AL", label: "Alabama", displayText: "ALABAMA", svgElementId: "State.select_AL" }],
      }),
      makeField({ id: "Name_Copy", name: "Name Copy", dependsOn: "First_Name", currentValue: "John" }),
      makeField({ id: "Back_PDF", name: "Back PDF", type: "barcode", symbology: "pdf417", generationRule: "AUTO:" }),
    ];

    const text = buildAutoBarcodeText(fields, "pdf417", "Back_PDF");
    expect(text).toBe("First Name: John\nLast Name: Doe\nState: ALABAMA");
  });

  it("joins 1D linear codes (Code 128) on a single line with ' | '", () => {
    const fields: FormField[] = [
      makeField({ id: "DL_Number", name: "DL Number", currentValue: "12345678" }),
      makeField({ id: "Full_Name", name: "Full Name", currentValue: "Jane Smith" }),
      makeField({ id: "Top_Code", name: "Top Code", type: "barcode", symbology: "code128", generationRule: "AUTO:" }),
    ];

    const text = buildAutoBarcodeText(fields, "code128", "Top_Code");
    expect(text).toBe("DL Number: 12345678 | Full Name: Jane Smith");
  });

  it("skips fields whose showIf condition is not met and skips raw image data URLs", () => {
    const fields: FormField[] = [
      makeField({ id: "Type", name: "Type", currentValue: "Standard" }),
      makeField({
        id: "Extra_Note",
        name: "Extra Note",
        currentValue: "VIP Only",
        showIf: { fieldId: "Type", value: "VIP" },
      }),
      makeField({ id: "Sneaky_Image", name: "Sneaky Image", type: "text", currentValue: "data:image/jpeg;base64,xyz" }),
    ];

    expect(buildAutoBarcodeText(fields, "pdf417")).toBe("Type: Standard");
  });

  it("extracts ordered editable rows from raw SVG elements for Builder prefill", () => {
    const elements: SvgElement[] = [
      { id: "Background_Layer", tag: "g", attributes: {} },
      { id: "First_Name.text", tag: "text", attributes: {}, innerText: "John" },
      { id: "Photo.upload", tag: "image", attributes: {} },
      { id: "State.select_AL", tag: "text", attributes: {}, innerText: "AL" },
      { id: "State.select_NY", tag: "text", attributes: {}, innerText: "NY" },
      { id: "Last_Name.text", tag: "text", attributes: {}, innerText: "Doe" },
      { id: "Back_PDF.barcode_AUTO:(pdf417)", tag: "image", attributes: {} },
      { id: "QR.qrcode_(dep_First_Name)", tag: "image", attributes: {} },
    ];

    const rows = getAutoBarcodeRowsFromSvgElements(elements, "Back_PDF.barcode_AUTO:(pdf417)");
    expect(rows).toEqual([
      { label: "First Name", fieldId: "First_Name" },
      { label: "State", fieldId: "State" },
      { label: "Last Name", fieldId: "Last_Name" },
    ]);
  });

  it("generateAutoFields populates Auto-from-SVG barcodes and QR codes after other AUTO gen fields", () => {
    const fields: FormField[] = [
      makeField({ id: "First_Name", name: "First Name", currentValue: "Ada" }),
      makeField({ id: "DL_Number", name: "DL Number", type: "gen", generationRule: "AUTO:DL(rn[4])" }),
      makeField({ id: "PDF", name: "PDF", type: "barcode", symbology: "pdf417", generationRule: "AUTO:" }),
      makeField({ id: "QR", name: "QR", type: "qrcode", generationRule: "AUTO:" }),
    ];

    const updated = generateAutoFields(fields, false);
    const pdf = updated.find((f) => f.id === "PDF");
    const qr = updated.find((f) => f.id === "QR");
    expect(String(pdf?.currentValue)).toMatch(/^First Name: Ada\nDL Number: DL\d{4}$/);
    expect(String(qr?.currentValue)).toMatch(/^First Name: Ada\nDL Number: DL\d{4}$/);
  });

  it("skips image-backed select fields (e.g. Background or <image> style switchers) while keeping text selects", () => {
    const svgRaw = `<svg>
      <image id="Background.select_1" href="bg1.png" />
      <image id="Card_Style.select_Gold" href="gold.png" />
      <text id="Sex.select_Female">F</text>
      <text id="First_Name.text">John</text>
    </svg>`;
    const fields: FormField[] = [
      makeField({
        id: "Background",
        name: "Background",
        type: "select",
        currentValue: "1",
        svgElementId: "Background.select_1",
        options: [{ value: "1", label: "1", displayText: "1", svgElementId: "Background.select_1" }],
      }),
      makeField({
        id: "Card_Style",
        name: "Card Style",
        type: "select",
        currentValue: "Gold",
        svgElementId: "Card_Style.select_Gold",
        options: [{ value: "Gold", label: "Gold", displayText: "Gold", svgElementId: "Card_Style.select_Gold" }],
      }),
      makeField({
        id: "Sex",
        name: "Sex",
        type: "select",
        currentValue: "F",
        svgElementId: "Sex.select_Female",
        options: [{ value: "F", label: "Female", displayText: "F", svgElementId: "Sex.select_Female" }],
      }),
      makeField({ id: "First_Name", name: "First Name", currentValue: "John" }),
    ];

    expect(buildAutoBarcodeText(fields, "pdf417", undefined, svgRaw)).toBe("Sex: F\nFirst Name: John");

    const elements: SvgElement[] = [
      { id: "Background.select_1", tag: "image", attributes: {} },
      { id: "Card_Style.select_Gold", tag: "image", attributes: {} },
      { id: "Sex.select_Female", tag: "text", attributes: {}, innerText: "F" },
      { id: "First_Name.text", tag: "text", attributes: {}, innerText: "John" },
    ];
    expect(getAutoBarcodeRowsFromSvgElements(elements)).toEqual([
      { label: "Sex", fieldId: "Sex" },
      { label: "First Name", fieldId: "First_Name" },
    ]);
  });

  it("validates .barcode_AUTO:(pdf417), .barcode_AUTO:(code128), and .qrcode_AUTO: IDs", () => {
    expect(validateSvgId("Back_PDF.barcode_AUTO:(pdf417)").valid).toBe(true);
    expect(validateSvgId("Top_Bar.barcode_AUTO:(code128)").valid).toBe(true);
    expect(validateSvgId("My_QR.qrcode_AUTO:").valid).toBe(true);
  });
});
