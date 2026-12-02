const plugin = require('tailwindcss/plugin');
module.exports = {
  content: ['./src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: { extend: {
    spacing: { '4.5': '1.125rem', '34': '8.5rem', '38': '9.5rem', '42': '10.5rem', '84': '21rem' },
    borderRadius: { xs: '0.125rem' },
    boxShadow: {
      xs: '0 1px 2px 0 rgb(0 0 0 / 0.05)',
      sm: '0 1px 3px 0 rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1)',
    },
    blur: { xs: '4px' },
    backdropBlur: { xs: '4px' },
    zIndex: { 1: '1' },
  } },
  plugins: [plugin(({ addUtilities }) => addUtilities({
    '.outline-hidden': { outline: '2px solid transparent', outlineOffset: '2px' },
    '.shadow-none': { boxShadow: 'none' },
  }))],
};
