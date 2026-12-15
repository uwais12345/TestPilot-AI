import { useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  FileCode2,
  FileText,
  Folder,
  FolderOpen,
  Package,
} from "lucide-react";
import type { DependencyItem, FileTreeNode, Finding } from "../types/api";

interface FileExplorerPanelProps {
  tree: FileTreeNode[];
  totalFiles: number;
  pythonFiles: number;
  selectedFilePath: string | null;
  findings: Finding[];
  dependencies: DependencyItem[];
  onSelectFile: (path: string) => void;
}

function TreeNodeItem({
  node,
  depth,
  selectedFilePath,
  findingsByFile,
  onSelectFile,
}: {
  node: FileTreeNode;
  depth: number;
  selectedFilePath: string | null;
  findingsByFile: Map<string, number>;
  onSelectFile: (path: string) => void;
}) {
  const [expanded, setExpanded] = useState(true);

  if (node.type === "directory") {
    return (
      <div>
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          style={{ paddingLeft: `${depth * 12 + 8}px` }}
          className="flex w-full items-center gap-1.5 py-1 pr-2 text-left text-xs text-slate-300 hover:bg-charcoal-800/70"
        >
          {expanded ? (
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-500" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-500" />
          )}
          {expanded ? (
            <FolderOpen className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
          ) : (
            <Folder className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
          )}
          <span className="truncate font-medium">{node.name}</span>
        </button>
        {expanded &&
          node.children.map((child) => (
            <TreeNodeItem
              key={child.path}
              node={child}
              depth={depth + 1}
              selectedFilePath={selectedFilePath}
              findingsByFile={findingsByFile}
              onSelectFile={onSelectFile}
            />
          ))}
      </div>
    );
  }

  const isSelected = selectedFilePath === node.path;
  const issueCount = findingsByFile.get(node.path) ?? 0;
  const isPython = node.extension === ".py";

  return (
    <button
      type="button"
      onClick={() => onSelectFile(node.path)}
      style={{ paddingLeft: `${depth * 12 + 22}px` }}
      className={`flex w-full items-center justify-between gap-2 py-1 pr-2 text-left text-xs transition ${
        isSelected
          ? "bg-indigo-600/20 text-indigo-200 border-r-2 border-indigo-400"
          : "text-slate-300 hover:bg-charcoal-800/70"
      }`}
    >
      <span className="flex min-w-0 items-center gap-1.5">
        {isPython ? (
          <FileCode2 className="h-3.5 w-3.5 shrink-0 text-sky-400" />
        ) : (
          <FileText className="h-3.5 w-3.5 shrink-0 text-slate-500" />
        )}
        <span className="truncate font-mono text-[11.5px]">{node.name}</span>
      </span>
      {issueCount > 0 && (
        <span className="shrink-0 rounded bg-amber-500/20 px-1.5 py-0.2 text-[10px] font-semibold text-amber-300">
          {issueCount}
        </span>
      )}
    </button>
  );
}

const DEP_BADGE: Record<DependencyItem["category"], string> = {
  external: "bg-indigo-500/15 text-indigo-300 border-indigo-500/30",
  declared: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  internal: "bg-sky-500/15 text-sky-300 border-sky-500/30",
  stdlib: "bg-slate-500/15 text-slate-400 border-slate-600/40",
};

export function FileExplorerPanel({
  tree,
  totalFiles,
  pythonFiles,
  selectedFilePath,
  findings,
  dependencies,
  onSelectFile,
}: FileExplorerPanelProps) {
  const [depsOpen, setDepsOpen] = useState(true);

  const findingsByFile = useMemo(() => {
    const map = new Map<string, number>();
    for (const f of findings) {
      map.set(f.file_path, (map.get(f.file_path) ?? 0) + 1);
    }
    return map;
  }, [findings]);

  return (
    <aside className="flex h-full w-64 shrink-0 flex-col border-r border-charcoal-700 bg-charcoal-900">
      <div className="flex items-center justify-between border-b border-charcoal-700 px-3 py-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Explorer
        </span>
        <span className="text-[11px] text-slate-500">
          {pythonFiles} py / {totalFiles} files
        </span>
      </div>

      <div className="flex-1 overflow-y-auto py-1">
        {tree.length === 0 ? (
          <div className="px-3 py-6 text-center text-xs text-slate-500">
            Import a project or load the demo workspace to inspect files.
          </div>
        ) : (
          tree.map((node) => (
            <TreeNodeItem
              key={node.path}
              node={node}
              depth={0}
              selectedFilePath={selectedFilePath}
              findingsByFile={findingsByFile}
              onSelectFile={onSelectFile}
            />
          ))
        )}
      </div>

      <div className="border-t border-charcoal-700">
        <button
          type="button"
          onClick={() => setDepsOpen((v) => !v)}
          className="flex w-full items-center justify-between px-3 py-2 text-left hover:bg-charcoal-800/60"
        >
          <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <Package className="h-3.5 w-3.5 text-indigo-400" />
            Dependencies ({dependencies.length})
          </span>
          {depsOpen ? (
            <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 text-slate-500" />
          )}
        </button>

        {depsOpen && (
          <div className="max-h-48 overflow-y-auto border-t border-charcoal-800 px-2.5 py-2">
            {dependencies.length === 0 ? (
              <p className="text-[11px] text-slate-500">
                Run analysis to extract internal, external, and declared dependencies.
              </p>
            ) : (
              <div className="space-y-1">
                {dependencies.map((dep, idx) => (
                  <div
                    key={`${dep.category}-${dep.name}-${dep.source}-${idx}`}
                    className="flex items-center justify-between gap-2 rounded bg-charcoal-950/60 px-2 py-1 text-[11px]"
                  >
                    <span className="truncate font-mono text-slate-200" title={`${dep.name} (${dep.source})`}>
                      {dep.name}
                      {dep.spec ? <span className="text-slate-500"> {dep.spec}</span> : null}
                    </span>
                    <span
                      className={`shrink-0 rounded border px-1.5 py-0.2 text-[9.5px] font-medium uppercase ${DEP_BADGE[dep.category]}`}
                    >
                      {dep.category}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
