import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        bg: {
          primary: "#0D0D0D",
          secondary: "#141414",
          tertiary: "#1A1A1A",
        },
        text: {
          primary: "#F0F0F0",
          muted: "#6B6B6B",
        },
        accent: {
          primary: "#7C6FFF",
          secondary: "#3EE0A0",
          warning: "#F5C775",
        },
        border: {
          default: "#2A2A2A",
        },
      },
      fontFamily: {
        mono: ["IBM Plex Mono", "monospace"],
        sans: ["Geist", "sans-serif"],
      },
    },
  },
  plugins: [],
};
export default config;
