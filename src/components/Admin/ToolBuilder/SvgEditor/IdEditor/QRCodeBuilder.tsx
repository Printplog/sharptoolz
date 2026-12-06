import { useState, useMemo, useEffect, useRef } from "react";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { QRCodeSVG } from 'qrcode.react';
import BarcodePreview from "@/components/ui/BarcodePreview";
import {
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Copy,
  Maximize2,
  Minimize2,
  Search,
  GripVertical,
  Code2,
  List,
  Check,
  Sparkles,
  FileText,
  QrCode,
  Barcode,
} from "lucide-react";
import { SortableList } from "@/components/ui/SortableList";
import { remapIndex } from "@/lib/utils/remapIndex";
import { symbologyLabel } from "@/lib/utils/barcodeSymbologies";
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

interface QRCodeBuilderProps {
  value: string;
  onChange: (value: string) => void;
  allElements?: SvgElement[];
  maxLength?: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trigger: React.ReactNode;
  currentFieldValues?: Record<string, string>;
  defaultTextContent?: string;
  barcodeSymbology?: string; // If set, render a barcode preview (this bcid) instead of a QR preview
  /** Optional SVG-derived rows to pre-fill when opening Builder with no custom rule yet */
  autoPrefillRows?: Array<{ label: string; fieldId: string }>;
  /** What kind of field is being edited: "barcode", "qrcode", or "gen" (hides the Barcode/QR tab) */
  editorKind?: "qrcode" | "barcode" | "gen";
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

interface QRCodeRow {
  id: string;
  label: string;
  parts: PatternPart[];
}

const createRowId = () => Math.random().toString(36).slice(2, 11);

const createPatternPart = (type: PatternPart['type']): PatternPart =>
  type === 'static' ? { type: 'static', value: '' }
    : type === 'dep' ? { type: 'dep', fieldName: '' }
      : type === 'random' ? { type: 'random', randomType: 'number', count: 1 }
        : type === 'repeat' ? { type: 'repeat', char: '', count: 1 }
          : type === 'fill' ? { type: 'fill', char: '' }
            : type === 'date' ? { type: 'date', format: 'YYYY-MM-DD' }
              : { type: 'env', varName: 'YEAR' };

const clonePatternPart = (part: PatternPart): PatternPart => ({ ...part } as PatternPart);

const coerceCount = (value: string) => {
  const count = parseInt(value, 10);
  return Number.isNaN(count) || count < 1 ? 1 : count;
};

const formatPartLabel = (part: PatternPart) => {
  switch (part.type) {
    case 'static':
      return part.value || '""';
    case 'dep': {
      const extraction = part.extraction ? `[${part.extraction}]` : '';
      return `dep_${part.fieldName}${extraction}`;
    }
    case 'random': {
      const kind = part.randomType === 'number'
        ? 'rn'
        : part.case === 'uppercase'
          ? 'ru'
          : part.case === 'lowercase'
            ? 'rl'
            : 'rc';
      return `${kind}[${part.count}]`;
    }
    case 'repeat':
      return `${part.char || '" "'}[${part.count}]`;
    case 'fill':
      return `${part.char || '" "'}[fill]`;
    case 'date':
      return `date[${part.format}]`;
    case 'env':
      return `env_${part.varName}`;
  }
};

export default function QRCodeBuilder({
  value,
  onChange,
  allElements = [],
  open,
  onOpenChange,
  trigger,
  currentFieldValues = {},
  barcodeSymbology,
  autoPrefillRows,
  editorKind,
}: QRCodeBuilderProps) {
  const kind: "qrcode" | "barcode" | "gen" =
    editorKind ?? (barcodeSymbology ? "barcode" : "qrcode");
  const isGenOnly = kind === "gen";

  const [isAuto, setIsAuto] = useState<boolean>(() => value?.startsWith("AUTO:") || false);
  const patternWithoutAuto = value?.startsWith("AUTO:") ? value.substring(5) : value;
  const [rows, setRows] = useState<QRCodeRow[]>(() => parseQRCodePattern(patternWithoutAuto || ""));
  const [templateText, setTemplateText] = useState<string>(() => dslToTemplateText(value || ""));
  const [builderMode, setBuilderMode] = useState<"editor" | "rows">("editor");
  const [activeTab, setActiveTab] = useState<"edit" | "text" | "code">("edit");
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [fieldSearch, setFieldSearch] = useState<string>("");
  const [copiedPreview, setCopiedPreview] = useState<boolean>(false);
  const editorRef = useRef<CodeTemplateEditorRef>(null);
  const [editingRowIndex, setEditingRowIndex] = useState<number | null>(null);
  const [editingPartIndex, setEditingPartIndex] = useState<number | null>(null);
  const [sampleInputs] = useState<Record<string, string>>({});

  useEffect(() => {
    const pattern = value?.startsWith("AUTO:") ? value.substring(5) : value;
    if (!open) {
      setRows(parseQRCodePattern(pattern || ""));
      setTemplateText(dslToTemplateText(value || ""));
      setIsAuto(value?.startsWith("AUTO:") || false);
      setActiveTab("edit");
    } else if (!pattern && autoPrefillRows && autoPrefillRows.length > 0) {
      // Pre-fill both Rows and Template Editor from editable SVG fields so
      // admin can remove/add/reorder lines or paste custom text right away.
      setRows(
        autoPrefillRows.map((r) => ({
          id: createRowId(),
          label: r.label,
          parts: [{ type: 'dep', fieldName: r.fieldId }],
        }))
      );
      setTemplateText(
        autoPrefillRows.map((r) => `${r.label}: {{${r.fieldId}}}`).join("\n")
      );
      setIsAuto(true);
    } else {
      setTemplateText(dslToTemplateText(value || ""));
    }
  }, [value, open, autoPrefillRows]);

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
    () => lintTemplateText(templateText, availableFields, barcodeSymbology),
    [templateText, availableFields, barcodeSymbology]
  );

