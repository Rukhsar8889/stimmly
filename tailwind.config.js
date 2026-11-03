const v = n => `var(--color-${n})`
module.exports = {
  content: ['./app/**/*.{js,jsx}', './components/**/*.{js,jsx}'],
  theme: { extend: {
    colors: { primary: v('primary'), 'primary-contrast': v('primary-contrast'), secondary: v('secondary'), bg: v('background'), surface: v('surface'), ink: v('ink'), muted: v('muted'), line: v('border'), danger: v('danger') },
    fontFamily: { heading: 'var(--font-heading)', body: 'var(--font-body)' },
    borderRadius: { DEFAULT: 'var(--radius)', lg: 'var(--radius-lg)' },
    boxShadow: { card: 'var(--shadow)' }
  } },
  plugins: []
}
