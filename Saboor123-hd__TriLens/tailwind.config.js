/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: {
          950: '#0a0c10',
          900: '#0f1217',
          850: '#13171e',
          800: '#171c24',
          700: '#1f2530',
          600: '#2a3240',
          500: '#3a4456',
          400: '#5b667a',
          300: '#8a94a8',
          200: '#b4bccb',
          100: '#dde2ec',
        },
        electric: { 300: '#7cc0ff', 400: '#4aa8ff', 500: '#2b8cff', 600: '#1a6fe0' },
        alert: { 400: '#ff7a86', 500: '#ff4d5e', 600: '#e03447' },
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['"Space Grotesk"', 'Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        glow: '0 0 0 1px rgba(43,140,255,.35), 0 8px 40px -8px rgba(43,140,255,.35)',
        glowRed: '0 0 0 1px rgba(255,77,94,.35), 0 8px 40px -8px rgba(255,77,94,.3)',
      },
      keyframes: {
        fadeUp: { '0%': { opacity: 0, transform: 'translateY(10px)' }, '100%': { opacity: 1, transform: 'none' } },
        pulseRing: { '0%,100%': { opacity: 0.5 }, '50%': { opacity: 1 } },
      },
      animation: { fadeUp: 'fadeUp .45s ease-out both', pulseRing: 'pulseRing 2.6s ease-in-out infinite' },
    },
  },
  plugins: [],
};
