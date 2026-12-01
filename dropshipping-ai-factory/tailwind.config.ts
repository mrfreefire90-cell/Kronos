import type { Config } from "tailwindcss";

export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        factory: {
          bg: "#07090c",
          panel: "#0e1318",
          line: "#1c2630",
          wood: "#6b4a2b",
          neon: "#39ff88",
          amber: "#ffb547",
          danger: "#ff4d5e",
        },
      },
      fontFamily: { mono: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"] },
    },
  },
  plugins: [],
} satisfies Config;
