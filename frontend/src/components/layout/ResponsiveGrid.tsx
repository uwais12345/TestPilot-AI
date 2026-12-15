import type { ReactNode } from "react";

interface ResponsiveGridProps {
  cols?: 2 | 3 | 4 | 5;
  divided?: boolean;
  className?: string;
  children: ReactNode;
}

const COL_MAP: Record<2 | 3 | 4 | 5, string> = {
  2: "grid-cols-1 md:grid-cols-2",
  3: "grid-cols-1 md:grid-cols-3",
  4: "grid-cols-2 sm:grid-cols-4",
  5: "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5",
};

/**
 * Equal-height responsive grid layout supporting 2-5 column breakdowns from 320px to 1920px+.
 */
export function ResponsiveGrid({
  cols = 4,
  divided = false,
  className = "",
  children,
}: ResponsiveGridProps) {
  if (divided) {
    const divideClasses =
      cols === 2 || cols === 3
        ? "divide-y divide-[#EFECE7] md:divide-y-0 md:divide-x"
        : "divide-y divide-[#EFECE7] sm:divide-y-0 sm:divide-x";
    return <div className={`grid ${COL_MAP[cols]} ${divideClasses} ${className}`}>{children}</div>;
  }

  return <div className={`grid items-stretch gap-4 ${COL_MAP[cols]} ${className}`}>{children}</div>;
}
