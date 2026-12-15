/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        tp: {
          page: "#FAF8F5",
          surface: "#FFFFFF",
          sidebar: "#F4F1ED",
          border: "#E4DED7",
          primary: "#A34E2C",
          primaryHover: "#8D4023",
          text: "#242424",
          muted: "#686868",
          success: "#237A45",
          warning: "#A66B12",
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
        card: "0 1px 2px rgba(36, 36, 36, 0.04)",
        modal: "0 12px 32px rgba(36, 36, 36, 0.14)",
      },
    },
  },
  plugins: [],
};
