/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Cairo"', '"IBM Plex Sans Arabic"', 'system-ui', 'sans-serif'],
        display: ['"Cairo"', '"IBM Plex Sans Arabic"', 'system-ui', 'sans-serif'],
      },
      colors: {
        // Deep palm green - primary brand
        palm: {
          50: '#f1f7f1',
          100: '#dfeadd',
          200: '#c0d6bf',
          300: '#97bb95',
          400: '#6a9a68',
          500: '#4a7d49',
          600: '#386438',
          700: '#2d502e',
          800: '#264027',
          900: '#203520',
          950: '#0f1f10',
        },
        // Muted olive - secondary
        olive: {
          50: '#f6f7ee',
          100: '#ebeed5',
          200: '#d7dcab',
          300: '#bcc578',
          400: '#a3ad52',
          500: '#89943b',
          600: '#6c7630',
          700: '#535a29',
          800: '#444a26',
          900: '#3a3f24',
        },
        // Warm off-white / cream backgrounds
        cream: {
          50: '#fcfaf3',
          100: '#f8f3e3',
          200: '#f1e8cf',
          300: '#e6d8b3',
        },
        // Gold / amber highlights
        gold: {
          50: '#fbf7ec',
          100: '#f5edd0',
          200: '#ead79c',
          300: '#ddbf63',
          400: '#d4a73f',
          500: '#c08f2d',
          600: '#a47224',
          700: '#855621',
          800: '#6f4621',
          900: '#5e3b20',
        },
        // Light gray-green borders / neutral surfaces
        sage: {
          50: '#f4f6f3',
          100: '#e9ede8',
          200: '#d5ddd3',
          300: '#b7c6b2',
          400: '#94a890',
          500: '#758b72',
          600: '#5d7059',
          700: '#4b5a48',
          800: '#3f4b3d',
          900: '#353f34',
        },
      },
      boxShadow: {
        card: '0 1px 2px rgba(31, 47, 16, 0.04), 0 2px 8px rgba(31, 47, 16, 0.06)',
        'card-hover': '0 4px 12px rgba(31, 47, 16, 0.08), 0 8px 24px rgba(31, 47, 16, 0.06)',
        'inner-soft': 'inset 0 1px 2px rgba(31, 47, 16, 0.05)',
      },
      borderRadius: {
        xl: '0.875rem',
        '2xl': '1.25rem',
      },
            keyframes: {
        'fade-in': {
          '0%': { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'scale-in': {
          '0%': { opacity: '0', transform: 'scale(0.95)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        'slide-in': {
          '0%': { transform: 'translateX(-100%)' },
          '100%': { transform: 'translateX(0)' },
        },
        'slide-in-right': {
          '0%': { transform: 'translateX(100%)' },
          '100%': { transform: 'translateX(0)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0) rotate(0deg)' },
          '50%': { transform: 'translateY(-14px) rotate(3deg)' },
        },
        blob: {
          '0%, 100%': { transform: 'translate(0, 0) scale(1)' },
          '33%': { transform: 'translate(30px, -40px) scale(1.1)' },
          '66%': { transform: 'translate(-25px, 25px) scale(0.95)' },
        },
        pop: {
          '0%': { opacity: '0', transform: 'translateY(12px) scale(0.92)' },
          '60%': { opacity: '1', transform: 'translateY(-2px) scale(1.02)' },
          '100%': { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
      },
      animation: {
        'fade-in': 'fade-in 0.35s ease-out',
        'scale-in': 'scale-in 0.22s cubic-bezier(0.34, 1.56, 0.64, 1)',
        'slide-in': 'slide-in 0.28s ease-out',
        'slide-in-right': 'slide-in-right 0.28s ease-out',
        shimmer: 'shimmer 1.6s linear infinite',
        float: 'float 6s ease-in-out infinite',
        blob: 'blob 14s ease-in-out infinite',
        pop: 'pop 0.4s cubic-bezier(0.34, 1.56, 0.64, 1)',
      },
    },
  },
  plugins: [],
};