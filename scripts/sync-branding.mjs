import fs from 'fs'
const t = JSON.parse(fs.readFileSync('branding/theme.json', 'utf8'))
fs.mkdirSync('public', { recursive: true })
fs.copyFileSync(`branding/${t.logo}`, 'public/brand-logo.svg')
