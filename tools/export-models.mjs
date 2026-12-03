// Build-time glTF pipeline: exports the workshop models to binary glTF,
// strips heavy material features, compresses with meshopt/webp and writes a
// simplified LOD for weak school machines. Run: node tools/export-models.mjs
import { spawn, execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const raw = '/tmp/peri-models-raw'
const out = join(root, 'public', 'models')
const port = 4455

const VARIANTS = [
  ['ram', 'ddr4'],
  ['ram', 'ddr5'],
  ['rom', 'bios'],
  ['cache', 'levels'],
  ['hdd', 'hdd35'],
  ['ssd', 'sata25'],
  ['ssd', 'm2-2280'],
  ['ssd', 'm2-2242'],
  ['usb', 'usb30'],
  ['microsd', 'uhs1'],
  ['mouse', 'ball'],
  ['mouse', 'optical'],
  ['mouse', 'laser'],
  ['keyboard', 'membrane'],
  ['keyboard', 'mechanical'],
  ['webcam', 'fullhd'],
  ['mic', 'dynamic'],
  ['mic', 'condenser'],
  ['mic', 'lavalier'],
  ['mic', 'headset']
]

mkdirSync(raw, { recursive: true })
mkdirSync(out, { recursive: true })

const server = spawn(process.execPath, [join(root, 'node_modules', 'vite', 'bin', 'vite.js'), '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
  cwd: root,
  stdio: ['ignore', 'ignore', 'inherit']
})
const stop = () => { if (!server.killed) server.kill() }
process.on('exit', stop)

const waitForServer = async () => {
  for (let i = 0; i < 120; i++) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/tools/export.html`)
      if (response.ok) return
    } catch { /* booting */ }
    await new Promise(resolve => setTimeout(resolve, 250))
  }
  throw new Error('Vite did not start')
}

const gltf = (...args) => execFileSync(join(root, 'node_modules', '.bin', 'gltf-transform'), args, { cwd: root, stdio: 'pipe' })

const optimize = (input, output, lod = false) => {
  const flags = [
    'optimize', input, output,
    '--compress', 'meshopt',
    '--flatten', 'false',
    '--join', 'false',
    '--instance', 'false',
    '--palette', 'false',
    '--texture-compress', 'webp',
    '--texture-size', '2048'
  ]
  if (lod) flags.push('--simplify', 'true', '--simplify-ratio', '0.35', '--simplify-error', '0.01')
  else flags.push('--simplify', 'false')
  gltf(...flags)
}

await waitForServer()
const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage']
})
const page = await browser.newPage()
page.on('console', message => { if (message.type() === 'error') console.error('  page:', message.text()) })
await page.goto(`http://127.0.0.1:${port}/tools/export.html`, { waitUntil: 'load' })
await page.waitForFunction(() => typeof window.__EXPORT__ === 'function', null, { timeout: 30000 })

const rows = []
for (const [device, variant] of VARIANTS) {
  const name = `${device}-${variant}`
  process.stdout.write(`${name} … `)
  const result = await page.evaluate(async ([d, v]) => window.__EXPORT__(d, v), [device, variant])
  const source = join(raw, `${name}.glb`)
  writeFileSync(source, Buffer.from(result.base64, 'base64'))
  const target = join(out, `${name}.glb`)
  const lod = join(out, `${name}-lod.glb`)
  optimize(source, target, false)
  optimize(source, lod, true)
  const row = {
    name,
    raw: result.bytes,
    main: statSync(target).size,
    lod: statSync(lod).size
  }
  rows.push(row)
  console.log(`${(row.raw / 1024).toFixed(0)} KB raw → ${(row.main / 1024).toFixed(0)} KB + ${(row.lod / 1024).toFixed(0)} KB LOD`)
}

writeFileSync(join(out, 'manifest.json'), JSON.stringify({ generated: new Date().toISOString(), variants: rows }, null, 2))
console.log(`\nModels written to public/models (${rows.reduce((sum, row) => sum + row.main, 0) / 1024 | 0} KB main, ${rows.reduce((sum, row) => sum + row.lod, 0) / 1024 | 0} KB LOD)`)
await browser.close()
stop()
