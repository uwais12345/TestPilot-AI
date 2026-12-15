/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        tp: {
          page: "#FFF1E8",
          sidebar: "#9A4A2A",
          header: "#9A4A2A",
          accent: "#EE8654",
          primary: "#BF5428",
          primaryHover: "#A94420",
          card: "#FFF8F3",
          editor: "#FFFCF9",
          border: "#F0DDD1",
          text: "#2A1A14",
          secondary: "#8A7870",
          muted: "#756159",
          selectedFile: "#FBE2D0",
          hover: "#FCE8DB",
        },
      },
      fontFamily: {
        sans: ["Inter", "Segoe UI", "system-ui", "-apple-system", "sans-serif"],
        mono: ["JetBrains Mono", "Consolas", "Fira Code", "monospace"],
      },
      boxShadow: {
        card: "0 1px 3px rgba(42, 26, 20, 0.05)",
        modal: "0 12px 40px rgba(42, 26, 20, 0.15)",
      },
    },
  },
  plugins: [],
};
