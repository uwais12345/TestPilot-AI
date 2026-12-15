import type { SeverityLevel } from "../types/api";

export const SEVERITY_ORDER: SeverityLevel[] = ["Critical", "High", "Medium", "Low", "Info"];

export const SEVERITY_STYLES: Record<
  SeverityLevel,
  { badge: string; dot: string; lineBg: string; border: string }
> = {
  Critical: {
    badge: "bg-rose-500/15 text-rose-300 border border-rose-500/40",
    dot: "bg-rose-400",
    lineBg: "bg-rose-500/15",
    border: "border-l-rose-400",
  },
  High: {
    badge: "bg-orange-500/15 text-orange-300 border border-orange-500/40",
    dot: "bg-orange-400",
    lineBg: "bg-orange-500/15",
    border: "border-l-orange-400",
  },
  Medium: {
    badge: "bg-amber-500/15 text-amber-300 border border-amber-500/40",
    dot: "bg-amber-400",
    lineBg: "bg-amber-500/15",
    border: "border-l-amber-400",
  },
  Low: {
    badge: "bg-sky-500/15 text-sky-300 border border-sky-500/40",
    dot: "bg-sky-400",
    lineBg: "bg-sky-500/10",
    border: "border-l-sky-400",
  },
  Info: {
    badge: "bg-slate-500/15 text-slate-300 border border-slate-500/40",
    dot: "bg-slate-400",
    lineBg: "bg-slate-500/10",
    border: "border-l-slate-400",
  },
};

export interface TokenSpan {
  text: string;
  className: string;
}

const PY_KEYWORDS = new Set([
  "and",
  "as",
  "assert",
  "async",
  "await",
  "break",
  "class",
  "continue",
  "def",
  "del",
  "elif",
  "else",
  "except",
  "finally",
  "for",
  "from",
  "global",
  "if",
  "import",
  "in",
  "is",
  "lambda",
  "nonlocal",
  "not",
  "or",
  "pass",
  "raise",
  "return",
  "try",
  "while",
  "with",
  "yield",
  "True",
  "False",
  "None",
]);

const PY_BUILTINS = new Set([
  "bool",
  "bytes",
  "dict",
  "float",
  "int",
  "len",
  "list",
  "max",
  "min",
  "print",
  "range",
  "round",
  "set",
  "str",
  "sum",
  "tuple",
  "type",
]);

const TOKEN_RE =
  /(#.*$)|("""[\s\S]*?"""|'''[\s\S]*?'''|f?"(?:\\.|[^"\\])*"|f?'(?:\\.|[^'\\])*')|(@[A-Za-z_][A-Za-z0-9_.]*)|(\b\d+(?:\.\d+)?\b)|(\b[A-Za-z_][A-Za-z0-9_]*\b)/gm;

export function tokenizePythonLine(line: string): TokenSpan[] {
  if (!line) {
    return [{ text: " ", className: "" }];
  }

  const spans: TokenSpan[] = [];
  let lastIndex = 0;
  TOKEN_RE.lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = TOKEN_RE.exec(line)) !== null) {
    if (match.index > lastIndex) {
      spans.push({ text: line.slice(lastIndex, match.index), className: "text-slate-300" });
    }
    const [full, comment, strLit, decorator, numLit, ident] = match;
    if (comment) {
      spans.push({ text: full, className: "text-slate-500 italic" });
    } else if (strLit) {
      spans.push({ text: full, className: "text-emerald-300" });
    } else if (decorator) {
      spans.push({ text: full, className: "text-amber-300" });
    } else if (numLit) {
      spans.push({ text: full, className: "text-orange-300" });
    } else if (ident) {
      if (PY_KEYWORDS.has(ident)) {
        spans.push({ text: full, className: "text-indigo-400 font-medium" });
      } else if (PY_BUILTINS.has(ident)) {
        spans.push({ text: full, className: "text-cyan-300" });
      } else {
        spans.push({ text: full, className: "text-slate-200" });
      }
    }
    lastIndex = match.index + full.length;
  }

  if (lastIndex < line.length) {
    spans.push({ text: line.slice(lastIndex), className: "text-slate-300" });
  }

  return spans;
}
