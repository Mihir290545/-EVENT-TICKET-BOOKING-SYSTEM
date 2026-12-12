import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ivory: {
          DEFAULT: '#F4F0E7',
          50: '#FAF8F3',
          100: '#F4F0E7',
          200: '#E8E1D2',
          300: '#D6CCB6',
        },
        forest: {
          DEFAULT: '#193B32',
          light: '#255246',
          dark: '#102821',
          muted: '#48665D',
        },
        terracotta: {
          DEFAULT: '#E76D52',
          dark: '#C9543B',
          soft: '#F5C4B8',
        },
        sage: {
          DEFAULT: '#D9E1D6',
          light: '#E9EFE7',
          dark: '#B8C5B4',
        },
      },
      fontFamily: {
        display: ['"Cormorant Garamond"', 'Georgia', 'Cambria', 'serif'],
        sans: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        editorial: '0 20px 50px -24px rgba(25, 59, 50, 0.16)',
        card: '0 10px 30px -18px rgba(25, 59, 50, 0.14)',
      },
    },
  },
  plugins: [],
} satisfies Config;
