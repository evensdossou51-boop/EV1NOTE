import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./lib/**/*.{js,ts,jsx,tsx,mdx}"
  ],
  theme: {
    extend: {
      colors: {
        ink: "#0f172a",
        soft: "#f8fafc",
        muted: "#64748b",
        border: "#e2e8f0",
        card: "#ffffff",
        accent: "#0ea5e9",
        danger: "#ef4444",
        success: "#22c55e"
      },
      boxShadow: {
        card: "0 10px 25px rgba(15, 23, 42, 0.06)"
      }
    }
  },
  plugins: []
};

export default config;

