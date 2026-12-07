export async function testFdm(browser, base, check, shots = '') {
  for (const width of [2434, 1440, 390]) {
    const context = await browser.newContext({ viewport: { width, height: width === 390 ? 844 : width === 2434 ? 1291 : 900 }, deviceScaleFactor: 1, isMobile: width === 390, hasTouch: width === 390 })
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', error => errors.push(String(error)))
    page.on('console', message => { if (message.type() === 'error' && !/WebGL|GPU|SwiftShader|GroupMarkerNotSet/i.test(message.text())) errors.push(message.text()) })
    const read = () => page.evaluate(() => window.__PRINTER__.read())
    const click = selector => page.locator(selector).click()
    try {
      await page.goto(`${base}#/printer`)
      await page.waitForFunction(() => !!window.__PRINTER__)
      for (const type of ['open', 'closed']) {
        const prefix = `FDM ${type} ${width}`
        await click(`[data-fdm="${type}"]`)
        await page.waitForFunction(t => window.__PRINTER__?.read().mechanics?.type === t, type)
        check(`${prefix}: selection rebuilds the actual mechanism`, (await read()).state.fdmType === type)
        const feedFits = m => {
          const { points, inlet, spool, radius } = m.feed
          const distance = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]))
          if (!points.length || distance(points.at(-1), inlet) > .0001 || Math.abs(distance(points[0], spool) - radius) > .0001) return false
          return points.every(([x, y, z]) => {
            if (!Number.isFinite(x + y + z)) return false
            if (type === 'open') return !(Math.abs(x) < 1.49 && y > 3.19 && y < 3.41 && z > -.32 && z < -.08)
            if (z > -1.46 && z < -1.34) return Math.abs(x - .72) < .035 && Math.abs(y - 3.03) < .035
            if (x > -.92 && x < .32 && y > 3.006 && y < 3.074 && z > -1.348 && z < -1.272) return false
            return z <= -1.34 || (Math.abs(x) < 1.3 && z < 1.3 && y < 3.3)
          })
        }
        const fits = async phase => {
          const d = await read()
          check(`${prefix}: ${phase} feed joins spool to inlet and clears frame/panel`, feedFits(d.mechanics))
          const canvas = await page.locator('.plab-stage canvas').boundingBox()
          check(`${prefix}: ${phase} envelope fits canvas`, d.projectedEnvelope.length === 8 && d.projectedEnvelope.every(p => p.x >= canvas.x && p.x <= canvas.x + canvas.width && p.y >= canvas.y && p.y <= canvas.y + canvas.height))
          check(`${prefix}: ${phase} captions and controls do not overlap model`, await page.evaluate(() => {
            const model = document.querySelector('.plab-stage').getBoundingClientRect()
            return ['.plab-machine-caption', '.plab-hero', '.plab-rail'].every(selector => {
              const element = document.querySelector(selector)
              if (!element) return true
              const r = element.getBoundingClientRect()
              return r.bottom <= model.top + 1 || r.top >= model.bottom - 1 || r.right <= model.left + 1 || r.left >= model.right - 1
            })
          }))
          check(`${prefix}: ${phase} text fits without horizontal overflow`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('.plab-machine-caption, .plab-fdm-types button')].every(el => el.scrollWidth <= el.clientWidth + 1)))
        }
        await fits('intro')
        check(`${prefix}: intro has no scrim over the canvas`, await page.locator('.plab-hero').evaluate(el => {
          const scrim = getComputedStyle(el, '::before')
          return scrim.display === 'none' || scrim.content === 'none'
        }))
        check(`${prefix}: canvas and ancestors remain opaque and unfiltered`, await page.locator('.plab-stage canvas').evaluate(canvas => {
          for (let el = canvas; el; el = el.parentElement) {
            const style = getComputedStyle(el)
            if (style.opacity !== '1' || style.filter !== 'none') return false
          }
          return true
        }))
        if (width === 390) {
          await page.evaluate(() => scrollTo(0, 0))
          const start = await page.locator('[data-start]').boundingBox()
          check(`${prefix}: start is visible without scrolling`, start.y + start.height <= 844)
        }
        if (shots) await page.screenshot({ path: `${shots}/fdm-${type}-intro-${width}.png`, fullPage: true })
        await click('[data-start]')
        await click('[data-load]')
        for (let i = 0; i < 4; i++) await click(`[data-corner="${i}"]`)
        check(`${prefix}: material and four checks reach setup`, (await read()).state.phase === 'setup')
        await click('[data-quality="fine"]')
        await click('[data-print]')
        check(`${prefix}: printing hint describes the selected axes`, (await page.locator('[data-phase="printing"] > p').innerText()).includes(type === 'closed' ? 'стіл поступово опускається' : 'стіл — по Y'))
        await page.evaluate(() => scrollTo(0, 0))
        await page.waitForFunction(() => window.__PRINTER__.read().progress > .12)
        const first = (await read()).mechanics
        const samples = await page.evaluate(() => new Promise(resolve => {
          const result = []
          const sample = () => {
            result.push(window.__PRINTER__.read().mechanics)
            if (result.length < 12) requestAnimationFrame(sample)
            else resolve(result)
          }
          requestAnimationFrame(sample)
        }))
        check(`${prefix}: moving feed remains connected and clears frame/panel`, samples.every(feedFits))
        check(`${prefix}: nozzle follows deposited layer top`, samples.every(m => Math.abs(m.nozzle[1] - m.printTop) < .001))
        const range = (part, axis) => Math.max(...samples.map(m => m[part][axis])) - Math.min(...samples.map(m => m[part][axis]))
        check(`${prefix}: head travels along X`, range('head', 0) > .001)
        check(`${prefix}: correct moving axes`, type === 'open' ? range('bed', 2) > .001 && range('head', 2) < .001 && range('bed', 1) < .001 : range('head', 2) > .001 && range('bed', 2) < .001 && range('head', 1) < .001)
        await page.waitForFunction(() => window.__PRINTER__.read().progress > .5)
        const second = (await read()).mechanics
        check(`${prefix}: correct vertical motion`, type === 'open' ? second.head[1] > first.head[1] + .1 : second.bed[1] < first.bed[1] - .1)
        await fits('printing')
        if (shots) {
          await page.screenshot({ path: `${shots}/fdm-${type}-viewport-${width}.png` })
          await page.screenshot({ path: `${shots}/fdm-${type}-printing-${width}.png`, fullPage: true })
          await page.locator('.plab-stage').screenshot({ path: `${shots}/fdm-${type}-close-${width}.png` })
        }
        await page.waitForFunction(() => window.__PRINTER__.read().state.phase === 'done', null, { timeout: 120000 })
        const done = await read()
        check(`${prefix}: full workflow finishes with three stars`, done.state.score === 100 && done.state.stars === 3 && done.progress === 1)
        await fits('done')
        if (shots) await page.screenshot({ path: `${shots}/fdm-${type}-done-${width}.png`, fullPage: true })
        await click('[data-switch]')
        check(`${prefix}: reset retains selected construction`, (await read()).state.fdmType === type)
      }
      check(`FDM ${width}: no runtime or geometry merge errors`, errors.length === 0)
    } finally { await context.close() }
  }
}
