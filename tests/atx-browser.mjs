const bundles = ['atx24', 'eps', 'pcie', 'sataPower', 'sataData', 'hddPower', 'hddData']
const steps = 21
async function secureButtons(page) {
  for (const id of bundles) await page.locator(`[data-cable="${id}"]`).dispatchEvent('click')
}
export async function testAtx(browser, base, check, shots) {
  for (const width of [1440, 390]) {
    const page = await browser.newPage({ viewport: { width, height: width === 390 ? 844 : 900 }, hasTouch: width === 390, deviceScaleFactor: 1, reducedMotion: 'reduce' })
    page.setDefaultTimeout(60000)
    const errors = []; page.on('pageerror', e => errors.push(String(e)))
    try {
      await page.goto(`${base}#/pc`)
      await page.waitForFunction(() => window.__ATX__?.read().drawCalls > 0)
      const read = () => page.evaluate(() => window.__ATX__.read())
      check(`ATX ${width}: real assembly is the main route`, await page.locator('.atx-hero').count() === 1)
      check(`ATX ${width}: no horizontal overflow`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
      check(`ATX ${width}: labels are not truncated`, await page.locator('.hero-actions small').evaluateAll(items => items.every(el => el.scrollWidth <= el.clientWidth + 1 && getComputedStyle(el).textOverflow !== 'ellipsis')))
      const { drawCalls, triangles, collisions } = await read()
      console.log('ATX intro diagnostics', { drawCalls, triangles, collisions })
      check(`ATX ${width}: assembled housings do not intersect`, collisions.length === 0)
      for (const [name, file] of [['Материнська плата', 'motherboard'], ['M.2 NVMe', 'm2'], ['HDD 3.5″', 'hdd'], ['SSD 2.5″', 'ssd']]) {
        await page.getByRole('button', { name, exact: true }).click()
        check(`ATX ${width}: ${file} closeup opens`, await page.getByRole('button', { name, exact: true }).getAttribute('aria-pressed') === 'true')
        check(`ATX ${width}: ${file} caption stays outside 3D and wraps`, await page.evaluate(() => {
          const canvas = document.querySelector('.atx-canvas').getBoundingClientRect()
          const caption = document.querySelector('.atx-caption'), rect = caption.getBoundingClientRect()
          return rect.top >= canvas.bottom - 1 && caption.scrollWidth <= caption.clientWidth + 1 && rect.width > 0 && [...caption.children].every(el => el.scrollWidth <= el.clientWidth + 1)
        }))
        check(`ATX ${width}: ${file} fits closeup viewport`, (await read()).inspectionFits)
        if (shots) {
          await page.locator('.atx-visual').scrollIntoViewIfNeeded()
          await page.screenshot({ path: `${shots}/atx-${file}-screen-${width}.png` })
          await page.locator('.atx-visual').screenshot({ path: `${shots}/atx-${file}-close-${width}.png` })
        }
      }
      await page.getByRole('button', { name: 'Скинути вид', exact: true }).click()
      if (shots) {
        await page.screenshot({ path: `${shots}/atx-intro-${width}.png` })
        await page.locator('.atx-hero').screenshot({ path: `${shots}/atx-typography-${width}.png` })
        await page.getByRole('button', { name: 'Крупний план', exact: true }).click()
        await page.locator('.atx-visual').screenshot({ path: `${shots}/atx-close-${width}.png` })
      }
      await page.getByRole('button', { name: 'Деталі на столі', exact: true }).click()
      check(`ATX ${width}: exploded housings do not intersect`, (await read()).collisions.length === 0)
      if (shots) await page.locator('.atx-visual').screenshot({ path: `${shots}/atx-exploded-${width}.png` })
      await page.getByRole('button', { name: 'Почати ATX-збірку' }).click()
      await page.locator('[data-atx-step="boot"]').dispatchEvent('click')
      check(`ATX ${width}: premature power is blocked`, (await read()).state.errors === 1 && (await read()).state.completed.length === 0)
      for (let i = 0; i < steps; i++) {
        const { next } = await read()
        if (next === 'manage') {
          await page.getByRole('button', { name: 'Кабельний канал', exact: true }).click()
          await page.locator('.atx-visual').scrollIntoViewIfNeeded()
          const before = await read()
          check(`ATX ${width}: seven hanging bundles and open straps before securing`, before.cableManagement.length === 7 && before.cableManagement.every(c => !c.inChannel && !c.strapClosed) && !before.channelClosed)
          await page.locator('[data-atx-step="manage"]').dispatchEvent('click')
          check(`ATX ${width}: generic operation cannot fake cable management`, (await read()).next === 'manage' && (await read()).state.secured.length === 0)
          await page.locator('[data-atx-step="panel"]').dispatchEvent('click')
          check(`ATX ${width}: unrestrained cables block panel`, !(await read()).state.completed.includes('panel'))
          if (shots) {
            await page.screenshot({ path: `${shots}/atx-cables-before-screen-${width}.png` })
            await page.locator('.atx-visual').screenshot({ path: `${shots}/atx-cables-before-close-${width}.png` })
          }
          for (const [index, id] of bundles.entries()) {
            if (index === 0) {
              const cable = (await read()).cableManagement.find(c => c.id === id)
              const [x, y] = cable.source
              if (width === 390) await page.touchscreen.tap(x, y)
              else await page.mouse.click(x, y)
            } else if (index === 1) {
              await page.locator(`[data-cable="${id}"]`).focus()
              await page.keyboard.press('Enter')
            } else await page.locator(`[data-cable="${id}"]`).click()
            await page.waitForFunction(id => window.__ATX__.read().state.secured.includes(id), id)
            const partial = await read(), cable = partial.cableManagement.find(c => c.id === id)
            check(`ATX ${width}: ${id} individually enters channel and closes strap`, cable.inChannel && cable.strapClosed && partial.state.secured.length === index + 1)
            if (index < 6) check(`ATX ${width}: partial restraints do not complete operation`, partial.next === 'manage' && !partial.channelClosed)
          }
          await page.waitForFunction(() => window.__ATX__.read().channelClosed)
          const after = await read()
          check(`ATX ${width}: all seven restraints close channel cover`, after.channelClosed && after.next === 'panel')
          check(`ATX ${width}: routing removes slack without detaching either endpoint`, after.cableManagement.every((c, j) => c.length < before.cableManagement[j].length && JSON.stringify(c.start) === JSON.stringify(before.cableManagement[j].start) && JSON.stringify(c.end) === JSON.stringify(before.cableManagement[j].end)))
          check(`ATX ${width}: power bundles terminate inside connector housings`, JSON.stringify(after.cableManagement.filter(c => !/Data/.test(c.id)).map(c => c.end)) === JSON.stringify([[-41,312,69],[-42,407,-128],[73,182,43],[91,224,139],[-12,47,48]]))
          check(`ATX ${width}: SATA reaches both drives and separate motherboard ports`, JSON.stringify(after.cableManagement.filter(c => /Data/.test(c.id)).map(c => [c.start, c.end])) === JSON.stringify([[[-49,148,54],[91,224,117]],[[-49,132,30],[12,47,48]]]))
          if (shots) {
            await page.screenshot({ path: `${shots}/atx-cables-after-screen-${width}.png` })
            await page.locator('.atx-visual').screenshot({ path: `${shots}/atx-cables-after-close-${width}.png` })
          }
        } else await page.locator(`[data-atx-step="${next}"]`).dispatchEvent('click')
        await page.waitForFunction(n => window.__ATX__.read().state.completed.length === n && !window.__ATX__.read().busy, i + 1)
        const diag = await read()
        if (diag.collisions.length) console.log('ATX collision', next, diag.collisions)
        check(`ATX ${width}: ${next} seats without intersection`, diag.collisions.length === 0)
      }
      check(`ATX ${width}: POST and result`, (await read()).state.phase === 'done' && (await read()).state.finishedAt !== null)
      check(`ATX ${width}: bounded rendering`, (await read()).drawCalls <= 100 && (await read()).dpr <= 1.5)
      if (shots) { await page.locator('.atx-lab').evaluate(el => { el.scrollTop = 0 }); await page.screenshot({ path: `${shots}/atx-complete-${width}.png` }) }
      await page.getByRole('button', { name: 'Розібрати ПК', exact: true }).click()
      await page.locator('[data-atx-step="panel"]').dispatchEvent('click')
      check(`ATX ${width}: power must be disconnected before opening`, (await read()).state.completed.length === steps && (await read()).state.errors === 1)
      for (let i = steps - 1; i >= 0; i--) {
        const { next } = await read()
        await page.locator(`[data-atx-step="${next}"]`).dispatchEvent('click')
        await page.waitForFunction(n => window.__ATX__.read().state.completed.length === n && !window.__ATX__.read().busy, i)
        check(`ATX ${width}: ${next} removed without intersection`, (await read()).collisions.length === 0)
        if (next === 'manage') check(`ATX ${width}: teardown opens straps and releases bundles`, (await read()).cableManagement.every(c => !c.inChannel && !c.strapClosed))
      }
      await page.getByRole('button', { name: 'На початок', exact: true }).click()
      await page.getByRole('radio', { name: 'Контрольний' }).click()
      await page.getByRole('button', { name: 'Почати ATX-збірку' }).click()
      check(`ATX ${width}: control has no hints or next-step highlight`, await page.locator('.atx-hint, .atx-steps .next').count() === 0)
      await page.locator('[data-atx-step="boot"]').dispatchEvent('click')
      check(`ATX ${width}: control counts mistakes and starts timer`, (await read()).state.errors === 1 && (await read()).state.startedAt !== null)
      check(`ATX ${width}: control error does not reveal next step`, (await read()).state.message === 'Неправильний порядок операцій.')
      check(`ATX ${width}: no runtime errors`, errors.length === 0)
    } finally { await page.close() }
  }
  const animated = await browser.newPage({ viewport: { width: 1200, height: 900 }, reducedMotion: 'no-preference' })
  animated.setDefaultTimeout(60000)
  try {
    await animated.goto(`${base}#/pc`)
    await animated.waitForFunction(() => window.__ATX__?.read().drawCalls > 0)
    await animated.getByRole('button', { name: 'Почати ATX-збірку' }).click()
    const cuts = new Set()
    for (let i = 0; i < steps; i++) {
      const next = await animated.evaluate(() => window.__ATX__.read().next)
      if (next === 'manage') await secureButtons(animated)
      else await animated.locator(`[data-atx-step="${next}"]`).dispatchEvent('click')
      await animated.waitForFunction(n => window.__ATX__.read().state.completed.length === n, i + 1)
      for (;;) {
        const diag = await animated.evaluate(() => window.__ATX__.read())
        diag.collisions.forEach(pair => cuts.add(`${next}: ${pair}`))
        if (!diag.busy) break
        await animated.waitForTimeout(35)
      }
    }
    console.log('ATX movement collisions', [...cuts])
    check('ATX: animated installation avoids neighbouring housings and cable corridors', cuts.size === 0)
  } finally { await animated.close() }
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  try {
    await page.addInitScript(() => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function(type, ...args) { return /webgl/i.test(type) ? null : get.call(this, type, ...args) } })
    await page.goto(`${base}#/pc`)
    await page.waitForSelector('.atx-fallback')
    await page.getByRole('button', { name: 'Почати ATX-збірку' }).click()
    for (let i = 0; i < steps; i++) {
      const id = await page.evaluate(() => window.__ATX__.read().next)
      if (id === 'manage') await secureButtons(page)
      else await page.locator(`[data-atx-step="${id}"]`).dispatchEvent('click')
    }
    check('ATX fallback: complete 21-step lesson and seven restraints without WebGL', await page.evaluate(() => window.__ATX__.read().state.phase === 'done'))
  } finally { await page.close() }
}
