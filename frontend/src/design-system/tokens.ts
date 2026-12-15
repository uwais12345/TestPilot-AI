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
    border: "#EAE6DF",
    divider: "#EFECE7",
    textPrimary: "#181715",
    textSecondary: "#5C5852",
    textMuted: "#68635C",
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
    pagePadX: "px-4 sm:px-8",
    pagePadY: "py-6",
    headerPadY: "pt-6 pb-4",
    sectionGap: "space-y-6",
    cardRadius: "rounded-[8px]",
    controlRadius: "rounded-[6px]",
    buttonPrimary:
      "inline-flex min-h-[40px] sm:min-h-[36px] shrink-0 items-center justify-center gap-1.5 rounded-[6px] bg-[#B84A24] px-4 py-1.5 text-[13px] font-medium text-white transition-colors hover:bg-[#9C3C1B] disabled:cursor-not-allowed disabled:opacity-50",
    buttonSecondary:
      "inline-flex min-h-[40px] sm:min-h-[36px] shrink-0 items-center justify-center gap-1.5 rounded-[6px] border border-[#EAE6DF] bg-[#FFFFFF] px-3.5 py-1.5 text-[13px] font-medium text-[#181715] transition-colors hover:bg-[#F4F2EE] disabled:cursor-not-allowed disabled:opacity-50",
    inputControl:
      "min-h-[40px] sm:min-h-[36px] rounded-[6px] border border-[#EAE6DF] bg-[#FFFFFF] text-[13px] text-[#181715] placeholder:text-[#68635C] focus:border-[#B84A24] focus:outline-none",
  },
  typography: {
    pageTitle: "text-[22px] sm:text-[24px] font-semibold tracking-[-0.015em] text-[#181715] leading-[1.25]",
    pageSubtitle: "mt-1.5 text-[13px] leading-[1.55] text-[#5C5852]",
    sectionTitle: "text-[16px] font-semibold tracking-[-0.01em] text-[#181715]",
    body: "text-[13.5px] leading-[1.55] text-[#5C5852]",
    metricValue: "font-sans text-[24px] sm:text-[26px] font-semibold leading-none tracking-[-0.02em] tabular-nums",
    overline: "text-[11px] font-medium uppercase tracking-[0.06em] text-[#68635C]",
  },
} as const;
