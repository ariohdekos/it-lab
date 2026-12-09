// Headless smoke test for the built site: boots `vite preview`, walks the
// intro -> assembly flow on desktop and phone viewports and fails on runtime errors.
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { chromium } from 'playwright-core'
import { testAtx } from './atx-browser.mjs'
import { testDrag } from './drag-browser.mjs'
import { testDynamicMic } from './mic-browser.mjs'
import { testFdm } from './fdm-browser.mjs'
import { testPaper } from './paper-browser.mjs'
import { testKeyboard } from './keyboard-browser.mjs'
import { testMemoryContext } from './memory-context-browser.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const PORT = 4433
const URL = `http://127.0.0.1:${PORT}/`
const PC = `${URL}#/pc-basic`
const PRINTER = `${URL}#/printer`
const PERI = `${URL}#/peripherals`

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

const webglAvailable = async browser => {
  const probe = await browser.newPage()
  try {
    return await probe.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2')))
  } finally { await probe.close() }
}

const launch = async () => {
  const args = ['--no-sandbox', '--disable-dev-shm-usage']
  const options = []
  for (const channel of ['msedge', 'chrome']) options.push({ channel, headless: true, args })
  for (const executablePath of ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser']) {
    if (existsSync(executablePath)) options.push({ executablePath, headless: true, args })
  }
  const tryLaunch = async opts => {
    try {
      const browser = await chromium.launch(opts)
      if (await webglAvailable(browser)) return browser
      await browser.close()
    } catch { /* next candidate */ }
    return null
  }
  for (const opts of options) {
    const browser = await tryLaunch(opts)
    if (browser) return browser
  }
  // Headless Chromium in a GPU-less container has no WebGL. Fall back to a
  // headed browser on a virtual display when Xvfb is available (CI/Linux).
  if (process.platform === 'linux') {
    const socket = display => Boolean(display) && existsSync(`/tmp/.X11-unix/X${String(display).replace(':', '')}`)
    let display = process.env.DISPLAY
    if (!socket(display)) {
      spawn('Xvfb', [':99', '-screen', '0', '1600x1000x24'], { stdio: 'ignore' }).unref()
      await new Promise(resolve => setTimeout(resolve, 700))
      display = socket(':99') ? ':99' : null
    }
    if (display) {
      for (const opts of options) {
        const browser = await tryLaunch({ ...opts, headless: false, env: { ...process.env, DISPLAY: display } })
        if (browser) return browser
      }
    }
  }
  throw new Error('no Chromium build with WebGL 2 found (headless container without Xvfb?)')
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
  await page.waitForFunction(() => [...document.querySelectorAll('.scene-labels [data-anchor]')].some(el => {
    const style = getComputedStyle(el)
    const rect = el.getBoundingClientRect()
    return style.visibility === 'visible' && rect.width > 0 && rect.height > 0
  }), null, { timeout: 20000 })
  await page.waitForFunction(() => window.__SCHEMA__.read().state.phase === 'assembly', null, { timeout: 20000 })
}

