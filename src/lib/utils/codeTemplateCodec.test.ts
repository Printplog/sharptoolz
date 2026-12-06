import { describe, it, expect } from "vitest";
import {
  dslToTemplateText,
  templateTextToDsl,
  lintTemplateText,
  renderTemplatePreview,
} from "./codeTemplateCodec";
import { generateValue } from "./fieldGenerator";
import { validateSvgId } from "./svgIdValidator";

describe("codeTemplateCodec", () => {
  it("round-trips long multi-line text with fields, dots, and underscores through the SVG ID DSL", () => {
    const template = "@\nANSI 636033\nDAC{{Given_Name}}\nDCS{{Surname}}\nURL: https://example.com/id_1\nCODE: {{rn[4]}}";
    const dsl = templateTextToDsl(template, true);

    expect(dsl.startsWith("AUTO:")).toBe(true);
    // Dots and underscores in static text must not break SVG ID validation
    expect(validateSvgId(`Back_PDF.barcode_${dsl}`).valid).toBe(true);

    // Round-trip back to editable template text
    expect(dslToTemplateText(dsl)).toBe(template);

    // Executing generateValue produces exact expected text
    const rendered = generateValue(dsl, { Given_Name: "RILEY", Surname: "DUCKMAN" });
    expect(rendered).toMatch(/^@\nANSI 636033\nDACRILEY\nDCSDUCKMAN\nURL: https:\/\/example\.com\/id_1\nCODE: \d{4}$/);
  });

  it("lints valid fields, unknown fields with typo suggestions, unclosed braces, and 1D newline warnings", () => {
    const fields = ["First_Name", "Last_Name", "Driver_License_No"];
    const text = "Name: {{First_Name}} {{Lats_Name}}\nID: {{Driver_License_No}}\nBroken: {{oops";

    const result = lintTemplateText(text, fields, "code128");

    expect(result.stats.fieldCount).toBe(3);
    expect(result.stats.errorCount).toBe(2); // Lats_Name + unclosed {{oops
    expect(result.stats.warningCount).toBe(1); // 1D barcode with newlines

    const typoDiag = result.diagnostics.find((d) => d.message.includes("Lats_Name"));
    expect(typoDiag?.suggestion).toBe("{{Last_Name}}");
    expect(typoDiag?.line).toBe(1);

    const unclosedDiag = result.diagnostics.find((d) => d.message.includes("Unclosed"));
    expect(unclosedDiag?.line).toBe(3);
  });

  it("renders live preview segments with resolved field values", () => {
    const text = "Hello {{First_Name}} ({{Missing_Field}})";
    const { renderedText, segments } = renderTemplatePreview(
      text,
      { First_Name: "John" },
      ["First_Name", "Missing_Field"]
    );

    expect(renderedText).toBe("Hello John ()");
    expect(segments.some((s) => s.type === "resolved" && s.text === "John")).toBe(true);
    expect(segments.some((s) => s.type === "empty" && s.fieldName === "Missing_Field")).toBe(true);
  });
});
