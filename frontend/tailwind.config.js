/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50:  "#fffbeb",
          100: "#fef3c7",
          400: "#fbbf24",
          500: "#f59e0b",
          600: "#d97706",
          700: "#b45309",
          900: "#78350f",
        },
      },
      backgroundImage: {
        "yellow-black": "linear-gradient(135deg, #fbbf24 0%, #f59e0b 40%, #0a0800 100%)",
      },
    },
  },
  darkMode: "class",
  plugins: [],
}
