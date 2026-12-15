import type { SeverityLevel } from "../types/api";

export const SEVERITY_ORDER: SeverityLevel[] = ["Critical", "High", "Medium", "Low", "Info"];

export const SEVERITY_STYLES: Record<
  SeverityLevel,
  { badge: string; dot: string; lineBg: string; border: string }
> = {
  Critical: {
    badge: "bg-[#FEE2E2] text-[#B91C1C] border border-[#FECACA]",
    dot: "bg-[#B91C1C]",
    lineBg: "bg-[#FEE2E2]/80",
    border: "border-l-[#B91C1C]",
  },
  High: {
    badge: "bg-[#FFEDD5] text-[#B45309] border border-[#FED7AA]",
    dot: "bg-[#B45309]",
    lineBg: "bg-[#FFEDD5]/80",
    border: "border-l-[#B45309]",
  },
  Medium: {
    badge: "bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A]",
    dot: "bg-[#92400E]",
    lineBg: "bg-[#FEF3C7]/80",
    border: "border-l-[#92400E]",
  },
  Low: {
    badge: "bg-[#DBEAFE] text-[#1D4ED8] border border-[#BFDBFE]",
    dot: "bg-[#1D4ED8]",
    lineBg: "bg-[#DBEAFE]/70",
    border: "border-l-[#1D4ED8]",
  },
  Info: {
    badge: "bg-[#F1F5F9] text-[#475569] border border-[#CBD5E1]",
    dot: "bg-[#475569]",
    lineBg: "bg-[#F1F5F9]",
    border: "border-l-[#475569]",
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

const PY_TYPES = new Set([
  "bool",
  "bytes",
  "dict",
  "float",
  "int",
  "list",
  "set",
  "str",
  "tuple",
  "Optional",
  "Literal",
  "Any",
]);

const PY_BUILTINS = new Set([
  "len",
  "max",
  "min",
  "print",
  "range",
  "round",
  "sum",
  "type",
  "isinstance",
  "ValueError",
  "ZeroDivisionError",
  "NameError",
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
      spans.push({ text: line.slice(lastIndex, match.index), className: "text-[#44403C]" });
    }
    const [full, comment, strLit, decorator, numLit, ident] = match;
    if (comment) {
      spans.push({ text: full, className: "text-[#78716C] italic" });
    } else if (strLit) {
      spans.push({ text: full, className: "text-[#166534]" });
    } else if (decorator) {
      spans.push({ text: full, className: "text-[#B45309]" });
    } else if (numLit) {
      spans.push({ text: full, className: "text-[#B45309]" });
    } else if (ident) {
      if (PY_KEYWORDS.has(ident)) {
        spans.push({ text: full, className: "text-[#7C3AED] font-medium" });
      } else if (PY_TYPES.has(ident)) {
        spans.push({ text: full, className: "text-[#0369A1]" });
      } else if (PY_BUILTINS.has(ident)) {
        spans.push({ text: full, className: "text-[#075985]" });
      } else {
        // Check if followed by '(' -> function call/definition highlight
        const nextChar = line[match.index + full.length];
        spans.push({
          text: full,
          className: nextChar === "(" ? "text-[#075985] font-medium" : "text-[#2A1A14]",
        });
      }
    }
    lastIndex = match.index + full.length;
  }

  if (lastIndex < line.length) {
    spans.push({ text: line.slice(lastIndex), className: "text-[#44403C]" });
  }

  return spans;
}
