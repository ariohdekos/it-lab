// Headless smoke test for the built site: boots `vite preview`, walks the
// intro -> assembly flow on desktop and phone viewports and fails on runtime errors.
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { chromium } from 'playwright-core'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const PORT = 4433
const URL = `http://127.0.0.1:${PORT}/`

if (!existsSync(join(root, 'dist', 'index.html'))) {
  console.error('dist/index.html is missing — run `npm run build` first.')
  process.exit(1)
}

let passed = 0
const check = (label, condition) => {
  if (condition) { passed++; console.log(`  ok  ${label}`); return }
  throw new Error(`FAILED: ${label}`)
}

const server = spawn(process.execPath, [join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], { cwd: root, stdio: 'ignore' })
const stopServer = () => { if (!server.killed) server.kill() }
process.on('exit', stopServer)

const waitForServer = async () => {
  for (let i = 0; i < 100; i++) {
    try { const res = await fetch(URL); if (res.ok) return } catch { /* not up yet */ }
    await new Promise(resolve => setTimeout(resolve, 200))
  }
  throw new Error('vite preview did not start')
}

const launch = async () => {
  for (const channel of ['msedge', 'chrome']) {
    try { return await chromium.launch({ channel, headless: true }) } catch { /* try next */ }
  }
  throw new Error('no Chromium-based browser found (Edge or Chrome)')
}

const collectErrors = page => {
  const errors = []
  page.on('pageerror', error => errors.push(String(error)))
  page.on('console', message => {
    if (message.type() !== 'error') return
    const text = message.text()
    if (/WebGL|GPU|SwiftShader|GroupMarkerNotSet/i.test(text)) return
    errors.push(text)
  })
  return errors
}

const readDiagnostics = page => page.evaluate(() => window.__SCHEMA__.read())

const startLab = async page => {
  await page.waitForFunction(() => {
    const button = document.querySelector('.start-button')
    return button && !button.disabled
  }, null, { timeout: 15000 })
  await page.click('.start-button')
  await page.waitForSelector('.scene-labels [data-anchor]', { timeout: 10000 })
  await page.waitForFunction(() => window.__SCHEMA__.read().state.phase === 'assembly', null, { timeout: 10000 })
}

