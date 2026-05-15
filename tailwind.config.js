/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/renderer/index.html', './src/renderer/src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Background layers (low-to-high elevation)
        base:      '#0b0d10',
        panel:     '#101317',
        panelAlt:  '#161a20',
        surface:   '#1c2128',
        hover:     '#222831',

        // Strokes
        border:     '#1f242c',
        borderSoft: '#262c35',
        borderHi:   '#32394456',

        // Foreground
        fg:         '#e6e8eb',
        fgMuted:    '#9aa3ad',
        fgDim:      '#6c7480',

        // Accent (cool cyan, used sparingly)
        accent:     '#5eb3ff',
        accentSoft: '#5eb3ff26',
        accentDim:  '#3a7bc8',

        // Semantic
        success: '#5dd5a8',
        warn:    '#e7b75f',
        danger:  '#f08a8a',
        info:    '#7fb6ff'
      },
      fontFamily: {
        sans: [
          'Inter',
          '-apple-system',
          'BlinkMacSystemFont',
          'Segoe UI',
          'Roboto',
          'sans-serif'
        ],
        mono: [
          'JetBrains Mono',
          'SFMono-Regular',
          'Menlo',
          'Monaco',
          'Consolas',
          'monospace'
        ]
      },
      borderRadius: {
        DEFAULT: '6px',
        sm: '4px',
        md: '6px',
        lg: '8px'
      },
      boxShadow: {
        soft: '0 1px 0 0 rgba(255,255,255,0.02) inset, 0 1px 2px rgba(0,0,0,0.25)',
        pop:  '0 12px 32px rgba(0,0,0,0.45), 0 2px 6px rgba(0,0,0,0.3)',
        ring: '0 0 0 1px rgba(94,179,255,0.45)'
      },
      transitionDuration: {
        DEFAULT: '160ms'
      }
    }
  },
  plugins: []
}
