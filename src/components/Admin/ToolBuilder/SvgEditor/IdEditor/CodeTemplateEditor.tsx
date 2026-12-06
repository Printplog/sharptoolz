import {
  forwardRef,
  useImperativeHandle,
  useRef,
  useState,
  useCallback,
  useEffect,
  type DragEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Sparkles,
  Undo2,
  Redo2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { TemplateLintResult, TemplateToken } from "@/lib/utils/codeTemplateCodec";

export const FIELD_DRAG_MIME = "application/x-sharptoolz-token";

export interface CodeTemplateEditorRef {
  insertToken: (token: string) => void;
  focus: () => void;
}

interface CodeTemplateEditorProps {
  value: string;
  onChange: (next: string) => void;
  lint: TemplateLintResult;
  placeholder?: string;
}

interface HistoryEntry {
  value: string;
  caret: number;
}

const MAX_HISTORY = 150;
const TYPING_COALESCE_MS = 450;

/**
 * Render syntax-highlighted tokens with an optional live glowing drop caret
 * spliced into the exact character index while dragging a field over the editor.
 */
function renderTokensWithDropCaret(
  tokens: TemplateToken[],
  dropOffset: number | null
): ReactNode[] {
  const out: ReactNode[] = [];
  let cursor = 0;
  let caretPlaced = false;

  const caretNode = (
    <span
      key="__drop_caret__"
      className="inline-block w-[2px] h-[1.25em] -mx-[1px] align-text-bottom bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.95)]"
    />
  );

  const renderPiece = (tok: TemplateToken, text: string, key: string) => {
    if (tok.type === "text") return <span key={key}>{text}</span>;
    if (tok.type === "generator") {
      return (
        <span
          key={key}
          className="rounded-[3px] bg-purple-500/20 text-purple-200 shadow-[inset_0_0_0_1px_rgba(192,132,252,0.45)]"
        >
          {text}
        </span>
      );
    }
    if (tok.type === "field") {
      return (
        <span
          key={key}
          className={cn(
            "rounded-[3px]",
            tok.valid
              ? "bg-emerald-500/20 text-emerald-200 shadow-[inset_0_0_0_1px_rgba(16,185,129,0.45)]"
              : "bg-red-500/20 text-red-200 underline decoration-wavy decoration-red-400 shadow-[inset_0_0_0_1px_rgba(248,113,113,0.55)]"
          )}
        >
          {text}
        </span>
      );
    }
    return (
      <span
        key={key}
        className="rounded-[3px] bg-red-500/25 text-red-200 underline decoration-wavy decoration-red-400"
      >
        {text}
      </span>
    );
  };

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    const start = cursor;
    const end = cursor + tok.raw.length;

    if (dropOffset !== null && !caretPlaced && dropOffset >= start && dropOffset <= end) {
      const splitAt = dropOffset - start;
      const before = tok.raw.slice(0, splitAt);
      const after = tok.raw.slice(splitAt);
      if (before) out.push(renderPiece(tok, before, `${i}-a`));
      out.push(caretNode);
      if (after) out.push(renderPiece(tok, after, `${i}-b`));
      caretPlaced = true;
    } else {
      out.push(renderPiece(tok, tok.raw, `${i}`));
    }

    cursor = end;
  }

  if (dropOffset !== null && !caretPlaced) {
    out.push(caretNode);
  }

  return out;
}

/**
 * Code-editor style textarea with synced syntax-highlighting overlay, line
 * numbers, live drag-and-drop cursor preview, full Ctrl+Z / Ctrl+Y undo-redo,
 * and a live linting/diagnostics bar.
 */
