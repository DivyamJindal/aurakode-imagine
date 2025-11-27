/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "#000000",
        surface: "#0a1628",
        primary: {
          DEFAULT: "#3b82f6", // Electric blue
          gradient: "#06b6d4", // Cyan
        },
        accent: "#60a5fa", // Neon blue
        error: "#ef4444",
        text: {
          100: "#ffffff",
          70: "rgba(255, 255, 255, 0.7)",
          40: "rgba(255, 255, 255, 0.4)",
          20: "rgba(255, 255, 255, 0.2)",
        },
      },
      fontFamily: {
        sans: ['Inter Variable', 'SF Pro Display', 'Helvetica Neue', 'sans-serif'],
      },
      boxShadow: {
        'neon': '0 0 24px rgba(59, 130, 246, 0.15)',
        'neobrutalist': '4px 4px 0px 0px rgba(59, 130, 246, 0.3)',
        'neobrutalist-hover': '2px 2px 0px 0px rgba(59, 130, 246, 0.3)',
      },
      animation: {
        'shimmer': 'shimmer 2.5s linear infinite',
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
      },
      keyframes: {
        shimmer: {
          '0%': { backgroundPosition: '0% 50%' },
          '50%': { backgroundPosition: '100% 50%' },
          '100%': { backgroundPosition: '0% 50%' },
        }
      }
    },
  },
  plugins: [],
}
