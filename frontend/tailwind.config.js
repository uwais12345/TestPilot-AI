/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        tp: {
          page: "#FAF9F7",
          surface: "#FFFFFF",
          sidebar: "#F4F2EE",
          hover: "#ECE8E1",
          border: "#E6E2DC",
          divider: "#EFECE7",
          primary: "#B84A24",
          primaryHover: "#9C3C1B",
          primarySoft: "#FDF3EF",
          primaryBorder: "#F4D0C2",
          text: "#181715",
          secondary: "#5C5852",
          muted: "#857F77",
          success: "#15803D",
          warning: "#B54708",
          danger: "#B42318",
        },
      },
      fontFamily: {
        sans: [
          "Inter",
          "system-ui",
          "-apple-system",
          "BlinkMacSystemFont",
          "Segoe UI",
          "Roboto",
          "sans-serif",
        ],
        mono: [
          "JetBrains Mono",
          "Consolas",
          "ui-monospace",
          "SFMono-Regular",
          "monospace",
        ],
      },
      boxShadow: {
        card: "0 1px 2px rgba(24, 23, 21, 0.04)",
        popover: "0 4px 16px rgba(24, 23, 21, 0.08)",
        modal: "0 16px 40px rgba(24, 23, 21, 0.14)",
      },
    },
  },
  plugins: [],
};
