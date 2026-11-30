/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Semantic tokens driven by CSS variables (see src/index.css). Using
        // variables keeps light/dark mode consistent across every component.
        canvas: 'rgb(var(--bh-canvas) / <alpha-value>)',
        surface: 'rgb(var(--bh-surface) / <alpha-value>)',
        raised: 'rgb(var(--bh-raised) / <alpha-value>)',
        sunken: 'rgb(var(--bh-sunken) / <alpha-value>)',
        ink: 'rgb(var(--bh-ink) / <alpha-value>)',
        muted: 'rgb(var(--bh-muted) / <alpha-value>)',
        line: {
          DEFAULT: 'rgb(var(--bh-line) / <alpha-value>)',
          strong: 'rgb(var(--bh-line-strong) / <alpha-value>)',
        },
        brand: {
          DEFAULT: 'rgb(var(--bh-brand) / <alpha-value>)',
          soft: 'rgb(var(--bh-brand-soft) / <alpha-value>)',
          strong: 'rgb(var(--bh-brand-strong) / <alpha-value>)',
          ink: 'rgb(var(--bh-brand-ink) / <alpha-value>)',
        },
        accent: 'rgb(var(--bh-accent) / <alpha-value>)',
        success: {
          DEFAULT: 'rgb(var(--bh-success) / <alpha-value>)',
          soft: 'rgb(var(--bh-success-soft) / <alpha-value>)',
        },
        warning: {
          DEFAULT: 'rgb(var(--bh-warning) / <alpha-value>)',
          soft: 'rgb(var(--bh-warning-soft) / <alpha-value>)',
        },
        danger: {
          DEFAULT: 'rgb(var(--bh-danger) / <alpha-value>)',
          soft: 'rgb(var(--bh-danger-soft) / <alpha-value>)',
        },
        info: {
          DEFAULT: 'rgb(var(--bh-info) / <alpha-value>)',
          soft: 'rgb(var(--bh-info-soft) / <alpha-value>)',
        },
        sidebar: {
          DEFAULT: 'rgb(var(--bh-sidebar) / <alpha-value>)',
          raised: 'rgb(var(--bh-sidebar-raised) / <alpha-value>)',
        },
      },
      fontFamily: {
        sans: [
          'Inter Variable',
          'Inter',
          '-apple-system',
          'BlinkMacSystemFont',
          'Segoe UI',
          'Roboto',
          'Helvetica Neue',
          'Arial',
          'sans-serif',
        ],
        mono: ['SFMono-Regular', 'Consolas', 'Liberation Mono', 'Menlo', 'monospace'],
      },
      fontSize: {
        '2xs': ['0.6875rem', { lineHeight: '1rem' }],
      },
      letterSpacing: {
        tighter: '-0.025em',
      },
      boxShadow: {
        card: 'var(--bh-shadow-card)',
        pop: 'var(--bh-shadow-pop)',
        none: 'none',
      },
      borderRadius: {
        card: '12px',
      },
      keyframes: {
        'fade-in': {
          from: { opacity: '0' },
          to: { opacity: '1' },
        },
        'slide-up': {
          from: { opacity: '0', transform: 'translateY(8px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        'slide-in-right': {
          from: { opacity: '0', transform: 'translateX(16px)' },
          to: { opacity: '1', transform: 'translateX(0)' },
        },
        shimmer: {
          '100%': { transform: 'translateX(100%)' },
        },
      },
      animation: {
        'fade-in': 'fade-in 150ms ease-out',
        'slide-up': 'slide-up 180ms ease-out',
        'slide-in-right': 'slide-in-right 200ms ease-out',
        shimmer: 'shimmer 1.6s infinite',
      },
    },
  },
  plugins: [],
};
