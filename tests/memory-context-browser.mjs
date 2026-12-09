export async function testMemoryContext(browser, base, check) {
  for (const width of [1440, 390]) for (const device of ['cache', 'rom']) {
    const page = await browser.newPage({ viewport: { width, height: width === 390 ? 844 : 1000 }, isMobile: width === 390, hasTouch: width === 390 })
    try {
      await page.goto(`${base}#/peripherals`)
      await page.locator(`[data-device="${device}"]`).click()
      await page.waitForFunction(d => window.__PERI__?.read().device === d && window.__PERI__.read().ready, device)
      const boxes = await page.evaluate(() => window.__PERI__.read().homeBoxes)
      check(`${device} ${width}: assembled parts are seated`, device === 'cache'
        ? ['l1', 'l2', 'l3'].every(id => Math.abs(boxes[id].min[1] - .22) < .002) && boxes.l1.max[0] < boxes.l2.min[0] && boxes.l2.max[0] < boxes.l3.min[0]
        : Math.abs(boxes.bios.min[1] - .095) < .002 && boxes.clip.min[1] < .135 && boxes.clip.max[1] > boxes.bios.max[1])
      await page.locator('[data-start]').click()
      const context = page.locator(`[data-memory-context="${device}"]`)
      await context.scrollIntoViewIfNeeded()
      const text = await context.innerText()
      check(`${device} ${width}: explains physical context and teaching abstraction`, device === 'cache'
        ? text.includes('Ядро → L1 → L2 → L3 → RAM') && text.includes('не знімні плити')
        : text.includes('Батарея → CMOS / годинник') && text.includes('без батарейки'))
      check(`${device} ${width}: explanation fits and uses readable type`, await context.evaluate(e => {
        const r = e.getBoundingClientRect()
        return r.left >= 0 && r.right <= innerWidth && e.scrollWidth <= e.clientWidth + 1
          && [...e.querySelectorAll('b,p,small')].every(child => parseFloat(getComputedStyle(child).fontSize) >= 12)
      }))
    } finally { await page.close() }
  }
}
