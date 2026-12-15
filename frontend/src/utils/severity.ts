import type { SeverityLevel } from "../types/api";

export const SEVERITY_ORDER: SeverityLevel[] = ["Critical", "High", "Medium", "Low", "Info"];

export const SEVERITY_STYLES: Record<
  SeverityLevel,
  { badge: string; dot: string; border: string }
> = {
  Critical: {
    badge: "bg-[#FEF2F2] text-[#B42318] border-[#FECACA]",
    dot: "bg-[#B42318]",
    border: "border-[#FECACA]",
  },
  High: {
    badge: "bg-[#FFF7ED] text-[#A66B12] border-[#FED7AA]",
    dot: "bg-[#A66B12]",
    border: "border-[#FED7AA]",
  },
  Medium: {
    badge: "bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]",
    dot: "bg-[#A66B12]",
    border: "border-[#FDE68A]",
  },
  Low: {
    badge: "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]",
    dot: "bg-[#1D4ED8]",
    border: "border-[#BFDBFE]",
  },
  Info: {
    badge: "bg-[#F4F1ED] text-[#686868] border-[#E4DED7]",
    dot: "bg-[#686868]",
    border: "border-[#E4DED7]",
  },
};

export interface SyntaxToken {
  text: string;
  className: string;
}

const PYTHON_KEYWORDS = new Set([
  "False",
  "None",
  "True",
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
]);

const PYTHON_BUILTINS = new Set([
  "len",
  "range",
  "round",
  "sum",
  "min",
  "max",
  "print",
  "isinstance",
  "enumerate",
  "zip",
  "sorted",
  "any",
  "all",
  "abs",
  "open",
]);

const PYTHON_TYPES = new Set([
  "str",
  "int",
  "float",
  "bool",
  "list",
  "dict",
  "set",
  "tuple",
  "Optional",
  "Any",
  "ValueError",
  "TypeError",
  "KeyError",
  "RuntimeError",
  "ZeroDivisionError",
  "Exception",
]);

const TOKEN_REGEX =
  /(#.*$|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|@[A-Za-z_][A-Za-z0-9_]*|\b[A-Za-z_][A-Za-z0-9_]*\b|\b\d+(?:\.\d+)?\b|[=+\-*/<>!&|%^~]+|\s+|.)/g;

export function tokenizePythonLine(line: string): SyntaxToken[] {
  const tokens: SyntaxToken[] = [];
  let match: RegExpExecArray | null;
  TOKEN_REGEX.lastIndex = 0;

  while ((match = TOKEN_REGEX.exec(line)) !== null) {
    const val = match[0];
    if (val.startsWith("#")) {
      tokens.push({ text: val, className: "text-[#686868] italic" });
    } else if (val.startsWith('"') || val.startsWith("'")) {
      tokens.push({ text: val, className: "text-[#237A45]" });
    } else if (val.startsWith("@")) {
      tokens.push({ text: val, className: "text-[#A66B12]" });
    } else if (PYTHON_KEYWORDS.has(val)) {
      tokens.push({ text: val, className: "text-[#6D28D9] font-medium" });
    } else if (PYTHON_BUILTINS.has(val)) {
      tokens.push({ text: val, className: "text-[#0369A1]" });
    } else if (PYTHON_TYPES.has(val)) {
      tokens.push({ text: val, className: "text-[#0F766E]" });
    } else if (/^\d/.test(val)) {
      tokens.push({ text: val, className: "text-[#A66B12]" });
    } else if (/^[=+\-*/<>!&|%^~]+$/.test(val)) {
      tokens.push({ text: val, className: "text-[#525252]" });
    } else {
      tokens.push({ text: val, className: "text-[#242424]" });
    }
  }
  return tokens;
}
