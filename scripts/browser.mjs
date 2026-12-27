import { chromium } from 'playwright-core'
import { AxeBuilder } from '@axe-core/playwright'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, writeFileSync, rmSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const b = await chromium.launch(
  process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' },
)
const root = mkdtempSync(resolve('.browser-'))
try {
  const context = await b.newContext()
  const page = await context.newPage()
  page.setDefaultTimeout(5000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const local = 'http://localhost:3000'
  const button = (name) => page.getByRole('button', { name, exact: true })
  const click = (name) => button(name).click()
  const close = () => page.keyboard.press('Escape')
  const audit = async () => {
    const { violations } = await new AxeBuilder({ page }).analyze()
    assert.deepEqual(
      violations.map((v) => [v.id, v.nodes[0].target]),
      [],
    )
  }
  await page.route(local + '/**', (r) =>
    r.fulfill({
      path: r.request().url().endsWith('report')
        ? resolve(root, 'report.html')
        : resolve('dist/index.html'),
      contentType: 'text/html',
    }),
  )
  await page.goto(local)
  await button('Run scan').waitFor()
  await audit()
  for (const width of [320, 360, 390, 510, 650, 741, 800, 900, 1024, 1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 })
    assert(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'overflow at ' + width,
    )
    assert(
      await page.locator('h1').evaluate((h) => h.scrollWidth === h.clientWidth),
      'title clipped at ' + width,
    )
  }
  await page.locator('.mapButton').click()
  await audit()
  await page.locator('.packageItem').filter({ hasText: 'apps/api' }).click()
  await page.getByText('1 missing variable', { exact: true }).waitFor()
  await page.locator('.path').filter({ hasText: 'Root' }).click()
  await click('Filter')
  await page.locator('dialog button').filter({ hasText: 'Failed' }).click()
  assert.equal(await page.locator('.check').count(), 2)
  await page.locator('.check').first().click()
  assert.match(await page.locator('dialog').innerText(), /DATABASE_URL=\nAUTH_SECRET=/)
  await close()
  await page.keyboard.press('Control+k')
  await page.keyboard.type('fix plan')
  await page.keyboard.press('Enter')
  await page.locator('.step').first().waitFor()
  await click('Run scan')
  await page.locator('.busy').waitFor({ state: 'detached' })
  await click('History')
  await click('Compare with open report')
  await page.getByText('No differences in check results.').waitFor()
  await close()
  const write = (n, v) => writeFileSync(resolve(root, n), v)
  mkdirSync(resolve(root, 'apps/web'), { recursive: true })
  write('apps/web/package.json', '{"dependencies":{"react":"19"}}')
  write('apps/web/.repopilot.json', '{"optionalEnv":["OPTIONAL"]}')
  write('apps/web/.env.example', 'OPTIONAL=')
  write(
    'package.json',
    '{"workspaces":["apps/*"],"packageManager":"npm@10.0.0","scripts":{"dev":"vite"}}',
  )
  write('.env.example', 'DATABASE_URL=')
  write('.env', 'TOKEN=not-a-real-secret')
  write('pyproject.toml', '[project]\nrequires-python=">=3.9"')
  await click('Open project')
  await page.locator('input[type=file]').setInputFiles(root)
  await page.getByText('1 missing variable', { exact: true }).waitFor()
  await click('apps/web')
  await page.getByText('0 required keys configured · 1 optional').waitFor()
  await click('Export')
  const result = page.waitForEvent('download')
  await click('JSON report')
  const data = readFileSync(await (await result).path(), 'utf8')
  assert(!data.includes('not-a-real-secret'))
  assert.equal(JSON.parse(data).members[0].name, 'apps/web')
  assert(JSON.parse(data).checks.find((c) => c.id === 'python').status === 'Skipped')
  const cli = spawnSync(process.execPath, [
    'dist/repopilot.cjs',
    'check',
    root,
    '--workspace',
    '--html',
    resolve(root, 'report.html'),
  ])
  assert.equal(cli.status, 1)
  await page.goto(local + '/report')
  await page.getByText('CLI report', { exact: true }).waitFor()
  await click('apps/web')
  await page.getByText('0 required keys configured · 1 optional').waitFor()
  await click('Run scan')
  await page.getByText(/This report is a snapshot/).waitFor()
  assert.deepEqual(errors, [])
  console.log(
    'Dashboard, responsive layout, accessibility, local scans and standalone reports passed.',
  )
} finally {
  await b.close()
  rmSync(root, { recursive: true, force: true })
}
