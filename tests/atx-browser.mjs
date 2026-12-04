export async function testAtx(browser, base, check, shots) {
  for (const width of [1440, 390]) {
    const page = await browser.newPage({ viewport: { width, height: width === 390 ? 844 : 900 }, deviceScaleFactor: 1, reducedMotion: 'reduce' })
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
      check(`ATX ${width}: assembled housings do not intersect`, (await read()).collisions.length === 0)
      for (const [name, file] of [['Материнська плата', 'motherboard'], ['SSD 2.5″', 'ssd']]) {
        await page.getByRole('button', { name, exact: true }).click()
        check(`ATX ${width}: ${file} closeup opens`, await page.getByRole('button', { name, exact: true }).getAttribute('aria-pressed') === 'true')
        check(`ATX ${width}: ${file} caption stays outside 3D and wraps`, await page.evaluate(() => {
          const canvas = document.querySelector('.atx-canvas').getBoundingClientRect()
          const caption = document.querySelector('.atx-caption')
          const rect = caption.getBoundingClientRect()
          return rect.top >= canvas.bottom - 1 && caption.scrollWidth <= caption.clientWidth + 1 && rect.width > 0 && [...caption.children].every(el => el.scrollWidth <= el.clientWidth + 1)
        }))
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
      for (let i = 0; i < 20; i++) {
        const { next } = await read()
        await page.locator(`[data-atx-step="${next}"]`).dispatchEvent('click')
        await page.waitForFunction(n => window.__ATX__.read().state.completed.length === n && !window.__ATX__.read().busy, i + 1)
        const diag = await read()
        if (diag.collisions.length) console.log('ATX collision', next, diag.collisions)
        check(`ATX ${width}: ${next} seats without intersection`, diag.collisions.length === 0)
      }
      check(`ATX ${width}: POST and result`, (await read()).state.phase === 'done' && (await read()).state.finishedAt !== null)
      check(`ATX ${width}: bounded rendering`, (await read()).drawCalls <= 100 && (await read()).dpr <= 1.5)
      if (shots) {
        await page.locator('.atx-lab').evaluate(el => { el.scrollTop = 0 })
        await page.screenshot({ path: `${shots}/atx-complete-${width}.png` })
      }
      await page.getByRole('button', { name: 'Розібрати ПК', exact: true }).click()
      await page.locator('[data-atx-step="panel"]').dispatchEvent('click')
      check(`ATX ${width}: power must be disconnected before opening`, (await read()).state.completed.length === 20 && (await read()).state.errors === 1)
      for (let i = 19; i >= 0; i--) {
        const { next } = await read()
        await page.locator(`[data-atx-step="${next}"]`).dispatchEvent('click')
        await page.waitForFunction(n => window.__ATX__.read().state.completed.length === n && !window.__ATX__.read().busy, i)
        check(`ATX ${width}: ${next} removed without intersection`, (await read()).collisions.length === 0)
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
  try {
    await animated.goto(`${base}#/pc`)
    await animated.waitForFunction(() => window.__ATX__?.read().drawCalls > 0)
    await animated.getByRole('button', { name: 'Почати ATX-збірку' }).click()
    const cuts = new Set()
    for (let i = 0; i < 20; i++) {
      const next = await animated.evaluate(() => window.__ATX__.read().next)
      await animated.locator(`[data-atx-step="${next}"]`).dispatchEvent('click')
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
    for (let i = 0; i < 20; i++) {
      const id = await page.evaluate(() => window.__ATX__.read().next)
      await page.locator(`[data-atx-step="${id}"]`).dispatchEvent('click')
    }
    check('ATX fallback: complete 20-step lesson without WebGL', await page.evaluate(() => window.__ATX__.read().state.phase === 'done'))
  } finally { await page.close() }
}
