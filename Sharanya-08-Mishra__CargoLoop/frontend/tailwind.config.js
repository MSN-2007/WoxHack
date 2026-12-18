/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['Manrope', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['IBM Plex Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        forest: {
          DEFAULT: '#173F35',
          dark: '#102E27',
          light: '#23584B',
        },
        sage: {
          DEFAULT: '#B7C9A8',
          soft: '#EDF2E8',
        },
        ivory: {
          DEFAULT: '#F7F6F0',
          border: '#E3E1D8',
        },
        charcoal: {
          DEFAULT: '#202622',
          muted: '#5A635D',
        },
        terracotta: {
          DEFAULT: '#D77B55',
          soft: '#FAF0EB',
        },
      },
    },
  },
  plugins: [],
};