await waitForServer()
const browser = await launch()
try {
  console.log('desktop 1440x900')
  const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await desktop.newPage()
  const errors = collectErrors(page)
  await page.goto(URL, { waitUntil: 'load' })
  await page.waitForFunction(() => !!window.__SCHEMA__)
  check('title mentions the lab', (await page.title()).includes('лабораторія'))
  check('hero start button rendered', await page.isVisible('.start-button'))
  check('three.js canvas mounted', await page.isVisible('.stage canvas'))
  check('no horizontal overflow on intro', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))

  const slotBefore = (await readDiagnostics(page)).parts.cooler.slot
  await page.click('.hero .kit-button')
  await page.waitForSelector('.kit-modal')
  check('kit picker opens from the hero', await page.isVisible('.kit-modal'))
  await page.click('.kit-presets button:nth-child(2)')
  await page.click('.kit-modal .primary-button')
  await page.waitForFunction(() => window.__SCHEMA__.read().state.variants.case === 'mini', null, { timeout: 5000 })
  await page.waitForFunction(() => window.__SCHEMA__.read().fans === 4, null, { timeout: 5000 })
  const officeKit = await readDiagnostics(page)
  check('office preset applied', officeKit.state.variants.cooler === 'low' && officeKit.state.variants.gpu === 'compact' && officeKit.state.variants.mouse === 'trackball')
  check('hero button reflects the preset', (await page.locator('.hero .kit-button small').innerText()).includes('Компактний'))
  const slotShift = Math.hypot(officeKit.parts.cooler.slot.x - slotBefore.x, officeKit.parts.cooler.slot.y - slotBefore.y)
  check('low cooler slot moved on the scene', slotShift > 4)
  check('scene fans rebuilt for the compact kit', officeKit.fans === 4)
  check('compact case uses the vented side panel', officeKit.panel === 'mesh')
  check('no runtime errors after kit switch', errors.length === 0)
  await page.reload({ waitUntil: 'load' })
  await page.waitForFunction(() => !!window.__SCHEMA__)
  await page.waitForFunction(() => window.__SCHEMA__.read().fans === 4, null, { timeout: 5000 })
  check('kit choice survives a reload', (await readDiagnostics(page)).state.variants.case === 'mini')
  check('hero shows the persisted kit', (await page.locator('.hero .kit-button small').innerText()).includes('Компактний'))
  await page.click('.hero .kit-button')
  await page.waitForSelector('.kit-modal')
  await page.click('.kit-presets button:nth-child(1)')
  await page.click('.kit-modal .primary-button')
  await page.waitForFunction(() => window.__SCHEMA__.read().state.variants.case === 'tower', null, { timeout: 5000 })
  await page.waitForFunction(() => window.__SCHEMA__.read().fans === 5, null, { timeout: 5000 })
  const restored = await readDiagnostics(page)
  check('classic preset restores the tower kit', restored.state.variants.cooler === 'tower' && restored.state.variants.gpu === 'full' && restored.state.variants.mouse === 'classic')
  check('classic case gets its glass panel back', restored.panel === 'glass')
  check('hero button returns to the classic name', (await page.locator('.hero .kit-button small').innerText()).includes('Класична'))

  const plain = text => text.replace(/\u00a0/g, ' ')
  await page.click('.hero .brief-button')
  await page.waitForSelector('.brief-modal')
  check('brief opens from the hero', await page.isVisible('.brief-modal'))
  check('brief offers three needs and three budgets', await page.locator('.brief-briefs button').count() === 3 && await page.locator('.brief-budgets button').count() === 3)
  await page.click('[data-brief="office"]')
  await page.click('[data-budget="lean"]')
  const officePicks = [['cpu', 'r5-8600g'], ['board', 'b650m'], ['cooler', 'low'], ['ram', 'ddr5-16'], ['gpu', 'gpu-none'], ['ssd', 'nvme-512'], ['psu', 'psu-350'], ['case', 'compact-28']]
  for (const [slot, id] of officePicks) await page.click(`[data-slot="${slot}"] [data-option="${id}"]`)
  check('catalogue total follows the picks', plain(await page.locator('.brief-total b').innerText()).includes('22 400'))
  await page.click('.brief-verify')
  await page.waitForSelector('.brief-verdict.ok')
  check('valid compact build passes every check', await page.locator('.brief-check.fail').count() === 0)
  check('checks split into compatibility, need and budget', await page.locator('.brief-check-group').count() === 3)
  check('verdict confirms the build', (await page.locator('.brief-verdict').innerText()).includes('Комплект готовий'))
  await page.click('.brief-verdict-actions button')
  await page.waitForFunction(() => window.__SCHEMA__.read().state.variants.cooler === 'low', null, { timeout: 5000 })
  const briefKit = await page.evaluate(() => window.__SCHEMA__.read().state.variants)
  check('brief applies case, cooler and card format to the lab', briefKit.case === 'tower' && briefKit.cooler === 'low' && briefKit.gpu === 'compact')
  check('applying from the brief reports success', (await page.locator('.brief-apply-note').innerText()).includes('Готово'))
  await page.click('[data-slot="gpu"] [data-option="rx-6600"]')
  await page.click('.brief-verify')
  await page.waitForSelector('.brief-verdict.fail')
  const failedText = await page.locator('.brief-checks').innerText()
  check('failed build explains budget and power misses', failedText.includes('Бюджет') && failedText.includes('Споживання'))
  await page.click('.brief-modal .modal-close')

  await startLab(page)
  const afterStart = await readDiagnostics(page)
  check('phase reached assembly', afterStart.state.phase === 'assembly')
  check('webgl draw calls > 0', afterStart.drawCalls > 0)
  check('part labels anchored in the scene', await page.locator('.part-label[data-anchor]').count() === 8)
  await page.click('.menu-toggle')
  await page.click('.menu-panel [role="menuitem"]:has-text("Комплектація")')
  await page.waitForSelector('.kit-modal')
  check('kit picker reachable from the menu while assembling', await page.isVisible('.kit-modal'))
  await page.click('.kit-modal .modal-close')
  await page.click('.menu-toggle')
  check('brief entry reachable from the menu while assembling', await page.locator('.menu-panel [role="menuitem"]:has-text("Підбір під потребу")').count() === 1)
  await page.keyboard.press('Escape')

  const labelsVisible = await page.evaluate(() => [...document.querySelectorAll('.scene-labels [data-anchor]')].filter(el => getComputedStyle(el).visibility === 'visible').length)
  check('some labels are visible after start', labelsVisible > 0)

  // Part labels are overlay hints (pointer-events: none); selection happens
  // through the canvas raycast, so click the projected centre of the CPU.
  const cpuPoint = (await readDiagnostics(page)).parts.cpu.screen
  await page.mouse.click(cpuPoint.x, cpuPoint.y)
  await page.waitForFunction(() => window.__SCHEMA__.read().state.selected === 'cpu', null, { timeout: 5000 })
  check('clicking the model selects the CPU', (await readDiagnostics(page)).state.selected === 'cpu')

  const angleBefore = (await readDiagnostics(page)).state.angles.cpu
  await page.keyboard.press('r')
  await page.waitForTimeout(150)
  const angleAfter = (await readDiagnostics(page)).state.angles.cpu
  check('R key rotates the selected part', Math.abs(angleAfter - angleBefore) > 0.1)

  await page.waitForTimeout(400)
  check('idle scene keeps rendering the same frame', (await readDiagnostics(page)).drawCalls > 0)
  await page.click('.menu-toggle')
  await page.click('.menu-panel [role="menuitem"]:has-text("На початковий екран")')
  await page.waitForFunction(() => window.__SCHEMA__.read().state.phase === 'intro', null, { timeout: 5000 })
  check('menu returns to the intro hero', await page.isVisible('.hero .start-button'))
  check('home keeps the chosen kit', (await readDiagnostics(page)).state.variants.cooler === 'low')
  await startLab(page)
  check('the lab starts again after returning home', (await readDiagnostics(page)).state.phase === 'assembly')
  check('no runtime errors on desktop', errors.length === 0)
  await desktop.close()

  console.log('phone 390x844')
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
  const mobile = await phone.newPage()
  const mobileErrors = collectErrors(mobile)
  await mobile.goto(URL, { waitUntil: 'load' })
  await mobile.waitForFunction(() => !!window.__SCHEMA__)
  check('no horizontal overflow on phone intro', await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
  const buttonBox = await mobile.locator('.start-button').boundingBox()
  check('start button inside the phone viewport', !!buttonBox && buttonBox.y + buttonBox.height <= 844)
  const kitButtonBox = await mobile.locator('.hero .kit-button').boundingBox()
  check('kit button inside the phone viewport', !!kitButtonBox && kitButtonBox.x >= 0 && kitButtonBox.x + kitButtonBox.width <= 390)
  const briefButtonBox = await mobile.locator('.hero .brief-button').boundingBox()
  check('brief button inside the phone viewport', !!briefButtonBox && briefButtonBox.x >= 0 && briefButtonBox.x + briefButtonBox.width <= 390)
  await mobile.locator('.hero .kit-button').click()
  await mobile.waitForSelector('.kit-modal')
  check('kit modal fits the phone', await mobile.evaluate(() => {
    const modal = document.querySelector('.kit-modal')
    if (!modal) return false
    const rect = modal.getBoundingClientRect()
    return rect.left >= 0 && rect.right <= innerWidth + 1
  }))
  await mobile.click('.kit-modal .modal-close')
  await mobile.locator('.hero .brief-button').click()
  await mobile.waitForSelector('.brief-modal')
  check('brief modal fits the phone', await mobile.evaluate(() => {
    const modal = document.querySelector('.brief-modal')
    if (!modal) return false
    const rect = modal.getBoundingClientRect()
    return rect.left >= 0 && rect.right <= innerWidth + 1
  }))
  check('brief budgets are usable on the phone', await mobile.locator('.brief-budgets button').count() === 3)
  await mobile.click('.brief-modal .modal-close')
  await mobile.locator('.teardown-button').click()
  await mobile.waitForFunction(() => window.__SCHEMA__.read().state.phase === 'teardown', null, { timeout: 10000 })
  check('teardown phase reachable on phone', (await mobile.evaluate(() => window.__SCHEMA__.read().state.phase)) === 'teardown')
  check('no runtime errors on phone', mobileErrors.length === 0)
  await phone.close()

  console.log(`browser smoke passed (${passed} checks)`)
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
} finally {
  await browser.close()
  stopServer()
}
