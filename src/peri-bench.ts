import * as THREE from 'three'
import { canvasTexture, contactShadow, pegboardTexture, rounded, std, woodTexture } from './printer-parts'

/* The workbench is shared by every device, so it lives in its own module and
 * is never part of the exported device assets. */

const rng = (seed: number) => {
  let value = seed >>> 0
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0
    return value / 4294967296
  }
}

const grainTexture = (base: string, dark = .16, light = .09, repeat: [number, number] = [2, 2]) =>
  canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = base
    ctx.fillRect(0, 0, w, h)
    const random = rng(19)
    for (let i = 0; i < 9000; i++) {
      const bright = random() > .5
      ctx.fillStyle = bright
        ? `rgba(255,255,255,${(light * random()).toFixed(3)})`
        : `rgba(0,0,0,${(dark * random()).toFixed(3)})`
      const size = .6 + random() * 1.5
      ctx.fillRect(random() * w, random() * h, size, size)
    }
  }, repeat)

export function buildBench() {
  const group = new THREE.Group()

  const desk = new THREE.Mesh(
    new THREE.BoxGeometry(12, .4, 8),
    new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: .76, metalness: .02 })
  )
  desk.position.set(0, -.2, 0)
  desk.receiveShadow = desk.castShadow = true
  group.add(desk)
  const edge = new THREE.Mesh(new THREE.BoxGeometry(12.1, .06, 8.1), std('#8f7a60', { roughness: .8 }))
  edge.position.y = -.42
  edge.receiveShadow = true
  group.add(edge)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), std('#c9c4b8', { roughness: .98 }))
  floor.rotation.x = -Math.PI / 2
  floor.position.y = -.47
  floor.receiveShadow = true
  group.add(floor)

  const mat = rounded(6.6, .05, 4.4, .22, std('#6d746c', { roughness: .86, map: grainTexture('#6d746c', .12, .08, [3, 2]) }))
  mat.position.y = .005
  mat.receiveShadow = true
  group.add(mat)

  const board = new THREE.Mesh(
    new THREE.BoxGeometry(8.4, 3.4, .06),
    new THREE.MeshStandardMaterial({ map: pegboardTexture(), roughness: .92, metalness: 0 })
  )
  board.position.set(0, 1.8, -3.7)
  board.receiveShadow = true
  group.add(board)
  const trim = std('#8a7a63', { roughness: .8 })
  group.add(new THREE.Mesh(new THREE.BoxGeometry(8.58, .09, .1), trim).translateY(3.53).translateZ(-3.7))
  group.add(new THREE.Mesh(new THREE.BoxGeometry(8.58, .09, .1), trim).translateY(.08).translateZ(-3.7))

  const steel = std('#7b807a', { metalness: .7, roughness: .32 })
  for (let i = 0; i < 5; i++) {
    const driver = new THREE.Group()
    driver.add(new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, .26, 10), steel).translateY(.13))
    const handle = rounded(.055, .2, .055, .02, std(['#c25a32', '#3f6f74', '#b8a04f'][i % 3] as string))
    handle.position.y = .38
    driver.add(handle)
    driver.position.set(-3.1 + i * .34, 2.25, -3.62)
    group.add(driver)
  }
  const tray = rounded(1.1, .06, .6, .04, std('#3f4440', { roughness: .7 }))
  tray.position.set(-3.8, .07, -1.6)
  group.add(tray)
  for (let i = 0; i < 9; i++) {
    const screw = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, .02, 10), std('#a9ada7', { metalness: .7, roughness: .3 }))
    screw.position.set(-4.18 + (i % 3) * .12, .11, -1.75 + Math.floor(i / 3) * .12)
    group.add(screw)
  }
  const partsBox = rounded(.7, .28, .5, .03, std('#c7b8a0', { roughness: .85 }))
  partsBox.position.set(3.9, .14, -1.6)
  group.add(partsBox)
  const boxLid = rounded(.74, .04, .54, .02, std('#b6a58c', { roughness: .85 }))
  boxLid.position.set(3.9, .3, -1.6)
  group.add(boxLid)

  const shadow = contactShadow(6.8, 4.8, .4)
  shadow.position.y = .031
  group.add(shadow)
  return group
}
