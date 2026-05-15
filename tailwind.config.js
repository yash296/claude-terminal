/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/renderer/index.html', './src/renderer/src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        panel: '#1e1e1e',
        panelAlt: '#252526',
        border: '#333',
        accent: '#0ea5e9'
      }
    }
  },
  plugins: []
}