export const CodeTemplateEditor = forwardRef<CodeTemplateEditorRef, CodeTemplateEditorProps>(
  ({ value, onChange, lint, placeholder }, ref) => {
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const highlightRef = useRef<HTMLPreElement>(null);
    const gutterRef = useRef<HTMLDivElement>(null);
    const charMeasureRef = useRef<HTMLSpanElement>(null);

    const lastSelectionRef = useRef<{ start: number; end: number }>({
      start: value.length,
      end: value.length,
    });

    // Undo / Redo history stack
    const historyRef = useRef<HistoryEntry[]>([{ value, caret: value.length }]);
    const historyIdxRef = useRef<number>(0);
    const lastTypedAtRef = useRef<number>(0);
    const [, setHistoryVersion] = useState(0);

    const [isDragOver, setIsDragOver] = useState(false);
    const [dropOffset, setDropOffset] = useState<number | null>(null);

    // If parent resets value externally (e.g. reopening dialog or switching modes),
    // sync history cleanly.
    useEffect(() => {
      const cur = historyRef.current[historyIdxRef.current];
      if (cur && cur.value === value) return;
      historyRef.current = [{ value, caret: value.length }];
      historyIdxRef.current = 0;
      setHistoryVersion((v) => v + 1);
    }, [value]);

    const syncScroll = useCallback(() => {
      const ta = textareaRef.current;
      if (!ta) return;
      if (highlightRef.current) {
        highlightRef.current.scrollTop = ta.scrollTop;
        highlightRef.current.scrollLeft = ta.scrollLeft;
      }
      if (gutterRef.current) {
        gutterRef.current.scrollTop = ta.scrollTop;
      }
    }, []);

    const rememberSelection = useCallback(() => {
      const ta = textareaRef.current;
      if (!ta) return;
      lastSelectionRef.current = {
        start: ta.selectionStart ?? value.length,
        end: ta.selectionEnd ?? value.length,
      };
    }, [value.length]);

    const pushHistory = useCallback(
      (nextValue: string, nextCaret: number, coalesceTyping = false) => {
        const now = Date.now();
        const stack = historyRef.current.slice(0, historyIdxRef.current + 1);

        if (
          coalesceTyping &&
          stack.length > 1 &&
          now - lastTypedAtRef.current < TYPING_COALESCE_MS
        ) {
          stack[stack.length - 1] = { value: nextValue, caret: nextCaret };
        } else {
          stack.push({ value: nextValue, caret: nextCaret });
          if (stack.length > MAX_HISTORY) {
            stack.shift();
          }
        }

        lastTypedAtRef.current = coalesceTyping ? now : 0;
        historyRef.current = stack;
        historyIdxRef.current = stack.length - 1;
        setHistoryVersion((v) => v + 1);
      },
      []
    );

    const restoreCaret = useCallback(
      (caret: number, savedScroll?: { top: number; left: number }) => {
        lastSelectionRef.current = { start: caret, end: caret };
        requestAnimationFrame(() => {
          const ta = textareaRef.current;
          if (!ta) return;
          const top = savedScroll ? savedScroll.top : ta.scrollTop;
          const left = savedScroll ? savedScroll.left : ta.scrollLeft;
          ta.focus({ preventScroll: true });
          ta.setSelectionRange(caret, caret);
          ta.scrollTop = top;
          ta.scrollLeft = left;
          syncScroll();
        });
      },
      [syncScroll]
    );

    const handleUndo = useCallback(() => {
      if (historyIdxRef.current <= 0) return;
      historyIdxRef.current -= 1;
      const entry = historyRef.current[historyIdxRef.current];
      setHistoryVersion((v) => v + 1);
      onChange(entry.value);
      restoreCaret(entry.caret);
    }, [onChange, restoreCaret]);

    const handleRedo = useCallback(() => {
      if (historyIdxRef.current >= historyRef.current.length - 1) return;
      historyIdxRef.current += 1;
      const entry = historyRef.current[historyIdxRef.current];
      setHistoryVersion((v) => v + 1);
      onChange(entry.value);
      restoreCaret(entry.caret);
    }, [onChange, restoreCaret]);

    const insertAt = useCallback(
      (token: string, start: number, end: number) => {
        const ta = textareaRef.current;
        const savedScroll = ta ? { top: ta.scrollTop, left: ta.scrollLeft } : undefined;
        const safeStart = Math.max(0, Math.min(start, value.length));
        const safeEnd = Math.max(safeStart, Math.min(end, value.length));
        const next = value.slice(0, safeStart) + token + value.slice(safeEnd);
        const caret = safeStart + token.length;
        pushHistory(next, caret, false);
        onChange(next);
        restoreCaret(caret, savedScroll);
      },
      [value, onChange, pushHistory, restoreCaret]
    );

    useImperativeHandle(
      ref,
      () => ({
        insertToken: (token: string) => {
          const ta = textareaRef.current;
          const start =
            ta === document.activeElement
              ? (ta?.selectionStart ?? lastSelectionRef.current.start)
              : lastSelectionRef.current.start;
          const end =
            ta === document.activeElement
              ? (ta?.selectionEnd ?? lastSelectionRef.current.end)
              : lastSelectionRef.current.end;
          insertAt(token, start, end);
        },
        focus: () => textareaRef.current?.focus(),
      }),
      [insertAt]
    );

    const computeOffsetFromPoint = useCallback(
      (clientX: number, clientY: number): number => {
        const ta = textareaRef.current;
        if (!ta || value.length === 0) return 0;

        const rect = ta.getBoundingClientRect();
        const style = window.getComputedStyle(ta);
        const padTop = parseFloat(style.paddingTop) || 12;
        const padLeft = parseFloat(style.paddingLeft) || 12;
        const lineHeight = parseFloat(style.lineHeight) || 21.45;
        const measuredChar = charMeasureRef.current?.getBoundingClientRect().width;
        const charWidth = measuredChar && measuredChar > 0 ? measuredChar : (parseFloat(style.fontSize) || 13) * 0.602;

        const relY = clientY - rect.top + ta.scrollTop - padTop;
        const relX = Math.max(0, clientX - rect.left + ta.scrollLeft - padLeft);

        const lines = value.split("\n");
        const targetLineIdx = Math.max(0, Math.min(lines.length - 1, Math.floor(relY / lineHeight)));
        const targetCol = Math.max(0, Math.min(lines[targetLineIdx].length, Math.round(relX / charWidth)));

        let offset = 0;
        for (let i = 0; i < targetLineIdx; i++) {
          offset += lines[i].length + 1;
        }
        return offset + targetCol;
      },
      [value]
    );

    const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;
      const key = e.key.toLowerCase();
      if (key === "z" && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if ((key === "z" && e.shiftKey) || key === "y") {
        e.preventDefault();
        handleRedo();
      }
    };

    const handleDragOver = (e: DragEvent<HTMLTextAreaElement>) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
      if (!isDragOver) setIsDragOver(true);
      const nextOffset = computeOffsetFromPoint(e.clientX, e.clientY);
      setDropOffset((prev) => (prev === nextOffset ? prev : nextOffset));
    };

    const handleDragLeave = () => {
      setIsDragOver(false);
      setDropOffset(null);
    };

    const handleDrop = (e: DragEvent<HTMLTextAreaElement>) => {
      e.preventDefault();
      const targetPos =
        dropOffset !== null ? dropOffset : computeOffsetFromPoint(e.clientX, e.clientY);
      setIsDragOver(false);
      setDropOffset(null);
      const token =
        e.dataTransfer.getData(FIELD_DRAG_MIME) ||
        e.dataTransfer.getData("text/plain");
      if (!token) return;

      insertAt(token, targetPos, targetPos);
    };

    const handleQuickFix = (badToken: string, suggestion: string) => {
      const idx = value.indexOf(badToken);
      if (idx === -1) return;
      const ta = textareaRef.current;
      const savedScroll = ta ? { top: ta.scrollTop, left: ta.scrollLeft } : undefined;
      const next = value.slice(0, idx) + suggestion + value.slice(idx + badToken.length);
      const caret = idx + suggestion.length;
      pushHistory(next, caret, false);
      onChange(next);
      restoreCaret(caret, savedScroll);
    };

    const canUndo = historyIdxRef.current > 0;
    const canRedo = historyIdxRef.current < historyRef.current.length - 1;
    const lineCount = Math.max(1, value.split("\n").length);
    const errorLines = new Set(
      lint.diagnostics.filter((d) => d.severity === "error").map((d) => d.line)
    );

    return (
      <div className="flex flex-col flex-1 min-h-0 gap-2">
        {/* Main editor surface */}
        <div
          className={cn(
            "relative flex flex-1 min-h-0 rounded-xl border bg-[#0b0d12] overflow-hidden transition-colors",
            isDragOver
              ? "border-emerald-400/80 ring-2 ring-emerald-400/30"
              : lint.stats.errorCount > 0
                ? "border-red-500/40"
                : "border-white/15 focus-within:border-white/30"
          )}
        >
          {/* Hidden single-char width probe for exact monospace drop-cursor alignment */}
          <span
            ref={charMeasureRef}
            aria-hidden
            className="pointer-events-none invisible absolute font-mono text-[13px]"
          >
            M
          </span>

          {/* Line numbers gutter */}
          <div
            ref={gutterRef}
            aria-hidden
            className="w-10 shrink-0 select-none overflow-hidden bg-white/[0.02] border-r border-white/10 py-3 text-right pr-2.5 font-mono text-[12px] leading-[1.65] text-white/30"
          >
            {Array.from({ length: lineCount }, (_, idx) => {
              const ln = idx + 1;
              return (
                <div
                  key={ln}
                  className={cn(
                    errorLines.has(ln) && "text-red-400 font-semibold"
                  )}
                >
                  {ln}
                </div>
              );
            })}
          </div>

          {/* Layered highlight mirror + native textarea */}
          <div className="relative flex-1 min-w-0 min-h-0">
            <pre
              ref={highlightRef}
              aria-hidden
              className="pointer-events-none absolute inset-0 m-0 overflow-hidden whitespace-pre-wrap break-words p-3 font-mono text-[13px] leading-[1.65] text-white/85"
            >
              {value ? (
                <>
                  {renderTokensWithDropCaret(lint.tokens, isDragOver ? dropOffset : null)}
                  {/* Trailing newline ensures mirror height stays in sync with textarea */}
                  {value.endsWith("\n") ? "\n" : null}
                </>
              ) : isDragOver ? (
                <span className="inline-block w-[2px] h-[1.25em] align-text-bottom bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.95)]" />
              ) : (
                <span className="text-white/25">
                  {placeholder ||
                    "Paste your long text here, then drag & drop fields from the left panel (e.g. {{First_Name}}) right where you want them…"}
                </span>
              )}
            </pre>

            <textarea
              ref={textareaRef}
              value={value}
              onChange={(e) => {
                const next = e.target.value;
                const caret = e.target.selectionStart ?? next.length;
                pushHistory(next, caret, true);
                onChange(next);
                rememberSelection();
              }}
              onKeyDown={handleKeyDown}
              onScroll={syncScroll}
              onClick={rememberSelection}
              onKeyUp={rememberSelection}
              onSelect={rememberSelection}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              className="relative z-10 h-full w-full resize-none bg-transparent p-3 font-mono text-[13px] leading-[1.65] text-transparent caret-white selection:bg-primary/35 focus:outline-none whitespace-pre-wrap break-words"
            />

            {isDragOver && (
              <div className="pointer-events-none absolute bottom-3 right-3 z-20 rounded-full bg-emerald-500/20 border border-emerald-400/60 px-3 py-1 text-[11px] font-medium text-emerald-200 backdrop-blur-sm">
                Drop field at green cursor
              </div>
            )}
          </div>
        </div>

        {/* Linting / Diagnostics + Undo/Redo bar */}
        <div className="shrink-0 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex items-center gap-2">
              {lint.stats.errorCount > 0 ? (
                <span className="inline-flex items-center gap-1.5 text-red-300 font-medium">
                  <AlertCircle className="w-3.5 h-3.5 text-red-400" />
                  {lint.stats.errorCount} {lint.stats.errorCount === 1 ? "error" : "errors"}
                  {lint.stats.warningCount > 0 && (
                    <span className="text-amber-300">
                      · {lint.stats.warningCount} {lint.stats.warningCount === 1 ? "warning" : "warnings"}
                    </span>
                  )}
                </span>
              ) : lint.stats.warningCount > 0 ? (
                <span className="inline-flex items-center gap-1.5 text-amber-300 font-medium">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                  {lint.stats.warningCount} {lint.stats.warningCount === 1 ? "warning" : "warnings"}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-emerald-300 font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  Valid template
                </span>
              )}
            </div>
            <div className="flex items-center gap-3 text-white/45 font-mono text-[10px]">
              <div className="inline-flex items-center gap-1 border-r border-white/10 pr-2.5">
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={!canUndo}
                  className="p-1 rounded hover:bg-white/10 hover:text-white disabled:opacity-30 disabled:hover:bg-transparent transition-colors"
                  title="Undo (Ctrl+Z)"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleRedo}
                  disabled={!canRedo}
                  className="p-1 rounded hover:bg-white/10 hover:text-white disabled:opacity-30 disabled:hover:bg-transparent transition-colors"
                  title="Redo (Ctrl+Y / Ctrl+Shift+Z)"
                >
                  <Redo2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <span>{lint.stats.fieldCount} fields</span>
              <span>{lint.stats.lines} lines</span>
              <span>{lint.stats.chars} chars</span>
            </div>
          </div>

          {lint.diagnostics.length > 0 && (
            <div className="mt-2 max-h-24 overflow-y-auto space-y-1 border-t border-white/10 pt-2">
              {lint.diagnostics.map((d, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between gap-2 text-[11px]"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={cn(
                        "shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px]",
                        d.severity === "error"
                          ? "bg-red-500/20 text-red-300"
                          : "bg-amber-500/20 text-amber-300"
                      )}
                    >
                      Ln {d.line}
                    </span>
                    <span
                      className={cn(
                        "truncate",
                        d.severity === "error" ? "text-red-200/90" : "text-amber-200/90"
                      )}
                    >
                      {d.message}
                    </span>
                  </div>
                  {d.badToken && d.suggestion && (
                    <button
                      type="button"
                      onClick={() => handleQuickFix(d.badToken!, d.suggestion!)}
                      className="shrink-0 inline-flex items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 px-2 py-0.5 text-[10px] font-medium text-emerald-200 hover:bg-emerald-500/30 transition-colors"
                    >
                      <Sparkles className="w-2.5 h-2.5" />
                      Fix → {d.suggestion}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }
);

CodeTemplateEditor.displayName = "CodeTemplateEditor";
