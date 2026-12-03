/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          black: '#111111',
          charcoal: '#1D1D1F',
          silver: '#E5E7EB',
          metallic: '#F2F3F7',
          blue: '#0071E3',
          'blue-dark': '#005BB5',
          orange: '#FF6B1A',
          'orange-soft': '#FFF3EC',
        },
      },
      fontFamily: {
        sans: [
          'Inter',
          '-apple-system',
          'BlinkMacSystemFont',
          '"SF Pro Display"',
          '"Segoe UI"',
          'Roboto',
          'sans-serif',
        ],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        subtle: '0 2px 12px rgba(17, 17, 17, 0.04)',
        elevated: '0 12px 36px rgba(17, 17, 17, 0.08)',
        wheel: '0 16px 40px rgba(17, 17, 17, 0.12), inset 0 1px 0 rgba(255,255,255,0.8)',
      },
    },
  },
  plugins: [],
};
