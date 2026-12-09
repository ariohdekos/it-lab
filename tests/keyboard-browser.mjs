import { buildSync } from 'esbuild'
import { fileURLToPath } from 'node:url'

export async function testKeyboard(browser, base, check) {
  const probe = await browser.newPage()
  try {
    const bundle = buildSync({ stdin: { contents: 'export { buildAtlas } from "./tools/atlas.ts"; export { MeshStandardMaterial, CanvasTexture } from "three"', resolveDir: fileURLToPath(new URL('../', import.meta.url)) }, bundle: true, write: false, format: 'iife', globalName: 'AtlasTest' }).outputFiles[0].text
    await probe.addScriptTag({ content: bundle })
    const same = await probe.evaluate(() => {
      const source = document.createElement('canvas'); source.width = source.height = 64
      const ctx = source.getContext('2d'); ctx.fillStyle = '#41463f'; ctx.font = '16px Arial'; ctx.fillText('Ї Shift', 5, 26); ctx.fillRect(8, 40, 1, 10)
      const material = new AtlasTest.MeshStandardMaterial({ map: new AtlasTest.CanvasTexture(source), transparent: true })
      const atlas = AtlasTest.buildAtlas([material]), tile = atlas.tile(material), image = atlas.blend.map.image
      const pixels = image.getContext('2d').getImageData(Math.round(tile.u0 * image.width), Math.round((1 - tile.v0 - tile.vSpan) * image.height), 64, 64).data
      const original = ctx.getImageData(0, 0, 64, 64).data
      return pixels.every((value, i) => value === original[i])
    })
    check('keyboard atlas: transparent glyph tile is pixel-identical, without stretched duplicate', same)
  } finally { await probe.close() }
  for (const width of [1440, 390]) {
    const page = await browser.newPage({ viewport: { width, height: width === 390 ? 844 : 1000 }, isMobile: width === 390, hasTouch: width === 390 })
    try {
      await page.goto(`${base}#/peripherals`)
      await page.locator('[data-group="peripheral"]').click()
      await page.locator('[data-device="keyboard"]').click()
      for (const variant of ['membrane', 'mechanical']) {
        await page.locator(`[data-variant="${variant}"]`).click()
        await page.waitForFunction(v => window.__PERI__?.read().device === 'keyboard' && window.__PERI__.read().variant === v && window.__PERI__.read().ready, variant)
        const labels = await page.evaluate(() => window.__PERI__.read().keyboardLegends)
        check(`keyboard ${variant} ${width}: exactly one legend plane per key`, labels.length === 1 && labels[0].vertices === 61 * 4)
        check(`keyboard ${variant} ${width}: no mirrored labels or glyph shadows`, labels.every(label => label.side === 0 && !label.castShadow && !label.receiveShadow))
      }
    } finally { await page.close() }
  }
}
