// Shared image filter utilities for .grayscale and .invert (inverse black & white).
//
// - Upload/file fields bake pixels on canvas via `applyImageFiltersToCanvas`.
// - Depends/fixed SVG elements inject SVG <filter> definitions via `applySvgImageFilter`
//   (preserving alpha transparency and working identically in browser & Chromium PDF/PNG).

import type { FormField } from "@/types";

export interface ImageFilterOptions {
  requiresGrayscale?: boolean;
  grayscaleIntensity?: number;
  requiresInvert?: boolean;
  invertIntensity?: number;
}

const SVG_NS = "http://www.w3.org/2000/svg";

/**
 * Bake grayscale and/or inverse black & white filters into a raster image data URL
 * on an offscreen canvas while preserving the original alpha channel.
 */
export function applyImageFiltersToCanvas(
  imageSrc: string,
  opts: ImageFilterOptions
): Promise<string> {
  const gsAlpha = opts.requiresGrayscale
    ? Math.max(0, Math.min(100, Number(opts.grayscaleIntensity ?? 100))) / 100
    : 0;
  const invAlpha = opts.requiresInvert
    ? Math.max(0, Math.min(100, Number(opts.invertIntensity ?? 100))) / 100
    : 0;

  if (gsAlpha === 0 && invAlpha === 0) {
    return Promise.resolve(imageSrc);
  }

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("2D context failed"));
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const data = imageData.data;

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const gray = 0.299 * r + 0.587 * g + 0.114 * b;

          if (invAlpha > 0) {
            // Inverse black & white: desaturate to luminance, then invert
            const inverted = 255 - gray;
            const out = gray + (inverted - gray) * invAlpha;
            data[i] = out;
            data[i + 1] = out;
            data[i + 2] = out;
          } else {
            data[i] = r + (gray - r) * gsAlpha;
            data[i + 1] = g + (gray - g) * gsAlpha;
            data[i + 2] = b + (gray - b) * gsAlpha;
          }
        }

        ctx.putImageData(imageData, 0, 0);
        resolve(canvas.toDataURL("image/png"));
      } catch (e) {
        reject(e);
      }
    };
    img.onerror = () => reject(new Error("Image load failed"));
    img.src = imageSrc;
  });
}

/**
 * Inject and attach an SVG `<filter>` for `.grayscale` / `.invert` on
 * `dependsOn` and `.fixed` SVG elements (runs client-side identically to `svg_updater.py`).
 */
export function applySvgImageFilter(
  doc: Document,
  el: Element,
  field: Pick<FormField, "id" | "type" | "dependsOn" | "requiresGrayscale" | "grayscaleIntensity" | "requiresInvert" | "invertIntensity">
): void {
  const fieldType = (field.type || "").toLowerCase();
  if (!field.dependsOn && fieldType !== "fixed") return;

  const gsAlpha = field.requiresGrayscale
    ? Math.max(0, Math.min(100, Number(field.grayscaleIntensity ?? 100))) / 100
    : 0;
  const invAlpha = field.requiresInvert
    ? Math.max(0, Math.min(100, Number(field.invertIntensity ?? 100))) / 100
    : 0;

  if (gsAlpha === 0 && invAlpha === 0) return;

  let defs = doc.querySelector("defs");
  if (!defs) {
    defs = doc.createElementNS(SVG_NS, "defs");
    doc.documentElement.prepend(defs);
  }

  const safeId = field.id.replace(/[^a-zA-Z0-9]/g, "_");
  const filterId = invAlpha > 0 ? `_imgf_${safeId}` : `_gs_${safeId}`;

  if (!doc.getElementById(filterId)) {
    const filter = doc.createElementNS(SVG_NS, "filter");
    filter.setAttribute("id", filterId);

    const cm = doc.createElementNS(SVG_NS, "feColorMatrix");
    cm.setAttribute("type", "saturate");
    cm.setAttribute("values", invAlpha > 0 ? "0" : String(1 - gsAlpha));
    filter.appendChild(cm);

    if (invAlpha > 0) {
      const comp = doc.createElementNS(SVG_NS, "feComponentTransfer");
      const tableValues = `${Number(invAlpha.toFixed(4))} ${Number((1 - invAlpha).toFixed(4))}`;
      for (const ch of ["feFuncR", "feFuncG", "feFuncB"] as const) {
        const fn = doc.createElementNS(SVG_NS, ch);
        fn.setAttribute("type", "table");
        fn.setAttribute("tableValues", tableValues);
        comp.appendChild(fn);
      }
      filter.appendChild(comp);
    }

    defs.appendChild(filter);
  }

  el.setAttribute("filter", `url(#${filterId})`);
}