  const templatePreview = useMemo(
    () => renderTemplatePreview(templateText, previewFieldsMap, availableFields),
    [templateText, previewFieldsMap, availableFields]
  );

  const rowsPreview = useMemo(() => {
    try {
      return rows.map(row => {
        const rowPattern = buildPattern(row.parts);
        const rowValue = generateValue(rowPattern, previewFieldsMap);
        return row.label ? `${row.label}: ${rowValue}` : rowValue;
      }).join('\n');
    } catch (error) {
      return `Error: ${error instanceof Error ? error.message : 'Invalid pattern'}`;
    }
  }, [rows, previewFieldsMap]);

  const preview = builderMode === "editor" ? templatePreview.renderedText : rowsPreview;

  const switchMode = (nextMode: "editor" | "rows") => {
    if (nextMode === builderMode) return;
    if (nextMode === "rows") {
      // Sync Template Editor -> Rows
      const compiled = templateTextToDsl(templateText, false);
      setRows(parseQRCodePattern(compiled));
    } else {
      // Sync Rows -> Template Editor
      const basePattern = rows
        .map((r) => {
          const partsPattern = buildPattern(r.parts);
          return r.label ? `${r.label}: ${partsPattern}` : partsPattern;
        })
        .join("\\n")
        .replace(/ /g, "_");
      setTemplateText(dslToTemplateText(basePattern));
    }
    setBuilderMode(nextMode);
  };

  const QUICK_TOKENS = [
    { label: "Random Digits (6)", token: "{{rn[6]}}" },
    { label: "Random Uppercase (4)", token: "{{ru[4]}}" },
    { label: "Current Date", token: "{{date[YYYY-MM-DD]}}" },
    { label: "Current Year", token: "{{env_YEAR}}" },
  ];

  const handleAddRow = () => {
    setRows([...rows, { id: createRowId(), label: "", parts: [] }]);
    setEditingRowIndex(rows.length);
    setEditingPartIndex(null);
  };

  const handleRemoveRow = (index: number) => {
    setRows(rows.filter((_, i) => i !== index));
    if (editingRowIndex === index) {
      setEditingRowIndex(null);
      setEditingPartIndex(null);
    } else if (editingRowIndex !== null && editingRowIndex > index) {
      setEditingRowIndex(editingRowIndex - 1);
    }
  };

  const handleDuplicateRow = (index: number) => {
    const row = rows[index];
    if (!row) return;

    const duplicatedRow: QRCodeRow = {
      ...row,
      id: createRowId(),
      parts: row.parts.map(clonePatternPart),
    };

    setRows([
      ...rows.slice(0, index + 1),
      duplicatedRow,
      ...rows.slice(index + 1),
    ]);
    setEditingRowIndex(index + 1);
    setEditingPartIndex(null);
  };

  const handleReorderRows = (reordered: QRCodeRow[], from: number, to: number) => {
    setRows(reordered);
    // The inline part editor is addressed by row position, so it has to follow
    // the row it was opened on.
    setEditingRowIndex(prev => (prev === null ? null : remapIndex(prev, from, to)));
  };

