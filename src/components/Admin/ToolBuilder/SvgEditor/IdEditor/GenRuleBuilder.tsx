import { useState, useMemo, useCallback, useRef, useEffect } from "react";
import { generateValue } from "@/lib/utils/fieldGenerator";
import type { SvgElement } from "@/lib/utils/parseSvgElements";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import {
  Copy,
  Trash2,
  Maximize2,
  Minimize2,
  SlidersHorizontal,
  Code2,
  FileText,
  Search,
  GripVertical,
  Sparkles,
  Check,
} from "lucide-react";
import { SortableList } from "@/components/ui/SortableList";
import { remapIndex } from "@/lib/utils/remapIndex";
import {
  dslToTemplateText,
  templateTextToDsl,
  lintTemplateText,
  renderTemplatePreview,
} from "@/lib/utils/codeTemplateCodec";
import {
  CodeTemplateEditor,
  FIELD_DRAG_MIME,
  type CodeTemplateEditorRef,
} from "./CodeTemplateEditor";

interface GenRuleBuilderProps {
  value: string;
  onChange: (value: string) => void;
  allElements?: SvgElement[];
  maxLength?: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trigger: React.ReactNode;
  currentFieldValues?: Record<string, string>; // Current field values from the page
  defaultTextContent?: string; // Default text content of the element
  isQr?: boolean; // If true, shows a QR code preview
  barcodeSymbology?: string; // If set, shows a live barcode preview for this bwip-js bcid
}

type RandomType = 'number' | 'letter' | 'both';
type RandomCase = 'uppercase' | 'lowercase' | 'mixed';

type PatternPart =
  | { type: 'static'; value: string }
  | { type: 'dep'; fieldName: string; extraction?: string }
  | { type: 'random'; randomType: RandomType; case?: RandomCase; count: number }
  | { type: 'repeat'; char: string; count: number }
  | { type: 'fill'; char: string }
  | { type: 'date'; format: string }
  | { type: 'env'; varName: string };

const clonePatternPart = (part: PatternPart): PatternPart => ({ ...part } as PatternPart);

import { QRCodeSVG } from 'qrcode.react';
import BarcodePreview from '@/components/ui/BarcodePreview';

