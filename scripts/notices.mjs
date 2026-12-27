// Preserve the license text when the bundles leave the source tree.
import { readFileSync, readdirSync, writeFileSync, appendFileSync } from 'node:fs'
const { dependencies } = JSON.parse(readFileSync('package.json', 'utf8'))
const notices = [...Object.keys(dependencies), 'scheduler']
  .sort()
  .map((name) => {
    const base = 'node_modules/' + name + '/'
    const licenses = readdirSync(base).filter((n) => /^licen[cs]e/i.test(n))
    if (!licenses.length) throw Error('Missing notices for ' + name)
    return name + '\n\n' + licenses.map((n) => readFileSync(base + n, 'utf8')).join('\n')
  })
  .join('\n\n')
writeFileSync('dist/THIRD-PARTY.txt', notices)
appendFileSync('dist/repopilot.cjs', '\n/*\n' + notices.replaceAll('*/', '* /') + '\n*/\n')
appendFileSync('dist/index.html', '\n<!--\n' + notices.replaceAll('--', '- -') + '\n-->\n')
