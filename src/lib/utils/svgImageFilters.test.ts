import { describe, it, expect, vi } from "vitest";
import { validateSvgId } from "./svgIdValidator";
import parseSvgToFormFields from "./parseSvgToFormFields";
import updateSvgFromFormData from "./updateSvgFromFormData";
import updateSvgFromFormDataOptimized from "./updateSvgFromFormDataOptimized";
import type { FormField } from "@/types";

vi.mock("./barcodeGenerator", () => ({
  generateBarcodeDataUrlSync: (text: string) => `data:image/png;base64,mock_${text}`,
}));

describe(".invert extension — validator, parser, and SVG filter injection", () => {
  it("validates .invert and .invert_N on upload, file, fixed, depends_, and combined modifiers", () => {
    const validIds = [
      "Ghost.upload.invert",
      "Ghost.file.invert_80",
      "Ghost.fixed.invert",
      "Ghost.depends_Photo.invert",
      "Ghost.depends_Photo.invert_75.track_photo",
      "Ghost.upload.grayscale.invert",
      "Ghost.upload.invert.grayscale",
      "Ghost.upload.invert.editable",
      "Ghost.upload.invert.mask_Title",
      "Ghost.upload.invert.showIf_Type[ID]",
    ];

    for (const id of validIds) {
      const res = validateSvgId(id);
      expect(res.valid, `${id}: ${res.error}`).toBe(true);
    }

    expect(validateSvgId("Ghost.invert.depends_Photo").valid).toBe(false);

    const invalidIds = [
      "Ghost.invert",
      "Ghost.grayscale",
      "Ghost.upload.invert_",
      "Ghost.upload.invert_150",
      "Ghost.upload.invert_abc",
      "Ghost.upload.invert_-10",
      "Ghost.upload.grayscale_200",
      "Ghost.upload.invert.invert",
      "Ghost.upload.invert.invert_50",
      "Ghost.upload.invert_50.invert",
      "Ghost.upload.grayscale_50.grayscale",
      "Name.text.invert",
      "Name.text.editable.invert",
      "Name.text.editable.grayscale",
    ];
    for (const badId of invalidIds) {
      const res = validateSvgId(badId);
      expect(res.valid, `Expected invalid: ${badId}`).toBe(false);
      expect(res.error).toBeTruthy();
    }
  });

  it("parses .invert and .invert_N into FormField requiresInvert & invertIntensity", () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg">
      <image id="Photo.upload" href="a.png" />
      <image id="Ghost.depends_Photo.invert" href="a.png" />
      <image id="Art.fixed.invert_65" href="b.png" />
    </svg>`;

    const fields = parseSvgToFormFields(svg);
    const photo = fields.find((f) => f.id === "Photo");
    const ghost = fields.find((f) => f.id === "Ghost");
    const art = fields.find((f) => f.id === "Art");

    expect(photo?.requiresInvert).toBeUndefined();
    expect(ghost?.requiresInvert).toBe(true);
    expect(ghost?.invertIntensity).toBe(100);
    expect(art?.requiresInvert).toBe(true);
    expect(art?.invertIntensity).toBe(65);
  });

  it("injects grayscale + feComponentTransfer invert SVG filter on depends and fixed elements", () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100">
      <image id="Photo.upload" width="50" height="50" href="" />
      <image id="Ghost.depends_Photo.invert" width="50" height="50" href="" />
      <image id="Art.fixed.invert_80" width="50" height="50" href="art.png" />
    </svg>`;

    const fields: FormField[] = [
      {
        id: "Photo",
        name: "Photo",
        type: "upload",
        svgElementId: "Photo.upload",
        currentValue: "data:image/png;base64,abc",
        touched: true,
      },
      {
        id: "Ghost",
        name: "Ghost",
        type: "Ghost",
        dependsOn: "Photo",
        svgElementId: "Ghost.depends_Photo.invert",
        requiresInvert: true,
        invertIntensity: 100,
        currentValue: "",
      },
      {
        id: "Art",
        name: "Art",
        type: "fixed",
        svgElementId: "Art.fixed.invert_80",
        requiresInvert: true,
        invertIntensity: 80,
        currentValue: "",
      },
    ];

    const out = updateSvgFromFormData(svg, fields);
    expect(out).toContain("feColorMatrix");
    expect(out).toContain("feComponentTransfer");
    expect(out).toContain('tableValues="1 0"');
    expect(out).toContain('tableValues="0.8 0.2"');
    expect(out).toContain('filter="url(#_imgf_Ghost)"');
    expect(out).toContain('filter="url(#_imgf_Art)"');

    // Optimized updater also updates the dependent image and keeps its filter
    const optOut = updateSvgFromFormDataOptimized(svg, fields, ["Photo"]);
    expect(optOut).toContain('filter="url(#_imgf_Ghost)"');
    expect(optOut).toContain("feComponentTransfer");
  });

  it("does NOT double-invert upload fields with SVG filters or inherit invert from source", () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100">
      <image id="Photo.upload.invert" width="50" height="50" href="" />
      <image id="Copy.depends_Photo" width="50" height="50" href="" />
    </svg>`;

    const fields: FormField[] = [
      {
        id: "Photo",
        name: "Photo",
        type: "upload",
        svgElementId: "Photo.upload.invert",
        requiresInvert: true,
        invertIntensity: 100,
        currentValue: "data:image/png;base64,baked",
        touched: true,
      },
      {
        id: "Copy",
        name: "Copy",
        type: "Copy",
        dependsOn: "Photo",
        svgElementId: "Copy.depends_Photo",
        currentValue: "",
      },
    ];

    const out = updateSvgFromFormData(svg, fields);
    expect(out).not.toContain("feComponentTransfer");
    expect(out).not.toContain("filter=");
  });
});
