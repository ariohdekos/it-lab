export async function testDynamicMic(browser, base, check, shots = '') {
  for (const width of [1440, 390]) {
    const phone = width === 390
    const context = await browser.newContext({ viewport: { width, height: phone ? 844 : 900 }, isMobile: phone, hasTouch: phone, deviceScaleFactor: 1, reducedMotion: phone ? 'reduce' : 'no-preference' })
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', error => errors.push(String(error)))
    try {
      await page.goto(`${base}?lod=${phone ? 1 : 0}#/peripherals`)
      await page.waitForFunction(() => !!window.__PERI__)
      const click = selector => page.locator(selector).first().dispatchEvent('click')
      const read = () => page.evaluate(() => window.__PERI__.read())
      const settled = () => page.waitForFunction(() => window.__PERI__.read().ready && window.__PERI__.boxes().settled, null, { timeout: 30000 })
      await click('[data-group="peripheral"]')
      await page.waitForFunction(() => window.__PERI__.read().device === 'mouse')
      await click('[data-device="mic"]')
      await page.waitForFunction(() => window.__PERI__.read().device === 'mic')
      await settled()
      const home = await read()
      check(`dynamic ${width}: correct main/LOD asset loaded`, await page.evaluate(phone => performance.getEntriesByType('resource').some(r => r.name.endsWith(`/mic-dynamic${phone ? '-lod' : ''}.glb`)), phone))
      const { grille, pcb, capsule, connector } = home.homeBoxes
      const headHeight = grille.max[1] - grille.min[1]
      const headWidth = grille.max[0] - grille.min[0]
      const ratio = headHeight / (grille.max[1] - .5)
      check(`dynamic ${width}: ball head is roughly one third of handheld length`, ratio > .29 && ratio < .36 && headHeight / headWidth > .8)
      check(`dynamic ${width}: capsule stays within the ball grille`, [0, 1, 2].every(k => capsule.min[k] >= grille.min[k] && capsule.max[k] <= grille.max[k]))
      check(`dynamic ${width}: passive board stays inside tapered handle`, pcb.min[1] > .55 && pcb.max[1] < 1.265 && Math.max(Math.abs(pcb.min[0]), Math.abs(pcb.max[0]), Math.abs(pcb.min[2]), Math.abs(pcb.max[2])) < .08)
      check(`dynamic ${width}: connected XLR exits from the bottom`, Math.abs(connector.max[1] - .5) < .003 && connector.min[1] < .03)
      const fits = async label => {
        const d = await read()
        const canvas = await page.locator('.per-stage canvas').boundingBox()
        check(`dynamic ${width}: ${label} model fits the canvas`, d.projectedBounds.length === 8 && d.projectedBounds.every(p => p.x >= canvas.x && p.x <= canvas.x + canvas.width && p.y >= canvas.y && p.y <= canvas.y + canvas.height))
        check(`dynamic ${width}: ${label} has no page overflow`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
      }
      await fits('intro')
      if (shots) await page.screenshot({ path: `${shots}/dynamic-intro-${width}.png` })
      await click('[data-start]')
      await page.waitForFunction(() => window.__PERI__.read().state.phase === 'strip')
      await settled()
      await fits('assembled')
      if (shots) await page.screenshot({ path: `${shots}/dynamic-assembled-${width}.png` })
      await page.evaluate(() => {
        window.__micCuts = new Set()
        window.__micAudit = true
        const sample = () => {
          window.__PERI__.boxes().cuts.forEach(cut => window.__micCuts.add(cut))
          if (window.__micAudit) requestAnimationFrame(sample)
        }
        sample()
      })
      for (let i = 0; i < 5; i++) {
        const d = await read()
        await click(`[data-part="${d.next}"]`)
        await page.waitForFunction(n => window.__PERI__.read().state.strip.length === n, i + 1)
        await settled()
      }
      const exploded = await read()
      const boxes = Object.values(exploded.boxes)
      const overlap = (a, b) => a.min.every((v, k) => v < b.max[k] - .002 && b.min[k] < a.max[k] - .002)
      check(`dynamic ${width}: all five exploded parts remain separate`, boxes.every((a, i) => boxes.slice(i + 1).every(b => !overlap(a, b))))
      if (shots) await page.screenshot({ path: `${shots}/dynamic-exploded-${width}.png` })
      for (let i = 0; i < 5; i++) {
        const d = await read()
        await click(`[data-part="${d.next}"]`)
        await page.waitForFunction(n => window.__PERI__.read().state.build.length === n, i + 1)
        await settled()
      }
      const cuts = await page.evaluate(() => { window.__micAudit = false; return [...window.__micCuts] })
      check(`dynamic ${width}: assembly and teardown have no detected cuts (${cuts.join(', ')})`, cuts.length === 0)
      const complete = await read()
      check(`dynamic ${width}: returns assembled to functional test`, complete.state.phase === 'test' && complete.state.slips === 0)
      check(`dynamic ${width}: preserves 40-call rendering budget`, complete.drawCalls > 0 && complete.drawCalls <= 40)
      check(`dynamic ${width}: no runtime errors`, errors.length === 0)
    } finally { await context.close() }
  }
}
