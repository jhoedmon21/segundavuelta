module.exports = {
  content: ['./index.html', './src/body.html'],
  theme: {
    extend: {
      colors: {
        paper: '#F4F6F9',
        surface: '#FFFFFF',
        line: '#E3E8EE',
        'line-soft': '#EDF0F5',
        ink: '#0C1626',
        'ink-2': '#3A4657',
        muted: '#69737F',
        zeg: '#0E7268',
        'zeg-dark': '#0B5A52',
        'zeg-soft': '#E4F3F0',
        hui: '#BC4A1B',
        'hui-dark': '#96400F',
        'hui-soft': '#FBEBE3'
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        serif: ['Inter', 'system-ui', 'sans-serif']
      },
      boxShadow: {
        card: '0 1px 2px rgba(12,22,38,.05)',
        lift: '0 8px 24px rgba(12,22,38,.08)'
      }
    }
  },
  plugins: []
};
