export async function testDrag(browser, base, check, shots) {
  for (const width of [1440, 390]) {
    const context = await browser.newContext({ viewport: { width, height: width === 390 ? 844 : 900 }, hasTouch: width === 390, isMobile: width === 390, deviceScaleFactor: 1, reducedMotion: width === 390 ? 'reduce' : 'no-preference' })
    const page = await context.newPage(), errors = []
    page.setDefaultTimeout(60000)
    page.on('pageerror', error => errors.push(String(error)))
    const cdp = width === 390 ? await context.newCDPSession(page) : null
    const pointer = async (type, point) => {
      if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: { down: 'touchStart', move: 'touchMove', up: 'touchEnd', cancel: 'touchCancel' }[type], touchPoints: type === 'up' || type === 'cancel' ? [] : [{ x: point.x, y: point.y, radiusX: 4, radiusY: 4, id: 1 }] })
      else if (type === 'down') { await page.mouse.move(point.x, point.y); await page.mouse.down() }
      else if (type === 'up') await page.mouse.up()
      else if (type === 'move') await page.mouse.move(point.x, point.y, { steps: 6 })
    }
    const drag = async (key, id, { wrong = false, rotate = false, cancel = false, image } = {}) => {
      const diag = await page.evaluate(key => window[key].read(), key)
      const part = diag.drag.parts.find(p => p.id === id)
      if (!part) throw Error(`No draggable ${id}`)
      console.log('drag', width, key, id, part)
      check(`${width} ${id}: source and slot are inside viewport`, [part.source, part.target].every(p => p.x >= 0 && p.x < width && p.y >= 0 && p.y < (width === 390 ? 844 : 900)))
      if (rotate && cdp) {
        await pointer('down', part.source); await pointer('up', part.source)
        await page.getByRole('button', { name: 'Повернути вибрану деталь на 90 градусів' }).tap()
      }
      await pointer('down', part.source)
      const active = await page.evaluate(key => window[key].read().drag.active, key)
      if (active !== id) console.log('unexpected pick', { wanted: id, active })
      check(`${width} ${id}: actual pointer selects mesh`, active === id)
      if (rotate && !cdp) await page.keyboard.press('r')
      const end = wrong ? { x: part.source.x + 45, y: part.source.y - 60 } : part.target
      await pointer('move', end)
      if (!wrong && !rotate) check(`${width} ${id}: slot highlights near target`, await page.evaluate(key => window[key].read().drag.near, key))
      if (image && shots) await page.screenshot({ path: `${shots}/${image}-${width}.png` })
      if (cancel) {
        if (cdp) await pointer('cancel', end)
        else { await page.keyboard.press('Escape'); await pointer('up', end) }
      } else await pointer('up', end)
    }
    try {
      await page.goto(`${base}#/pc`)
      await page.waitForFunction(() => window.__ATX__?.read().drawCalls > 0)
      await page.getByRole('button', { name: 'Почати ATX-збірку' }).click()
      for (const id of ['safe', 'standoffs']) await page.locator(`[data-atx-step="${id}"]`).click()
      await drag('__ATX__', 'cpu')
      check(`${width} ATX: correct slot cannot bypass assembly order`, await page.evaluate(() => !window.__ATX__.read().state.completed.includes('cpu')))
      await drag('__ATX__', 'psu', { wrong: true })
      check(`${width} ATX: distant release does not install`, !(await page.evaluate(() => window.__ATX__.read().state.completed)).includes('psu'))
      await drag('__ATX__', 'psu', { rotate: true })
      check(`${width} ATX: incorrect orientation is rejected`, await page.evaluate(() => !window.__ATX__.read().state.completed.includes('psu') && window.__ATX__.read().state.message.includes('орієнтація')))
      for (let i=0;i<3;i++) await page.getByRole('button', { name: 'Повернути вибрану деталь на 90 градусів' }).click()
      await drag('__ATX__', 'psu', { cancel: true })
      check(`${width} ATX: cancel returns part`, await page.evaluate(() => !window.__ATX__.read().drag.active && !window.__ATX__.read().state.completed.includes('psu')))
      for (const id of ['psu','board','cpu','ram','m2']) {
        await drag('__ATX__', id, { image: id === 'ram' ? 'drag-atx-ram' : undefined })
        await page.waitForFunction(id => window.__ATX__.read().state.completed.includes(id), id)
        check(`${width} ATX: ${id} drag snaps without replaying button animation`, await page.evaluate(() => !window.__ATX__.read().busy))
      }
      for (const id of ['paste','cooler','fan']) {
        await page.locator(`[data-atx-step="${id}"]`).dispatchEvent('click')
        await page.waitForFunction(id => window.__ATX__.read().state.completed.includes(id) && !window.__ATX__.read().busy, id)
      }
      for (const id of ['hdd', 'sata']) {
        await drag('__ATX__', id, { image: `drag-atx-${id}` })
        await page.waitForFunction(id => window.__ATX__.read().state.completed.includes(id), id)
        check(`${width} ATX: ${id} snaps to its dedicated mount`, await page.evaluate(() => !window.__ATX__.read().busy && !window.__ATX__.read().collisions.length))
      }
      await drag('__ATX__', 'gpu', { image: 'drag-atx-gpu' })
      await page.waitForFunction(() => window.__ATX__.read().state.completed.includes('gpu'))
      check(`${width} ATX: GPU drag snaps`, true)
      if (shots) await page.screenshot({ path: `${shots}/drag-atx-seated-${width}.png` })
      check(`${width} ATX: no horizontal scroll`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      for (const [device, variant] of [['ssd','sata25'],['ssd','m2-2280'],['hdd','hdd35'],['usb','usb30'],['microsd','uhs1'],['ram','ddr4']]) {
        await page.goto(`${base}#/peripherals`)
        await page.reload()
        await page.waitForFunction(() => window.__PERI__?.read().ready)
        if (device !== 'ram') {
          await page.locator('[data-group="external"]').click()
          if (device !== 'hdd') await page.locator(`[data-device="${device}"]`).click()
          if (device === 'ssd') await page.locator(`[data-variant="${variant}"]`).click()
        }
        await page.waitForFunction(([d,v]) => { const s=window.__PERI__.read(); return s.ready && s.device===d && s.variant===v }, [device,variant])
        await page.locator('[data-start]').dispatchEvent('click')
        await page.waitForFunction(() => window.__PERI__.read().settled)
        // Use the accessible alternative for disassembly; installation uses real pointer events.
        while ((await page.evaluate(() => window.__PERI__.read().phase)) === 'strip') {
          const id = await page.evaluate(() => window.__PERI__.read().next)
          await page.locator(`[data-part="${id}"]`).dispatchEvent('click')
          await page.waitForFunction(() => window.__PERI__.read().settled)
        }
        await page.waitForFunction(() => window.__PERI__.read().settled)
        const id = await page.evaluate(() => window.__PERI__.read().next)
        if (device === 'ssd') {
          await drag('__PERI__', id, { wrong: true })
          check(`${width} ${variant}: wrong slot is rejected`, await page.evaluate(() => window.__PERI__.read().state.build.length === 0))
          await drag('__PERI__', id, { rotate: true })
          check(`${width} ${variant}: wrong orientation is rejected`, await page.evaluate(() => window.__PERI__.read().state.build.length === 0 && window.__PERI__.read().state.notice.text.includes('орієнтація')))
          for (let i=0;i<3;i++) await page.getByRole('button', { name: 'Повернути вибрану деталь на 90 градусів' }).click()
        }
        await drag('__PERI__', id, { image: `drag-${device}-${variant}` })
        await page.waitForFunction(id => window.__PERI__.read().state.build.includes(id), id)
        check(`${width} ${device}/${variant}: drag installs part`, true)
        check(`${width} ${device}: no horizontal scroll`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      }
      check(`${width}: drag has no runtime errors`, errors.length === 0)
    } catch (error) {
      console.error('Drag page errors', errors)
      if (shots) await page.screenshot({ path: `${shots}/drag-failure-${width}.png` })
      console.error('Drag failure state', await page.evaluate(() => ({ hidden: document.hidden, stage: document.querySelector('.per-stage')?.getBoundingClientRect().toJSON(), diag: window.__PERI__?.read() ?? window.__ATX__?.read() })))
      throw error
    } finally { await context.close() }
  }
}
