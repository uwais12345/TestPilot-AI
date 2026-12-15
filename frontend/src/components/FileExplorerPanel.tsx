import { useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  FileCode2,
  FileText,
  Folder,
  FolderOpen,
  Package,
  Search,
  X,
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
  width?: number;
  fullWidth?: boolean;
}

function filterTree(nodes: FileTreeNode[], query: string): FileTreeNode[] {
  if (!query) return nodes;
  const q = query.toLowerCase();
  const result: FileTreeNode[] = [];
  for (const node of nodes) {
    if (node.type === "file") {
      if (node.name.toLowerCase().includes(q) || node.path.toLowerCase().includes(q)) {
        result.push(node);
      }
    } else {
      const filteredChildren = filterTree(node.children, query);
      if (filteredChildren.length > 0 || node.name.toLowerCase().includes(q)) {
        result.push({
          ...node,
          children: filteredChildren,
        });
      }
    }
  }
  return result;
}

function TreeNodeItem({
  node,
  depth,
  selectedFilePath,
  findingsByFile,
  onSelectFile,
  forceExpanded,
}: {
  node: FileTreeNode;
  depth: number;
  selectedFilePath: string | null;
  findingsByFile: Map<string, number>;
  onSelectFile: (path: string) => void;
  forceExpanded: boolean;
}) {
  const [expanded, setExpanded] = useState(true);
  const isExpanded = forceExpanded || expanded;

  if (node.type === "directory") {
    return (
      <div>
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          style={{ paddingLeft: `${depth * 12 + 8}px` }}
          className="flex w-full items-center gap-1.5 py-1 pr-2 text-left text-xs text-[#242424] transition-colors hover:bg-[#FAF8F5]"
        >
          {isExpanded ? (
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#686868]" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#686868]" />
          )}
          {isExpanded ? (
            <FolderOpen className="h-3.5 w-3.5 shrink-0 text-[#A34E2C]" />
          ) : (
            <Folder className="h-3.5 w-3.5 shrink-0 text-[#A34E2C]" />
          )}
          <span className="truncate font-medium">{node.name}</span>
        </button>
        {isExpanded &&
          node.children.map((child) => (
            <TreeNodeItem
              key={child.path}
              node={child}
              depth={depth + 1}
              selectedFilePath={selectedFilePath}
              findingsByFile={findingsByFile}
              onSelectFile={onSelectFile}
              forceExpanded={forceExpanded}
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
      className={`flex w-full items-center justify-between gap-2 py-1 pr-2 text-left text-xs transition-colors ${
        isSelected
          ? "border-r-2 border-[#A34E2C] bg-[#F4F1ED] font-semibold text-[#242424]"
          : "text-[#242424] hover:bg-[#FAF8F5]"
      }`}
    >
      <span className="flex min-w-0 items-center gap-1.5">
        {isPython ? (
          <FileCode2 className="h-3.5 w-3.5 shrink-0 text-[#0369A1]" />
        ) : (
          <FileText className="h-3.5 w-3.5 shrink-0 text-[#686868]" />
        )}
        <span className="truncate font-mono text-[11.5px]">{node.name}</span>
      </span>
      {issueCount > 0 && (
        <span className="shrink-0 rounded border border-[#FED7AA] bg-[#FFF7ED] px-1.5 py-0.5 text-[10px] font-semibold text-[#A66B12]">
          {issueCount}
        </span>
      )}
    </button>
  );
}

export function FileExplorerPanel({
  tree,
  totalFiles,
  pythonFiles,
  selectedFilePath,
  findings,
  dependencies,
  onSelectFile,
  width = 240,
  fullWidth = false,
}: FileExplorerPanelProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [depsExpanded, setDepsExpanded] = useState(true);

  const findingsByFile = useMemo(() => {
    const map = new Map<string, number>();
    for (const f of findings) {
      map.set(f.file_path, (map.get(f.file_path) ?? 0) + 1);
    }
    return map;
  }, [findings]);

  const filteredTree = useMemo(
    () => filterTree(tree, searchQuery.trim()),
    [tree, searchQuery]
  );

  const groupedDeps = useMemo(() => {
    const groups: Record<string, DependencyItem[]> = {
      external: [],
      declared: [],
      stdlib: [],
      internal: [],
    };
    for (const dep of dependencies) {
      if (groups[dep.category]) {
        groups[dep.category].push(dep);
      }
    }
    return groups;
  }, [dependencies]);

  return (
    <aside
      style={fullWidth ? undefined : { width: `${width}px` }}
      className={`flex h-full shrink-0 flex-col bg-[#FFFFFF] ${
        fullWidth ? "w-full min-w-0" : "border-r border-[#E4DED7]"
      }`}
    >
      <div className="border-b border-[#E4DED7] bg-[#FAF8F5] px-3 py-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#686868]">
            Explorer
          </span>
          <span className="text-[10.5px] font-medium text-[#686868]">
            {pythonFiles} py · {totalFiles} files
          </span>
        </div>

        <div className="relative mt-1.5">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-[#686868]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search files..."
            aria-label="Search files"
            className="w-full rounded-[6px] border border-[#E4DED7] bg-[#FFFFFF] py-1 pl-6 pr-6 text-[11.5px] text-[#242424] placeholder:text-[#686868] focus:border-[#A34E2C] focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Clear file search"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-[#686868] hover:bg-[#F4F1ED] hover:text-[#242424]"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto py-1">
        {tree.length === 0 ? (
          <div className="px-3 py-6 text-center text-xs text-[#686868]">
            No project loaded.
          </div>
        ) : filteredTree.length === 0 ? (
          <div className="px-3 py-6 text-center text-xs text-[#686868]">
            No files match "{searchQuery}".
          </div>
        ) : (
          filteredTree.map((node) => (
            <TreeNodeItem
              key={node.path}
              node={node}
              depth={0}
              selectedFilePath={selectedFilePath}
              findingsByFile={findingsByFile}
              onSelectFile={onSelectFile}
              forceExpanded={Boolean(searchQuery.trim())}
            />
          ))
        )}
      </div>

      <div className="border-t border-[#E4DED7] bg-[#FAF8F5]">
        <button
          type="button"
          onClick={() => setDepsExpanded((v) => !v)}
          className="flex w-full items-center justify-between px-3 py-2 text-left transition-colors hover:bg-[#F4F1ED]"
        >
          <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#686868]">
            {depsExpanded ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" />
            )}
            <Package className="h-3.5 w-3.5 text-[#A34E2C]" />
            Dependencies
          </span>
          <span className="rounded border border-[#E4DED7] bg-[#FFFFFF] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#242424]">
            {dependencies.length}
          </span>
        </button>

        {depsExpanded && (
          <div className="max-h-40 overflow-y-auto border-t border-[#E4DED7] bg-[#FFFFFF] px-3 py-2">
            {dependencies.length === 0 ? (
              <p className="text-[11px] text-[#686868]">
                Run static analysis to inspect dependencies.
              </p>
            ) : (
              <div className="space-y-2 text-[11px]">
                {(["declared", "external", "internal", "stdlib"] as const).map((cat) => {
                  const items = groupedDeps[cat];
                  if (!items || items.length === 0) return null;
                  const unique = Array.from(
                    new Map(items.map((item) => [item.name, item])).values()
                  );
                  return (
                    <div key={cat}>
                      <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-[#686868]">
                        {cat} ({unique.length})
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {unique.slice(0, 14).map((dep) => (
                          <span
                            key={`${cat}-${dep.name}`}
                            title={`${dep.source}${dep.spec ? ` (${dep.spec})` : ""}`}
                            className={`rounded border px-1.5 py-0.5 font-mono text-[10.5px] ${
                              cat === "external" || cat === "declared"
                                ? "border-[#C7DEC7] bg-[#F0F9F2] text-[#237A45]"
                                : cat === "internal"
                                  ? "border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]"
                                  : "border-[#E4DED7] bg-[#F4F1ED] text-[#686868]"
                            }`}
                          >
                            {dep.name}
                          </span>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
