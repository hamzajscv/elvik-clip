/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#0B0B0B',
        panel: '#111110',
        panel2: '#161614',
        line: '#26251F',
        gold: '#D4AF37',
        goldsoft: '#E8CE73',
        muted: '#9A9A94',
      },
      fontFamily: {
        display: ['Space Grotesk', 'Segoe UI', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'Segoe UI', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        gold: '0 0 0 1px rgba(212,175,55,.35), 0 18px 60px -30px rgba(212,175,55,.35)',
      },
      backgroundImage: {
        'grid-faint':
          'linear-gradient(to right, rgba(212,175,55,.055) 1px, transparent 1px), linear-gradient(to bottom, rgba(212,175,55,.055) 1px, transparent 1px)',
        'gold-fade': 'linear-gradient(90deg, transparent, rgba(212,175,55,.55), transparent)',
      },
      keyframes: {
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(14px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
      },
      animation: {
        'fade-up': 'fade-up .6s cubic-bezier(.2,.7,.2,1) both',
        'fade-in': 'fade-in .4s ease both',
        shimmer: 'shimmer 1.6s linear infinite',
      },
    },
  },
  plugins: [],
}