await waitForServer()
const browser = await launch()
try {
  await testMemoryContext(browser, URL, check)
  await testKeyboard(browser, URL, check)
  await testPaper(browser, URL, check, process.env.PAPER_SHOTS || '')
  await testFdm(browser, URL, check)
  await testDynamicMic(browser, URL, check)
  await testDrag(browser, URL, check)
  await testAtx(browser, URL, check)
  console.log('desktop 1440x900')
  const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
  const page = await desktop.newPage()
  const errors = collectErrors(page)
  await page.goto(URL, { waitUntil: 'load' })
  check('hub lists all five laboratories', await page.locator('.hub-card').count() === 5)
  check('hub links point to the labs', await page.locator('.hub-card[href="#/pc"]').count() === 1 && await page.locator('.hub-card[href="#/printer"]').count() === 1 && await page.locator('.hub-card[href="#/peripherals"]').count() === 1)
  check('hub title mentions the lab collection', (await page.title()).includes('ІТ-лабораторія'))
  check('no horizontal overflow on the hub', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
  check('hub does not download the 3D engine', await page.evaluate(() => !performance.getEntriesByType('resource').some(entry => /three-|GLTFLoader|peri-lab/.test(entry.name))))
  await page.goto(PC, { waitUntil: 'load' })
  await page.waitForFunction(() => !!window.__SCHEMA__)
  check('title mentions the lab', (await page.title()).includes('лабораторія'))
  check('hero start button rendered', await page.isVisible('.start-button'))
  check('three.js canvas mounted', await page.isVisible('.stage canvas'))
  check('no horizontal overflow on intro', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
  check('intro labels show complete Ukrainian text', await page.locator('.hero-actions small').evaluateAll(items => items.every(el => el.scrollWidth <= el.clientWidth + 1 && getComputedStyle(el).whiteSpace === 'nowrap')))
  check('intro footer stays on one line', await page.locator('.hero-specs span').evaluateAll(items => items.every(el => getComputedStyle(el).whiteSpace === 'nowrap')))
  check('intro heading uses a consistent Cyrillic font', await page.locator('.hero h1').evaluate(el => getComputedStyle(el).fontFamily.startsWith('Arial')))

  const slotBefore = (await readDiagnostics(page)).parts.cooler.slot
  await page.click('.hero .kit-button')
  await page.waitForSelector('.kit-modal')
  check('kit picker opens from the hero', await page.isVisible('.kit-modal'))
  await page.click('.kit-presets button:nth-child(2)')
  await page.click('.kit-modal .primary-button')
  await page.waitForFunction(() => window.__SCHEMA__.read().state.variants.case === 'mini', null, { timeout: 20000 })
  await page.waitForFunction(() => window.__SCHEMA__.read().fans === 4, null, { timeout: 20000 })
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
  await page.waitForFunction(() => window.__SCHEMA__.read().fans === 4, null, { timeout: 20000 })
  check('kit choice survives a reload', (await readDiagnostics(page)).state.variants.case === 'mini')
  check('hero shows the persisted kit', (await page.locator('.hero .kit-button small').innerText()).includes('Компактний'))
  await page.click('.hero .kit-button')
  await page.waitForSelector('.kit-modal')
  await page.click('.kit-presets button:nth-child(1)')
  await page.click('.kit-modal .primary-button')
  await page.waitForFunction(() => window.__SCHEMA__.read().state.variants.case === 'tower', null, { timeout: 20000 })
  await page.waitForFunction(() => window.__SCHEMA__.read().fans === 5, null, { timeout: 20000 })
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
  await page.waitForFunction(() => window.__SCHEMA__.read().state.variants.cooler === 'low', null, { timeout: 20000 })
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
  await page.waitForFunction(() => window.__SCHEMA__.read().state.selected === 'cpu', null, { timeout: 20000 })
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
  await page.waitForFunction(() => window.__SCHEMA__.read().state.phase === 'intro', null, { timeout: 20000 })
  check('menu returns to the intro hero', await page.isVisible('.hero .start-button'))
  check('home keeps the chosen kit', (await readDiagnostics(page)).state.variants.cooler === 'low')
  await startLab(page)
  check('the lab starts again after returning home', (await readDiagnostics(page)).state.phase === 'assembly')
  check('no runtime errors on desktop', errors.length === 0)

  console.log('peripherals lab 1440x900')
  await page.goto(PERI, { waitUntil: 'load' })
  await page.waitForFunction(() => !!window.__PERI__, null, { timeout: 20000 })
  const periRead = () => page.evaluate(() => window.__PERI__.read())
  const periBoxes = () => page.evaluate(() => window.__PERI__.boxes())
  const periClick = selector => page.locator(selector).first().dispatchEvent('click')
  const periWait = (fn, arg, timeout = 15000) => page.waitForFunction(fn, arg, { timeout })
  const overlaps = (a, b, eps = .002) =>
    a.min[0] < b.max[0] - eps && b.min[0] < a.max[0] - eps &&
    a.min[1] < b.max[1] - eps && b.min[1] < a.max[1] - eps &&
    a.min[2] < b.max[2] - eps && b.min[2] < a.max[2] - eps
  const pairsOf = list => list.flatMap((a, index) => list.slice(index + 1).map(b => [a, b]))
  const makePeriAudit = async () => {
    const start = await periRead()
    const ids = Object.keys(start.homeBoxes)
    const broken = new Set()
    const sample = diag => {
      // `cuts` is computed by the scene from the individual meshes of each
      // part, so hollow frames passing around a layer are not false positives.
      for (const key of diag.cuts) broken.add(key)
    }
    sample(start)
    return {
      async poll() { sample(await periBoxes()) },
      async settle(label, finalLayout) {
        let diag = await periBoxes()
        let guard = 0
        while (!diag.settled && guard++ < 600) {
          sample(diag)
          await page.waitForTimeout(40)
          diag = await periBoxes()
        }
        sample(diag)
        check(`${label}: parts never cut through a neighbour`, broken.size === 0)
        if (finalLayout) {
          const collisions = pairsOf(ids).filter(([a, b]) => overlaps(diag.boxes[a], diag.boxes[b]))
          check(`${label}: exploded parts stay apart`, collisions.length === 0)
        }
        return diag
      }
    }
  }
  check('memory route loads its own title', (await page.title()).includes('пам’ять'))
  check('peripherals canvas mounted', await page.isVisible('.per-stage canvas'))
  check('intro splits memory into three blocks', await page.locator('.per-groups [data-group]').count() === 3)
  check('internal memory block offers three devices', await page.locator('.per-devices [data-device]').count() === 3)
  check('RAM offers DDR4 and DDR5', await page.locator('.per-variants [data-variant]').count() === 2)
  check('RAM shows three comparison metrics', await page.locator('.per-metric').count() === 3)
  check('no horizontal overflow on the memory intro', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
  await page.waitForFunction(() => {
    const image = document.querySelector('.per-photo img')
    return image && image.complete && image.naturalWidth > 0
  }, null, { timeout: 15000 })
  const introPhoto = await page.evaluate(() => {
    const image = document.querySelector('.per-photo img')
    return {
      alt: image?.getAttribute('alt') ?? '',
      sources: [...document.querySelectorAll('.per-photo source')].map(source => source.getAttribute('type')),
      credit: document.querySelector('.per-photo figcaption')?.textContent ?? '',
      link: document.querySelector('.per-photo figcaption a')?.getAttribute('href') ?? ''
    }
  })
  check('intro brief shows the real device photo', introPhoto.alt.length > 12)
  check('photo is served as AVIF and WebP', introPhoto.sources.includes('image/avif') && introPhoto.sources.includes('image/webp'))
  check('photo carries visible attribution', introPhoto.credit.includes('CC BY') && introPhoto.link.startsWith('https://'))
  await periClick('[data-memory-open]')
  await page.waitForSelector('[data-memory-dialog]', { timeout: 15000 })
  const memoryTable = page.locator('.memory-table').first()
  check('lesson dialog opens with the comparison table', await memoryTable.locator('tbody tr').count() === 9)
  check('table compares six columns', await memoryTable.locator('thead th').count() === 6)
  const volatileCells = await memoryTable.locator('td.volatile-no').count()
  check('table marks non-volatile memory', volatileCells === 6)
  const externalTable = page.locator('.memory-table').nth(1)
  const externalHead = (await externalTable.locator('thead').innerText()).toLowerCase()
  check('external storage table compares six columns', await externalTable.locator('thead th').count() === 6)
  check('external storage table shows interface and form factor', externalHead.includes('інтерфейс') && externalHead.includes('формфактор'))
  check('external storage table lists USB and both M.2 sizes', await externalTable.locator('tbody tr').count() === 6 && (await externalTable.innerText()).includes('2280') && (await externalTable.innerText()).includes('2242') && (await externalTable.innerText()).includes('USB-флешка'))
  await periClick('[data-memory-tab="brief"]')
  check('lesson brief has five theses', await page.locator('.memory-brief li').count() === 5)
  check('each thesis explains why', (await page.locator('.memory-brief').innerText()).includes('Чому:'))
  await periClick('[data-memory-tab="table"]')
  for (const answer of [2, 0, 0]) {
    await page.waitForSelector(`[data-memory-answer="${answer}"]`, { timeout: 15000 })
    await periClick(`[data-memory-answer="${answer}"]`)
    await page.waitForTimeout(120)
  }
  await page.waitForSelector('[data-memory-done]', { timeout: 15000 })
  check('self-check scores a clean run', (await page.locator('.memory-quiz-result .per-result b').innerText()) === '100')
  check('self-check awards three stars', await page.locator('.memory-quiz-result .per-stars svg.on').count() === 3)
  await periClick('[data-memory-close]')
  await page.waitForSelector('[data-memory-dialog]', { state: 'detached', timeout: 15000 })

  await periClick('[data-group="external"]')
  await periWait(() => window.__PERI__.read().device === 'hdd')
  check('external memory block offers four devices', await page.locator('.per-devices [data-device]').count() === 4)
  await periClick('[data-device="usb"]')
  await periWait(() => window.__PERI__.read().device === 'usb')
  check('USB flash drive explains NAND and controller', (await page.locator('.per-principle').innerText()).includes('NAND'))
  await periClick('[data-group="peripheral"]')
  await periWait(() => window.__PERI__.read().device === 'mouse')
  check('peripheral block keeps the four older devices', await page.locator('.per-devices [data-device]').count() === 4)
  await periClick('[data-device="keyboard"]')
  await periWait(() => window.__PERI__.read().device === 'keyboard')
  check('switching device refreshes the variant picker', await page.locator('.per-variants [data-variant]').count() === 2)
  check('keyboard facts explain the membrane', (await page.locator('.per-principle').innerText()).includes('Мембрана'))
  await periClick('[data-group="internal"]')
  await periWait(() => window.__PERI__.read().device === 'ram')

  const GROUP_OF = {
    ram: 'internal', rom: 'internal', cache: 'internal',
    hdd: 'external', ssd: 'external', usb: 'external', microsd: 'external',
    mouse: 'peripheral', keyboard: 'peripheral', webcam: 'peripheral', mic: 'peripheral'
  }
  const GROUP_FIRST = { internal: 'ram', external: 'hdd', peripheral: 'mouse' }
  const selectPeri = async (device, variant) => {
    const state = await periRead()
    const group = GROUP_OF[device]
    if (GROUP_OF[state.device] !== group) {
      await periClick(`[data-group="${group}"]`)
      await periWait(id => window.__PERI__.read().device === id, GROUP_FIRST[group])
    }
    if ((await periRead()).device !== device) {
      await periClick(`[data-device="${device}"]`)
      await periWait(id => window.__PERI__.read().device === id, device)
    }
    if ((await periRead()).variant !== variant) {
      await periClick(`[data-variant="${variant}"]`)
      await periWait(id => window.__PERI__.read().variant === id, variant)
    }
  }
  const runPeri = async (device, variant, { penalty = false, power = false } = {}) => {
    const install = device === 'ram'
    await selectPeri(device, variant)
    await page.waitForFunction(() => {
      const button = document.querySelector('[data-start]')
      return button && !button.disabled
    }, null, { timeout: 15000 })
    await periClick('[data-start]')
    await periWait(phase => window.__PERI__.read().state.phase === phase, install ? 'build' : 'strip')
    check(`${device}: scene renders after start`, (await periRead()).drawCalls > 0)
    check(`${device}: draw calls stay within budget`, (await periRead()).drawCalls <= 40)
    const stripAudit = install ? null : await makePeriAudit()

    if (install) {
      const state = await periRead()
      check('RAM starts with empty slots and the install step', state.state.phase === 'build' && state.state.strip.length === 0)
    } else if (device === 'mouse') {
      const state = await periRead()
      const point = state.targets[state.next]
      await page.mouse.click(point.x, point.y)
      await periWait(() => window.__PERI__.read().state.strip.length === 1)
      check('mouse: a click on the 3D part starts the disassembly', (await periRead()).state.slips === 0)
      await page.waitForTimeout(60)
      await stripAudit.poll()
    }
    if (!install) {
      for (let i = 0; i < 10; i++) {
        const state = await periRead()
        if (state.state.phase !== 'strip') break
        const before = state.state.strip.length
        await page.waitForFunction(id => {
          const button = document.querySelector(`[data-part="${id}"]`)
          return button && !button.disabled
        }, state.next, { timeout: 15000 })
        await periClick(`[data-part="${state.next}"]`)
        await page.waitForFunction(n => {
          const s = window.__PERI__.read().state
          return s.phase !== 'strip' || s.strip.length > n
        }, before, { timeout: 15000 })
        await page.waitForTimeout(55)
        await stripAudit.poll()
      }
      await periWait(() => window.__PERI__.read().state.phase === 'build')
      await stripAudit.settle(`${device}/${variant} disassembly`, true)
      const unbuilt = await periRead()
      check(`${device}: disassembly empties the device`, unbuilt.state.strip.length === Object.keys(unbuilt.targets).length)
    }
    const buildAudit = await makePeriAudit()
    for (let i = 0; i < 10; i++) {
      const state = await periRead()
      if (state.state.phase !== 'build') break
      const before = state.state.build.length
      await page.waitForFunction(id => {
        const button = document.querySelector(`[data-part="${id}"]`)
        return button && !button.disabled
      }, state.next, { timeout: 15000 })
      await periClick(`[data-part="${state.next}"]`)
      await page.waitForFunction(n => {
        const s = window.__PERI__.read().state
        return s.phase !== 'build' || s.build.length > n
      }, before, { timeout: 15000 })
      await page.waitForTimeout(55)
      await buildAudit.poll()
    }
    await periWait(() => window.__PERI__.read().state.phase === 'test')
    await buildAudit.settle(`${device}/${variant} ${install ? 'installation' : 'assembly'}`, false)
    check(`${device}: assembly returns to the test phase`, await page.isVisible('.per-card[data-phase="test"]'))

    if (power) {
      check(`${device}: test shows the power demo`, await page.isVisible('[data-power]'))
      await periClick('[data-power-toggle]')
      await periWait(() => window.__PERI__.read().state.powered === false)
      const expected = device === 'ram' || device === 'cache' ? 'gone' : 'safe'
      check(`${device}: power off explains ${expected === 'gone' ? 'volatile' : 'persistent'} memory`, await page.locator('[data-power]').getAttribute('data-power') === expected)
      await periClick('[data-power-toggle]')
      await periWait(() => window.__PERI__.read().state.powered === true)
    }

    if (penalty) {
      const state = await periRead()
      const question = state.questions[state.state.answers.length]
      await page.waitForFunction(text => document.querySelector('.per-answers')?.getAttribute('aria-label') === text, question.text, { timeout: 15000 })
      await periClick(`[data-answer="${(question.answer + 1) % 3}"]`)
      await periWait(() => window.__PERI__.read().state.slips === 1)
      check('a wrong answer is explained and stays on the question', (await periRead()).state.phase === 'test' && (await page.locator('.per-notice.error').count()) === 1)
    }
    for (let i = 0; i < 4; i++) {
      const state = await periRead()
      if (state.state.phase !== 'test') break
      const question = state.questions[state.state.answers.length]
      const before = state.state.answers.length
      await page.waitForFunction(text => document.querySelector('.per-answers')?.getAttribute('aria-label') === text, question.text, { timeout: 15000 })
      await periClick(`[data-answer="${question.answer}"]`)
      await page.waitForFunction(n => {
        const s = window.__PERI__.read().state
        return s.phase !== 'test' || s.answers.length > n
      }, before, { timeout: 15000 })
    }
    await periWait(() => window.__PERI__.read().state.phase === 'done')
    await page.waitForSelector('[data-done]', { state: 'visible', timeout: 15000 })
    const done = await periRead()
    const expectSlips = penalty ? 1 : 0
    check(`${device}: ${variant} completes with the expected score`, done.state.slips === expectSlips && done.state.score === 100 - expectSlips * 5)
    check(`${device}: stars follow the mistake count`, done.state.stars === (expectSlips === 0 ? 3 : 2))
    check(`${device}: done card shows the result and best run`, await page.isVisible('[data-done]') && await page.isVisible('.per-best'))
    await periClick('[data-switch]')
    await periWait(() => window.__PERI__.read().state.phase === 'intro')
  }

  // Extra variants only need the teardown / assembly invariants: the same
  // click order and the same 3D trajectories as the full runs above.
  const auditVariant = async (device, variant) => {
    const install = device === 'ram'
    await selectPeri(device, variant)
    if (device === 'ram' && variant === 'ddr5') {
      check('DDR5: intro does not show the DDR4 photograph', await page.locator('[data-photo="ram"]').count() === 0)
      await periWait(() => window.__PERI__.read().variant === 'ddr5' && window.__PERI__.read().ready)
      const { homeBoxes } = await periRead()
      check('DDR5: both DIMMs reach the socket floor', ['dimm-a', 'dimm-b'].every(id => Math.abs(homeBoxes[id].min[1] - .10) < .002))
      check('DDR5: closed latches bracket both module ends', ['a', 'b'].every(id => homeBoxes[`latch-${id}`].min[0] < homeBoxes[`dimm-${id}`].min[0] && homeBoxes[`latch-${id}`].max[0] > homeBoxes[`dimm-${id}`].max[0] && homeBoxes[`latch-${id}`].max[1] < .44))
    }
    await page.waitForFunction(() => {
      const button = document.querySelector('[data-start]')
      return button && !button.disabled
    }, null, { timeout: 15000 })
    await periClick('[data-start]')
    await periWait(phase => window.__PERI__.read().state.phase === phase, install ? 'build' : 'strip')
    const stripAudit = install ? null : await makePeriAudit()
    if (!install) {
      for (let i = 0; i < 10; i++) {
        const state = await periRead()
        if (state.state.phase !== 'strip') break
        const before = state.state.strip.length
        await page.waitForFunction(id => {
          const button = document.querySelector(`[data-part="${id}"]`)
          return button && !button.disabled
        }, state.next, { timeout: 15000 })
        await periClick(`[data-part="${state.next}"]`)
        await page.waitForFunction(n => {
          const s = window.__PERI__.read().state
          return s.phase !== 'strip' || s.strip.length > n
        }, before, { timeout: 15000 })
        await page.waitForTimeout(55)
        await stripAudit.poll()
      }
      await periWait(() => window.__PERI__.read().state.phase === 'build')
      await stripAudit.settle(`${device}/${variant} disassembly`, true)
    }
    const buildAudit = await makePeriAudit()
    for (let i = 0; i < 10; i++) {
      const state = await periRead()
      if (state.state.phase !== 'build') break
      const before = state.state.build.length
      await page.waitForFunction(id => {
        const button = document.querySelector(`[data-part="${id}"]`)
        return button && !button.disabled
      }, state.next, { timeout: 15000 })
      await periClick(`[data-part="${state.next}"]`)
      await page.waitForFunction(n => {
        const s = window.__PERI__.read().state
        return s.phase !== 'build' || s.build.length > n
      }, before, { timeout: 15000 })
      await page.waitForTimeout(55)
      await buildAudit.poll()
    }
    await periWait(() => window.__PERI__.read().state.phase === 'test')
    await buildAudit.settle(`${device}/${variant} ${install ? 'installation' : 'assembly'}`, false)
    check(`${device}/${variant}: draw calls stay within budget`, (await periRead()).drawCalls <= 40)
    await periClick('.per-reset')
    await periWait(() => window.__PERI__.read().state.phase === 'intro')
  }

  await runPeri('ram', 'ddr4', { penalty: true, power: true })
  await auditVariant('ram', 'ddr5')
  await runPeri('rom', 'bios', { power: true })
  await runPeri('cache', 'levels')
  await runPeri('hdd', 'hdd35')
  await runPeri('ssd', 'sata25')
  await auditVariant('ssd', 'm2-2280')
  await auditVariant('ssd', 'm2-2242')
  await runPeri('usb', 'usb30')
  await runPeri('microsd', 'uhs1')
  await runPeri('mouse', 'ball', { penalty: true })
  await auditVariant('mouse', 'optical')
  await auditVariant('mouse', 'laser')
  await runPeri('keyboard', 'mechanical')
  await auditVariant('keyboard', 'membrane')
  await runPeri('webcam', 'fullhd')
  await runPeri('mic', 'condenser')
  await auditVariant('mic', 'dynamic')
  await auditVariant('mic', 'lavalier')
  await auditVariant('mic', 'headset')
  check('no runtime errors in the peripherals lab', errors.length === 0)

  console.log('peripherals 2D fallback 390x844')
  const noGl = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })
  await noGl.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
      if (String(type).startsWith('webgl')) return null
      return original.call(this, type, ...rest)
    }
  })
  const fallbackPage = await noGl.newPage()
  await fallbackPage.goto(PERI, { waitUntil: 'load' })
  await fallbackPage.waitForSelector('.per-fallback', { timeout: 15000 })
  check('no-WebGL intro offers the 2D mode', await fallbackPage.locator('.start-button:not([disabled])').count() === 1 && (await fallbackPage.locator('.start-button').innerText()).includes('без 3D'))
  check('2D fallback does not overflow horizontally', await fallbackPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
  check('2D fallback keeps the three memory blocks', await fallbackPage.locator('.per-groups [data-group]').count() === 3)
  await fallbackPage.click('[data-start]')
  await fallbackPage.waitForSelector('[data-poster]', { timeout: 15000 })
  check('2D mode shows a poster and the RAM install list', await fallbackPage.locator('[data-poster]').isVisible() && await fallbackPage.locator('.per-parts [data-part]').count() === 4)
  const firstPart = await fallbackPage.evaluate(() => document.querySelector('.per-parts [data-part]')?.getAttribute('data-part'))
  await fallbackPage.click(`.per-parts [data-part="${firstPart}"]`)
  await fallbackPage.waitForFunction(() => document.querySelector('.per-count')?.textContent?.includes('1'), null, { timeout: 15000 })
  check('2D fallback runs the install step by step', await fallbackPage.locator('.per-count').innerText().then(text => text.includes('Встановлено 1')))
  await fallbackPage.click('[data-memory-open]')
  await fallbackPage.waitForSelector('[data-memory-dialog]', { timeout: 15000 })
  check('2D fallback can open the lesson table', await fallbackPage.locator('.memory-table').first().locator('tbody tr').count() === 9 && await fallbackPage.locator('.memory-table').count() === 2)
  check('lesson table fits the phone dialog', await fallbackPage.evaluate(() => {
    const modal = document.querySelector('.memory-modal')
    if (!modal) return false
    const rect = modal.getBoundingClientRect()
    return rect.left >= 0 && rect.right <= innerWidth + 1
  }))
  await fallbackPage.click('[data-memory-close]')
  await noGl.close()

  console.log('printer lab 1440x900')
  await page.goto(PRINTER, { waitUntil: 'load' })
  await page.waitForFunction(() => !!window.__PRINTER__, null, { timeout: 15000 })
  check('printer route loads its own title', (await page.title()).includes('3D-принтер'))
  check('printer hero is rendered', await page.isVisible('.plab-hero .start-button'))
  check('printer canvas mounted', await page.isVisible('.plab-stage canvas'))
  check('no horizontal overflow on printer intro', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
  const readPrinter = () => page.evaluate(() => window.__PRINTER__?.read())
  check('printer starts on its intro screen', (await readPrinter()).state.phase === 'intro')
  check('intro offers six technologies', await page.locator('.plab-techs [data-tech]').count() === 6)
  check('intro shows the FDM edition', (await page.locator('.plab-edition').innerText()).includes('FDM'))
  await page.click('[data-tech="sla"]')
  await page.waitForFunction(() => window.__PRINTER__?.read().tech === 'sla', null, { timeout: 20000 })
  check('picking a technology rebuilds the intro facts', (await page.locator('.plab-facts .principle').innerText()).includes('смол'))
  check('picking a technology updates the edition label', (await page.locator('.plab-edition').innerText()).includes('SLA'))
  await page.click('[data-tech="fdm"]')
  await page.waitForFunction(() => window.__PRINTER__?.read().tech === 'fdm', null, { timeout: 20000 })

  const runPrint = async (tech, guard = false) => {
    if ((await readPrinter()).tech !== tech) {
      await page.click(`[data-tech="${tech}"]`)
      await page.waitForFunction(id => window.__PRINTER__?.read().tech === id, tech, { timeout: 20000 })
    }
    await page.waitForFunction(() => {
      const button = document.querySelector('.plab-hero [data-start]')
      return button && !button.disabled
    }, null, { timeout: 20000 })
    await page.click('.plab-hero [data-start]')
    await page.waitForFunction(() => window.__PRINTER__?.read().state.phase === 'material', null, { timeout: 20000 })
    check(`${tech}: scene keeps rendering after start`, (await readPrinter()).drawCalls > 0)
    await page.waitForSelector('.plab-material-list [data-material]', { timeout: 20000 })
    check(`${tech}: material step lists three materials`, await page.locator('.plab-material-list [data-material]').count() === 3)
    await page.locator('.plab-material-list [data-material]').first().click()
    await page.click('[data-load]')
    await page.waitForFunction(() => window.__PRINTER__?.read().state.phase === 'prep', null, { timeout: 20000 })
    if (tech === 'fdm') {
      for (const index of [0, 1, 2, 3]) {
        await page.click(`[data-corner="${index}"]`)
        await page.waitForFunction(n => window.__PRINTER__?.read().state.prep.length === n, index + 1, { timeout: 20000 })
      }
      check('fdm: four corners complete the leveling step', (await readPrinter()).state.prep.length === 4)
    } else {
      const tasks = await page.evaluate(() => [...document.querySelectorAll('[data-prep]')].map(button => button.dataset.prep))
      check(`${tech}: prep step lists its tasks`, tasks.length === 3)
      for (const id of tasks) await page.click(`[data-prep="${id}"]`)
    }
    await page.waitForFunction(() => window.__PRINTER__?.read().state.phase === 'setup', null, { timeout: 20000 })
    check(`${tech}: quality picker offers three layers`, await page.locator('.plab-qualities [data-quality]').count() === 3)
    if (guard) {
      const nozzle = page.locator('.plab-settings input[type="range"]').first()
      await nozzle.focus()
      await nozzle.press('End')
      await page.waitForFunction(() => window.__PRINTER__?.read().state.nozzle === 280, null, { timeout: 20000 })
      await page.waitForSelector('.plab-hint.warn', { timeout: 20000 })
      await page.click('[data-print]')
      await page.waitForFunction(() => window.__PRINTER__?.read().state.attempts === 1, null, { timeout: 20000 })
      check('fdm: out-of-range temperatures block the print', (await readPrinter()).state.phase === 'setup')
      check('fdm: the guard explains what to fix', (await page.locator('.plab-notice.error').innerText()).includes('температур'))
      await page.click('.plab-settings .plab-link-button')
      await page.waitForFunction(() => window.__PRINTER__?.read().state.nozzle === 210, null, { timeout: 20000 })
    }
    await page.click('[data-quality="fast"]')
    await page.click('[data-print]')
    await page.waitForFunction(() => window.__PRINTER__?.read().printing === true, null, { timeout: 20000 })
    await page.waitForSelector('.plab-progress[role="progressbar"]', { timeout: 20000 })
    check(`${tech}: print progress bar appears`, await page.isVisible('.plab-progress[role="progressbar"]'))
    await page.waitForFunction(() => window.__PRINTER__?.read().state.phase === 'done', null, { timeout: 120000 })
    await page.waitForSelector('[data-done]', { timeout: 20000 })
    const printed = await readPrinter()
    check(`${tech}: print finishes every layer`, printed.layer === printed.total && printed.progress === 1)
    check(`${tech}: done card names the printed part`, (await page.locator('[data-done] h2').innerText()).includes('надруковано'))
    if (guard) check('fdm: one blocked attempt costs a star', printed.state.score === 95 && printed.state.stars === 2)
    else check(`${tech}: clean run scores 100 with three stars`, printed.state.score === 100 && printed.state.stars === 3)
    check(`${tech}: best result is recorded`, await page.isVisible('.plab-best'))
    await page.click('[data-switch]')
    await page.waitForFunction(() => window.__PRINTER__?.read().state.phase === 'intro', null, { timeout: 20000 })
  }

  await runPrint('fdm', true)
  for (const tech of ['sla', 'sls', 'slm', 'mj', 'bj']) await runPrint(tech)
  check('no runtime errors in the printer lab', errors.length === 0)
  await desktop.close()

  console.log('phone 390x844')
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, reducedMotion: 'reduce' })
  const mobile = await phone.newPage()
  const mobileErrors = collectErrors(mobile)
  await mobile.goto(URL, { waitUntil: 'load' })
  check('hub fits the phone', await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
  check('hub shows all five cards on the phone', await mobile.locator('.hub-card').count() === 5)
  await mobile.goto(PC, { waitUntil: 'load' })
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
  await mobile.waitForFunction(() => window.__SCHEMA__.read().state.phase === 'teardown', null, { timeout: 20000 })
  check('teardown phase reachable on phone', (await mobile.evaluate(() => window.__SCHEMA__.read().state.phase)) === 'teardown')
  await mobile.goto(PRINTER, { waitUntil: 'load' })
  await mobile.waitForFunction(() => !!window.__PRINTER__, null, { timeout: 15000 })
  check('printer fits the phone', await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
  check('technology picker offers all six on the phone', await mobile.locator('.plab-techs [data-tech]').count() === 6)
  const printerStartBox = await mobile.locator('.plab-hero .start-button').boundingBox()
  check('printer start button inside the phone viewport', !!printerStartBox && printerStartBox.y + printerStartBox.height <= 844)
  await mobile.click('.plab-techs [data-tech="sls"]')
  await mobile.waitForFunction(() => window.__PRINTER__?.read().tech === 'sls', null, { timeout: 20000 })
  await mobile.waitForFunction(() => {
    const button = document.querySelector('.plab-hero [data-start]')
    return button && !button.disabled
  }, null, { timeout: 20000 })
  await mobile.click('.plab-hero [data-start]')
  await mobile.waitForFunction(() => window.__PRINTER__?.read().state.phase === 'material', null, { timeout: 20000 })
  await mobile.click('[data-load]')
  await mobile.waitForSelector('[data-prep]', { timeout: 20000 })
  check('printer rail fits the phone', await mobile.evaluate(() => {
    const rail = document.querySelector('.plab-rail')
    if (!rail) return false
    const rect = rail.getBoundingClientRect()
    return rect.left >= 0 && rect.right <= innerWidth + 1 && rect.bottom <= innerHeight + 1
  }))
  console.log('peripherals phone 390x844')
  await mobile.goto(PERI, { waitUntil: 'load' })
  await mobile.waitForFunction(() => !!window.__PERI__, null, { timeout: 20000 })
  const mobilePeri = () => mobile.evaluate(() => window.__PERI__.read())
  const mobileBoxes = () => mobile.evaluate(() => window.__PERI__.boxes())
  const mobilePeriClick = selector => mobile.locator(selector).first().dispatchEvent('click')
  const makeMobileAudit = async () => {
    const start = await mobilePeri()
    const ids = Object.keys(start.homeBoxes)
    const broken = new Set()
    const sample = diag => {
      for (const key of diag.cuts) broken.add(key)
    }
    sample(start)
    return {
      async poll() { sample(await mobileBoxes()) },
      async settle(label, finalLayout) {
        let diag = await mobileBoxes()
        let guard = 0
        while (!diag.settled && guard++ < 600) {
          sample(diag)
          await mobile.waitForTimeout(40)
          diag = await mobileBoxes()
        }
        sample(diag)
        check(`${label}: parts never cut through a neighbour`, broken.size === 0)
        if (finalLayout) {
          const collisions = pairsOf(ids).filter(([a, b]) => overlaps(diag.boxes[a], diag.boxes[b]))
          check(`${label}: exploded parts stay apart`, collisions.length === 0)
        }
      }
    }
  }
  check('peripherals fits the phone', await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
  check('phone intro shows the internal memory block', await mobile.locator('.per-devices [data-device]').count() === 3 && await mobile.locator('.per-groups [data-group]').count() === 3)
  const periStartBox = await mobile.locator('[data-start]').boundingBox()
  check('memory start button inside the phone viewport', !!periStartBox && periStartBox.x >= 0 && periStartBox.x + periStartBox.width <= 390 && periStartBox.y + periStartBox.height <= 844)
  await mobilePeriClick('[data-memory-open]')
  await mobile.waitForSelector('[data-memory-dialog]', { timeout: 15000 })
  check('lesson dialog fits the phone', await mobile.evaluate(() => {
    const modal = document.querySelector('.memory-modal')
    if (!modal) return false
    const rect = modal.getBoundingClientRect()
    return rect.left >= 0 && rect.right <= innerWidth + 1
  }))
  check('comparison tables stay inside their scroll areas', await mobile.evaluate(() => {
    const wraps = [...document.querySelectorAll('.memory-table-wrap')]
    return wraps.length === 2 && wraps.every(wrap => wrap.scrollWidth > wrap.clientWidth) && document.documentElement.scrollWidth <= innerWidth + 1
  }))
  await mobilePeriClick('[data-memory-close]')
  await mobile.waitForFunction(() => {
    const button = document.querySelector('[data-start]')
    return button && !button.disabled
  }, null, { timeout: 30000 })
  await mobilePeriClick('[data-start]')
  await mobile.waitForFunction(() => window.__PERI__.read().state.phase === 'build', null, { timeout: 30000 })
  check('memory rail fits the phone', await mobile.evaluate(() => {
    const rail = document.querySelector('.per-rail')
    if (!rail) return false
    const rect = rail.getBoundingClientRect()
    return rect.left >= 0 && rect.right <= innerWidth + 1 && rect.bottom <= innerHeight + 1
  }))
  await mobile.waitForFunction(() => window.__PERI__.read().drawCalls > 0, null, { timeout: 30000 })
  check('memory scene renders on the phone', (await mobilePeri()).drawCalls > 0)
  const phoneBuildAudit = await makeMobileAudit()
  for (let i = 0; i < 6; i++) {
    const state = await mobilePeri()
    if (state.state.phase !== 'build') break
    const before = state.state.build.length
    await mobile.waitForFunction(id => {
      const button = document.querySelector(`[data-part="${id}"]`)
      return button && !button.disabled
    }, state.next, { timeout: 15000 })
    await mobilePeriClick(`[data-part="${state.next}"]`)
    await mobile.waitForFunction(n => {
      const s = window.__PERI__.read().state
      return s.phase !== 'build' || s.build.length > n
    }, before, { timeout: 15000 })
    await mobile.waitForTimeout(55)
    await phoneBuildAudit.poll()
  }
  await mobile.waitForFunction(() => window.__PERI__.read().state.phase === 'test', null, { timeout: 20000 })
  await phoneBuildAudit.settle('ram/ddr4 phone installation', false)
  await mobilePeriClick('[data-power-toggle]')
  await mobile.waitForFunction(() => window.__PERI__.read().state.powered === false, null, { timeout: 15000 })
  check('phone power demo shows data loss for RAM', await mobile.locator('[data-power]').getAttribute('data-power') === 'gone')
  await mobilePeriClick('[data-power-toggle]')
  await mobile.waitForFunction(() => window.__PERI__.read().state.powered === true, null, { timeout: 15000 })
  for (let i = 0; i < 4; i++) {
    const state = await mobilePeri()
    if (state.state.phase !== 'test') break
    const question = state.questions[state.state.answers.length]
    const before = state.state.answers.length
    await mobile.waitForFunction(text => document.querySelector('.per-answers')?.getAttribute('aria-label') === text, question.text, { timeout: 15000 })
    await mobilePeriClick(`[data-answer="${question.answer}"]`)
    await mobile.waitForFunction(n => {
      const s = window.__PERI__.read().state
      return s.phase !== 'test' || s.answers.length > n
    }, before, { timeout: 15000 })
  }
  await mobile.waitForFunction(() => window.__PERI__.read().state.phase === 'done', null, { timeout: 20000 })
  await mobile.waitForSelector('[data-done]', { state: 'visible', timeout: 15000 })
  const mobileDone = await mobilePeri()
  check('memory cycle completes on the phone with three stars', mobileDone.state.stars === 3 && await mobile.isVisible('[data-done]'))
  check('memory done card fits the phone', await mobile.evaluate(() => {
    const card = document.querySelector('[data-done]')
    if (!card) return false
    const rect = card.getBoundingClientRect()
    return rect.left >= 0 && rect.right <= innerWidth + 1
  }))
  check('memory done keeps no horizontal overflow on the phone', await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))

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
