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
  WrapText,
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
  const [wrapLines, setWrapLines] = useState(false);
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
      <main className="flex flex-1 flex-col items-center justify-center bg-[#FFFFFF] p-8 text-center">
        <div className="max-w-md rounded-[8px] border border-[#E4DED7] bg-[#FAF8F5] p-6 shadow-card">
          <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-[6px] border border-[#E4DED7] bg-[#FFFFFF] text-[#A34E2C]">
            <Code2 className="h-5 w-5" />
          </div>
          <h2 className="text-[16px] font-semibold text-[#242424]">No Active Project</h2>
          <p className="mt-1.5 text-[13px] text-[#686868]">
            Import a Python archive, GitHub repository, or load the built-in{" "}
            <strong className="font-semibold text-[#242424]">Buggy Store</strong> demo to inspect
            source files in read-only mode.
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={onLoadDemo}
              className="flex items-center gap-1.5 rounded-[6px] bg-[#A34E2C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#8D4023]"
            >
              <Play className="h-3.5 w-3.5" />
              Load Demo Project
            </button>
            <button
              type="button"
              onClick={onOpenImportModal}
              className="flex items-center gap-1.5 rounded-[6px] border border-[#E4DED7] bg-[#FFFFFF] px-4 py-2 text-xs font-medium text-[#242424] hover:bg-[#F4F1ED]"
            >
              <FolderUp className="h-3.5 w-3.5 text-[#A34E2C]" />
              Import Project
            </button>
          </div>
        </div>
      </main>
    );
  }

  if (isLoadingFile) {
    return (
      <main className="flex flex-1 flex-col gap-3 bg-[#FFFFFF] p-4">
        <div className="h-6 w-48 animate-pulse rounded bg-[#F4F1ED]" />
        <div className="space-y-2">
          {Array.from({ length: 12 }).map((_, i) => (
            <div
              key={i}
              className="h-4 animate-pulse rounded bg-[#FAF8F5]"
              style={{ width: `${55 + ((i * 13) % 40)}%` }}
            />
          ))}
        </div>
      </main>
    );
  }

  if (!sourceFile) {
    return (
      <main className="flex flex-1 flex-col items-center justify-center bg-[#FFFFFF] p-6 text-center text-[#686868]">
        <FileCode2 className="mb-2 h-7 w-7 text-[#686868]" />
        <p className="text-sm font-medium text-[#242424]">Select a source file</p>
        <p className="mt-1 text-xs">Choose a file in Explorer or click any finding to inspect its line.</p>
      </main>
    );
  }

  const pathSegments = sourceFile.file_path.split("/");

  return (
    <main className="flex min-w-0 flex-1 flex-col bg-[#FFFFFF]">
      {/* File Tabs Bar */}
      <div className="flex shrink-0 items-center justify-between border-b border-[#E4DED7] bg-[#FAF8F5]">
        <div className="flex min-w-0 flex-1 items-center overflow-x-auto">
          {(openTabs.length > 0 ? openTabs : [sourceFile.file_path]).map((tabPath) => {
            const active = tabPath === sourceFile.file_path;
            const fileName = tabPath.split("/").pop() ?? tabPath;
            const tabFindings = findings.filter((f) => f.file_path === tabPath).length;
            return (
              <div
                key={tabPath}
                className={`group flex shrink-0 items-center gap-1.5 border-r border-[#E4DED7] px-3 py-1.5 text-xs transition-colors ${
                  active
                    ? "border-t-2 border-t-[#A34E2C] bg-[#FFFFFF] font-medium text-[#242424]"
                    : "border-t-2 border-t-transparent bg-[#FAF8F5] text-[#686868] hover:bg-[#F4F1ED]"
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
                      tabPath.endsWith(".py") ? "text-[#0369A1]" : "text-[#686868]"
                    }`}
                  />
                  <span>{fileName}</span>
                </button>
                {tabFindings > 0 && (
                  <span className="rounded border border-[#FED7AA] bg-[#FFF7ED] px-1 text-[9.5px] font-semibold text-[#A66B12]">
                    {tabFindings}
                  </span>
                )}
                {openTabs.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onCloseTab(tabPath)}
                    aria-label={`Close ${fileName}`}
                    className="rounded p-0.5 text-[#686868] opacity-75 hover:bg-[#E4DED7] hover:text-[#242424] hover:opacity-100"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex shrink-0 items-center gap-1 px-2">
          <button
            type="button"
            onClick={() => setWrapLines((v) => !v)}
            title={wrapLines ? "Disable word wrap" : "Enable word wrap"}
            className={`flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition-colors ${
              wrapLines
                ? "bg-[#F4F1ED] font-semibold text-[#A34E2C]"
                : "text-[#686868] hover:bg-[#F4F1ED] hover:text-[#242424]"
            }`}
          >
            <WrapText className="h-3 w-3" />
            Wrap
          </button>
          <button
            type="button"
            onClick={() => setFindOpen((v) => !v)}
            title="Find in file"
            className={`flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition-colors ${
              findOpen
                ? "bg-[#F4F1ED] font-semibold text-[#A34E2C]"
                : "text-[#686868] hover:bg-[#F4F1ED] hover:text-[#242424]"
            }`}
          >
            <Search className="h-3 w-3" />
            Find
          </button>
          <button
            type="button"
            onClick={() => void handleCopySource()}
            title="Copy source code"
            className="flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-[#686868] transition-colors hover:bg-[#F4F1ED] hover:text-[#242424]"
          >
            {copiedSource ? (
              <>
                <Check className="h-3 w-3 text-[#237A45]" />
                <span className="text-[#237A45]">Copied</span>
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

      {/* Breadcrumbs + Read-Only Indicator */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#E4DED7] bg-[#FFFFFF] px-3 py-1 text-[11px]">
        <div className="flex min-w-0 items-center gap-1 font-mono text-[#686868]">
          {pathSegments.map((seg, i) => (
            <span key={`${seg}-${i}`} className="flex items-center gap-1">
              {i > 0 && <ChevronRight className="h-3 w-3" />}
              <span className={i === pathSegments.length - 1 ? "font-semibold text-[#242424]" : ""}>
                {seg}
              </span>
            </span>
          ))}
        </div>

        <div className="flex items-center gap-3 text-[#686868]">
          <span>{sourceFile.line_count} lines</span>
          <span className="uppercase">{sourceFile.language}</span>
          <span className="flex items-center gap-1 rounded border border-[#E4DED7] bg-[#FAF8F5] px-1.5 py-0.5 text-[10px] font-medium">
            <Lock className="h-2.5 w-2.5 text-[#A34E2C]" />
            Read-only
          </span>
        </div>
      </div>

      {findOpen && (
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#E4DED7] bg-[#FAF8F5] px-3 py-1.5 text-xs">
          <div className="flex items-center gap-2">
            <Search className="h-3.5 w-3.5 text-[#686868]" />
            <input
              type="text"
              value={findQuery}
              onChange={(e) => {
                setFindQuery(e.target.value);
                setActiveMatchIdx(0);
              }}
              placeholder="Find text in file..."
              autoFocus
              className="w-56 rounded-[6px] border border-[#E4DED7] bg-[#FFFFFF] px-2 py-1 font-mono text-[11.5px] text-[#242424] focus:border-[#A34E2C] focus:outline-none"
            />
            <span className="text-[11px] text-[#686868]">
              {findQuery.trim()
                ? matchingLineNumbers.length > 0
                  ? `${(activeMatchIdx % matchingLineNumbers.length) + 1} of ${matchingLineNumbers.length}`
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
                  className="rounded p-1 text-[#686868] hover:bg-[#E4DED7] hover:text-[#242424]"
                >
                  <ChevronUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveMatchIdx((i) => (i + 1) % matchingLineNumbers.length)}
                  aria-label="Next match"
                  className="rounded p-1 text-[#686868] hover:bg-[#E4DED7] hover:text-[#242424]"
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
            className="rounded p-1 text-[#686868] hover:bg-[#E4DED7] hover:text-[#242424]"
            aria-label="Close find"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {activeHighlight && activeHighlight.file_path === sourceFile.file_path && (
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#E4DED7] bg-[#F4F1ED] px-3 py-1.5 text-xs">
          <div className="flex min-w-0 items-center gap-2">
            <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#A34E2C]" />
            <span className="font-mono font-semibold text-[#A34E2C]">
              L{activeHighlight.line_number}
              {activeHighlight.end_line && activeHighlight.end_line !== activeHighlight.line_number
                ? `–${activeHighlight.end_line}`
                : ""}
            </span>
            <span className="truncate font-medium text-[#242424]">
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

      {/* Read-only Editor */}
      <div className="min-h-0 flex-1 overflow-auto font-mono text-[13px] leading-[22px]">
        <div className={`${wrapLines ? "w-full" : "min-w-max"} py-2`}>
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
            const hasMediumOrLow = lineFindings.length > 0 || lineAiFindings.length > 0;

            const isFindMatch =
              findQuery.trim().length > 0 &&
              line.toLowerCase().includes(findQuery.toLowerCase());

            const tokens =
              sourceFile.language === "python"
                ? tokenizePythonLine(line)
                : [{ text: line, className: "text-[#242424]" }];

            const leadingSpaces = line.length - line.trimStart().length;
            const indentGuides = Math.floor(leadingSpaces / 4);

            let rowBg = "";
            if (isSelectedLine) {
              rowBg = "bg-[#F4F1ED] ring-1 ring-inset ring-[#A34E2C]/45";
            } else if (hasCriticalOrHigh) {
              rowBg = "bg-[#FEF2F2]";
            } else if (hasMediumOrLow) {
              rowBg = "bg-[#FFFBEB]";
            } else if (isFindMatch) {
              rowBg = "bg-[#F4F1ED]";
            }

            return (
              <div
                key={lineNumber}
                ref={(el) => {
                  if (el) lineRefs.current.set(lineNumber, el);
                  else lineRefs.current.delete(lineNumber);
                }}
                className={`group flex min-w-full items-stretch px-2 transition-colors hover:bg-[#FAF8F5] ${rowBg}`}
              >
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
                      className="h-2.5 w-2.5 rounded-full bg-[#A34E2C] ring-2 ring-[#E4DED7]"
                    />
                  ) : null}
                </div>

                <span
                  className={`w-10 shrink-0 select-none pr-2 text-right font-mono text-[12px] ${
                    isSelectedLine ? "font-semibold text-[#A34E2C]" : "text-[#686868]"
                  }`}
                >
                  {lineNumber}
                </span>

                <div className="flex w-4 shrink-0 items-center justify-center">
                  {foldRegion && (
                    <button
                      type="button"
                      onClick={() => toggleFold(lineNumber)}
                      title={isFolded ? "Expand block" : "Collapse block"}
                      className="rounded text-[#686868] opacity-70 hover:bg-[#E4DED7] hover:text-[#242424] group-hover:opacity-100"
                    >
                      {isFolded ? (
                        <ChevronRight className="h-3 w-3" />
                      ) : (
                        <ChevronDown className="h-3 w-3" />
                      )}
                    </button>
                  )}
                </div>

                <span
                  className={`relative pr-6 ${
                    wrapLines ? "min-w-0 flex-1 whitespace-pre-wrap break-words" : "whitespace-pre"
                  }`}
                >
                  {!wrapLines &&
                    indentGuides > 0 &&
                    Array.from({ length: indentGuides }).map((_, gIdx) => (
                      <span
                        key={gIdx}
                        aria-hidden="true"
                        style={{ left: `${gIdx * 4}ch` }}
                        className="pointer-events-none absolute top-0 bottom-0 border-l border-[#E4DED7]"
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
                      className="ml-2 rounded border border-[#E4DED7] bg-[#FAF8F5] px-1.5 py-0 font-sans text-[10.5px] text-[#686868] hover:bg-[#F4F1ED]"
                    >
                      ... ({foldRegion.endLine - foldRegion.startLine} lines)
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
