import { useMemo } from "react";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Wand2, RotateCcw } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { SYMBOLOGIES, SYMBOLOGY_CATEGORIES } from "@/lib/utils/barcodeSymbologies";
import { getAutoBarcodeRowsFromSvgElements } from "@/lib/utils/barcodeAutoContent";
import QRCodeBuilder from "../IdEditor/QRCodeBuilder";
import type { SvgElement } from "@/lib/utils/parseSvgElements";

interface BarcodeSettingsProps {
  currentSymbologyCategory: string;
  handleBarcodeCategoryChange: (cat: string) => void;
  currentSymbology: string;
  handleSymbologyChange: (sym: string) => void;
  previewBarcodeRule: string;
  currentBarcodeRule: string;
  isBarcodeAuto: boolean;
  hasCustomBarcodeRule: boolean;
  handleToggleBarcodeAuto: (enabled: boolean) => void;
  handleResetBarcodeToAuto: () => void;
  handleBarcodeContentRuleChange: (rule: string) => void;
  allElements: SvgElement[];
  maxLength?: number;
  showGenBuilder: boolean;
  setShowGenBuilder: (open: boolean) => void;
  currentFieldValues: Record<string, string>;
  localElement: SvgElement;
}

export const BarcodeSettings = ({
  currentSymbologyCategory,
  handleBarcodeCategoryChange,
  currentSymbology,
  handleSymbologyChange,
  previewBarcodeRule,
  currentBarcodeRule,
  isBarcodeAuto,
  hasCustomBarcodeRule,
  handleToggleBarcodeAuto,
  handleResetBarcodeToAuto,
  handleBarcodeContentRuleChange,
  allElements,
  maxLength,
  showGenBuilder,
  setShowGenBuilder,
  currentFieldValues,
  localElement,
}: BarcodeSettingsProps) => {
  const autoSvgRows = useMemo(
    () => getAutoBarcodeRowsFromSvgElements(allElements, localElement.id),
    [allElements, localElement.id]
  );

  const isAutoFromSvg = isBarcodeAuto && !hasCustomBarcodeRule;

  return (
    <>
      <div className="space-y-2">
        <Label className="text-sm font-medium">Barcode Symbology</Label>
        <div className="grid grid-cols-2 gap-2">
          {/* Main type (category) — choose this first */}
          <Select value={currentSymbologyCategory} onValueChange={handleBarcodeCategoryChange}>
            <SelectTrigger className="w-full bg-white/10 border-white/20 text-white text-sm h-9">
              <SelectValue placeholder="Type" />
            </SelectTrigger>
            <SelectContent className="bg-black/95 border-white/20 text-white">
              {SYMBOLOGY_CATEGORIES.map((cat) => (
                <SelectItem key={cat} value={cat} className="text-sm">
                  {cat}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {/* Sub-type (specific symbology) within the chosen category */}
          <Select value={currentSymbology} onValueChange={handleSymbologyChange}>
            <SelectTrigger className="w-full bg-white/10 border-white/20 text-white text-sm h-9">
              <SelectValue placeholder="Symbology" />
            </SelectTrigger>
            <SelectContent className="bg-black/95 border-white/20 text-white max-h-64">
              {SYMBOLOGIES.filter((s) => s.category === currentSymbologyCategory).map((s) => (
                <SelectItem key={s.bcid} value={s.bcid} className="text-sm">
                  {s.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <p className="text-[11px] text-white/40">
          Stored as{" "}
          <span className="font-mono text-white/60">
            .barcode_{isBarcodeAuto ? "AUTO:" : ""}({currentSymbology})
          </span>
          .
        </p>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <Label className="text-sm font-medium">Barcode Content</Label>
          <div className="flex items-center gap-1.5">
            {hasCustomBarcodeRule && (
              <button
                type="button"
                onClick={handleResetBarcodeToAuto}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] border bg-white/5 border-white/20 text-white/60 hover:bg-white/10 hover:text-white transition-colors"
                title="Clear custom override and auto-fill from editable SVG fields"
              >
                <RotateCcw className="w-2.5 h-2.5" />
                Reset to Auto
              </button>
            )}
            <button
              type="button"
              onClick={() => handleToggleBarcodeAuto(!isBarcodeAuto)}
              className={cn(
                "px-2.5 py-0.5 rounded-full text-[10px] font-medium border transition-colors",
                isAutoFromSvg
                  ? "bg-emerald-500/20 border-emerald-400 text-emerald-200"
                  : hasCustomBarcodeRule
                    ? "bg-purple-500/20 border-purple-400 text-purple-200"
                    : "bg-white/5 border-white/20 text-white/60 hover:bg-white/10"
              )}
              title="Automatically fill from all editable non-image fields in SVG order"
            >
              {isAutoFromSvg
                ? "Auto from SVG"
                : hasCustomBarcodeRule
                  ? isBarcodeAuto
                    ? "Custom (Auto)"
                    : "Custom"
                  : "Manual"}
            </button>
          </div>
        </div>
        <div className="flex gap-2">
          <Input
            value={previewBarcodeRule}
            readOnly
            placeholder={
              isAutoFromSvg
                ? `Auto from SVG (${autoSvgRows.length} editable ${autoSvgRows.length === 1 ? "field" : "fields"})`
                : "Manual input, or open Builder…"
            }
            className="bg-white/5 text-white/60 font-mono text-xs border-white/20 focus-visible:ring-0"
          />
          <QRCodeBuilder
            value={currentBarcodeRule}
            onChange={handleBarcodeContentRuleChange}
            allElements={allElements}
            maxLength={maxLength}
            open={showGenBuilder}
            onOpenChange={setShowGenBuilder}
            currentFieldValues={currentFieldValues}
            defaultTextContent={localElement.innerText || ""}
            barcodeSymbology={currentSymbology}
            autoPrefillRows={!hasCustomBarcodeRule ? autoSvgRows : undefined}
            trigger={
              <Button
                variant="outline"
                className="shrink-0 bg-white/5 border-white/20 hover:bg-white/10 gap-2 rounded-full"
              >
                <Wand2 className="w-3.5 h-3.5 text-purple-400" />
                <span className="text-xs">{hasCustomBarcodeRule ? "Edit Override" : "Override"}</span>
              </Button>
            }
          />
        </div>
        <p className="text-[11px] text-white/40">
          {isAutoFromSvg
            ? `Auto-filling live from ${autoSvgRows.length} editable SVG ${autoSvgRows.length === 1 ? "field" : "fields"} in SVG order (images skipped). Click Override to remove or add lines.`
            : hasCustomBarcodeRule
              ? "Using a custom override rule. Click Reset to Auto to follow the SVG fields automatically again."
              : "Manual mode: user enters barcode text directly, or toggle Auto from SVG."}
        </p>
      </div>
    </>
  );
};
