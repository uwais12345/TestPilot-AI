import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Code2,
  Copy,
  FileCode2,
  FolderUp,
  Lock,
  Play,
  Search,
  X,
} from "lucide-react";
import type { AIFinding, Finding, Project, SeverityLevel, SourceFileResponse } from "../types/api";
import { SEVERITY_STYLES, tokenizePythonLine } from "../utils/severity";

interface ActiveHighlight {
  file_path: string;
  line_number: number;
  end_line: number | null;
  severity: SeverityLevel;
}

interface CodeViewerPanelProps {
  activeProject: Project | null;
  sourceFile: SourceFileResponse | null;
  openTabs: string[];
  findings: Finding[];
  aiFindings: AIFinding[];
  selectedFinding: Finding | null;
  selectedAiFinding: AIFinding | null;
  isLoadingFile: boolean;
  onSelectTab: (filePath: string) => void;
  onCloseTab: (filePath: string) => void;
  onLoadDemo: () => void;
  onOpenImportModal: () => void;
  onSelectFinding: (finding: Finding) => void;
}

interface FoldRegion {
  startLine: number;
  endLine: number;
}

function computePythonFoldRegions(lines: string[]): Map<number, FoldRegion> {
  const regions = new Map<number, FoldRegion>();
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trimStart();
    if (/^(def |async def |class )/.test(trimmed) && trimmed.endsWith(":")) {
      const baseIndent = lines[i].length - trimmed.length;
      let endIdx = i;
      for (let j = i + 1; j < lines.length; j++) {
        const candidate = lines[j];
        if (candidate.trim() === "") {
          continue;
        }
        const indent = candidate.length - candidate.trimStart().length;
        if (indent <= baseIndent) {
          break;
        }
        endIdx = j;
      }
      if (endIdx > i) {
        regions.set(i + 1, { startLine: i + 1, endLine: endIdx + 1 });
      }
    }
  }
  return regions;
}