  const handleMoveRow = (index: number, direction: 'up' | 'down') => {
    const newRows = [...rows];
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex >= 0 && targetIndex < newRows.length) {
      [newRows[index], newRows[targetIndex]] = [newRows[targetIndex], newRows[index]];
      setRows(newRows);
      if (editingRowIndex === index) {
        setEditingRowIndex(targetIndex);
      } else if (editingRowIndex === targetIndex) {
        setEditingRowIndex(index);
      }
    }
  };

  const handleUpdateRowLabel = (index: number, label: string) => {
    setRows(rows.map((r, i) => i === index ? { ...r, label } : r));
  };

  const handleAddPartToRow = (rowIndex: number, type: PatternPart['type']) => {
    const partIndex = rows[rowIndex]?.parts.length ?? 0;
    const newPart = createPatternPart(type);
    setRows(rows.map((r, i) => i === rowIndex ? { ...r, parts: [...r.parts, newPart] } : r));
    setEditingRowIndex(rowIndex);
    setEditingPartIndex(partIndex);
  };

  const handleUpdatePartInRow = (rowIndex: number, partIndex: number, updates: Partial<PatternPart>) => {
    setRows(rows.map((r, i) => i === rowIndex ? {
      ...r,
      parts: r.parts.map((p, j) => j === partIndex ? { ...p, ...updates } as PatternPart : p)
    } : r));
  };

  const handleDuplicatePartInRow = (rowIndex: number, partIndex: number) => {
    const part = rows[rowIndex]?.parts[partIndex];
    if (!part) return;

    setRows(rows.map((r, i) => i === rowIndex ? {
      ...r,
      parts: [
        ...r.parts.slice(0, partIndex + 1),
        clonePatternPart(part),
        ...r.parts.slice(partIndex + 1),
      ],
    } : r));
    setEditingRowIndex(rowIndex);
    setEditingPartIndex(partIndex + 1);
  };

  const handleRemovePartFromRow = (rowIndex: number, partIndex: number) => {
    setRows(rows.map((r, i) => i === rowIndex ? {
      ...r,
      parts: r.parts.filter((_, j) => j !== partIndex),
    } : r));

    if (editingRowIndex === rowIndex) {
      setEditingPartIndex((current) => {
        if (current === null) return null;
        if (current === partIndex) return null;
        return current > partIndex ? current - 1 : current;
      });
    }
  };


  const handleApply = () => {
    if (builderMode === "editor") {
      const finalPattern = templateTextToDsl(templateText, isAuto);
      onChange(finalPattern);
      onOpenChange(false);
      return;
    }

    const basePattern = rows.map(r => {
      const partsPattern = buildPattern(r.parts);
      return r.label ? `${r.label}: ${partsPattern}` : partsPattern;
    }).join('\\n');
    
    // Replace spaces with underscores for the SVG ID (DSL requirement)
    const encodedPattern = basePattern.replace(/ /g, '_');
    const finalPattern = isAuto ? `AUTO:${encodedPattern}` : encodedPattern;
    
    onChange(finalPattern);
    onOpenChange(false);
  };

  const handleCopyPreview = () => {
    if (!preview) return;
    navigator.clipboard?.writeText(preview);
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
          <div className="flex items-center gap-3 min-w-0">
            <DialogTitle className="text-sm font-semibold text-white truncate">
              {kind === "gen"
                ? "Generation Rule Editor"
                : kind === "barcode"
                  ? "Barcode Template Editor"
                  : "QR Code Template Editor"}
            </DialogTitle>
            {kind === "barcode" && barcodeSymbology && (
              <span className="text-[10px] font-semibold text-primary/90 bg-primary/15 border border-primary/30 rounded-full px-2.5 py-0.5 shrink-0">
                {symbologyLabel(barcodeSymbology)}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {/* Mode switch: Code Editor vs Rows */}
            <div className="inline-flex rounded-full bg-white/5 border border-white/10 p-0.5">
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
              <button
                type="button"
                onClick={() => switchMode("rows")}
                className={cn(
                  "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors",
                  builderMode === "rows"
                    ? "bg-white/15 text-white"
                    : "text-white/50 hover:text-white/80"
                )}
              >
                <List className="w-3 h-3" />
                Rows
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
              title="When enabled, this code auto-updates live as form fields change (AUTO: prefix)."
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

        {/* Body */}
        {builderMode === "editor" ? (
          <div className="flex flex-1 min-h-0 overflow-hidden">
            {/* Left Sidebar: Available SVG Fields & Tokens (Draggable + Clickable) */}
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
                          if (activeTab !== "edit") setActiveTab("edit");
                          requestAnimationFrame(() => editorRef.current?.insertToken(token));
                        }}
                        className="group flex items-start gap-2 rounded-lg border border-white/10 bg-white/[0.03] hover:bg-emerald-500/10 hover:border-emerald-400/40 px-2.5 py-2 cursor-grab active:cursor-grabbing transition-colors"
                        title={`Drag or click to insert ${token}`}
                      >
                        <GripVertical className="w-3.5 h-3.5 text-white/25 group-hover:text-emerald-300 mt-0.5 shrink-0" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-medium text-white/90 truncate">
                              {field.replace(/_/g, " ")}
                            </span>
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

                {/* Quick Generator Tokens */}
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
                        if (activeTab !== "edit") setActiveTab("edit");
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

            {/* Right Pane: Edit / Text Preview / Barcode (or QR Code) Tabs */}
            <div className="flex-1 flex flex-col min-w-0 min-h-0 p-4 gap-3">
              {/* Tab Bar */}
              <div className="flex items-center justify-between gap-2 shrink-0">
                <div className="inline-flex rounded-lg bg-white/5 border border-white/10 p-0.5">
                  <button
                    type="button"
                    onClick={() => setActiveTab("edit")}
                    className={cn(
                      "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors",
                      activeTab === "edit"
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
                    onClick={() => setActiveTab("text")}
                    className={cn(
                      "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors",
                      activeTab === "text"
                        ? "bg-white/15 text-white shadow-sm"
                        : "text-white/55 hover:text-white"
                    )}
                  >
                    <FileText className="w-3.5 h-3.5" />
                    Text Preview
                  </button>
                  {!isGenOnly && (
                    <button
                      type="button"
                      onClick={() => setActiveTab("code")}
                      className={cn(
                        "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors",
                        activeTab === "code"
                          ? "bg-white/15 text-white shadow-sm"
                          : "text-white/55 hover:text-white"
                      )}
                    >
                      {kind === "barcode" ? (
                        <>
                          <Barcode className="w-3.5 h-3.5" />
                          Barcode
                        </>
                      ) : (
                        <>
                          <QrCode className="w-3.5 h-3.5" />
                          QR Code
                        </>
                      )}
                    </button>
                  )}
                </div>

                {activeTab === "text" && (
                  <button
                    type="button"
                    onClick={handleCopyPreview}
                    disabled={!preview}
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

              {activeTab === "edit" ? (
                <CodeTemplateEditor
                  ref={editorRef}
                  value={templateText}
                  onChange={setTemplateText}
                  lint={templateLint}
                />
              ) : activeTab === "text" ? (
                /* Full-pane Text Preview with highlighted field values */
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
              ) : (
                /* Full-pane Live Scannable Barcode / QR Code Preview */
                <div className="flex-1 min-h-0 flex flex-col rounded-xl border border-white/15 bg-[#0b0d12] overflow-hidden">
                  <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between text-[11px] text-white/50 shrink-0">
                    <span className="font-semibold uppercase tracking-wider">
                      Live {kind === "barcode" && barcodeSymbology ? symbologyLabel(barcodeSymbology) : "QR Code"}
                    </span>
                    <span className="text-[10px] text-white/35">
                      Scan directly from screen to verify
                    </span>
                  </div>
                  <div className="flex-1 flex flex-col items-center justify-center p-8 gap-4 overflow-auto">
                    {kind === "barcode" && barcodeSymbology ? (
                      <div className="bg-white p-6 rounded-2xl shadow-2xl">
                        <BarcodePreview
                          value={templatePreview.renderedText}
                          symbology={barcodeSymbology}
                          maxHeight={280}
                          maxWidth={560}
                        />
                      </div>
                    ) : (
                      <div className="bg-white p-6 rounded-2xl shadow-2xl">
                        <QRCodeSVG
                          value={templatePreview.renderedText || " "}
                          size={280}
                          level="M"
                          bgColor="#ffffff"
                          fgColor="#000000"
                        />
                      </div>
                    )}
                    <p className="text-[11px] text-white/40 font-mono">
                      {templatePreview.renderedText.length} chars · {templateLint.stats.fieldCount} linked {templateLint.stats.fieldCount === 1 ? "field" : "fields"}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          /* Classic Rows Mode */
          <div className="flex flex-1 min-h-0 p-4 overflow-hidden">
            {/* Left Section - Rows */}
            <div className="flex-1 flex flex-col min-w-0 pr-4">
              <div className="flex items-center justify-between mb-2 shrink-0">
                <div className="text-[11px] font-semibold text-white/40">Data Rows</div>
                <button
                  type="button"
                  onClick={handleAddRow}
                  className="text-[11px] text-primary hover:text-primary/80 font-bold tracking-tighter"
                >
                  + Add Row
                </button>
              </div>
            <div className="flex-1 overflow-y-auto space-y-2 pr-2 custom-scrollbar">
              {rows.length === 0 ? (
                <div className="text-white/40 text-sm text-center py-8 border border-dashed border-white/5 rounded-lg">
                  No rows yet.
                </div>
              ) : (
                <SortableList
                  items={rows}
                  getId={(row) => row.id}
                  onReorder={handleReorderRows}
                >
                  {(row, rowIndex) => (
                  <div
                    className={cn(
                      "group flex flex-col gap-2 p-2 rounded-md border transition-colors",
                      editingRowIndex === rowIndex ? "bg-white/10 border-primary/40" : "bg-white/5 border-white/10"
                    )}
                    onClick={() => setEditingRowIndex(rowIndex)}
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={row.label}
                        onChange={(e) => handleUpdateRowLabel(rowIndex, e.target.value)}
                        placeholder="Label"
                        className="w-20 bg-transparent border-none text-xs font-bold text-white/80 placeholder:text-white/20 focus:ring-0 outline-none focus:outline-none p-0"
                      />
                      <span className="text-white/20">:</span>
                      <div className="flex-1 flex flex-wrap gap-1 items-center min-h-[1.5rem]">
                        {row.parts.map((part, partIndex) => (
                          <span
                            key={partIndex}
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingRowIndex(rowIndex);
                              setEditingPartIndex(partIndex);
                            }}
                            className={cn(
                              "px-1.5 py-0.5 rounded text-[9px] font-mono border cursor-pointer",
                              editingRowIndex === rowIndex && editingPartIndex === partIndex ? "border-primary text-primary" : "border-white/10 text-white/60",
                              part.type === 'static' && "bg-gray-500/10",
                              part.type === 'dep' && "bg-purple-500/20",
                              part.type === 'random' && "bg-blue-500/20",
                              part.type === 'date' && "bg-cyan-500/20",
                              part.type === 'env' && "bg-pink-500/20"
                            )}
                          >
                            {formatPartLabel(part)}
                          </span>
                        ))}
                        <DropdownMenu modal={false}>
                          <DropdownMenuTrigger asChild>
                            <button
                              type="button"
                              onClick={(event) => event.stopPropagation()}
                              className="w-5 h-5 flex items-center justify-center rounded-full bg-white/5 hover:bg-white/10 text-white/40"
                              title="Add param"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent className="bg-black/95 border-white/20 text-white z-[110]">
                            <DropdownMenuItem onClick={() => handleAddPartToRow(rowIndex, 'static')}>+ Static</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => handleAddPartToRow(rowIndex, 'dep')}>+ Dep</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => handleAddPartToRow(rowIndex, 'random')}>+ Random</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => handleAddPartToRow(rowIndex, 'repeat')}>+ Repeat</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => handleAddPartToRow(rowIndex, 'fill')}>+ Fill</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => handleAddPartToRow(rowIndex, 'date')}>+ Date</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => handleAddPartToRow(rowIndex, 'env')}>+ Env</DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                      <div className={cn(
                        "flex gap-1 transition-opacity",
                        editingRowIndex === rowIndex ? "opacity-100" : "opacity-40 group-hover:opacity-100"
                      )}>
                        <button type="button" onClick={(e) => { e.stopPropagation(); handleMoveRow(rowIndex, 'up'); }} className="text-white/30 hover:text-white" title="Move row up"><ArrowUp className="w-3 h-3" /></button>
                        <button type="button" onClick={(e) => { e.stopPropagation(); handleMoveRow(rowIndex, 'down'); }} className="text-white/30 hover:text-white" title="Move row down"><ArrowDown className="w-3 h-3" /></button>
                        <button type="button" onClick={(e) => { e.stopPropagation(); handleDuplicateRow(rowIndex); }} className="text-white/30 hover:text-primary" title="Duplicate row"><Copy className="w-3 h-3" /></button>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); handleRemoveRow(rowIndex); }}
                        className="w-5 h-5 flex items-center justify-center rounded-full text-white/20 hover:text-red-400 hover:bg-red-400/10"
                        title="Remove row"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>

                    {/* Part Editor Inline */}
                    {editingRowIndex === rowIndex && editingPartIndex !== null && row.parts[editingPartIndex] && (
                      <PatternPartEditor
                        part={row.parts[editingPartIndex]}
                        rowIndex={rowIndex}
                        partIndex={editingPartIndex}
                        availableFields={availableFields}
                        onUpdate={handleUpdatePartInRow}
                        onDuplicate={handleDuplicatePartInRow}
                        onRemove={handleRemovePartFromRow}
                        onDone={() => setEditingPartIndex(null)}
                      />
                    )}
                  </div>
                  )}
                </SortableList>
              )}
            </div>
          </div>

          {/* Right Section - Preview */}
          <div className="w-[240px] flex flex-col gap-3 shrink-0 border-l border-white/10 pl-3">
            <div className="text-[11px] font-semibold text-white/40 shrink-0">Preview</div>
            <div className="flex-1 flex flex-col gap-3 min-h-0">
              <div className="flex-1 bg-white/5 border border-white/10 rounded-lg p-3 flex flex-col items-center justify-center gap-3 overflow-hidden">
                {!isGenOnly && (
                  <div className="shrink-0 p-1">
                    {barcodeSymbology ? (
                      <div className="bg-white p-1.5 rounded-md">
                        <BarcodePreview value={preview} symbology={barcodeSymbology} maxHeight={80} maxWidth={180} />
                      </div>
                    ) : (
                      <QRCodeSVG
                        value={preview || " "}
                        size={100}
                        level="M"
                        bgColor="transparent"
                        fgColor="white"
                      />
                    )}
                  </div>
                )}
                <div className="w-full min-h-0 flex flex-col gap-1">
                  <div className="text-[11px] font-semibold text-white/20">Data</div>
                  <div className="flex-1 overflow-y-auto custom-scrollbar">
                    <pre className="text-[10px] text-emerald-400/80 font-mono whitespace-pre-wrap break-all leading-tight">
                      {preview || "No content"}
                    </pre>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
        )}

        {/* Shared Footer */}
        <div className="flex items-center justify-between gap-3 px-5 py-3 border-t border-white/10 bg-white/[0.02] shrink-0">
          <div className="text-[11px] text-white/40 truncate">
            {builderMode === "editor"
              ? "Paste long text and drag fields from the left — saved cleanly into the SVG ID."
              : "Rows mode — each row becomes a new line."}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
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

