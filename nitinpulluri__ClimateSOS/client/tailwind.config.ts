import type { Config } from 'tailwindcss';

/**
 * Design tokens. Every colour is a CSS variable (see src/styles/index.css) so
 * the palette is defined once and themes stay consistent.
 */
const v = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: { DEFAULT: v('primary'), hover: v('primary-hover'), light: v('primary-light') },
        accent: v('accent'),
        critical: v('critical'),
        high: v('high'),
        medium: v('medium'),
        low: v('low'),
        safe: v('low'),
        volunteer: v('volunteer'),
        shelter: v('shelter'),
        bg: v('bg'),
        surface: v('surface'),
        elevated: v('elevated'),
        line: v('border'),
        ink: v('text'),
        muted: v('muted'),
        navy: '#0B1220',
      },
      fontFamily: {
        display: ['"Plus Jakarta Sans"', '"Noto Sans Telugu"', '"Noto Sans Devanagari"', 'system-ui', 'sans-serif'],
        sans: ['Inter', '"Noto Sans Telugu"', '"Noto Sans Devanagari"', 'system-ui', 'sans-serif'],
      },
      borderRadius: { xl: '12px', '2xl': '16px', '3xl': '20px' },
      boxShadow: {
        soft: '0 1px 2px rgb(15 23 42 / 0.04), 0 4px 12px rgb(15 23 42 / 0.06)',
        lift: '0 2px 4px rgb(15 23 42 / 0.06), 0 12px 28px rgb(15 23 42 / 0.12)',
        glow: '0 0 0 1px rgb(var(--primary) / 0.45), 0 10px 30px rgb(var(--primary) / 0.18)',
        dark: '0 1px 2px rgb(0 0 0 / 0.3), 0 8px 24px rgb(0 0 0 / 0.35)',
      },
      backgroundImage: {
        hero: 'linear-gradient(135deg, #0F766E 0%, #0E4F5C 45%, #0B1220 100%)',
      },
      keyframes: {
        shimmer: { '100%': { transform: 'translateX(100%)' } },
        heartbeat: {
          '0%, 100%': { transform: 'scale(1)', boxShadow: '0 0 0 0 rgb(220 38 38 / 0.45)' },
          '50%': { transform: 'scale(1.03)', boxShadow: '0 0 0 18px rgb(220 38 38 / 0)' },
        },
        ping2: { '0%': { transform: 'scale(1)', opacity: '0.7' }, '100%': { transform: 'scale(2.6)', opacity: '0' } },
      },
      animation: {
        shimmer: 'shimmer 1.6s infinite',
        heartbeat: 'heartbeat 2.2s ease-in-out infinite',
        ping2: 'ping2 1.8s cubic-bezier(0,0,0.2,1) infinite',
      },
    },
  },
  plugins: [],
} satisfies Config;
