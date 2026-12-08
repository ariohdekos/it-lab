export async function testPaper(browser, base, check, shots = '') {
  for (const width of [1440, 390]) {
    const context = await browser.newContext({ viewport: { width, height: width === 390 ? 844 : 1000 }, deviceScaleFactor: 1, isMobile: width === 390, hasTouch: width === 390 })
    const page = await context.newPage(), errors = []
    page.on('pageerror', error => errors.push(String(error)))
    const read = () => page.evaluate(() => window.__PAPER__.read())
    const click = selector => page.locator(selector).click()
    const wait = phase => page.waitForFunction(p => window.__PAPER__?.read().state.phase === p, phase, { timeout: 90000 })
    const shot = async (kind, phase) => {
      if (!shots) return
      await page.screenshot({ path: `${shots}-${kind}-${phase}-${width}.png`, fullPage: true })
      await page.locator('.paper-stage').screenshot({ path: `${shots}-${kind}-${phase}-model-${width}.png` })
    }
    const layout = async name => {
      check(`${name}: fits width`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
      check(`${name}: model envelope fits canvas`, (await read()).envelope.every(([x, y]) => Math.abs(x) <= 1 && Math.abs(y) <= 1))
      check(`${name}: captions and controls do not overlay model`, await page.evaluate(() => {
        const c = document.querySelector('.paper-stage').getBoundingClientRect()
        return [...document.querySelectorAll('.paper-heading, .paper-controls, .paper-parts, figcaption')].every(el => {
          const r = el.getBoundingClientRect(); return r.right <= c.left || r.left >= c.right || r.bottom <= c.top || r.top >= c.bottom
        })
      }))
    }
    try {
      await page.goto(base)
      check(`paper ${width}: both new hub links`, await page.locator('.hub-card[href="#/paper-printer"], .hub-card[href="#/plotter"]').count() === 2)
      for (const kind of ['matrix', 'inkjet', 'laser', 'plotter']) {
        const name = `paper ${kind} ${width}`
        await page.goto(`${base}#/${kind === 'plotter' ? 'plotter' : 'paper-printer'}`)
        await page.waitForFunction(() => window.__PAPER__?.read().drawCalls > 0)
        if (kind !== 'plotter') await click(`[data-paper-kind="${kind}"]`)
        await page.waitForFunction(k => window.__PAPER__?.read().state.kind === k && window.__PAPER__.read().drawCalls > 0, kind)
        check(`${name}: four populated mechanisms`, (await read()).components.every(p => p.meshes > 0))
        await layout(`${name} intro`); await shot(kind, 'intro')
        await click('[data-paper-part="2"]')
        check(`${name}: mechanism selection`, await page.locator('[data-paper-part="2"]').getAttribute('aria-pressed') === 'true')
        await click('[data-paper-part="2"]')
        await click('[data-paper-start]'); await wait('setup')
        const penalty = kind === 'laser' && width === 1440
        if (penalty) {
          await page.selectOption('[data-paper-media]', '2'); await click('[data-paper-confirm]')
          check(`${name}: unsafe medium blocked with explanation`, (await read()).state.phase === 'setup' && (await page.locator('[role="alert"]').innerText()).includes('термоблоці'))
        }
        await page.selectOption('[data-paper-media]', kind === 'inkjet' ? '1' : '0')
        await page.selectOption('[data-paper-quality]', '2')
        if (kind === 'plotter') await page.selectOption('[data-paper-format]', '1')
        await click('[data-paper-confirm]'); await wait('load')
        if (penalty) {
          await click('[data-paper-print]'); check(`${name}: unprepared print blocked`, (await read()).state.phase === 'load')
          await click('[data-paper-prep="2"]'); check(`${name}: wrong prep order blocked`, (await read()).state.prepared === 0)
        }
        for (const i of [0, 1, 2]) await click(`[data-paper-prep="${i}"]`)
        check(`${name}: all preparation operations completed`, (await read()).state.prepared === 3)
        await click('[data-paper-print]'); await wait('printing')
        const samples = await page.evaluate(() => new Promise(resolve => {
          const values = []; const sample = () => { values.push(window.__PAPER__.read()); if (values.length === 8) resolve(values); else requestAnimationFrame(sample) }; requestAnimationFrame(sample)
        }))
        const range = key => Math.max(...samples.map(s => s[key])) - Math.min(...samples.map(s => s[key]))
        check(`${name}: rollers and paper advance`, range('rollerAngle') > .001 && range('outputLength') > .001)
        check(`${name}: rollers rotate about fixed horizontal axles`, samples.every(s => s.rollerAxes.every(([x, y, z]) => Math.abs(x) > .9999 && Math.abs(y) < .0001 && Math.abs(z) < .0001)))
        check(`${name}: correct carriage mechanics`, kind === 'laser' ? range('carriageX') === 0 : range('carriageX') > .001)
        check(`${name}: pinch rollers share mounted shaft centers and contact paper`, samples.every(s => s.mechanics.bearingBlocks >= 4 && s.mechanics.pinchShaftError < 1e-6 && s.mechanics.pinchPaperError < 1e-6))
        check(`${name}: growing sheet stays on receiving tray and connected at exit`, samples.every(s => s.mechanics.outputSupported && s.mechanics.outputEntryError < 1e-6))
        await layout(`${name} printing`); await shot(kind, 'printing')
        if (kind === 'plotter') {
          await wait('cut'); const before = (await read()).cutterX
          check(`${name}: waits for deliberate cutting`, (await read()).state.cutProgress === 0)
          await click('[data-paper-cut]'); await wait('done')
          check(`${name}: cutter crosses paper`, (await read()).cutterX > before + 4)
        } else await wait('done')
        await page.waitForSelector('[data-paper-done]')
        check(`${name}: score and stars reflect mistakes`, (await page.locator('.paper-result strong').innerText()).startsWith(penalty ? '85' : '100') && await page.locator('.paper-stars .on').count() === (penalty ? 1 : 3))
        check(`${name}: complete visible output`, (await read()).outputVisible && (await read()).state.progress === 1)
        check(`${name}: finished sheet remains supported after cutting`, (await read()).mechanics.outputSupported && (await read()).mechanics.outputEntryError < 1e-6)
        await layout(`${name} done`); await shot(kind, 'done')
        await click('[data-paper-again]'); await wait('intro')
        check(`${name}: reset clears run and retains device`, (await read()).state.errors === 0 && (await read()).state.progress === 0 && (await read()).state.kind === kind)
      }
      await page.goto(`${base}#/`)
      check(`paper ${width}: route cleanup removes diagnostics`, await page.evaluate(() => !window.__PAPER__))
      check(`paper ${width}: no runtime errors`, errors.length === 0)
    } finally { await context.close() }
  }
}
