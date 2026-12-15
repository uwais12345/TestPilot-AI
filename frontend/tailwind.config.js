/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        charcoal: {
          950: "#0b0d11",
          900: "#101319",
          850: "#151922",
          800: "#1b202b",
          700: "#262d3d",
          600: "#343d52",
        },
      },
      fontFamily: {
        sans: ["Inter", "Segoe UI", "system-ui", "sans-serif"],
        mono: ["JetBrains Mono", "Cascadia Code", "Fira Code", "Consolas", "monospace"],
      },
    },
  },
  plugins: [],
};
