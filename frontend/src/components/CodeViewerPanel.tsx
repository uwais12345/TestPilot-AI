import { useEffect, useMemo, useRef } from "react";
import { AlertCircle, Code2, FolderUp, GitBranch, Loader2, Play } from "lucide-react";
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
  findings: Finding[];
  aiFindings: AIFinding[];
  selectedFinding: Finding | null;
  selectedAiFinding: AIFinding | null;
  isLoadingFile: boolean;
  onLoadDemo: () => void;
  onOpenImportModal: () => void;
  onSelectFinding: (finding: Finding) => void;
}

export function CodeViewerPanel({
  activeProject,
  sourceFile,
  findings,
  aiFindings,
  selectedFinding,
  selectedAiFinding,
  isLoadingFile,
  onLoadDemo,
  onOpenImportModal,
  onSelectFinding,
}: CodeViewerPanelProps) {
  const lineRefs = useRef<Map<number, HTMLDivElement>>(new Map());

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

  const aiLinesSet = useMemo(() => {
    const set = new Set<number>();
    if (!sourceFile) return set;
    for (const f of aiFindings) {
      if (f.file_path === sourceFile.file_path) {
        set.add(f.line_number);
      }
    }
    return set;
  }, [aiFindings, sourceFile]);

  useEffect(() => {
    if (
      activeHighlight &&
      sourceFile &&
      activeHighlight.file_path === sourceFile.file_path
    ) {
      const target = lineRefs.current.get(activeHighlight.line_number);
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }
  }, [activeHighlight, sourceFile]);

  if (!activeProject) {
    return (
      <main className="flex flex-1 flex-col items-center justify-center bg-charcoal-950 p-8 text-center">
        <div className="max-w-lg rounded-xl border border-charcoal-700 bg-charcoal-900/90 p-8 shadow-xl">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-lg border border-indigo-500/30 bg-indigo-500/10 text-indigo-400">
            <Code2 className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-semibold text-slate-100">
            TestPilot AI — Code Inspection &amp; AI QA Workspace
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-slate-400">
            Import a Python project ZIP archive, clone a public GitHub repository, or load the
            built-in <span className="font-medium text-slate-200">Buggy Store</span> defective
            demo project to run static/security analysis, Groq AI defect reasoning, fix
            suggestions, and automated Pytest suite generation.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onLoadDemo}
              className="flex items-center gap-2 rounded-md bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              Load Buggy Store Demo
            </button>
            <button
              type="button"
              onClick={onOpenImportModal}
              className="flex items-center gap-2 rounded-md border border-charcoal-600 bg-charcoal-800 px-4 py-2 text-xs font-medium text-slate-200 transition hover:border-indigo-500/60 hover:bg-charcoal-700"
            >
              <FolderUp className="h-3.5 w-3.5" />
              Upload ZIP / GitHub
            </button>
          </div>
          <div className="mt-5 flex items-center justify-center gap-4 text-[11px] text-slate-500">
            <span className="flex items-center gap-1">
              <GitBranch className="h-3 w-3" /> Read-only isolated workspaces
            </span>
            <span>AST + Ruff + Bandit + Groq AI</span>
          </div>
        </div>
      </main>
    );
  }

  if (isLoadingFile) {
    return (
      <main className="flex flex-1 items-center justify-center bg-charcoal-950 text-xs text-slate-400">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-indigo-400" />
        Loading source file...
      </main>
    );
  }

  if (!sourceFile) {
    return (
      <main className="flex flex-1 items-center justify-center bg-charcoal-950 text-xs text-slate-500">
        Select a file from the explorer to inspect its source code.
      </main>
    );
  }

  const lines = sourceFile.content.split(/\r?\n/);
  const isPython = sourceFile.language === "python";
  const activeStart =
    activeHighlight && activeHighlight.file_path === sourceFile.file_path
      ? activeHighlight.line_number
      : null;
  const activeEnd =
    activeHighlight && activeHighlight.file_path === sourceFile.file_path
      ? activeHighlight.end_line ?? activeHighlight.line_number
      : null;

  return (
    <main className="flex min-w-0 flex-1 flex-col bg-charcoal-950">
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-charcoal-700 bg-charcoal-900/70 px-3">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate font-mono text-xs font-medium text-slate-200">
            {sourceFile.file_path}
          </span>
          <span className="rounded bg-charcoal-800 px-1.5 py-0.5 text-[10px] uppercase text-slate-400">
            {sourceFile.language}
          </span>
        </div>
        <span className="text-[11px] text-slate-500">{sourceFile.line_count} lines</span>
      </div>

      <div className="flex-1 overflow-auto font-mono text-[12.5px] leading-6">
        <div className="min-w-max py-2">
          {lines.map((lineText, idx) => {
            const lineNum = idx + 1;
            const lineFindings = fileFindingsByLine.get(lineNum) ?? [];
            const hasAiMark = aiLinesSet.has(lineNum);
            const isSelectedLine =
              activeStart !== null &&
              activeEnd !== null &&
              lineNum >= activeStart &&
              lineNum <= activeEnd;
            const topFinding = lineFindings[0];
            const highlightClass =
              isSelectedLine && activeHighlight
                ? `${SEVERITY_STYLES[activeHighlight.severity].lineBg} border-l-2 ${SEVERITY_STYLES[activeHighlight.severity].border}`
                : lineFindings.length > 0 || hasAiMark
                  ? "bg-amber-500/5 border-l-2 border-l-amber-500/40"
                  : "border-l-2 border-l-transparent hover:bg-charcoal-900/60";

            const tokens = isPython
              ? tokenizePythonLine(lineText)
              : [{ text: lineText || " ", className: "text-slate-300" }];

            return (
              <div
                key={lineNum}
                ref={(el) => {
                  if (el) lineRefs.current.set(lineNum, el);
                  else lineRefs.current.delete(lineNum);
                }}
                className={`flex items-start px-2 ${highlightClass}`}
              >
                <div className="flex w-14 shrink-0 select-none items-center justify-end gap-1.5 pr-3 text-right text-[11px] text-slate-600">
                  {topFinding ? (
                    <button
                      type="button"
                      onClick={() => onSelectFinding(topFinding)}
                      title={`${topFinding.severity}: ${topFinding.title}`}
                      className="text-amber-400 hover:text-amber-300"
                    >
                      <AlertCircle className="h-3 w-3" />
                    </button>
                  ) : hasAiMark ? (
                    <span className="h-2 w-2 rounded-full bg-indigo-400" title="AI Finding" />
                  ) : (
                    <span className="w-3" />
                  )}
                  <span>{lineNum}</span>
                </div>
                <pre className="whitespace-pre pr-6">
                  {tokens.map((span, spanIdx) => (
                    <span key={spanIdx} className={span.className}>
                      {span.text}
                    </span>
                  ))}
                </pre>
              </div>
            );
          })}
        </div>
      </div>
    </main>
  );
}
