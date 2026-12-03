/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/**/*.{js,jsx,ts,tsx}",
    "../../packages/ui/src/**/*.{js,jsx,ts,tsx}",
  ],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        brand: {
          bg: "#050811",
          surface: "rgba(15,23,42,0.85)",
          border: "rgba(255,255,255,0.08)",
          primary: "#2563eb",
          clinic: "#38bdf8",
          consultant: "#34d399",
          accent: "#a855f7",
          success: "#34d399",
          warning: "#f59e0b",
          danger: "#ef4444",
          text: "#ffffff",
          muted: "#94a3b8",
        },
      },
    },
  },
  plugins: [],
};
