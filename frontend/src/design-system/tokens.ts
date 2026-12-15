/**
 * Centralized design tokens and shared layout class presets for TestPilot AI.
 * Keeps spacing, typography, container widths, borders, and button heights consistent
 * across all seven workspace modules.
 */

export const TOKENS = {
  colors: {
    pageBg: "#FAF9F7",
    surface: "#FFFFFF",
    sidebar: "#F4F2EE",
    hover: "#ECE8E1",
    border: "#E6E2DC",
    divider: "#EFECE7",
    textPrimary: "#181715",
    textSecondary: "#5C5852",
    textMuted: "#857F77",
    accent: "#B84A24",
    accentHover: "#9C3C1B",
    accentSoft: "#FDF3EF",
    accentBorder: "#F4D0C2",
    success: "#15803D",
    successSoft: "#F0FDF4",
    successBorder: "#BBF7D0",
    warning: "#B54708",
    warningSoft: "#FFFAEB",
    warningBorder: "#FEDF89",
    danger: "#B42318",
    dangerSoft: "#FEF3F2",
    dangerBorder: "#FECDCA",
  },
  layout: {
    container: "mx-auto w-full max-w-6xl",
    pagePadX: "px-4 sm:px-6",
    pagePadY: "py-5",
    headerPadY: "py-4",
    sectionGap: "space-y-5",
    cardRadius: "rounded-[8px]",
    controlRadius: "rounded-[6px]",
    buttonPrimary:
      "inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-[6px] bg-[#B84A24] px-4 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#9C3C1B] disabled:cursor-not-allowed disabled:opacity-50",
    buttonSecondary:
      "inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-[6px] border border-[#E6E2DC] bg-[#FFFFFF] px-3.5 py-1.5 text-xs font-medium text-[#181715] transition-colors hover:bg-[#F4F2EE] disabled:cursor-not-allowed disabled:opacity-50",
    inputControl:
      "min-h-[36px] rounded-[6px] border border-[#E6E2DC] bg-[#FAF9F7] text-xs text-[#181715] placeholder:text-[#857F77] focus:border-[#B84A24] focus:bg-[#FFFFFF] focus:outline-none",
  },
  typography: {
    pageTitle: "text-[18px] font-semibold tracking-tight text-[#181715] leading-snug",
    pageSubtitle: "mt-1 text-[12px] leading-relaxed text-[#5C5852]",
    sectionTitle: "text-[14px] font-semibold text-[#181715]",
    overline: "text-[10.5px] font-semibold uppercase tracking-[0.05em] text-[#857F77]",
  },
} as const;