interface PatternPartEditorProps {
  part: PatternPart;
  rowIndex: number;
  partIndex: number;
  availableFields: string[];
  onUpdate: (rowIndex: number, partIndex: number, updates: Partial<PatternPart>) => void;
  onDuplicate: (rowIndex: number, partIndex: number) => void;
  onRemove: (rowIndex: number, partIndex: number) => void;
  onDone: () => void;
}

function PatternPartEditor({
  part,
  rowIndex,
  partIndex,
  availableFields,
  onUpdate,
  onDuplicate,
  onRemove,
  onDone,
}: PatternPartEditorProps) {
  return (
    <div
      className="mt-1 pt-2 border-t border-white/5 flex flex-col gap-2"
      onClick={(event) => event.stopPropagation()}
    >
      <div className="flex items-center gap-2 min-w-0">
        <span className="text-[11px] font-semibold text-primary/60 shrink-0">
          Edit {part.type}:
        </span>

        <div className="flex-1 min-w-0">
          {part.type === 'static' && (
            <input
              autoFocus
              type="text"
              value={part.value}
              onChange={(event) => onUpdate(rowIndex, partIndex, { value: event.target.value })}
              placeholder="Static text"
              className="w-full bg-white/5 border border-white/10 rounded px-2 py-1 text-xs outline-none focus:border-primary/40"
            />
          )}

          {part.type === 'dep' && (
            <div className="flex flex-wrap gap-1 min-w-0">
              <Select
                value={part.fieldName}
                onValueChange={(value) => onUpdate(rowIndex, partIndex, { fieldName: value })}
              >
                <SelectTrigger className="flex-1 min-w-[130px] h-7 text-[10px] bg-white/5 border-white/10">
                  <SelectValue placeholder="Field" />
                </SelectTrigger>
                <SelectContent className="bg-black/95 border-white/20 text-white z-[120]">
                  {availableFields.map((field) => (
                    <SelectItem key={field} value={field} className="text-xs">
                      {field}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <input
                type="text"
                value={part.extraction || ''}
                onChange={(event) => onUpdate(rowIndex, partIndex, { extraction: event.target.value })}
                placeholder="w1, ch1-4"
                className="w-28 shrink-0 bg-white/5 border border-white/10 rounded px-2 py-1 text-xs outline-none focus:border-primary/40"
              />
            </div>
          )}

          {part.type === 'random' && (
            <div className="grid grid-cols-[minmax(0,1fr)_96px_64px] gap-1">
              <Select
                value={part.randomType}
                onValueChange={(value) => {
                  const randomType = value as RandomType;
                  const updates: Partial<PatternPart> = { randomType };
                  if (randomType === 'number') {
                    updates.case = undefined;
                  } else if (!part.case) {
                    updates.case = 'mixed';
                  }
                  onUpdate(rowIndex, partIndex, updates);
                }}
              >
                <SelectTrigger className="h-7 text-[10px] bg-white/5 border-white/10">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-black/95 border-white/20 text-white z-[120]">
                  <SelectItem value="number" className="text-xs">Number</SelectItem>
                  <SelectItem value="letter" className="text-xs">Letter</SelectItem>
                  <SelectItem value="both" className="text-xs">Both</SelectItem>
                </SelectContent>
              </Select>

              {(part.randomType === 'letter' || part.randomType === 'both') ? (
                <Select
                  value={part.case || 'mixed'}
                  onValueChange={(value) => onUpdate(rowIndex, partIndex, { case: value as RandomCase })}
                >
                  <SelectTrigger className="h-7 text-[10px] bg-white/5 border-white/10">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-black/95 border-white/20 text-white z-[120]">
                    <SelectItem value="uppercase" className="text-xs">Upper</SelectItem>
                    <SelectItem value="lowercase" className="text-xs">Lower</SelectItem>
                    <SelectItem value="mixed" className="text-xs">Mixed</SelectItem>
                  </SelectContent>
                </Select>
              ) : (
                <div />
              )}

              <input
                type="number"
                min={1}
                value={part.count}
                onChange={(event) => onUpdate(rowIndex, partIndex, { count: coerceCount(event.target.value) })}
                className="w-full bg-white/5 border border-white/10 rounded px-2 py-1 text-xs outline-none focus:border-primary/40"
              />
            </div>
          )}

          {part.type === 'repeat' && (
            <div className="flex gap-1 min-w-0">
              <input
                type="text"
                value={part.char}
                onChange={(event) => onUpdate(rowIndex, partIndex, { char: event.target.value })}
                placeholder="Text"
                className="flex-1 min-w-0 bg-white/5 border border-white/10 rounded px-2 py-1 text-xs outline-none focus:border-primary/40"
              />
              <input
                type="number"
                min={1}
                value={part.count}
                onChange={(event) => onUpdate(rowIndex, partIndex, { count: coerceCount(event.target.value) })}
                className="w-16 bg-white/5 border border-white/10 rounded px-2 py-1 text-xs outline-none focus:border-primary/40"
              />
            </div>
          )}

          {part.type === 'fill' && (
            <input
              type="text"
              value={part.char}
              onChange={(event) => onUpdate(rowIndex, partIndex, { char: event.target.value })}
              placeholder="Fill character"
              className="w-full bg-white/5 border border-white/10 rounded px-2 py-1 text-xs outline-none focus:border-primary/40"
            />
          )}

          {part.type === 'date' && (
            <input
              type="text"
              value={part.format}
              onChange={(event) => onUpdate(rowIndex, partIndex, { format: event.target.value })}
              placeholder="YYYY-MM-DD"
              className="w-full bg-white/5 border border-white/10 rounded px-2 py-1 text-xs outline-none focus:border-primary/40"
            />
          )}

          {part.type === 'env' && (
            <Select
              value={part.varName}
              onValueChange={(value) => onUpdate(rowIndex, partIndex, { varName: value })}
            >
              <SelectTrigger className="w-full h-7 text-[10px] bg-white/5 border-white/10">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-black/95 border-white/20 text-white z-[120]">
                <SelectItem value="PLATFORM" className="text-xs">Platform Name</SelectItem>
                <SelectItem value="YEAR" className="text-xs">Current Year</SelectItem>
                <SelectItem value="USER_ID" className="text-xs">User ID</SelectItem>
              </SelectContent>
            </Select>
          )}
        </div>
      </div>

      <div className="flex items-center justify-end gap-1">
        <button
          type="button"
          onClick={() => onDuplicate(rowIndex, partIndex)}
          className="w-6 h-6 flex items-center justify-center rounded-full text-white/40 hover:text-primary hover:bg-white/10"
          title="Duplicate param"
        >
          <Copy className="w-3 h-3" />
        </button>
        <button
          type="button"
          onClick={() => onRemove(rowIndex, partIndex)}
          className="w-6 h-6 flex items-center justify-center rounded-full text-white/40 hover:text-red-400 hover:bg-red-400/10"
          title="Remove param"
        >
          <Trash2 className="w-3 h-3" />
        </button>
        <button
          type="button"
          onClick={onDone}
          className="px-2 py-1 rounded-full bg-white/5 text-[10px] text-white/50 hover:text-white hover:bg-white/10"
        >
          Done
        </button>
      </div>
    </div>
  );
}

// Reuse buildPattern from GenRuleBuilder
function buildPattern(parts: PatternPart[]): string {
  return parts.map(part => {
    switch (part.type) {
      case 'static': return part.value;
      case 'dep': {
        const extraction = part.extraction ? `[${part.extraction}]` : '';
        return `(dep_${part.fieldName}${extraction})`;
      }
      case 'random': {
        if (part.randomType === 'number') return `(rn[${part.count}])`;
        if (part.randomType === 'both') {
          const numCount = Math.ceil(part.count / 2);
          const letterCount = part.count - numCount;
          const letterKind = part.case === 'uppercase' ? 'ru' : part.case === 'lowercase' ? 'rl' : 'rc';
          return `(rn[${numCount}])(${letterKind}[${letterCount}])`;
        }
        const kind = part.case === 'uppercase' ? 'ru' : part.case === 'lowercase' ? 'rl' : 'rc';
        return `(${kind}[${part.count}])`;
      }
      case 'repeat': return `(${part.char}[${part.count}])`;
      case 'fill': return `(${part.char}[fill])`;
      case 'date': return `(date[${part.format}])`;
      case 'env': return `(env_${part.varName})`;
      default: return "";
    }
  }).join('');
}

// Specialized parser for labeled QR patterns: Label: (Rule)\nLabel: (Rule)
function parseQRCodePattern(pattern: string): QRCodeRow[] {
  if (!pattern) return [];

  // Decode underscores back to spaces for the UI, but ONLY outside of parentheses (dependencies)
  // We use a regex that matches either (...) or any other character.
  // We only replace _ in the 'any other character' parts.
  const decodedPattern = pattern.replace(/(\([^)]+\))|(_)/g, (_match, group1, _group2) => {
    if (group1) return group1; // Keep parentheses content as-is
    return ' '; // Replace underscore with space
  });
  
  const lines = decodedPattern.replace(/\\n/g, '\n').split('\n');
  
  return lines.filter(line => line.trim() !== '').map(line => {
    const colonIndex = line.indexOf(':');
    let label = "";
    let ruleContent = line;

    if (colonIndex !== -1) {
      label = line.substring(0, colonIndex).trim();
      ruleContent = line.substring(colonIndex + 1).trim();
    }

    return {
      id: createRowId(),
      label,
      parts: parseParts(ruleContent)
    };
  });
}

// Similar to GenRuleBuilder's parsePattern but simpler
function parseParts(pattern: string): PatternPart[] {
  if (!pattern) return [];
  const parts: PatternPart[] = [];
  const matches = pattern.match(/([^()]+|\([^)]+\))/g) || [];

  for (const match of matches) {
    if (match.startsWith('(') && match.endsWith(')')) {
      const content = match.slice(1, -1);

      const fillMatch = content.match(/^(.+)\[fill\]$/);
      if (fillMatch) {
        parts.push({ type: 'fill', char: fillMatch[1] });
      } else if (content.match(/^dep_(.+?)(\[(.+)\])?$/)) {
        const depMatch = content.match(/^dep_(.+?)(\[(.+)\])?$/)!;
        parts.push({ type: 'dep', fieldName: depMatch[1], extraction: depMatch[3] });
      } else if (content.match(/^rn\[(\d+)\]$/)) {
        parts.push({ type: 'random', randomType: 'number', count: parseInt(content.match(/^rn\[(\d+)\]$/)![1]) });
      } else if (content.match(/^r[clu]\[(\d+)\]$/)) {
        const m = content.match(/^r([clu])\[(\d+)\]$/)!;
        parts.push({ type: 'random', randomType: 'letter', case: m[1] === 'u' ? 'uppercase' : m[1] === 'l' ? 'lowercase' : 'mixed', count: parseInt(m[2]) });
      } else if (content.match(/^date\[(.+)\]$/)) {
        parts.push({ type: 'date', format: content.match(/^date\[(.+)\]$/)![1] });
      } else if (content.match(/^(.+)\[(\d+)\]$/)) {
        const repeatMatch = content.match(/^(.+)\[(\d+)\]$/)!;
        parts.push({ type: 'repeat', char: repeatMatch[1], count: parseInt(repeatMatch[2]) });
      } else if (content.startsWith('env_')) {
        parts.push({ type: 'env', varName: content.replace('env_', '') });
      } else {
        parts.push({ type: 'static', value: match });
      }
    } else {
      parts.push({ type: 'static', value: match });
    }
  }
  return parts;
}
