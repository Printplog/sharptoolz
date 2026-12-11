import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";
import type { SvgElement } from "@/lib/utils/parseSvgElements";

interface ImageFilterSettingsProps {
  element: SvgElement;
  onChange: (updates: Partial<SvgElement>) => void;
}

const ID_SPLIT = /\.(?![^(]*\))/g;

function readFilterState(parts: string[], prefix: "grayscale" | "invert") {
  const part = parts.find((p) => p === prefix || p.startsWith(`${prefix}_`));
  if (!part) return { enabled: false, intensity: 100 };
  if (part === prefix) return { enabled: true, intensity: 100 };
  const parsed = parseInt(part.slice(prefix.length + 1), 10);
  return {
    enabled: true,
    intensity: Number.isNaN(parsed) ? 100 : Math.max(0, Math.min(100, parsed)),
  };
}

function writeFilterState(
  element: SvgElement,
  prefix: "grayscale" | "invert",
  enabled: boolean,
  intensity: number
): Partial<SvgElement> {
  const id = element.id || element.attributes.id || "";
  const parts = id.split(ID_SPLIT).filter(Boolean);
  const baseId = parts[0] || id || "Image";
  const rest = parts.slice(1).filter((p) => p !== prefix && !p.startsWith(`${prefix}_`));

  if (enabled) {
    // Ensure bare elements get `.fixed` so the resulting ID is valid DSL
    if (rest.length === 0) {
      rest.push("fixed");
    }
    const clamped = Math.max(0, Math.min(100, Math.round(intensity)));
    const token = clamped === 100 ? prefix : `${prefix}_${clamped}`;

    // Keep `.track_` / `.showIf_` after filter modifiers
    const lateIdx = rest.findIndex(
      (p) => p.startsWith("track_") || p.startsWith("showIf_")
    );
    if (lateIdx === -1) {
      rest.push(token);
    } else {
      rest.splice(lateIdx, 0, token);
    }
  }

  const newId = rest.length > 0 ? `${baseId}.${rest.join(".")}` : baseId;
  return { id: newId, attributes: { ...element.attributes, id: newId } };
}

export function ImageFilterSettings({ element, onChange }: ImageFilterSettingsProps) {
  const id = element.id || element.attributes.id || "";
  const parts = id.split(ID_SPLIT).filter(Boolean);
  const isImageLike =
    element.tag === "image" ||
    element.tag === "use" ||
    parts.some(
      (p) =>
        p === "upload" ||
        p === "file" ||
        p === "fixed" ||
        p.startsWith("depends_")
    );

  if (!isImageLike) return null;

  const gs = readFilterState(parts, "grayscale");
  const inv = readFilterState(parts, "invert");

  return (
    <div className="space-y-3 border-t border-white/10 pt-3 mt-3">
      <div className="text-xs font-medium text-white/70">Image Filters</div>

      {/* Grayscale toggle + intensity */}
      <div className="space-y-2 rounded-lg border border-white/10 bg-white/[0.03] p-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <Label className="text-xs font-medium text-white">Grayscale</Label>
            <p className="text-[10px] text-white/40">Black & white (`.grayscale`)</p>
          </div>
          <button
            type="button"
            onClick={() => onChange(writeFilterState(element, "grayscale", !gs.enabled, gs.intensity))}
            className={cn(
              "px-2.5 py-0.5 rounded-full text-[10px] font-medium border transition-colors",
              gs.enabled
                ? "bg-emerald-500/20 border-emerald-400 text-emerald-200"
                : "bg-white/5 border-white/20 text-white/60 hover:bg-white/10"
            )}
          >
            {gs.enabled ? `${gs.intensity}%` : "Off"}
          </button>
        </div>
        {gs.enabled && (
          <Slider
            value={[gs.intensity]}
            min={10}
            max={100}
            step={5}
            onValueChange={([val]) =>
              onChange(writeFilterState(element, "grayscale", true, val))
            }
          />
        )}
      </div>

      {/* Inverse B&W toggle + intensity */}
      <div className="space-y-2 rounded-lg border border-white/10 bg-white/[0.03] p-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <Label className="text-xs font-medium text-white">Inverse B&amp;W</Label>
            <p className="text-[10px] text-white/40">Negative / ghost portrait (`.invert`)</p>
          </div>
          <button
            type="button"
            onClick={() => onChange(writeFilterState(element, "invert", !inv.enabled, inv.intensity))}
            className={cn(
              "px-2.5 py-0.5 rounded-full text-[10px] font-medium border transition-colors",
              inv.enabled
                ? "bg-purple-500/20 border-purple-400 text-purple-200"
                : "bg-white/5 border-white/20 text-white/60 hover:bg-white/10"
            )}
          >
            {inv.enabled ? `${inv.intensity}%` : "Off"}
          </button>
        </div>
        {inv.enabled && (
          <Slider
            value={[inv.intensity]}
            min={10}
            max={100}
            step={5}
            onValueChange={([val]) =>
              onChange(writeFilterState(element, "invert", true, val))
            }
          />
        )}
      </div>
    </div>
  );
}
