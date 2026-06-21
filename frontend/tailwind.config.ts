import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      // «الدُكّان» palette — sand paper, pine chrome, saffron signature.
      colors: {
        ink: {
          0: '#f4eddc',   // page background (warm sand)
          1: '#fdfbf4',   // card (cream)
          2: '#f3ecd9',   // raised fill
        },
        pine: {
          DEFAULT: '#16261f',
          2: '#20342a',
          3: '#2b4537',
        },
        text: {
          1: '#20261c',
          2: '#4a5142',
          3: '#636a58',
        },
        accent:  '#e9a13b', // saffron
        accent2: '#d18a1f',
        accent3: '#8a5a14', // saffron-ink (AA as text)
        green:   '#3a7d44',
        yellow:  '#b07514',
        red:     '#c54632',
      },
      fontFamily: {
        display: ['Alexandria', '"IBM Plex Sans Arabic"', 'system-ui', 'sans-serif'],
        ar: ['"IBM Plex Sans Arabic"', 'system-ui', 'sans-serif'],
        en: ['"IBM Plex Sans Arabic"', 'ui-sans-serif', 'system-ui'],
        mono: ['"JetBrains Mono"', '"IBM Plex Sans Arabic"', 'Consolas', 'monospace'],
        sans: ['"IBM Plex Sans Arabic"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        glow:  '0 4px 18px rgba(233,161,59,0.25)',
        glow2: '0 6px 26px rgba(233,161,59,0.30)',
      },
      borderColor: {
        DEFAULT: '#e3d9bf',
      },
      keyframes: {
        fadeScaleIn: { '0%': { opacity: '0', transform: 'scale(0.97)' }, '100%': { opacity: '1', transform: 'scale(1)' } },
      },
      animation: {
        fadeScaleIn: 'fadeScaleIn 0.2s ease-out',
      },
    },
  },
  plugins: [],
} satisfies Config;