export default function GenRuleBuilder({
  value,
  onChange,
  allElements = [],
  maxLength,
  open,
  onOpenChange,
  trigger,
  currentFieldValues = {},
  defaultTextContent,
  isQr = false,
  barcodeSymbology,
}: GenRuleBuilderProps) {
  const [isAuto, setIsAuto] = useState<boolean>(() => value?.startsWith("AUTO:") || false);
  // Strip AUTO: prefix before parsing to avoid showing it as a rule
  const patternWithoutAuto = value?.startsWith("AUTO:") ? value.substring(5) : value;
  const [parts, setParts] = useState<PatternPart[]>(() => parsePattern(patternWithoutAuto || ""));
  const [templateText, setTemplateText] = useState<string>(() => dslToTemplateText(value || ""));
  const [builderMode, setBuilderMode] = useState<"ui" | "editor">("ui");
  const [activeEditorTab, setActiveEditorTab] = useState<"edit" | "text">("edit");
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [fieldSearch, setFieldSearch] = useState<string>("");
  const [copiedPreview, setCopiedPreview] = useState<boolean>(false);
  const editorRef = useRef<CodeTemplateEditorRef>(null);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [countInputs, setCountInputs] = useState<Record<number, string>>({});
  const [sampleInputs, setSampleInputs] = useState<Record<string, string>>({});
  const inputRef = useRef<HTMLInputElement>(null);

  // Reset parts when value changes externally or dialog opens/closes
  useEffect(() => {
    if (!open) {
      const patternWithoutAuto = value?.startsWith("AUTO:") ? value.substring(5) : value;
      setParts(parsePattern(patternWithoutAuto || ""));
      setTemplateText(dslToTemplateText(value || ""));
      setCountInputs({}); // Clear count inputs when dialog closes
      setIsAuto(value?.startsWith("AUTO:") || false);
      setBuilderMode("ui");
      setActiveEditorTab("edit");
    }
  }, [value, open]);

  // Extract all base IDs for dependency suggestions
  const availableFields = useMemo(() => {
    const fields = new Set<string>();
    allElements.forEach(el => {
      if (el.id) {
        const firstDotIndex = el.id.indexOf(".");
        if (firstDotIndex > 0) {
          const baseId = el.id.substring(0, firstDotIndex);
          fields.add(baseId);
        }
      }
    });
    return Array.from(fields).sort();
  }, [allElements]);

  const filteredFields = useMemo(() => {
    const q = fieldSearch.trim().toLowerCase();
    if (!q) return availableFields;
    return availableFields.filter(
      (f) => f.toLowerCase().includes(q) || f.replace(/_/g, " ").toLowerCase().includes(q)
    );
  }, [availableFields, fieldSearch]);

  const previewFieldsMap = useMemo(() => {
    const map: Record<string, string> = {};
    availableFields.forEach((field) => {
      if (sampleInputs[field] !== undefined) {
        map[field] = sampleInputs[field];
      } else if (currentFieldValues[field] !== undefined) {
        map[field] = String(currentFieldValues[field]);
      } else {
        map[field] = `Sample_${field}`;
      }
    });
    return map;
  }, [availableFields, currentFieldValues, sampleInputs]);

  const templateLint = useMemo(
    () => lintTemplateText(templateText, availableFields),
    [templateText, availableFields]
  );

  const templatePreview = useMemo(
    () => renderTemplatePreview(templateText, previewFieldsMap, availableFields),
    [templateText, previewFieldsMap, availableFields]
  );

  // Generate preview using current field values
  const preview = useMemo(() => {
    try {
      const basePattern = buildPattern(parts);
      const pattern = isAuto ? `AUTO:${basePattern}` : basePattern;
      return generateValue(pattern, previewFieldsMap, maxLength);
    } catch (error) {
      return `Error: ${error instanceof Error ? error.message : 'Invalid pattern'}`;
    }
  }, [parts, previewFieldsMap, maxLength, isAuto]);

  const switchMode = useCallback((nextMode: "ui" | "editor") => {
    if (nextMode === builderMode) return;
    if (nextMode === "editor") {
      setTemplateText(dslToTemplateText(buildPattern(parts)));
    } else {
      const compiled = templateTextToDsl(templateText, false);
      setParts(parsePattern(compiled));
      setCountInputs({});
    }
    setBuilderMode(nextMode);
  }, [builderMode, parts, templateText]);

  const QUICK_TOKENS = [
    { label: "Random Digits (6)", token: "{{rn[6]}}" },
    { label: "Random Uppercase (4)", token: "{{ru[4]}}" },
    { label: "Current Date", token: "{{date[YYYY-MM-DD]}}" },
    { label: "Current Year", token: "{{env_YEAR}}" },
  ];

  const handleAddPart = useCallback((type: PatternPart['type']) => {
    const newPart: PatternPart =
      type === 'static' ? { type: 'static', value: '' }
        : type === 'dep' ? { type: 'dep', fieldName: '' }
          : type === 'random' ? { type: 'random', randomType: 'number', count: 1 }
            : type === 'repeat' ? { type: 'repeat', char: '', count: 1 }
              : type === 'fill' ? { type: 'fill', char: '' }
                : type === 'date' ? { type: 'date', format: 'YYYY-MM-DD' }
                  : { type: 'env', varName: 'YEAR' };

    const newParts = [...parts, newPart];
    setParts(newParts);
    setEditingIndex(newParts.length - 1);
  }, [parts]);

  const handleUpdatePart = useCallback((index: number, updates: Partial<PatternPart>) => {
    setParts(parts.map((p, i) => i === index ? { ...p, ...updates } as PatternPart : p));
  }, [parts]);

  const handleRemovePart = useCallback((index: number) => {
    setParts(parts.filter((_, i) => i !== index));
    // Clean up count inputs for removed and shifted indices
    setCountInputs(prev => {
      const next = { ...prev };
      delete next[index];
      // Shift indices for items after the removed one
      Object.keys(next).forEach(key => {
        const idx = parseInt(key);
        if (idx > index) {
          next[idx - 1] = next[idx];
          delete next[idx];
        }
      });
      return next;
    });
    if (editingIndex === index) {
      setEditingIndex(null);
    } else if (editingIndex !== null && editingIndex > index) {
      setEditingIndex(editingIndex - 1);
    }
  }, [parts, editingIndex]);

  const handleReorderParts = useCallback((reordered: PatternPart[], from: number, to: number) => {
    setParts(reordered);
    // countInputs and editingIndex are keyed by position, so they have to
    // travel with their row or they'd start editing a different part.
    setCountInputs(prev => {
      const next: Record<number, string> = {};
      Object.entries(prev).forEach(([key, value]) => {
        next[remapIndex(Number(key), from, to)] = value;
      });
      return next;
    });
    setEditingIndex(prev => (prev === null ? null : remapIndex(prev, from, to)));
  }, []);

  const handleDuplicatePart = useCallback((index: number) => {
    const part = parts[index];
    if (!part) return;

    const newParts = [
      ...parts.slice(0, index + 1),
      clonePatternPart(part),
      ...parts.slice(index + 1),
    ];
    setParts(newParts);
    setEditingIndex(index + 1);
    setCountInputs({});
  }, [parts]);

  const handleApply = useCallback(() => {
    if (builderMode === "editor") {
      onChange(templateTextToDsl(templateText, isAuto));
      onOpenChange(false);
      return;
    }
    const basePattern = buildPattern(parts);
    const finalPattern = isAuto ? `AUTO:${basePattern}` : basePattern;
    onChange(finalPattern);
    onOpenChange(false);
  }, [builderMode, templateText, parts, isAuto, onChange, onOpenChange]);

  const handleCancel = useCallback(() => {
    // Strip AUTO: prefix before parsing to avoid showing it as a rule
    const patternWithoutAuto = value?.startsWith("AUTO:") ? value.substring(5) : value;
    setParts(parsePattern(patternWithoutAuto || "")); // Reset to original value
    setTemplateText(dslToTemplateText(value || ""));
    onOpenChange(false);
  }, [value, onOpenChange]);

  const handleCopyPreview = () => {
    const textToCopy = builderMode === "editor" ? templatePreview.renderedText : preview;
    if (!textToCopy) return;
    navigator.clipboard?.writeText(textToCopy);
    setCopiedPreview(true);
    setTimeout(() => setCopiedPreview(false), 1500);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        {trigger}
      </DialogTrigger>
      <DialogContent
        className={cn(
          "bg-[#090b10]/98 backdrop-blur-md border-white/15 text-white p-0 gap-0 flex flex-col overflow-hidden transition-all duration-200",
          isFullscreen
            ? "w-[98vw] max-w-[98vw] sm:max-w-[98vw] h-[96vh] rounded-xl"
            : "w-[92vw] max-w-5xl sm:max-w-5xl h-[82vh] rounded-2xl"
        )}
      >
        {/* Top Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-white/10 shrink-0 pr-12">
          <div className="flex items-center gap-3 min-w-0 flex-wrap">
            <DialogTitle className="text-sm font-semibold text-white truncate">
              Generation Rule Builder
            </DialogTitle>
            {defaultTextContent && (
              <div className="text-xs text-white/50 flex items-center gap-1.5 min-w-0">
                <span>Default:</span>
                <span className="font-mono text-white/80 bg-white/5 px-2 py-0.5 rounded border border-white/10 truncate max-w-[260px]">
                  {defaultTextContent}
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            {/* Mode Switch: UI Builder first (default), Template Editor second */}
            <div className="inline-flex rounded-full bg-white/5 border border-white/10 p-0.5">
              <button
                type="button"
                onClick={() => switchMode("ui")}
                className={cn(
                  "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors",
                  builderMode === "ui"
                    ? "bg-white/15 text-white"
                    : "text-white/50 hover:text-white/80"
                )}
              >
                <SlidersHorizontal className="w-3 h-3" />
                UI Builder
              </button>
              <button
                type="button"
                onClick={() => switchMode("editor")}
                className={cn(
                  "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors",
                  builderMode === "editor"
                    ? "bg-white/15 text-white"
                    : "text-white/50 hover:text-white/80"
                )}
              >
                <Code2 className="w-3 h-3" />
                Template
              </button>
            </div>

            <button
              type="button"
              onClick={() => setIsAuto((prev) => !prev)}
              className={cn(
                "px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors",
                isAuto
                  ? "bg-emerald-500/20 border-emerald-400 text-emerald-200"
                  : "bg-white/5 border-white/20 text-white/60 hover:bg-white/10"
              )}
              title="When enabled, this gen field will be auto-generated before save (AUTO: prefix)."
            >
              AUTO
            </button>

            <button
              type="button"
              onClick={() => setIsFullscreen((prev) => !prev)}
              className="w-7 h-7 inline-flex items-center justify-center rounded-full bg-white/5 border border-white/15 text-white/60 hover:text-white hover:bg-white/10 transition-colors"
              title={isFullscreen ? "Exit fullscreen" : "Expand to fullscreen"}
            >
              {isFullscreen ? (
                <Minimize2 className="w-3.5 h-3.5" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        {builderMode === "ui" ? (
          <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
            {/* Cheatsheet Collapsible */}
            <div className="px-5 py-2 shrink-0 border-b border-white/10 bg-white/[0.01]">
              <details className="group">
                <summary className="text-[11px] text-white/50 cursor-pointer hover:text-white/80 transition-colors list-none flex items-center gap-1.5 select-none">
                  <span className="group-open:rotate-90 transition-transform">▸</span>
                  <span>Syntax Cheatsheet</span>
                </summary>
                <div className="mt-2 text-[11px] text-white/60 grid grid-cols-2 md:grid-cols-3 gap-x-4 gap-y-1 p-2.5 bg-white/5 rounded-lg border border-white/10">
                  <div><span className="text-blue-300 font-mono">rn[5]</span> - 5 random numbers</div>
                  <div><span className="text-green-300 font-mono">rc[5]</span> - 5 random chars (mixed)</div>
                  <div><span className="text-green-300 font-mono">ru[5]</span> - 5 random chars (UPPER)</div>
                  <div><span className="text-green-300 font-mono">rl[5]</span> - 5 random chars (lower)</div>
                  <div><span className="text-purple-300 font-mono">dep_ID</span> - Value from field ID</div>
                  <div><span className="text-purple-300 font-mono">dep_ID[w1]</span> - 1st word from field</div>
                  <div><span className="text-orange-300 font-mono">A[5]</span> - Repeat 'A' 5 times</div>
                  <div><span className="text-yellow-300 font-mono">&lt;[fill]</span> - Fill remaining space</div>
                  <div><span className="text-cyan-300 font-mono">date[YYYY-MM-DD]</span> - Current date</div>
                  <div><span className="text-pink-300 font-mono">env_YEAR</span> - Env variable</div>
                </div>
              </details>
            </div>

            {/* Two Column UI Builder Layout */}
            <div className="flex flex-1 min-h-0 p-5 gap-5 overflow-hidden">
              {/* Left Section - Rules */}
              <div className="flex-1 flex flex-col min-w-0">
                <div className="text-[11px] font-semibold text-white/40 uppercase tracking-wider mb-2 shrink-0">Rules</div>
                <div className="flex-1 overflow-y-auto space-y-2 pr-2 custom-scrollbar">
              {parts.length === 0 ? (
                <div className="text-white/40 text-sm text-center py-4">No parts yet. Click buttons to add.</div>
              ) : (
                <SortableList
                  items={parts}
                  onReorder={handleReorderParts}
                  rowClassName="p-2 rounded-md border border-white/10 bg-white/5"
                >
                  {(part, index) => (
                  <div className="flex items-start gap-2">
                    <div className="flex-1 min-w-0">
                      {part.type === 'static' && (
                        <input
                          ref={index === editingIndex ? inputRef : null}
                          type="text"
                          value={part.value}
                          onChange={(e) => handleUpdatePart(index, { value: e.target.value })}
                          onFocus={() => setEditingIndex(index)}
                          placeholder="Static text"
                          className="w-full px-2 py-1 rounded border border-white/20 bg-white/10 text-white text-sm placeholder:text-white/40 focus:outline-none focus:ring-0 focus:border-white/40"
                        />
                      )}

                      {part.type === 'dep' && (
                        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] gap-2">
                          <Select
                            value={part.fieldName}
                            onValueChange={(value) => handleUpdatePart(index, { fieldName: value })}
                          >
                            <SelectTrigger className="col-span-2 w-full min-w-0 h-8 text-xs bg-white/10 border-white/20 text-white focus:ring-0 focus:border-white/40 [&>span]:truncate">
                              <SelectValue placeholder="Select field..." />
                            </SelectTrigger>
                            <SelectContent className="bg-black/95 border-white/20 z-[101]">
                              {availableFields.map(field => (
                                <SelectItem key={field} value={field} className="text-white">
                                  {field}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <input
                            type="text"
                            value={part.extraction || ''}
                            onChange={(e) => handleUpdatePart(index, { extraction: e.target.value })}
                            placeholder="w1, ch1-4"
                            aria-label="Reference extraction"
                            className="w-full min-w-0 h-8 px-2 py-1 rounded border border-white/20 bg-white/10 text-white text-xs placeholder:text-white/40 focus:outline-none focus:ring-0 focus:border-white/40"
                          />
                        </div>
                      )}

                      {part.type === 'random' && (
                        <div className="flex flex-col gap-1">
                          <div className="flex gap-1">
                            <Select
                              value={part.randomType}
                              onValueChange={(value) => {
                                const updates: Partial<PatternPart> = { randomType: value as RandomType };
                                // Reset case if switching to number
                                if (value === 'number') {
                                  updates.case = undefined;
                                } else if (!part.case) {
                                  // Default to mixed if no case set
                                  updates.case = 'mixed';
                                }
                                handleUpdatePart(index, updates);
                              }}
                            >
                              <SelectTrigger className="flex-1 h-8 text-xs bg-white/10 border-white/20 text-white focus:ring-0 focus:border-white/40">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent className="bg-black/95 border-white/20 z-[101]">
                                <SelectItem value="number" className="text-white">Number</SelectItem>
                                <SelectItem value="letter" className="text-white">Letter</SelectItem>
                                <SelectItem value="both" className="text-white">Both</SelectItem>
                              </SelectContent>
                            </Select>
                            {(part.randomType === 'letter' || part.randomType === 'both') && (
                              <Select
                                value={part.case || 'mixed'}
                                onValueChange={(value) => handleUpdatePart(index, { case: value as RandomCase })}
                              >
                                <SelectTrigger className="w-24 h-8 text-xs bg-white/10 border-white/20 text-white focus:ring-0 focus:border-white/40">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent className="bg-black/95 border-white/20 z-[101]">
                                  <SelectItem value="uppercase" className="text-white">Uppercase</SelectItem>
                                  <SelectItem value="lowercase" className="text-white">Lowercase</SelectItem>
                                  <SelectItem value="mixed" className="text-white">Mixed</SelectItem>
                                </SelectContent>
                              </Select>
                            )}
                          </div>
                          <input
                            type="text"
                            value={countInputs[index] !== undefined ? countInputs[index] : part.count.toString()}
                            onChange={(e) => {
                              const inputValue = e.target.value;
                              // Update local state to allow empty string
                              setCountInputs(prev => ({ ...prev, [index]: inputValue }));

                              // Only update part if it's a valid positive integer
                              if (inputValue === '') {
                                return; // Allow empty temporarily
                              }
                              const num = parseInt(inputValue);
                              if (!isNaN(num) && num > 0) {
                                handleUpdatePart(index, { count: num });
                              }
                            }}
                            onBlur={(e) => {
                              const inputValue = e.target.value;
                              const num = parseInt(inputValue);
                              // Ensure at least 1 on blur if empty or invalid
                              if (isNaN(num) || num < 1) {
                                handleUpdatePart(index, { count: 1 });
                                setCountInputs(prev => {
                                  const next = { ...prev };
                                  delete next[index];
                                  return next;
                                });
                              } else {
                                // Clear local state if valid
                                setCountInputs(prev => {
                                  const next = { ...prev };
                                  delete next[index];
                                  return next;
                                });
                              }
                            }}
                            onFocus={() => {
                              // Initialize local state with current value when focused
                              if (countInputs[index] === undefined) {
                                setCountInputs(prev => ({ ...prev, [index]: part.count.toString() }));
                              }
                            }}
                            placeholder="Count"
                            className="w-full px-2 py-1 rounded border border-white/20 bg-white/10 text-white text-sm placeholder:text-white/40 focus:outline-none focus:ring-0 focus:border-white/40"
                          />
                        </div>
                      )}

                      {part.type === 'repeat' && (
                        <div className="flex gap-1 min-w-0">
                          <input
                            type="text"
                            value={part.char}
                            onChange={(e) => handleUpdatePart(index, { char: e.target.value })}
                            placeholder="Character(s)"
                            className="w-24 px-2 py-1 rounded border border-white/20 bg-white/10 text-white text-sm placeholder:text-white/40 focus:outline-none focus:ring-0 focus:border-white/40 shrink-0"
                          />
                          <input
                            type="text"
                            value={countInputs[index] !== undefined ? countInputs[index] : part.count.toString()}
                            onChange={(e) => {
                              const inputValue = e.target.value;
                              // Update local state to allow empty string
                              setCountInputs(prev => ({ ...prev, [index]: inputValue }));

                              // Only update part if it's a valid positive integer
                              if (inputValue === '') {
                                return; // Allow empty temporarily
                              }
                              const num = parseInt(inputValue);
                              if (!isNaN(num) && num > 0) {
                                handleUpdatePart(index, { count: num });
                              }
                            }}
                            onBlur={(e) => {
                              const inputValue = e.target.value;
                              const num = parseInt(inputValue);
                              // Ensure at least 1 on blur if empty or invalid
                              if (isNaN(num) || num < 1) {
                                handleUpdatePart(index, { count: 1 });
                                setCountInputs(prev => {
                                  const next = { ...prev };
                                  delete next[index];
                                  return next;
                                });
                              } else {
                                // Clear local state if valid
                                setCountInputs(prev => {
                                  const next = { ...prev };
                                  delete next[index];
                                  return next;
                                });
                              }
                            }}
                            onFocus={() => {
                              // Initialize local state with current value when focused
                              if (countInputs[index] === undefined) {
                                setCountInputs(prev => ({ ...prev, [index]: part.count.toString() }));
                              }
                            }}
                            placeholder="Count"
                            className="flex-1 min-w-0 px-2 py-1 rounded border border-white/20 bg-white/10 text-white text-sm placeholder:text-white/40 focus:outline-none focus:ring-0 focus:border-white/40"
                          />
                        </div>
                      )}

                      {part.type === 'fill' && (
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={part.char}
                            onChange={(e) => handleUpdatePart(index, { char: e.target.value })}
                            placeholder="Fill character(s)"
                            className="flex-1 px-2 py-1 rounded border border-white/20 bg-white/10 text-white text-sm placeholder:text-white/40 focus:outline-none focus:ring-0 focus:border-white/40"
                          />
                          <span className="text-white/60 text-xs whitespace-nowrap">[fill to max]</span>
                        </div>
                      )}

                      {part.type === 'date' && (
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={part.format}
                            onChange={(e) => handleUpdatePart(index, { format: e.target.value })}
                            placeholder="YYYY-MM-DD"
                            className="flex-1 px-2 py-1 rounded border border-white/20 bg-white/10 text-white text-sm placeholder:text-white/40 focus:outline-none focus:ring-0 focus:border-white/40"
                          />
                          <span className="text-white/60 text-xs whitespace-nowrap">[date]</span>
                        </div>
                      )}

                      {part.type === 'env' && (
                        <div className="flex items-center gap-2">
                          <Select
                            value={part.varName}
                            onValueChange={(value) => handleUpdatePart(index, { varName: value })}
                          >
                            <SelectTrigger className="flex-1 h-8 text-xs bg-white/10 border-white/20 text-white focus:ring-0 focus:border-white/40">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent className="bg-black/95 border-white/20 z-[101]">
                              <SelectItem value="PLATFORM" className="text-white">Platform Name</SelectItem>
                              <SelectItem value="YEAR" className="text-white">Current Year</SelectItem>
                              <SelectItem value="USER_ID" className="text-white">User ID</SelectItem>
                            </SelectContent>
                          </Select>
                          <span className="text-white/60 text-xs whitespace-nowrap">[env]</span>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleDuplicatePart(index)}
                        className="w-8 h-8 bg-white/5 hover:bg-white/10 text-white/50 hover:text-primary border border-white/10 hover:border-primary/30 rounded-full transition-colors flex items-center justify-center"
                        title="Duplicate this part"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemovePart(index)}
                        className="w-8 h-8 bg-red-500/20 hover:bg-red-500/30 text-red-400 hover:text-red-300 border border-red-500/30 hover:border-red-500/50 rounded-full transition-colors flex items-center justify-center"
                        title="Remove this part"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  )}
                </SortableList>
              )}
            </div>
          </div>

          {/* Right Section - Preview & Buttons */}
          <div className="w-[340px] flex flex-col gap-3 shrink-0 border-l border-white/10 pl-5 overflow-y-auto custom-scrollbar">
            {/* Preview & Playground */}
            <div className="flex flex-col shrink-0">
              <div className="text-[11px] font-semibold text-white/40 mb-2 shrink-0">Preview</div>
              <div className="p-3 rounded-xl border border-white/20 bg-white/5 flex flex-col gap-3">
                <div className="flex flex-col gap-1.5">
                  <div className="text-white/40 text-[11px] font-semibold">Pattern</div>
                  <div className="font-mono text-white text-xs break-all flex flex-wrap gap-1 items-center bg-black/40 p-2 rounded-lg min-h-[2.5rem] border border-white/5">
                    {parts.length === 0 ? (
                      <span className="text-white/20 italic">No rules defined</span>
                    ) : (
                      parts.map((p, i) => (
                        <span
                          key={i}
                          className={cn(
                            "px-1.5 py-0.5 rounded text-[10px] border shadow-sm",
                            p.type === 'static' && "bg-gray-500/10 border-gray-500/20 text-gray-400",
                            p.type === 'dep' && "bg-purple-500/20 border-purple-500/30 text-purple-300",
                            p.type === 'random' && p.randomType === 'number' && "bg-blue-500/20 border-blue-500/30 text-blue-300",
                            p.type === 'random' && p.randomType !== 'number' && "bg-emerald-500/20 border-emerald-500/30 text-emerald-300",
                            p.type === 'repeat' && "bg-orange-500/20 border-orange-500/30 text-orange-300",
                            p.type === 'fill' && "bg-yellow-500/20 border-yellow-500/30 text-yellow-300",
                            p.type === 'date' && "bg-cyan-500/20 border-cyan-500/30 text-cyan-300",
                            p.type === 'env' && "bg-pink-500/20 border-pink-500/30 text-pink-300"
                          )}
                          title={p.type}
                        >
                          {p.type === 'static' ? p.value || '" "' :
                            p.type === 'dep' ? `dep_${p.fieldName}` :
                              p.type === 'random' ? `${p.randomType === 'number' ? 'rn' : 'rc'}[${p.count}]` :
                                p.type === 'repeat' ? `${p.char || ' '}[${p.count}]` :
                                  p.type === 'fill' ? `fill` :
                                    p.type === 'date' ? `date` : `env`}
                        </span>
                      ))
                    )}
                    {isAuto && <span className="px-1.5 py-0.5 rounded text-[10px] border bg-cyan-500/20 border-cyan-500/30 text-cyan-300 shadow-sm ml-auto">AUTO</span>}
                  </div>
                </div>

                {/* Sample Data Inputs */}
                {parts.some(p => p.type === 'dep') && (
                  <div className="flex flex-col gap-1.5">
                    <div className="text-white/40 text-[11px] font-semibold">Test Data</div>
                    <div className="grid grid-cols-1 gap-1.5 max-h-[80px] overflow-y-auto no-scrollbar pr-1">
                      {Array.from(new Set(parts.filter(p => p.type === 'dep').map(p => (p as any).fieldName))).filter(Boolean).map(field => (
                        <div key={field} className="flex items-center gap-2 bg-white/5 p-1 rounded border border-white/5">
                          <span className="text-[9px] font-mono text-purple-300 truncate w-20 pl-1">{field}</span>
                          <input
                            type="text"
                            value={sampleInputs[field] || ""}
                            onChange={(e) => setSampleInputs(prev => ({ ...prev, [field]: e.target.value }))}
                            placeholder="Type test value..."
                            className="flex-1 bg-transparent border-none text-[10px] text-white/80 focus:ring-0 placeholder:text-white/10 h-5"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex flex-col gap-1">
                  <div className="text-white/40 text-[11px] font-semibold">Output</div>
                  <div className="p-2 bg-emerald-500/10 border border-emerald-500/20 rounded-lg shadow-inner">
                    <div className="font-mono text-emerald-400 text-sm break-all leading-tight mb-2">
                      {preview}
                    </div>
                    {isQr && preview && (
                      <div className="bg-white p-1 rounded-md mb-1 w-fit mx-auto border border-white/10 shadow-lg animate-in zoom-in-50 duration-300">
                        <QRCodeSVG value={preview} size={80} level="M" />
                      </div>
                    )}
                    {barcodeSymbology && preview && (
                      <div className="bg-white p-1.5 rounded-md mb-1 w-fit mx-auto border border-white/10 shadow-lg animate-in zoom-in-50 duration-300">
                        <BarcodePreview value={preview} symbology={barcodeSymbology} maxHeight={70} maxWidth={150} />
                      </div>
                    )}
                    {maxLength !== undefined && (
                      <div className="mt-1 flex items-center justify-between">
                        <span className="text-[11px] text-white/30 tracking-tighter">Length</span>
                        <span className={cn(
                          "text-[10px] font-bold tabular-nums",
                          preview.length > maxLength ? "text-red-400" : "text-emerald-400/60"
                        )}>
                          {preview.length} / {maxLength}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Add Buttons */}
            <div className="shrink-0">
              <div className="flex items-center justify-between mb-2">
                <div className="text-[11px] font-semibold text-white/40">Add</div>
                <button
                  type="button"
                  onClick={() => setIsAuto((prev) => !prev)}
                  className={cn(
                    "px-2 py-0.5 rounded-full text-[10px] border transition-colors",
                    isAuto
                      ? "bg-emerald-500/20 border-emerald-400 text-emerald-200"
                      : "bg-white/5 border-white/20 text-white/60 hover:bg-white/10"
                  )}
                  title="When enabled, this gen field will be auto-generated before save (AUTO: prefix)."
                >
                  AUTO
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => handleAddPart('static')}
                  className="px-2.5 py-1 rounded-full bg-white/10 text-white hover:bg-white/20 transition-colors text-xs"
                >
                  + Static
                </button>
                <button
                  type="button"
                  onClick={() => handleAddPart('dep')}
                  className="px-2.5 py-1 rounded-full bg-white/10 text-white hover:bg-white/20 transition-colors text-xs"
                >
                  + Dep
                </button>
                <button
                  type="button"
                  onClick={() => handleAddPart('random')}
                  className="px-2.5 py-1 rounded-full bg-white/10 text-white hover:bg-white/20 transition-colors text-xs"
                >
                  + Random
                </button>
                <button
                  type="button"
                  onClick={() => handleAddPart('repeat')}
                  className="px-2.5 py-1 rounded-full bg-white/10 text-white hover:bg-white/20 transition-colors text-xs"
                >
                  + Repeat
                </button>
                <button
                  type="button"
                  onClick={() => handleAddPart('fill')}
                  className="px-2.5 py-1 rounded-full bg-white/10 text-white hover:bg-white/20 transition-colors text-xs"
                >
                  + Fill
                </button>
                <button
                  type="button"
                  onClick={() => handleAddPart('date')}
                  className="px-2.5 py-1 rounded-full bg-white/10 text-white hover:bg-white/20 transition-colors text-xs"
                >
                  + Date
                </button>
                <button
                  type="button"
                  onClick={() => handleAddPart('env')}
                  className="px-2.5 py-1 rounded-full bg-white/10 text-white hover:bg-white/20 transition-colors text-xs"
                >
                  + Env
                </button>
              </div>
            </div>
          </div>
        </div>
          </div>
        ) : (
          /* Secondary Free-Type Drag-and-Drop Template Mode */
          <div className="flex flex-1 min-h-0 overflow-hidden">
            {/* Left Sidebar: Available SVG Fields & Tokens */}
            <div className="w-64 sm:w-72 shrink-0 border-r border-white/10 bg-white/[0.02] flex flex-col min-h-0">
              <div className="p-3 border-b border-white/10 space-y-2 shrink-0">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-white/50">
                    Available Fields
                  </span>
                  <span className="text-[10px] font-mono text-white/35">
                    {filteredFields.length}
                  </span>
                </div>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-white/35 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={fieldSearch}
                    onChange={(e) => setFieldSearch(e.target.value)}
                    placeholder="Search fields…"
                    className="w-full bg-white/5 border border-white/10 rounded-lg pl-8 pr-2.5 py-1.5 text-xs text-white placeholder:text-white/30 outline-none focus:border-white/30"
                  />
                </div>
                <p className="text-[10px] text-white/35 leading-snug">
                  Drag any field into the editor, or click to insert at cursor.
                </p>
              </div>

              <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5 custom-scrollbar">
                {filteredFields.length === 0 ? (
                  <div className="text-center py-6 text-xs text-white/30">
                    No matching fields
                  </div>
                ) : (
                  filteredFields.map((field) => {
                    const token = `{{${field}}}`;
                    const sample = currentFieldValues[field];
                    return (
                      <div
                        key={field}
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData(FIELD_DRAG_MIME, token);
                          e.dataTransfer.setData("text/plain", token);
                          e.dataTransfer.effectAllowed = "copy";
                        }}
                        onClick={() => {
                          if (activeEditorTab !== "edit") setActiveEditorTab("edit");
                          requestAnimationFrame(() => editorRef.current?.insertToken(token));
                        }}
                        className="group flex items-start gap-2 rounded-lg border border-white/10 bg-white/[0.03] hover:bg-emerald-500/10 hover:border-emerald-400/40 px-2.5 py-2 cursor-grab active:cursor-grabbing transition-colors"
                        title={`Drag or click to insert ${token}`}
                      >
                        <GripVertical className="w-3.5 h-3.5 text-white/25 group-hover:text-emerald-300 mt-0.5 shrink-0" />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-medium text-white/90 truncate">
                            {field.replace(/_/g, " ")}
                          </div>
                          <div className="font-mono text-[10px] text-emerald-300/75 truncate">
                            {token}
                          </div>
                          {sample && (
                            <div className="text-[10px] text-white/35 truncate mt-0.5">
                              {sample}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}

                <div className="pt-3 mt-2 border-t border-white/10 space-y-1.5">
                  <div className="flex items-center gap-1.5 px-1 text-[10px] font-semibold uppercase tracking-wider text-purple-300/70">
                    <Sparkles className="w-3 h-3" />
                    Dynamic Tokens
                  </div>
                  {QUICK_TOKENS.map((qt) => (
                    <div
                      key={qt.token}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData(FIELD_DRAG_MIME, qt.token);
                        e.dataTransfer.setData("text/plain", qt.token);
                        e.dataTransfer.effectAllowed = "copy";
                      }}
                      onClick={() => {
                        if (activeEditorTab !== "edit") setActiveEditorTab("edit");
                        requestAnimationFrame(() => editorRef.current?.insertToken(qt.token));
                      }}
                      className="group flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/[0.02] hover:bg-purple-500/10 hover:border-purple-400/40 px-2.5 py-1.5 cursor-grab active:cursor-grabbing transition-colors"
                    >
                      <span className="text-[11px] text-white/75 truncate">{qt.label}</span>
                      <span className="font-mono text-[10px] text-purple-300/80 shrink-0">
                        {qt.token}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right Pane: Edit | Text Preview */}
            <div className="flex-1 flex flex-col min-w-0 min-h-0 p-4 gap-3">
              <div className="flex items-center justify-between gap-2 shrink-0">
                <div className="inline-flex rounded-lg bg-white/5 border border-white/10 p-0.5">
                  <button
                    type="button"
                    onClick={() => setActiveEditorTab("edit")}
                    className={cn(
                      "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors",
                      activeEditorTab === "edit"
                        ? "bg-white/15 text-white shadow-sm"
                        : "text-white/55 hover:text-white"
                    )}
                  >
                    <Code2 className="w-3.5 h-3.5" />
                    Edit
                    {templateLint.stats.errorCount > 0 && (
                      <span className="ml-0.5 rounded-full bg-red-500/25 border border-red-400/50 px-1.5 py-0 text-[10px] text-red-200">
                        {templateLint.stats.errorCount}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveEditorTab("text")}
                    className={cn(
                      "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors",
                      activeEditorTab === "text"
                        ? "bg-white/15 text-white shadow-sm"
                        : "text-white/55 hover:text-white"
                    )}
                  >
                    <FileText className="w-3.5 h-3.5" />
                    Text Preview
                  </button>
                </div>

                {activeEditorTab === "text" && (
                  <button
                    type="button"
                    onClick={handleCopyPreview}
                    disabled={!templatePreview.renderedText}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/5 border border-white/15 text-[11px] text-white/70 hover:text-white hover:bg-white/10 disabled:opacity-40 transition-colors"
                  >
                    {copiedPreview ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-400" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        Copy Rendered Text
                      </>
                    )}
                  </button>
                )}
              </div>

              {activeEditorTab === "edit" ? (
                <CodeTemplateEditor
                  ref={editorRef}
                  value={templateText}
                  onChange={setTemplateText}
                  lint={templateLint}
                />
              ) : (
                <div className="flex-1 min-h-0 flex flex-col rounded-xl border border-white/15 bg-[#0b0d12] overflow-hidden">
                  <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between text-[11px] text-white/50 shrink-0">
                    <span className="font-semibold uppercase tracking-wider">
                      Resolved Text Output
                    </span>
                    <div className="flex items-center gap-3 font-mono text-[10px]">
                      <span>{templatePreview.renderedText.split("\n").length} lines</span>
                      <span>{templatePreview.renderedText.length} chars</span>
                    </div>
                  </div>
                  <div className="flex-1 overflow-y-auto p-4 custom-scrollbar">
                    {templatePreview.segments.length === 0 ? (
                      <span className="text-xs text-white/30">
                        Nothing to preview yet — paste text or drag fields in the Edit tab.
                      </span>
                    ) : (
                      <pre className="font-mono text-[13px] leading-[1.7] whitespace-pre-wrap break-words text-white/85">
                        {templatePreview.segments.map((seg, idx) => {
                          if (seg.type === "resolved") {
                            return (
                              <span
                                key={idx}
                                title={`Resolved from {{${seg.fieldName}}}`}
                                className="rounded-[3px] bg-emerald-500/20 text-emerald-200 px-0.5 shadow-[inset_0_0_0_1px_rgba(16,185,129,0.4)]"
                              >
                                {seg.text}
                              </span>
                            );
                          }
                          if (seg.type === "empty") {
                            return (
                              <span
                                key={idx}
                                title={`Field {{${seg.fieldName}}} currently has no sample text`}
                                className="rounded-[3px] bg-amber-500/15 text-amber-300/80 px-0.5 border border-dashed border-amber-400/40"
                              >
                                {seg.text}
                              </span>
                            );
                          }
                          return <span key={idx}>{seg.text}</span>;
                        })}
                      </pre>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Shared Footer */}
        <div className="flex items-center justify-between gap-3 px-5 py-3 border-t border-white/10 bg-white/[0.02] shrink-0">
          <div className="text-[11px] text-white/40 truncate">
            {builderMode === "ui"
              ? "Click buttons to stack rule parts, drag rows to reorder, or switch to Template for free-type editing."
              : "Paste text and drag fields from the left — synced with UI Builder."}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCancel}
              className="px-3.5 py-1.5 rounded-full bg-white/5 text-white/60 hover:bg-white/10 transition-colors text-xs"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleApply}
              className="px-5 py-1.5 rounded-full bg-primary/20 border border-primary/40 text-primary hover:bg-primary/30 transition-colors text-xs font-bold"
            >
              Apply
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function parsePattern(pattern: string): PatternPart[] {
  if (!pattern) return [];

  const parts: PatternPart[] = [];
  const matches = pattern.match(/([^()]+|\([^)]+\))/g) || [];

  for (const match of matches) {
    if (match.startsWith('(') && match.endsWith(')')) {
      const content = match.slice(1, -1);

      // Check for fill
      const fillMatch = content.match(/^(.+)\[fill\]$/);
      if (fillMatch) {
        parts.push({ type: 'fill', char: fillMatch[1] });
        continue;
      }

      // Check for dependency
      const depMatch = content.match(/^dep_(.+?)(\[(.+)\])?$/);
      if (depMatch) {
        parts.push({
          type: 'dep',
          fieldName: depMatch[1],
          extraction: depMatch[3],
        });
        continue;
      }

      // Check for random
      const rnMatch = content.match(/^rn\[(\d+)\]$/);
      if (rnMatch) {
        parts.push({ type: 'random', randomType: 'number', count: parseInt(rnMatch[1]) });
        continue;
      }

      const rcMatch = content.match(/^rc\[(\d+)\]$/);
      if (rcMatch) {
        parts.push({ type: 'random', randomType: 'letter', case: 'mixed', count: parseInt(rcMatch[1]) });
        continue;
      }

      const ruMatch = content.match(/^ru\[(\d+)\]$/);
      if (ruMatch) {
        parts.push({ type: 'random', randomType: 'letter', case: 'uppercase', count: parseInt(ruMatch[1]) });
        continue;
      }

      const rlMatch = content.match(/^rl\[(\d+)\]$/);
      if (rlMatch) {
        parts.push({ type: 'random', randomType: 'letter', case: 'lowercase', count: parseInt(rlMatch[1]) });
        continue;
      }

      // Check for repeat
      const repeatMatch = content.match(/^(.+)\[(\d+)\]$/);
      if (repeatMatch && !content.startsWith('rn') && !content.startsWith('rc') && !content.startsWith('ru') && !content.startsWith('rl') && !content.startsWith('date')) {
        parts.push({
          type: 'repeat',
          char: repeatMatch[1],
          count: parseInt(repeatMatch[2]),
        });
        continue;
      }

      // Check for date
      const dateMatch = content.match(/^date\[(.+)\]$/);
      if (dateMatch) {
         parts.push({ type: 'date', format: dateMatch[1] });
         continue;
      }

      // Check for env
      if (content.startsWith('env_')) {
          parts.push({ type: 'env', varName: content.replace('env_', '') });
          continue;
      }

      // Fallback: treat as static (shouldn't happen in valid patterns)
      parts.push({ type: 'static', value: match });
    } else {
      // Static text
      parts.push({ type: 'static', value: match });
    }
  }

  return parts;
}

function buildPattern(parts: PatternPart[]): string {
  return parts.map(part => {
    switch (part.type) {
      case 'static':
        return part.value;
      case 'dep': {
        const extraction = part.extraction ? `[${part.extraction}]` : '';
        return `(dep_${part.fieldName}${extraction})`;
      }
      case 'random':
        // Convert randomType and case to kind
        if (part.randomType === 'number') {
          return `(rn[${part.count}])`;
        } else if (part.randomType === 'letter') {
          const kind = part.case === 'uppercase' ? 'ru' : part.case === 'lowercase' ? 'rl' : 'rc';
          return `(${kind}[${part.count}])`;
        } else {
          // both - generate numbers and letters
          // Split count: half numbers, half letters (or as close as possible)
          const numCount = Math.ceil(part.count / 2);
          const letterCount = part.count - numCount;
          const letterKind = part.case === 'uppercase' ? 'ru' : part.case === 'lowercase' ? 'rl' : 'rc';
          return `(rn[${numCount}])(${letterKind}[${letterCount}])`;
        }
      case 'repeat':
        return `(${part.char}[${part.count}])`;
      case 'fill':
        return `(${part.char}[fill])`;
      case 'date':
        return `(date[${part.format}])`;
      case 'env':
        return `(env_${part.varName})`;
    }
  }).join('');
}
