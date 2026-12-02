/* Weak-PC performance probe for the three labs.
 *
 * Runs headed Chrome on Xvfb (software WebGL), throttles the CPU 4× and the
 * network to ~10 Mbps / 40 ms, then measures:
 *   • transfer bytes and requests up to the lab becoming ready
 *   • time from navigation start to the model being ready
 *   • frames per second over five seconds
 *   • draw calls / triangles / textures
 *
 * Usage: node tools/perf.mjs <base-url> <label> [output.json]
 */
import { existsSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'

const [base, label = 'run', out = ''] = process.argv.slice(2)
if (!base) {
  console.error('usage: node tools/perf.mjs <base-url> <label> [output.json]')
  process.exit(2)
}

const URL = base.replace(/\/$/, '')
const chrome = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(path => existsSync(path))
if (!chrome) throw new Error('Chrome not found')

const browser = await chromium.launch({
  executablePath: chrome,
  headless: false,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--enable-unsafe-swiftshader'],
  env: { ...process.env, DISPLAY: process.env.DISPLAY || ':99' }
})

async function probe(path) {
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 })
  const page = await context.newPage()
  const cdp = await context.newCDPSession(page)
  await cdp.send('Network.enable')
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true })
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false, latency: 40, downloadThroughput: 10 * 1000 * 1000 / 8, uploadThroughput: 2 * 1000 * 1000 / 8
  })
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })

  const started = Date.now()
  await page.goto(`${URL}/${path}`, { waitUntil: 'load', timeout: 120000 })
  await page.waitForSelector(path === '/' ? '.hub-card' : '[data-start]:not([disabled])', { timeout: 120000 })
  const readyMs = Date.now() - started
  await page.waitForTimeout(600)

  const result = await page.evaluate(async () => {
    const resources = performance.getEntriesByType('resource').map(entry => ({
      url: entry.name.replace(location.origin, ''),
      transfer: entry.transferSize || 0,
      encoded: entry.encodedBodySize || 0,
      ms: Math.round(entry.duration)
    }))
    const same = resources.filter(item => !item.url.startsWith('data:'))
    const gl = document.createElement('canvas').getContext('webgl2')
    const debug = gl?.getExtension('WEBGL_debug_renderer_info')
    const gpu = gl && debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : 'unknown'
    const frames = await new Promise(resolve => {
      let count = 0
      const start = performance.now()
      const step = now => {
        count++
        if (now - start >= 5000) resolve(count)
        else requestAnimationFrame(step)
      }
      requestAnimationFrame(step)
    })
    return {
      transferKb: Math.round(same.reduce((sum, item) => sum + item.transfer, 0) / 1024),
      encodedKb: Math.round(same.reduce((sum, item) => sum + item.encoded, 0) / 1024),
      requests: same.length,
      modelsKb: Math.round(same.filter(item => item.url.includes('/models/')).reduce((sum, item) => sum + item.transfer, 0) / 1024),
      slowest: same.sort((a, b) => b.transfer - a.transfer).slice(0, 6),
      fps: Math.round(frames / 5),
      gpu,
      stats: window.__PERI__?.stats?.() ?? (() => {
        const read = window.__PERI__?.read?.()
        return read ? { calls: read.drawCalls, ready: read.ready, phase: read.phase } : null
      })()
    }
  })
  await context.close()
  return { label: `${label}:${path === '/' ? 'hub' : 'peripherals'}`, readyMs, ...result }
}

const rows = []
try {
  rows.push(await probe('/'))
  rows.push(await probe('/#/peripherals'))
} finally {
  await browser.close()
}
const report = { label, at: new Date().toISOString(), rows }
console.log(JSON.stringify(report, null, 2))
if (out) writeFileSync(out, JSON.stringify(report, null, 2))
