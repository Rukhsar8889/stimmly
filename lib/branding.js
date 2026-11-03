import theme from '@/branding/theme.json'
export default theme
export const themeVars = () => {
  const c = theme.colors
  const v = Object.entries(c).map(([k, val]) => `--color-${k.replace(/[A-Z]/g, m => '-' + m.toLowerCase())}:${val}`)
  v.push(`--font-heading:${theme.fonts.heading}`, `--font-body:${theme.fonts.body}`)
  return `:root{${v.join(';')}}`
}
