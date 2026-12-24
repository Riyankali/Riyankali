import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        turf: {
          black: '#04070a',
          deep: '#070d0a',
          panel: '#0b1410',
          card: '#0e1a13',
          line: '#1c2f24',
          green: '#22c55e',
          bright: '#4ade80',
          neon: '#86efac',
          mint: '#bbf7d0',
        },
      },
      fontFamily: {
        display: ['var(--font-display)', 'system-ui', 'sans-serif'],
        body: ['var(--font-body)', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        glow: '0 0 40px -8px rgba(34,197,94,0.45)',
        'glow-sm': '0 0 18px -4px rgba(34,197,94,0.5)',
      },
      backgroundImage: {
        'pitch-lines':
          'repeating-linear-gradient(90deg, rgba(34,197,94,0.05) 0 1px, transparent 1px 90px)',
      },
      keyframes: {
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(24px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        marquee: {
          '0%': { transform: 'translateX(0)' },
          '100%': { transform: 'translateX(-50%)' },
        },
        'pulse-ring': {
          '0%': { boxShadow: '0 0 0 0 rgba(34,197,94,0.5)' },
          '70%': { boxShadow: '0 0 0 14px rgba(34,197,94,0)' },
          '100%': { boxShadow: '0 0 0 0 rgba(34,197,94,0)' },
        },
        float: {
          '0%,100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-12px)' },
        },
      },
      animation: {
        'fade-up': 'fade-up .7s ease both',
        marquee: 'marquee 28s linear infinite',
        'pulse-ring': 'pulse-ring 2s infinite',
        float: 'float 6s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};

export default config;
