import type { Config } from 'tailwindcss';
const c = (v: string) => `rgb(var(--c-${v}) / <alpha-value>)`;
export default {
  content: ['./src/**/*.{ts,tsx}'],
  darkMode: ['class'],
  theme: {
    extend: {
      colors: {
        primary: { DEFAULT: c('primary'), fg: c('primary-fg') },
        accent: { DEFAULT: c('accent'), fg: c('accent-fg') },
        bg: c('bg'), page: c('page'), card: c('card'), surface: c('surface'), 'surface-alt': c('surface-alt'),
        ink: c('text'), muted: c('muted'), line: c('border'),
        success: c('success'), warning: c('warning'), danger: c('danger'), info: c('info'),
        gold: c('gold'), silver: c('silver'), bronze: c('bronze'),
        game1: c('game-1'), game2: c('game-2'),
      },
      fontFamily: { heading: 'var(--font-heading)', body: 'var(--font-body)' },
      borderRadius: { brand: 'var(--radius-ui, var(--radius))', card: 'var(--radius-card, var(--radius))' },
      boxShadow: { card: '0 1px 2px rgb(0 0 0 / .04), 0 4px 16px rgb(0 0 0 / .05)', lift: '0 10px 30px rgb(0 0 0 / .12)' },
      keyframes: {
        rise: { from: { opacity: '0', transform: 'translateY(8px)' }, to: { opacity: '1', transform: 'none' } },
        pop: { '0%': { transform: 'scale(.6)', opacity: '0' }, '60%': { transform: 'scale(1.08)', opacity: '1' }, '100%': { transform: 'scale(1)' } },
        shake: { '0%,100%': { transform: 'translateX(0)' }, '25%': { transform: 'translateX(-6px)' }, '75%': { transform: 'translateX(6px)' } },
        shimmer: { from: { backgroundPosition: '-200% 0' }, to: { backgroundPosition: '200% 0' } },
        float: { '0%,100%': { transform: 'translateY(0)' }, '50%': { transform: 'translateY(-6px)' } },
      },
      animation: {
        rise: 'rise .5s cubic-bezier(.2,.7,.2,1) both', pop: 'pop .45s cubic-bezier(.2,.9,.3,1.3) both',
        shake: 'shake .35s ease-in-out', shimmer: 'shimmer 2.2s linear infinite', float: 'float 3s ease-in-out infinite',
      },
    },
  },
  plugins: [],
} satisfies Config;
