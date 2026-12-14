/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      // Paleta "Sweetie 16"
      colors: {
        night: '#1a1c2c',
        plum: '#5d275d',
        brick: '#b13e53',
        orange: '#ef7d57',
        gold: '#ffcd75',
        lime: '#a7f070',
        grass: '#38b764',
        teal: '#257179',
        navy: '#29366f',
        blue: '#3b5dc9',
        sky: '#41a6f6',
        cyan: '#73eff7',
        paper: '#f4f4f4',
        silver: '#94b0c2',
        slate: '#566c86',
        ink: '#333c57',
      },
      fontFamily: {
        pixel: ['"Press Start 2P"', 'monospace'],
        term: ['VT323', 'monospace'],
      },
    },
  },
  plugins: [],
}
