import type { ReactNode } from "react";
import { Search, X } from "lucide-react";
import { TOKENS } from "../../design-system/tokens";

interface ActionToolbarProps {
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
  searchAriaLabel?: string;
  leftSlot?: ReactNode;
  rightSlot?: ReactNode;
  embedded?: boolean;
}

/**
 * Consistent filter/search/control bar used identically across Projects, AI Analysis,
 * Test Runner, and Learning Memory.
 */
export function ActionToolbar({
  searchValue,
  onSearchChange,
  searchPlaceholder = "Search...",
  searchAriaLabel = "Search",
  leftSlot,
  rightSlot,
  embedded = false,
}: ActionToolbarProps) {
  const hasSearch = typeof onSearchChange === "function";

  return (
    <div
      className={`flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between ${
        embedded
          ? ""
          : `${TOKENS.layout.cardRadius} border border-[#E6E2DC] bg-[#FFFFFF] p-2.5 shadow-card`
      }`}
    >
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
        {leftSlot}
        {hasSearch && (
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#857F77]" />
            <input
              type="search"
              value={searchValue ?? ""}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={searchPlaceholder}
              aria-label={searchAriaLabel}
              className={`${TOKENS.layout.inputControl} w-full pl-8 pr-8`}
            />
            {searchValue && (
              <button
                type="button"
                onClick={() => onSearchChange("")}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-[#857F77] hover:text-[#181715]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      {rightSlot && (
        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          {rightSlot}
        </div>
      )}
    </div>
  );
}
