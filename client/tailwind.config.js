/** @type {import('tailwindcss').Config} */
/*
 * TripTale design tokens.
 * Neutrals are warm (stone family) to match the editorial brand; violet ("lavender") is the primary
 * accent, peach the secondary. Text colors meet WCAG AA on canvas and surface:
 *   charcoal 16.9:1 · muted 5.3:1 · faint is decorative only (icons, dividers, placeholders).
 */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        serif: ['"Instrument Serif"', 'Georgia', 'serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      colors: {
        canvas: '#F8F6F3',
        surface: '#FFFFFF',
        sunken: '#F2EFEB',
        line: { DEFAULT: '#E8E4DE', strong: '#D7D1C9' },
        charcoal: '#1C1917',
        ink: { DEFAULT: '#1C1917', soft: '#44403C' },
        muted: '#68625C',
        faint: '#A8A29E',
        lavender: {
          50: '#F6F4FF',
          100: '#EDE9FE',
          200: '#DDD6FE',
          300: '#C4B5FD',
          400: '#A78BFA',
          500: '#8B5CF6',
          600: '#7C3AED',
          700: '#6D28D9',
          800: '#5B21B6',
          900: '#4C1D95',
        },
        peach: {
          50: '#FFF7ED',
          100: '#FFEDD5',
          200: '#FED7AA',
          300: '#FDBA74',
          400: '#FB923C',
          500: '#F97316',
          600: '#EA580C',
          700: '#C2410C',
        },
      },
      fontSize: {
        '2xs': ['0.6875rem', { lineHeight: '1rem' }],
      },
      borderRadius: {
        '4xl': '2rem',
      },
      boxShadow: {
        xs: '0 1px 2px 0 rgba(28, 25, 23, 0.05)',
        soft: '0 1px 2px rgba(28, 25, 23, 0.04), 0 4px 16px -6px rgba(28, 25, 23, 0.06)',
        card: '0 1px 3px rgba(28, 25, 23, 0.05), 0 12px 32px -12px rgba(28, 25, 23, 0.12)',
        pop: '0 4px 12px -2px rgba(28, 25, 23, 0.08), 0 24px 48px -12px rgba(28, 25, 23, 0.22)',
        'inset-line': 'inset 0 0 0 1px rgba(28, 25, 23, 0.06)',
      },
      keyframes: {
        'fade-in': { from: { opacity: '0' }, to: { opacity: '1' } },
        'pop-in': { from: { opacity: '0', transform: 'translateY(4px) scale(0.98)' }, to: { opacity: '1', transform: 'none' } },
        'slide-in-right': { from: { transform: 'translateX(100%)' }, to: { transform: 'none' } },
        'slide-in-left': { from: { transform: 'translateX(-100%)' }, to: { transform: 'none' } },
        'toast-in': { from: { opacity: '0', transform: 'translateY(8px)' }, to: { opacity: '1', transform: 'none' } },
        shimmer: { '100%': { transform: 'translateX(100%)' } },
      },
      animation: {
        'fade-in': 'fade-in 150ms ease-out',
        'pop-in': 'pop-in 160ms cubic-bezier(0.2, 0.8, 0.2, 1)',
        'slide-in-right': 'slide-in-right 220ms cubic-bezier(0.2, 0.8, 0.2, 1)',
        'slide-in-left': 'slide-in-left 220ms cubic-bezier(0.2, 0.8, 0.2, 1)',
        'toast-in': 'toast-in 200ms cubic-bezier(0.2, 0.8, 0.2, 1)',
      },
    },
  },
  plugins: [],
};