export function CodeViewerPanel({
  activeProject,
  sourceFile,
  openTabs,
  findings,
  aiFindings,
  selectedFinding,
  selectedAiFinding,
  isLoadingFile,
  onSelectTab,
  onCloseTab,
  onLoadDemo,
  onOpenImportModal,
  onSelectFinding,
}: CodeViewerPanelProps) {
  const lineRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const [copiedSource, setCopiedSource] = useState(false);
  const [findOpen, setFindOpen] = useState(false);
  const [findQuery, setFindQuery] = useState("");
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);
  const [foldedStarts, setFoldedStarts] = useState<Set<number>>(new Set());

  const activeHighlight: ActiveHighlight | null = selectedAiFinding
    ? {
        file_path: selectedAiFinding.file_path,
        line_number: selectedAiFinding.line_number,
        end_line: selectedAiFinding.end_line,
        severity: selectedAiFinding.severity,
      }
    : selectedFinding
      ? {
          file_path: selectedFinding.file_path,
          line_number: selectedFinding.line_number,
          end_line: selectedFinding.end_line,
          severity: selectedFinding.severity,
        }
      : null;

  // Reset folds and find match index when active file changes
  useEffect(() => {
    setFoldedStarts(new Set());
    setActiveMatchIdx(0);
  }, [sourceFile?.file_path]);

  const lines = useMemo(
    () => (sourceFile ? sourceFile.content.split(/\r?\n/) : []),
    [sourceFile]
  );

  const foldRegions = useMemo(() => {
    if (!sourceFile || sourceFile.language !== "python") return new Map<number, FoldRegion>();
    return computePythonFoldRegions(lines);
  }, [lines, sourceFile]);

  const hiddenLines = useMemo(() => {
    const hidden = new Set<number>();
    for (const start of foldedStarts) {
      const region = foldRegions.get(start);
      if (region) {
        for (let ln = region.startLine + 1; ln <= region.endLine; ln++) {
          hidden.add(ln);
        }
      }
    }
    return hidden;
  }, [foldedStarts, foldRegions]);

  const fileFindingsByLine = useMemo(() => {
    const map = new Map<number, Finding[]>();
    if (!sourceFile) return map;
    for (const f of findings) {
      if (f.file_path === sourceFile.file_path) {
        const list = map.get(f.line_number) ?? [];
        list.push(f);
        map.set(f.line_number, list);
      }
    }
    return map;
  }, [findings, sourceFile]);

  const aiFindingsByLine = useMemo(() => {
    const map = new Map<number, AIFinding[]>();
    if (!sourceFile) return map;
    for (const f of aiFindings) {
      if (f.file_path === sourceFile.file_path) {
        const list = map.get(f.line_number) ?? [];
        list.push(f);
        map.set(f.line_number, list);
      }
    }
    return map;
  }, [aiFindings, sourceFile]);

  const matchingLineNumbers = useMemo(() => {
    if (!findQuery.trim()) return [];
    const q = findQuery.toLowerCase();
    const matches: number[] = [];
    lines.forEach((line, idx) => {
      if (line.toLowerCase().includes(q)) {
        matches.push(idx + 1);
      }
    });
    return matches;
  }, [lines, findQuery]);

  // Expand folded section if highlighted line falls inside it, then scroll
  useEffect(() => {
    if (
      activeHighlight &&
      sourceFile &&
      activeHighlight.file_path === sourceFile.file_path
    ) {
      setFoldedStarts((prev) => {
        let changed = false;
        const next = new Set(prev);
        for (const start of prev) {
          const region = foldRegions.get(start);
          if (
            region &&
            activeHighlight.line_number > region.startLine &&
            activeHighlight.line_number <= region.endLine
          ) {
            next.delete(start);
            changed = true;
          }
        }
        return changed ? next : prev;
      });
      const target = lineRefs.current.get(activeHighlight.line_number);
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }
  }, [activeHighlight, sourceFile, foldRegions]);

  useEffect(() => {
    if (matchingLineNumbers.length > 0) {
      const safeIdx = activeMatchIdx % matchingLineNumbers.length;
      const lineNum = matchingLineNumbers[safeIdx];
      const target = lineRefs.current.get(lineNum);
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }
  }, [activeMatchIdx, matchingLineNumbers]);

  const handleCopySource = async () => {
    if (!sourceFile) return;
    try {
      await navigator.clipboard.writeText(sourceFile.content);
      setCopiedSource(true);
      setTimeout(() => setCopiedSource(false), 1600);
    } catch {
      // Clipboard unavailable
    }
  };

  const toggleFold = (lineNumber: number) => {
    setFoldedStarts((prev) => {
      const next = new Set(prev);
      if (next.has(lineNumber)) {
        next.delete(lineNumber);
      } else {
        next.add(lineNumber);
      }
      return next;
    });
  };

  if (!activeProject) {
    return (
      <main className="flex flex-1 flex-col items-center justify-center bg-[#FFFCF9] p-8 text-center">
        <div className="max-w-md rounded-[8px] border border-[#F0DDD1] bg-[#FFF8F3] p-7 shadow-card">
          <div className="mx-auto mb-3.5 flex h-11 w-11 items-center justify-center rounded-[8px] border border-[#F0DDD1] bg-[#FFF1E8] text-[#BF5428]">
            <Code2 className="h-5 w-5" />
          </div>
          <h2 className="text-[16px] font-semibold text-[#2A1A14]">
            No Project Active in Code Workspace
          </h2>
          <p className="mt-1.5 text-[13px] leading-relaxed text-[#756159]">
            Import a Python ZIP archive, clone a public GitHub repository, or load the built-in{" "}
            <strong className="font-semibold text-[#2A1A14]">Buggy Store</strong> project to
            inspect source files safely in read-only mode.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={onLoadDemo}
              className="flex items-center gap-1.5 rounded-[6px] bg-[#BF5428] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#A94420]"
            >
              <Play className="h-3.5 w-3.5" />
              Load Demo Project
            </button>
            <button
              type="button"
              onClick={onOpenImportModal}
              className="flex items-center gap-1.5 rounded-[6px] border border-[#F0DDD1] bg-[#FFF1E8] px-4 py-2 text-xs font-medium text-[#2A1A14] transition-colors hover:bg-[#FCE8DB]"
            >
              <FolderUp className="h-3.5 w-3.5 text-[#BF5428]" />
              Import Project
            </button>
          </div>
        </div>
      </main>
    );
  }

  if (isLoadingFile) {
    return (
      <main className="flex flex-1 items-center justify-center bg-[#FFFCF9] text-[#756159]">
        <div className="flex items-center gap-2 text-xs font-medium">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#F0DDD1] border-t-[#BF5428]" />
          Loading source file...
        </div>
      </main>
    );
  }

  if (!sourceFile) {
    return (
      <main className="flex flex-1 flex-col items-center justify-center bg-[#FFFCF9] p-6 text-center text-[#756159]">
        <FileCode2 className="mb-2 h-8 w-8 text-[#8A7870]" />
        <p className="text-sm font-medium text-[#2A1A14]">Select a source file from Explorer</p>
        <p className="mt-1 text-xs text-[#756159]">
          Click a file on the left or choose any finding on the right to inspect its line.
        </p>
      </main>
    );
  }

  const pathSegments = sourceFile.file_path.split("/");

  return (
    <main className="flex min-w-0 flex-1 flex-col bg-[#FFFCF9]">
      {/* VS Code-style File Tabs Bar */}
      <div className="flex shrink-0 items-center justify-between border-b border-[#F0DDD1] bg-[#FFF8F3]">
        <div className="flex min-w-0 flex-1 items-center overflow-x-auto">
          {(openTabs.length > 0 ? openTabs : [sourceFile.file_path]).map((tabPath) => {
            const active = tabPath === sourceFile.file_path;
            const fileName = tabPath.split("/").pop() ?? tabPath;
            const tabFindings = findings.filter((f) => f.file_path === tabPath).length;
            return (
              <div
                key={tabPath}
                className={`group flex shrink-0 items-center gap-1.5 border-r border-[#F0DDD1] px-3 py-1.5 text-xs transition-colors ${
                  active
                    ? "border-t-2 border-t-[#BF5428] bg-[#FFFCF9] font-medium text-[#2A1A14]"
                    : "border-t-2 border-t-transparent bg-[#FFF8F3] text-[#756159] hover:bg-[#FCE8DB]"
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectTab(tabPath)}
                  className="flex items-center gap-1.5 font-mono text-[11.5px]"
                  title={tabPath}
                >
                  <FileCode2
                    className={`h-3.5 w-3.5 shrink-0 ${
                      tabPath.endsWith(".py") ? "text-[#075985]" : "text-[#8A7870]"
                    }`}
                  />
                  <span>{fileName}</span>
                </button>
                {tabFindings > 0 && (
                  <span className="rounded bg-[#FFEDD5] px-1 py-0 text-[9.5px] font-semibold text-[#B45309]">
                    {tabFindings}
                  </span>
                )}
                {openTabs.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onCloseTab(tabPath)}
                    aria-label={`Close ${fileName}`}
                    className="rounded p-0.5 text-[#8A7870] opacity-75 hover:bg-[#FBE2D0] hover:text-[#2A1A14] hover:opacity-100"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex shrink-0 items-center gap-1 px-2.5">
          <button
            type="button"
            onClick={() => setFindOpen((v) => !v)}
            title="Find in current file"
            className={`flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition-colors ${
              findOpen
                ? "bg-[#FBE2D0] text-[#9A4A2A]"
                : "text-[#756159] hover:bg-[#FCE8DB] hover:text-[#2A1A14]"
            }`}
          >
            <Search className="h-3 w-3" />
            Find
          </button>
          <button
            type="button"
            onClick={() => void handleCopySource()}
            title="Copy source code"
            className="flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-[#756159] transition-colors hover:bg-[#FCE8DB] hover:text-[#2A1A14]"
          >
            {copiedSource ? (
              <>
                <Check className="h-3 w-3 text-[#166534]" />
                <span className="text-[#166534]">Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Breadcrumbs + Read-Only Pill + Optional Find Bar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#F0DDD1] bg-[#FFFCF9] px-3 py-1.5 text-[11px]">
        <div className="flex min-w-0 items-center gap-1 font-mono text-[#756159]">
          {pathSegments.map((seg, i) => (
            <span key={`${seg}-${i}`} className="flex items-center gap-1">
              {i > 0 && <ChevronRight className="h-3 w-3 text-[#8A7870]" />}
              <span
                className={
                  i === pathSegments.length - 1 ? "font-semibold text-[#2A1A14]" : "text-[#756159]"
                }
              >
                {seg}
              </span>
            </span>
          ))}
        </div>

        <div className="flex items-center gap-3 text-[#756159]">
          <span>{sourceFile.line_count} lines</span>
          <span className="text-[#F0DDD1]">|</span>
          <span className="uppercase">{sourceFile.language}</span>
          <span className="flex items-center gap-1 rounded border border-[#F0DDD1] bg-[#FFF8F3] px-1.5 py-0.5 text-[10px] font-medium text-[#756159]">
            <Lock className="h-2.5 w-2.5 text-[#BF5428]" />
            Read-only
          </span>
        </div>
      </div>

      {findOpen && (
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#F0DDD1] bg-[#FFF8F3] px-3 py-1.5 text-xs">
          <div className="flex items-center gap-2">
            <Search className="h-3.5 w-3.5 text-[#8A7870]" />
            <input
              type="text"
              value={findQuery}
              onChange={(e) => {
                setFindQuery(e.target.value);
                setActiveMatchIdx(0);
              }}
              placeholder="Find text in current file..."
              autoFocus
              className="w-60 rounded border border-[#F0DDD1] bg-[#FFFCF9] px-2 py-1 font-mono text-[11.5px] text-[#2A1A14] focus:border-[#BF5428] focus:outline-none"
            />
            <span className="text-[11px] text-[#756159]">
              {findQuery.trim()
                ? matchingLineNumbers.length > 0
                  ? `${(activeMatchIdx % matchingLineNumbers.length) + 1} of ${matchingLineNumbers.length} lines`
                  : "No matches"
                : ""}
            </span>
            {matchingLineNumbers.length > 0 && (
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() =>
                    setActiveMatchIdx(
                      (i) => (i - 1 + matchingLineNumbers.length) % matchingLineNumbers.length
                    )
                  }
                  aria-label="Previous match"
                  className="rounded p-1 text-[#756159] hover:bg-[#FCE8DB] hover:text-[#2A1A14]"
                >
                  <ChevronUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveMatchIdx((i) => (i + 1) % matchingLineNumbers.length)}
                  aria-label="Next match"
                  className="rounded p-1 text-[#756159] hover:bg-[#FCE8DB] hover:text-[#2A1A14]"
                >
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              setFindOpen(false);
              setFindQuery("");
            }}
            className="rounded p-1 text-[#756159] hover:bg-[#FCE8DB] hover:text-[#2A1A14]"
            aria-label="Close find"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Selected finding banner */}
      {activeHighlight && activeHighlight.file_path === sourceFile.file_path && (
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#F0DDD1] bg-[#FFF1E8] px-3 py-1.5 text-xs">
          <div className="flex min-w-0 items-center gap-2">
            <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#BF5428]" />
            <span className="font-mono font-semibold text-[#9A4A2A]">
              L{activeHighlight.line_number}
              {activeHighlight.end_line && activeHighlight.end_line !== activeHighlight.line_number
                ? `–${activeHighlight.end_line}`
                : ""}
            </span>
            <span className="truncate font-medium text-[#2A1A14]">
              {selectedAiFinding
                ? `[AI · ${selectedAiFinding.issue_type}] ${selectedAiFinding.title}`
                : selectedFinding?.title}
            </span>
          </div>
          <span
            className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
              SEVERITY_STYLES[activeHighlight.severity].badge
            }`}
          >
            {activeHighlight.severity}
          </span>
        </div>
      )}

      {/* Read-only Editor Canvas */}
      <div className="min-h-0 flex-1 overflow-auto font-mono text-[13px] leading-[22px]">
        <div className="min-w-max py-2">
          {lines.map((line, idx) => {
            const lineNumber = idx + 1;
            if (hiddenLines.has(lineNumber)) {
              return null;
            }

            const lineFindings = fileFindingsByLine.get(lineNumber) ?? [];
            const lineAiFindings = aiFindingsByLine.get(lineNumber) ?? [];
            const foldRegion = foldRegions.get(lineNumber);
            const isFolded = foldedStarts.has(lineNumber);

            const isSelectedLine =
              activeHighlight !== null &&
              activeHighlight.file_path === sourceFile.file_path &&
              lineNumber >= activeHighlight.line_number &&
              lineNumber <= (activeHighlight.end_line ?? activeHighlight.line_number);

            const hasCriticalOrHigh =
              lineFindings.some((f) => f.severity === "Critical" || f.severity === "High") ||
              lineAiFindings.some((f) => f.severity === "Critical" || f.severity === "High");
            const hasMediumOrLow =
              lineFindings.length > 0 || lineAiFindings.length > 0;

            const isFindMatch =
              findQuery.trim().length > 0 &&
              line.toLowerCase().includes(findQuery.toLowerCase());

            const tokens =
              sourceFile.language === "python"
                ? tokenizePythonLine(line)
                : [{ text: line, className: "text-[#2A1A14]" }];

            // Compute subtle 4-space indentation guide levels
            const leadingSpaces = line.length - line.trimStart().length;
            const indentGuides = Math.floor(leadingSpaces / 4);

            let rowBg = "";
            if (isSelectedLine) {
              rowBg = "bg-[#F8EDE5] ring-1 ring-inset ring-[#EE8654]/50";
            } else if (hasCriticalOrHigh) {
              rowBg = "bg-[#FEE2E2]/55";
            } else if (hasMediumOrLow) {
              rowBg = "bg-[#FEF3C7]/60";
            } else if (isFindMatch) {
              rowBg = "bg-[#FBE2D0]/65";
            }

            return (
              <div
                key={lineNumber}
                ref={(el) => {
                  if (el) lineRefs.current.set(lineNumber, el);
                  else lineRefs.current.delete(lineNumber);
                }}
                className={`group flex min-w-full items-stretch px-2 transition-colors hover:bg-[#F8EDE5]/60 ${rowBg}`}
              >
                {/* Gutter defect marker */}
                <div className="flex w-5 shrink-0 items-center justify-center">
                  {lineFindings.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => onSelectFinding(lineFindings[0])}
                      title={lineFindings.map((f) => `[${f.severity}] ${f.title}`).join("\n")}
                      className={`h-2.5 w-2.5 rounded-full transition-transform hover:scale-125 ${
                        SEVERITY_STYLES[lineFindings[0].severity].dot
                      }`}
                    />
                  ) : lineAiFindings.length > 0 ? (
                    <span
                      title={`AI finding: ${lineAiFindings[0].title}`}
                      className="h-2.5 w-2.5 rounded-full bg-[#BF5428] ring-2 ring-[#FBE2D0]"
                    />
                  ) : null}
                </div>

                {/* Line Number */}
                <span
                  className={`w-10 shrink-0 select-none pr-2 text-right font-mono text-[12px] ${
                    isSelectedLine ? "font-semibold text-[#BF5428]" : "text-[#A8A29E]"
                  }`}
                >
                  {lineNumber}
                </span>

                {/* Fold toggle */}
                <div className="flex w-4 shrink-0 items-center justify-center">
                  {foldRegion && (
                    <button
                      type="button"
                      onClick={() => toggleFold(lineNumber)}
                      title={isFolded ? "Expand block" : "Collapse block"}
                      className="rounded text-[#A8A29E] opacity-70 hover:bg-[#FCE8DB] hover:text-[#2A1A14] group-hover:opacity-100"
                    >
                      {isFolded ? (
                        <ChevronRight className="h-3 w-3" />
                      ) : (
                        <ChevronDown className="h-3 w-3" />
                      )}
                    </button>
                  )}
                </div>

                {/* Indentation guides + syntax-highlighted line */}
                <span className="relative whitespace-pre pr-8">
                  {indentGuides > 0 &&
                    Array.from({ length: indentGuides }).map((_, gIdx) => (
                      <span
                        key={gIdx}
                        aria-hidden="true"
                        style={{ left: `${gIdx * 4}ch` }}
                        className="pointer-events-none absolute top-0 bottom-0 border-l border-[#F0DDD1]"
                      />
                    ))}
                  {line.length === 0 ? (
                    " "
                  ) : (
                    tokens.map((tok, i) => (
                      <span key={i} className={tok.className}>
                        {tok.text}
                      </span>
                    ))
                  )}
                  {isFolded && foldRegion && (
                    <button
                      type="button"
                      onClick={() => toggleFold(lineNumber)}
                      className="ml-2 rounded border border-[#F0DDD1] bg-[#FFF8F3] px-1.5 py-0 text-[10.5px] font-sans text-[#756159] hover:bg-[#FCE8DB]"
                    >
                      ... ({foldRegion.endLine - foldRegion.startLine} lines folded)
                    </button>
                  )}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </main>
  );
}
