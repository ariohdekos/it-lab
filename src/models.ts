import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { COLORS, DEFAULT_KIT, DESK, WORK } from './config'
import type { CaseKind, Kit, MouseKind, PartId, WorkId, Vec3 } from './config'

const material = (color: string, metalness = 0, roughness = .5) => new THREE.MeshStandardMaterial({ color, metalness, roughness })
export const materials = {
  cream: material(COLORS.cream, .08, .56), metal: material(COLORS.metal, .88, .32),
  black: material(COLORS.ink, .46, .38), orange: material(COLORS.orange, .18, .4),
  pcb: material(COLORS.pcb, .25, .65), gold: material(COLORS.brass, .78, .29), rubber: material('#343830', .04, .92),
  copper: material('#b09068', .86, .25), dark: material('#2f3632', .55, .45), shell: material('#dcd8ca', .06, .6),
  // Plain transparency instead of `transmission`: a transmissive material forces
  // three.js to re-render the whole scene into a refraction buffer every frame,
  // which stalls older laptop GPUs; frosted opacity looks near-identical here.
  smoke: new THREE.MeshPhysicalMaterial({ color: '#eef3ea', metalness: 0, roughness: .07, transparent: true, opacity: .34, depthWrite: false, clearcoat: .3, clearcoatRoughness: .1, envMapIntensity: .8 })
}
export function box(parent: THREE.Object3D, size: Vec3, pos: Vec3, mat: THREE.Material, radius = .04) {
  const mesh = new THREE.Mesh(new RoundedBoxGeometry(...size, 2, Math.min(radius, Math.min(...size) / 3)), mat)
  mesh.position.set(...pos); mesh.castShadow = mesh.receiveShadow = true; parent.add(mesh); return mesh
}
export function cylinder(parent: THREE.Object3D, r: number, height: number, pos: Vec3, mat: THREE.Material, axis: 'x' | 'y' | 'z' = 'y') {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, height, 40), mat)
  if (axis === 'x') m.rotation.z = Math.PI / 2
  if (axis === 'z') m.rotation.x = Math.PI / 2
  m.position.set(...pos); m.castShadow = m.receiveShadow = true; parent.add(m); return m
}
export function label(parent: THREE.Object3D, text: string, pos: Vec3, width = 1, color = '#696c63', floor = true) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 128
  const ctx = c.getContext('2d')!; ctx.fillStyle = color; ctx.font = '500 53px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, 512, 64)
  const texture = new THREE.CanvasTexture(c); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4
  const m = new THREE.Mesh(new THREE.PlaneGeometry(width, width / 8), new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }))
  if (floor) m.rotation.x = -Math.PI / 2
  m.position.set(...pos); parent.add(m); return m
}
function rect(w: number, h: number, r: number) {
  const s = new THREE.Shape(); const x = -w / 2, y = -h / 2
  s.moveTo(x+r,y); s.lineTo(x+w-r,y); s.quadraticCurveTo(x+w,y,x+w,y+r); s.lineTo(x+w,y+h-r); s.quadraticCurveTo(x+w,y+h,x+w-r,y+h); s.lineTo(x+r,y+h); s.quadraticCurveTo(x,y+h,x,y+h-r); s.lineTo(x,y+r); s.quadraticCurveTo(x,y,x+r,y)
  return s
}
function hole(s: THREE.Shape, x: number, y: number, radius: number) { const h = new THREE.Path(); h.absarc(x,y,radius,0,Math.PI*2,true); s.holes.push(h) }
function extrude(parent: THREE.Object3D, shape: THREE.Shape, depth: number, mat: THREE.Material, pos: Vec3, rotation: Vec3 = [0,0,0]) {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSegments: 2, steps: 1, bevelSize: .016, bevelThickness: .012, curveSegments: 12 })
  const m = new THREE.Mesh(g, mat); m.position.set(...pos); m.rotation.set(...rotation); m.castShadow = m.receiveShadow = true; parent.add(m); return m
}
function torus(parent: THREE.Object3D, r: number, tube: number, pos: Vec3, mat: THREE.Material, axis = 'y') {
  const m = new THREE.Mesh(new THREE.TorusGeometry(r,tube,8,48),mat); m.position.set(...pos)
  if (axis === 'y') m.rotation.x = -Math.PI/2
  if (axis === 'x') m.rotation.y = Math.PI/2
  m.castShadow = true; parent.add(m); return m
}
function screw(parent: THREE.Object3D, pos: Vec3, radius = .05) {
  cylinder(parent,radius,.026,pos,materials.metal)
  box(parent,[radius*1.25,.006,.014],[pos[0],pos[1]+.015,pos[2]],materials.black,.001)
  box(parent,[.014,.006,radius*1.25],[pos[0],pos[1]+.015,pos[2]],materials.black,.001)
}
function combine(parent: THREE.Object3D, meshes: THREE.Mesh[], mat: THREE.Material) {
  const geometries = meshes.map(m => {m.updateMatrix(); return m.geometry.clone().applyMatrix4(m.matrix)})
  const merged = mergeGeometries(geometries)
  if (merged) { const m = new THREE.Mesh(merged, mat); m.castShadow = m.receiveShadow = true; parent.add(m); meshes.forEach(m => {m.removeFromParent();m.geometry.dispose()}) }
  geometries.forEach(g => g.dispose())
}
function triangle(parent: THREE.Object3D, r: number, pos: Vec3, mat: THREE.Material) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, .012, 3), mat)
  m.position.set(...pos); m.castShadow = true; parent.add(m); return m
}
const bladeShape = () => {
  const b = new THREE.Shape()
  b.moveTo(.12,-.035); b.quadraticCurveTo(.28,-.16,.46,-.10); b.quadraticCurveTo(.52,0,.44,.14); b.quadraticCurveTo(.30,.085,.13,.075); b.closePath()
  return b
}
function topFan(parent: THREE.Object3D, name: string, radius: number, pos: Vec3, color = '#69716a') {
  const rotor = new THREE.Group(); rotor.name = name; rotor.position.set(...pos); parent.add(rotor)
  cylinder(rotor,.13,.1,[0,0,0],materials.metal)
  const bladeMat = material(color,.42,.45), scale = radius / .46
  for (let i = 0; i < 7; i++) {
    const m = extrude(rotor, bladeShape(), .022, bladeMat, [0,.012,0], [-Math.PI/2,0,0])
    m.rotation.z = i * Math.PI * 2 / 7
    m.scale.set(scale, scale, 1)
  }
  cylinder(rotor,.1,.026,[0,.014,0],materials.black)
  label(rotor,'S',[0,.028,0],.16,'#bcc5b0')
  return rotor
}
function axialFan(parent: THREE.Object3D, name: string, radius: number, pos: Vec3) {
  const frame = rect(radius*2.14, radius*2.14, .1); hole(frame, 0, 0, radius*1.02)
  extrude(parent, frame, .1, materials.black, [pos[0],pos[1],pos[2]-.05], [0,0,0])
  torus(parent, radius, .022, [pos[0],pos[1],pos[2]+.055], materials.metal, 'z')
  const rotor = new THREE.Group(); rotor.name = name; rotor.position.set(...pos); parent.add(rotor)
  cylinder(rotor,.11,.09,[0,0,.04],materials.metal,'z')
  const bladeMat = material('#69716a',.42,.45), scale = radius / .46
  for (let i = 0; i < 7; i++) {
    const m = extrude(rotor, bladeShape(), .02, bladeMat, [0,0,.02], [0,0,0])
    m.rotation.z = i * Math.PI * 2 / 7
    m.scale.set(scale, scale, 1)
  }
  cylinder(rotor,.08,.02,[0,0,.075],materials.black,'z')
  return rotor
}

export function createBase(kind: CaseKind = 'tower') {
  const mini = kind === 'mini'
  const g = new THREE.Group()
  const shellMat = mini ? material('#5a615b', .32, .48) : materials.shell
  const wallMat = mini ? material('#474e47', .36, .52) : materials.shell
  box(g,[5.8,.26,4.8],[0,.13,0],shellMat,.16)
  box(g,[5.32,.06,4.32],[0,.32,0],mini ? material('#39413a',.42,.58) : material('#4d524b',.35,.62),.1)
  for (const x of [-1.22,2.02]) for (const z of [-1.33,.63]) cylinder(g,.035,.07,[x,.385,z],materials.metal)
  for (const [x,z] of [[1.62,1.58],[-.52,1.72]]) torus(g,.12,.026,[x,.352,z],materials.rubber)
  box(g,[.12,2.5,4.8],[-2.9,1.32,0],wallMat,.05)
  box(g,[.12,2.5,4.8],[2.9,1.32,0],wallMat,.05)
  box(g,[5.56,2.5,.12],[0,1.32,2.4],wallMat,.05)
  box(g,[5.56,2.5,.12],[0,1.32,-2.4],material('#4e554f',.4,.52),.05)
  const rear = new THREE.Group(); g.add(rear)
  const trim = material('#c9c5b5',.18,.52)
  box(rear,[.1,2.66,.05],[2.72,1.32,-2.474],trim,.012)
  box(rear,[.1,2.66,.05],[-2.72,1.32,-2.474],trim,.012)
  box(rear,[5.44,.1,.05],[0,.12,-2.474],trim,.012)
  box(rear,[5.44,.1,.05],[0,2.52,-2.474],trim,.012)
  const fanX = 1.95, fanY = 1.02
  cylinder(rear,.5,.018,[fanX,fanY,-2.472],material('#1c211d',.25,.7),'z')
  torus(rear,.47,.014,[fanX,fanY,-2.487],materials.metal,'z')
  torus(rear,.24,.009,[fanX,fanY,-2.486],materials.metal,'z')
  for (let i=0;i<4;i++) {
    const spoke = box(rear,[.016,.93,.01],[fanX,fanY,-2.486],materials.metal,.003)
    spoke.rotation.z = i*Math.PI/4
  }
  cylinder(rear,.07,.028,[fanX,fanY,-2.492],materials.dark,'z')
  box(rear,[.9,1.06,.018],[.99,1.92,-2.468],material('#252b26',.3,.6),.015)
  for (let i=0;i<6;i++) {
    const sx = 1.42 - i*.15
    box(rear,[.105,1.0,.026],[sx,1.92,-2.478],material('#767c74',.55,.4),.012)
    cylinder(rear,.026,.016,[sx,2.32,-2.496],materials.metal,'z')
    box(rear,[.012,.05,.008],[sx,2.32,-2.503],materials.black,.002)
  }
  box(rear,[.6,.8,.02],[2.03,2.06,-2.468],material('#2b302b',.4,.55),.02)
  box(rear,[.52,.72,.018],[2.03,2.06,-2.481],material('#8d938a',.62,.4),.014)
  for (let i=0;i<2;i++) for (let j=0;j<2;j++) box(rear,[.09,.12,.012],[1.93+i*.14,1.85+j*.17,-2.495],materials.black,.004)
  for (const y of [2.26,2.35]) cylinder(rear,.026,.012,[1.93,y,-2.495],materials.gold,'z')
  box(rear,[.12,.2,.012],[2.2,2.06,-2.495],materials.black,.004)
  box(rear,[.1,.12,.012],[2.2,1.83,-2.495],materials.black,.004)
  box(rear,[.95,2.2,.02],[-2.0,1.3,-2.468],material('#232822',.3,.62),.02)
  for (let i=0;i<8;i++) box(rear,[.028,.9,.014],[-2.32+i*.088,.95,-2.479],material('#454b44',.45,.5),.004)
  box(rear,[.26,.34,.03],[-2.28,1.86,-2.472],materials.black,.02)
  box(rear,[.15,.2,.012],[-2.28,1.86,-2.492],material('#3b413b',.4,.5),.01)
  for (const [dx,dy] of [[-.04,.04],[.04,.04],[0,-.06]]) box(rear,[.045,.06,.01],[-2.28+dx,1.86+dy,-2.5],materials.black,.003)
  box(rear,[.24,.26,.03],[-2.28,2.26,-2.472],materials.black,.02)
  box(rear,[.11,.16,.018],[-2.28,2.26,-2.492],materials.orange,.008)
  for (const x of [-2.62,2.62]) for (const y of [.28,2.36]) {
    cylinder(rear,.034,.02,[x,y,-2.482],materials.metal,'z')
    box(rear,[.012,.045,.008],[x,y,-2.494],materials.black,.002)
    box(rear,[.045,.012,.008],[x,y,-2.494],materials.black,.002)
  }
  rear.traverse(o => { o.castShadow = false })
  for (let i = 0; i < 9; i++) box(g,[.012,.3,.05],[-2.965,.84,-1.5+i*.36],materials.dark,.002)
  if (mini) {
    // Compact office case: a perforated mesh front and a small capacity badge.
    box(g,[4.02,2.18,.03],[.55,1.31,2.44],material('#5f665f',.4,.5),.02)
    box(g,[3.9,2.06,.02],[.55,1.31,2.453],material('#2c332d',.3,.55),.02)
    const holeMat = material('#788078',.45,.45), holes: THREE.Mesh[] = []
    for (let i = 0; i < 15; i++) for (let j = 0; j < 13; j++) holes.push(box(g,[.13,.08,.02],[.55-1.82+i*.26,.44+j*.13,2.464],holeMat,.004))
    combine(g,holes,holeMat)
    box(g,[4.2,.05,.03],[.5,2.36,2.462],materials.orange,.012)
    label(g,'MINI · 18 L',[.55,.36,2.466],1.1,'#cfd3c5',false)
  } else {
    box(g,[4.02,2.18,.03],[.55,1.31,2.44],material('#b9b5a5',.35,.45),.02)
    box(g,[3.86,2.02,.03],[.55,1.31,2.453],materials.black,.02)
    for (let i = 0; i < 9; i++) box(g,[3.62,.04,.02],[.55,.46+i*.2,2.47],material('#5d655c',.55,.48),.01)
    box(g,[4.2,.05,.03],[.5,2.36,2.462],materials.orange,.012)
    const front = label(g,'S C H E M A',[-2.1,1.55,2.463],1.3,'#6b7064',false)
    front.rotation.z = -Math.PI/2
    const serial = label(g,'PC-01',[-2.12,.45,2.463],.7,'#9a9d8f',false)
    serial.rotation.z = -Math.PI/2
  }
  for (let i = 0; i < 6; i++) box(g,[.02,.05,3.3],[2.966,.6+i*.13,-.35],materials.dark,.006)
  box(g,[4.6,.05,3.8],[0,-.02,-.1],material('#c9c5b7',.05,.62),.02)
  box(g,[2.6,.05,2.5],[.15,-.048,.15],materials.dark,.03)
  for (let i = 0; i < 5; i++) box(g,[.05,.02,2.2],[-1.15+i*.28,-.075,.15],material('#6f776e',.5,.45),.01)
  const side = label(g,'S C H E M A',[.85,-.078,.15],1.5,'#d3cfbf',false)
  side.rotation.set(Math.PI/2,0,-Math.PI/2)
  box(g,[1.5,.03,.07],[1.55,-.048,1.25],materials.orange,.01)
  for (const x of [2.1,-1.35]) for (const z of [.68,-1.38]) cylinder(g,.085,.1,[x,.37,z],materials.gold)
  const power = new THREE.Group(); power.userData.control='power'
  cylinder(power,.15,.07,[2.955,.86,1.68],materials.black,'x')
  cylinder(power,.115,.075,[2.98,.86,1.68],materials.orange,'x')
  torus(power,.058,.011,[3.02,.86,1.68],materials.cream,'x')
  box(power,[.018,.078,.012],[3.03,.9,1.68],materials.cream,.002)
  g.add(power)
  const ledMat = new THREE.MeshStandardMaterial({color:'#677663',emissive:'#bde49a',emissiveIntensity:0,roughness:.3})
  const led = cylinder(g,.032,.02,[2.97,1.1,1.68],ledMat,'x'); led.name='powerLed'
  axialFan(g,'caseFanRotor',.42,[1.95,1.02,-2.31])
  return g
}

function board(g: THREE.Group) {
  const boardShape = rect(3.7,2.35,.08)
  for (const x of [-1.62,1.62]) for (const z of [-.98,.98]) hole(boardShape,x,z,.06)
  extrude(g,boardShape,.07,materials.pcb,[0,-.04,0],[-Math.PI/2,0,0])
  const c = document.createElement('canvas'); c.width=1024;c.height=640
  const ctx = c.getContext('2d')!; ctx.fillStyle='#365247';ctx.fillRect(0,0,1024,640)
  ctx.strokeStyle='#8a936640';ctx.lineWidth=2
  for(let i=0;i<22;i++) {ctx.beginPath();ctx.moveTo(120+i*13,610);ctx.lineTo(120+i*13,470-i*6);ctx.lineTo(470+i*12,270-i*6);ctx.lineTo(900,270-i*6);ctx.stroke()}
  for(let i=0;i<14;i++) {ctx.beginPath();ctx.moveTo(60,80+i*13);ctx.lineTo(200+i*10,80+i*13);ctx.lineTo(300+i*10,300+i*8);ctx.lineTo(720,300+i*8);ctx.stroke()}
  ctx.strokeStyle='#ccd4b25c';ctx.lineWidth=2
  ctx.strokeRect(560,300,200,170);ctx.strokeRect(70,360,210,110);ctx.strokeRect(760,120,180,90)
  ctx.fillStyle='#d8dfbf';ctx.font='19px monospace'
  ctx.fillText('SCHEMA · PC-01 · REV 1.0',520,570)
  ctx.font='14px monospace'
  ctx.fillText('MOTHERBOARD / ARCHITECTURE LAB',520,596)
  ctx.fillText('CPU SOCKET',600,330)
  ctx.fillText('RAM A1 / A2',80,500)
  ctx.fillText('PCIe x16',820,486)
  ctx.fillText('M.2 NVMe',790,185)
  ctx.fillText('24-PIN ATX',700,120)
  for(const [x,y] of [[45,46],[979,46],[45,594],[979,594]]) {ctx.fillStyle='#b6a16b';ctx.beginPath();ctx.arc(x,y,17,0,Math.PI*2);ctx.fill();ctx.fillStyle='#233b2c';ctx.beginPath();ctx.arc(x,y,9,0,Math.PI*2);ctx.fill()}
  const tex = new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=4
  const top = new THREE.Mesh(new THREE.PlaneGeometry(3.67,2.32),new THREE.MeshStandardMaterial({map:tex,roughness:.63,metalness:.25}))
  top.rotation.x=-Math.PI/2;top.position.y=.035;top.receiveShadow=true;g.add(top)

  // LGA socket: dark base, metal load plate, gold pad grid and a retention lever.
  box(g,[.84,.045,.84],[.15,.042,-.05],materials.dark,.02)
  box(g,[.78,.03,.78],[.15,.078,-.05],materials.metal,.012)
  box(g,[.66,.012,.66],[.15,.092,-.05],material('#141a16',.2,.72),.008)
  const cpuPads: THREE.Mesh[] = []
  for (let row=0; row<12; row++) for (let col=0; col<12; col++) {
    cpuPads.push(box(g,[.018,.004,.018],[.15-.33+col*.06,.099,-.05-.33+row*.06],materials.gold,.001))
  }
  combine(g,cpuPads,materials.gold)
  for (const [w,d,x,z] of [[.7,.035,.15,-.375],[.7,.035,.15,.275],[.035,.66,-.245,-.05],[.035,.66,.545,-.05]] as const) {
    box(g,[w,.028,d],[x,.108,z],materials.metal,.006)
  }
  box(g,[.05,.05,.78],[.57,.1,-.05],materials.metal,.01)
  cylinder(g,.026,.62,[.605,.135,-.05],materials.metal,'z')
  box(g,[.1,.03,.05],[.63,.16,.31],materials.metal,.006)
  triangle(g,.055,[-.19,.112,-.32],materials.orange).rotation.y = Math.PI/6
  label(g,'LGA1700',[.15,.113,.36],.34,'#cfd6b8')

  const vrm = (size: Vec3, pos: Vec3) => {
    box(g,size,pos,materials.metal,.015)
    for (let i=0;i<4;i++) box(g,[size[0]-.03,.025,.018],[pos[0],pos[1]+size[1]/2,pos[2]-size[2]/2+.03+i*(size[2]-.06)/3],materials.dark,.002)
  }
  vrm([.24,.08,.66],[-.42,.09,-.05]); vrm([.68,.08,.2],[.15,.09,-.64])
  for (const [x,z] of [[-.24,-.56],[.54,-.6],[.66,-.36],[-.26,.42],[.58,.52],[-.48,.5]]) cylinder(g,.032,.062,[x,.105,z],materials.metal)
  cylinder(g,.075,.012,[1.42,.06,.9],materials.gold)
  for (const [x,z] of [[1.5,.68],[1.38,.58],[1.6,.52]]) box(g,[.1,.025,.05],[x,.08,z],materials.cream,.004)
  for (const [x,z] of [[-.88,.05],[-.62,.52],[.95,.06]]) box(g,[.14,.04,.08],[x,.075,z],materials.orange,.006)

  box(g,[.58,.09,.58],[-.72,.075,.6],materials.metal,.02)
  for (let i=0;i<7;i++) box(g,[.52,.02,.03],[-.72,.13,.39+i*.06],materials.dark,.003)
  label(g,'CHIPSET',[-.72,.145,.6],.36,'#c6cbb6')

  for (const [x,z] of [[-.95,-.92],[.7,-.95]]) { box(g,[.52,.08,.22],[x,.075,z],materials.metal,.015); for(let i=0;i<6;i++) box(g,[.03,.03,.18],[x-.2+i*.08,.12,z],materials.dark,.002) }

  for (const x of [-1.74,-1.58]) {
    box(g,[.09,.06,1.52],[x,.055,-.36],materials.black,.015)
    for (const z of [-1.12,-.36,.4]) box(g,[.14,.09,.07],[x,.075,z],materials.cream,.01)
  }
  box(g,[.12,.05,1.5],[-1.66,.02,-.36],materials.gold,.005)

  box(g,[1.15,.06,.09],[.32,.05,.77],materials.black,.015)
  box(g,[.24,.04,.09],[-.2,.05,.77],materials.cream,.008)
  box(g,[1.06,.04,.08],[1.32,.05,-.57],materials.black,.01)
  box(g,[.34,.13,.15],[1.72,.1,.69],materials.cream,.02)
  for(let i=0;i<4;i++) box(g,[.28,.02,.03],[1.72,.175,.64+i*.035],materials.gold,.002)
  for(let i=0;i<4;i++) box(g,[.3,.11,.05],[-.7+i*.34,.09,1.02],materials.dark,.008)
  for (const [x,z,r] of [[-.1,.25,.09],[.45,.22,.07],[-.5,-.55,.08],[1.2,.2,.07],[1.55,.4,.06],[-.3,-.85,.07]]) cylinder(g,r,.14,[x,.11,z],materials.metal)
  for(let i=0;i<4;i++) cylinder(g,.045,.16,[-1.35+i*.15,.11,-1.15],materials.black)
  for (const x of [-1.62,1.62]) for (const z of [-.98,.98]) screw(g,[x,.045,z],.045)
  label(g,'SCHEMA',[.55,.04,.45],.7,'#cfd6b8')
}

function cpu(g: THREE.Group) {
  // LGA1700-class processor: green substrate, beveled metal IHS and gold
  // edge test pads. The socket on the board carries the matching pad grid.
  box(g,[.64,.052,.64],[0,.027,0],material('#21422f',.18,.58),.012)
  // Gold contact/test pads around the substrate perimeter.
  const pads: THREE.Mesh[] = []
  for (let i=0;i<11;i++) {
    pads.push(box(g,[.024,.006,.016],[-.24+i*.048,.056,-.287],materials.gold,.001))
    pads.push(box(g,[.024,.006,.016],[-.24+i*.048,.056,.287],materials.gold,.001))
    pads.push(box(g,[.016,.006,.024],[-.287,.056,-.24+i*.048],materials.gold,.001))
    pads.push(box(g,[.016,.006,.024],[.287,.056,-.24+i*.048],materials.gold,.001))
  }
  combine(g,pads,materials.gold)
  // Gold LGA pads on the underside; visible when the part is lifted and tilted.
  const under: THREE.Mesh[] = []
  for (let row=0; row<7; row++) for (let col=0; col<7; col++) {
    under.push(box(g,[.026,.003,.026],[-.18+col*.06,-.001,-.18+row*.06],materials.gold,.001))
  }
  combine(g,under,materials.gold)
  // Metallic IHS with a rounded bevel and a polished top plate.
  const ihs = new THREE.Mesh(new RoundedBoxGeometry(.47,.048,.47,3,.018), material('#aeb4ae',.92,.18))
  ihs.position.set(0,.078,0); ihs.castShadow = ihs.receiveShadow = true; g.add(ihs)
  const topPlate = box(g,[.4,.008,.4],[0,.106,0],material('#c8cec8',.96,.09),.008)
  topPlate.castShadow = false
  // Two side notches in the IHS.
  for (const side of [-1,1]) box(g,[.035,.02,.03],[side*.245,.075,-.12],materials.dark,.003)
  triangle(g,.048,[-.245,.058,-.245],materials.gold).rotation.y = Math.PI / 6
  label(g,'CPU',[0,.113,.03],.2,'#6b7268')
  // Laser-etched model code on the IHS edge.
  label(g,'LX-8600 · 3.6 GHz',[0,.113,-.13],.26,'#7d847a')
  // Small SMD parts on the substrate edge.
  for (const [x,z] of [[.27,.12],[.27,-.14],[-.27,.16]] as const) box(g,[.03,.014,.02],[x,.06,z],materials.dark,.003)
}
function cooler(g: THREE.Group, low = false) {
  if (low) {
    // 45 mm top-blow cooler: flat fin stack, slim fan and a low shroud.
    box(g,[1.06,.06,1.06],[0,-.2,0],materials.metal,.02)
    const fins: THREE.Mesh[] = []
    for (let i=0;i<8;i++) fins.push(box(g,[1.16,.022,1.12],[0,-.15+i*.031,0],materials.metal,.006))
    combine(g,fins,materials.metal)
    for (const x of [-.3,.3]) for (const z of [-.3,.3]) cylinder(g,.032,.26,[x,-.06,z],materials.copper)
    box(g,[1.28,.11,1.24],[0,.06,0],materials.dark,.04)
    const frame = rect(1.28,1.24,.1); hole(frame,0,0,.42)
    extrude(g,frame,.06,materials.black,[0,.11,0],[-Math.PI/2,0,0])
    torus(g,.42,.02,[0,.13,0],materials.metal)
    topFan(g,'fanRotor',.4,[0,.15,0],'#7b837a')
    for (const x of [-.58,.58]) for (const z of [-.56,.56]) screw(g,[x,.122,z],.035)
    label(g,'LOW PROFILE · 45 MM',[0,.122,.52],.55,'#c4cbb9')
    return
  }
  box(g,[1.14,.07,1.14],[0,-.42,0],materials.metal,.02)
  for (const x of [-.16,.16]) for (const z of [-.16,.16]) cylinder(g,.045,.58,[x,-.15,z],materials.copper)
  const fins: THREE.Mesh[] = []
  for (let i=0;i<17;i++) fins.push(box(g,[1.28,.028,1.18],[0,-.3+i*.034,0],materials.metal,.006))
  combine(g,fins,materials.metal)
  box(g,[1.34,.05,1.24],[0,.3,0],materials.metal,.02)
  const frame = rect(1.6,1.6,.12); hole(frame,0,0,.6)
  extrude(g,frame,.18,materials.black,[0,.31,0],[-Math.PI/2,0,0])
  torus(g,.6,.026,[0,.4,0],materials.metal)
  for (const x of [-.32,.32]) for (const z of [-.18,.18]) cylinder(g,.055,.03,[x,.325,z],materials.copper)
  for (const x of [-.74,.74]) for (const z of [-.74,.74]) box(g,[.07,.035,.07],[x,.4,z],materials.orange,.006)
  topFan(g,'fanRotor',.57,[0,.44,0],'#7b837a')
  for (const x of [-.62,.62]) for (const z of [-.62,.62]) screw(g,[x,.34,z],.04)
  box(g,[.26,.12,.2],[.55,.44,-.55],materials.orange,.015)
  box(g,[.1,.03,.07],[.55,.51,-.55],materials.black,.004)
  label(g,'COOLER',[0,.335,.58],.6,'#c4cbb9')
}
function ram(g: THREE.Group) {
  for (const [x,labelText] of [[-.16,'16 GB'], [.16,'DDR5']] as const) {
    box(g,[.075,.56,1.44],[x,.08,0],material('#2f4a3c',.25,.6),.012)
    box(g,[.105,.4,1.3],[x,.1,0],materials.dark,.015)
    for (let i=0;i<6;i++) box(g,[.11,.022,1.16],[x,.1-.16+i*.065,0],materials.metal,.003)
    box(g,[.09,.07,1.4],[x,-.17,0],materials.gold,.005)
    for (let i=0;i<18;i++) box(g,[.095,.05,.02],[x,-.17,-.66+i*.077],materials.gold,.001)
    for (const z of [-.76,.76]) box(g,[.15,.1,.05],[x,.09,z],materials.cream,.008)
    box(g,[.1,.028,.12],[x,.35,.18],materials.orange,.004)
    box(g,[.11,.05,.14],[x,-.14,-.62],materials.orange,.01)
    const l = label(g,labelText,[x + .06,.14,.45],.42,'#c9cbb8',false); l.rotation.y = Math.PI/2
    label(g,'RAM',[x + .06,.14,0],.32,'#aab6a5',false).rotation.y = Math.PI/2
  }
}
function gpu(g: THREE.Group, compact = false) {
  if (compact) {
    // Single-fan low-profile card: same length, half the height, ~90 W.
    box(g,[2.4,.05,1.0],[0,-.09,0],material('#2c473d',.25,.6),.02)
    box(g,[2.34,.03,.96],[0,-.125,0],materials.dark,.02)
    box(g,[2.4,.12,.12],[0,-.02,.44],materials.dark,.03)
    box(g,[2.4,.12,.12],[0,-.02,-.44],materials.dark,.03)
    box(g,[.12,.12,.98],[-1.14,-.02,0],materials.dark,.03)
    box(g,[.12,.12,.98],[1.14,-.02,0],materials.dark,.03)
    box(g,[2.28,.03,.09],[0,.05,.47],materials.orange,.008)
    topFan(g,'gpuFanA',.34,[0,.07,0],'#747c74')
    label(g,'GPU · 90 W',[0,.078,.27],.5,'#c2c9b5')
    box(g,[1.24,.03,.07],[.15,-.135,-.46],materials.gold,.004)
    for (let i=0;i<16;i++) box(g,[.06,.02,.06],[-.44+i*.077,-.14,-.46],materials.gold,.001)
    box(g,[.05,.3,.24],[-1.2,-.04,0],materials.metal,.01)
    for (let i=0;i<3;i++) box(g,[.025,.07,.065],[-1.225,.02,-.07+i*.07],materials.black,.002)
    box(g,[.34,.05,.1],[.55,.06,.48],materials.black,.008)
    for (let i=0;i<4;i++) box(g,[.06,.02,.07],[.42+i*.08,.088,.48],materials.gold,.002)
    return
  }
  box(g,[2.4,.055,1.0],[0,-.1,0],material('#2c473d',.25,.6),.02)
  box(g,[2.38,.04,.98],[0,-.145,0],materials.dark,.02)
  box(g,[2.4,.16,.12],[0,.06,.44],materials.dark,.03)
  box(g,[2.4,.16,.12],[0,.06,-.44],materials.dark,.03)
  box(g,[.12,.16,.98],[-1.14,.06,0],materials.dark,.03)
  box(g,[.12,.16,.98],[1.14,.06,0],materials.dark,.03)
  box(g,[2.28,.03,.09],[0,.13,.47],materials.orange,.008)
  topFan(g,'gpuFanA',.38,[-.55,.18,0],'#747c74')
  topFan(g,'gpuFanB',.38,[.55,.18,0],'#747c74')
  label(g,'GPU · 8 GB',[0,.16,-.03],.62,'#c2c9b5')
  box(g,[1.24,.03,.07],[.15,-.155,-.46],materials.gold,.004)
  for (let i=0;i<16;i++) box(g,[.06,.02,.06],[-.44+i*.077,-.16,-.46],materials.gold,.001)
  box(g,[.05,.42,.24],[-1.2,-.02,0],materials.metal,.01)
  for (let i=0;i<3;i++) box(g,[.025,.09,.065],[-1.225,.1,-.07+i*.07],materials.black,.002)
  box(g,[.34,.06,.1],[.55,.17,.48],materials.black,.008)
  for (let i=0;i<4;i++) box(g,[.06,.02,.07],[.42+i*.08,.205,.48],materials.gold,.002)
  box(g,[.24,.1,.16],[.92,.17,.34],materials.orange,.012)
  label(g,'SCHEMA GPU',[0,.16,.33],.5,'#9fae9c')
}
function ssd(g: THREE.Group) {
  box(g,[1.0,.06,.32],[0,.02,0],material('#2f4a3c',.25,.6),.01)
  box(g,[.86,.018,.26],[-.03,.055,0],material('#4c5a50',.3,.6),.004)
  label(g,'NVMe · 512 GB',[.02,.068,0],.56,'#e3e2cf')
  box(g,[.18,.03,.26],[-.44,.03,0],materials.gold,.004)
  for (let i=0;i<9;i++) box(g,[.012,.02,.24],[-.5+i*.03,.04,0],materials.gold,.001)
  for (const [x,z] of [[-.16,.06],[.02,-.06],[.16,.05]]) box(g,[.15,.018,.11],[x,.068,z],materials.dark,.004)
  box(g,[.1,.016,.1],[-.24,.068,-.02],materials.dark,.003)
  box(g,[.13,.04,.18],[.3,.075,0],materials.black,.004)
  screw(g,[-.44,.065,0],.035)
}
function psu(g: THREE.Group) {
  // Laid horizontally in the case: length along depth, fan grille toward the
  // rear vent wall, label side up. REST.psu.euler cancels this on the desk.
  const b = new THREE.Group()
  b.rotation.set(0, Math.PI / 2, -Math.PI / 2)
  g.add(b)
  box(b,[2.2,.88,1.05],[0,0,0],materials.dark,.06)
  box(b,[2.02,.04,.9],[0,.45,0],materials.black,.02)
  torus(b,.3,.012,[0,.475,0],materials.metal)
  torus(b,.21,.012,[0,.475,0],materials.metal)
  topFan(b,'psuFan',.36,[0,.48,0],'#616961')
  label(b,'SCHEMA 650 W',[0,.02,.54],.95,'#d7d5c5',false)
  label(b,'80+ / LOW NOISE',[0,-.16,.54],.8,'#9aa091',false)
  box(b,[.72,.14,.05],[-.5,.28,.53],materials.orange,.01)
  box(b,[.16,.1,.05],[-.55,.28,.535],materials.black,.005)
  for (let i=0;i<7;i++) box(b,[.9,.03,.02],[.45,-.28+i*.07,.535],materials.black,.002)
  for (const x of [-.95,.95]) for (const z of [-.4,.4]) screw(b,[x,.45,z],.04)
}
function panel(g: THREE.Group, mini = false) {
  if (mini) {
    // Compact case ships a vented metal panel instead of a glass window.
    box(g,[5.5,.08,4.45],[0,.015,0],material('#4a514a',.4,.5),.14)
    const frame = rect(5.5,4.45,.22), inner = rect(5.34,4.29,.18)
    frame.holes.push(new THREE.Path(inner.getPoints()))
    extrude(g,frame,.05,materials.black,[0,-.06,0],[-Math.PI/2,0,0])
    for (const z of [-2.18,2.18]) box(g,[5.5,.03,.09],[0,.06,z],materials.black,.01)
    for (const x of [-2.72,2.72]) box(g,[.09,.03,4.45],[x,.06,0],materials.black,.01)
    for (const x of [-2.72,2.72]) for (const z of [-2.18,2.18]) screw(g,[x,.078,z],.045)
    for (let i=0;i<14;i++) box(g,[.06,.02,4.1],[-2.3+i*.355,.065,0],materials.dark,.01)
    label(g,'МІНІ · MINI',[.6,.062,1.1],1.1,'#c9cfc2')
    return
  }
  const glass = box(g,[5.5,.08,4.45],[0,.015,0],materials.smoke,.14); glass.castShadow = false
  const frame = rect(5.5,4.45,.22), inner = rect(5.34,4.29,.18)
  frame.holes.push(new THREE.Path(inner.getPoints()))
  extrude(g,frame,.05,materials.black,[0,-.06,0],[-Math.PI/2,0,0])
  for (const z of [-2.18,2.18]) box(g,[5.5,.03,.09],[0,.06,z],materials.black,.01)
  for (const x of [-2.72,2.72]) box(g,[.09,.03,4.45],[x,.06,0],materials.black,.01)
  for (const x of [-2.72,2.72]) for (const z of [-2.18,2.18]) screw(g,[x,.078,z],.045)
  label(g,'S C H E M A',[.6,.062,1.1],1.3,'#c9cfc2')
  label(g,'PC-01 / ARCHITECTURE',[.6,.062,1.6],1.3,'#aab4a5')
}
export function createDesk() {
  const g = new THREE.Group(); g.name = 'desk'
  const [cx, cz] = DESK.center
  box(g, [DESK.width, .26, DESK.depth], [cx, DESK.top - .13, cz], material('#cbc4b1', .06, .62), .07)
  box(g, [DESK.width - .1, .06, DESK.depth - .1], [cx, DESK.top - .29, cz], material('#a7a08d', .08, .72), .03)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = cx + sx * (DESK.width / 2 - .5), z = cz + sz * (DESK.depth / 2 - .45)
    box(g, [.22, DESK.top - .32, .22], [x, (DESK.top - .32) / 2, z], materials.metal, .03)
    box(g, [.36, .05, .36], [x, .025, z], materials.dark, .02)
  }
  cylinder(g, .07, DESK.width - 1.1, [cx, DESK.top - .42, cz - DESK.depth / 2 + .22], materials.dark, 'x')
  label(g, 'SCHEMA / WORKSTATION', [cx - .2, DESK.top + .012, cz + DESK.depth / 2 - .25], 2.6, '#8b8a7d')
  return g
}
export function createMouse(kind: MouseKind = 'classic') {
  const g = new THREE.Group(); g.name = 'mouse'; g.userData.workItem = 'mouse'
  const dark = material('#202623', .35, .42), shell = material('#ded9c9', .06, .58)
  box(g, [1.02, .012, .8], [0, .006, 0], material('#4a504a', .04, .88), .05)
  if (kind === 'trackball') {
    // Trackball: the ball sits on top and only the fingers move.
    box(g, [.5, .1, .6], [0, .07, 0], shell, .08)
    box(g, [.16, .015, .18], [-.12, .128, -.24], dark, .006)
    box(g, [.16, .015, .18], [.12, .128, -.24], dark, .006)
    const ball = new THREE.Mesh(new THREE.SphereGeometry(.17, 28, 20), material('#3d4b42', .3, .28))
    ball.position.set(0, .19, .02); ball.castShadow = ball.receiveShadow = true; g.add(ball)
    torus(g, .175, .012, [0, .19, .02], materials.metal)
    cylinder(g, .03, .05, [0, .135, -.3], materials.dark, 'x')
    label(g, 'ТРЕКБОЛ · TRACKBALL', [0, .03, .72], 1.0, '#7d8276')
  } else {
    box(g, [.34, .13, .56], [0, .08, 0], shell, .06)
    box(g, [.006, .004, .34], [0, .147, -.02], dark, .001)
    cylinder(g, .034, .06, [0, .158, -.11], materials.dark, 'x')
    label(g, 'МИША · MOUSE', [0, .03, .7], .95, '#7d8276')
  }
  return g
}
export function createWorkstation(kit: Kit = DEFAULT_KIT) {
  const g = new THREE.Group(); g.name = 'workstation'
  const dark = material('#202623', .35, .42), shell = material('#ded9c9', .06, .58), rubber = materials.rubber
  const ledMat = new THREE.MeshStandardMaterial({ color: '#6f8063', emissive: '#bde49a', emissiveIntensity: 0, roughness: .3 })
  const item = (id: WorkId) => {
    const group = new THREE.Group(); group.name = id; group.userData.workItem = id
    group.position.set(WORK[id].home[0], DESK.top, WORK[id].home[2]); group.rotation.y = WORK[id].homeYaw
    g.add(group); return group
  }
  const monitor = item('monitor')
  box(monitor, [1.95, .045, 1.0], [0, .022, 0], dark, .03)
  box(monitor, [.22, 1.0, .16], [0, .52, -.26], materials.metal, .03)
  box(monitor, [.7, .32, .1], [0, .96, -.21], dark, .02)
  box(monitor, [3.9, 2.3, .12], [0, 1.98, -.14], dark, .05)
  box(monitor, [3.86, 2.26, .03], [0, 1.98, -.075], materials.black, .04)
  const screenOn = new THREE.Mesh(new THREE.PlaneGeometry(3.62, 2.02), new THREE.MeshBasicMaterial({ map: monitorTexture(), toneMapped: false }))
  screenOn.name = 'monitorScreenOn'; screenOn.position.set(0, 1.98, -.055); monitor.add(screenOn)
  const screenOff = new THREE.Mesh(new THREE.PlaneGeometry(3.62, 2.02), new THREE.MeshStandardMaterial({ color: '#0b0f0d', roughness: .16, metalness: .35 }))
  screenOff.name = 'monitorScreenOff'; screenOff.position.set(0, 1.98, -.054); screenOff.visible = false; monitor.add(screenOff)
  label(monitor, 'СХЕМА', [0, .9, -.052], .62, '#c5cbbd', false)
  const monitorLed = cylinder(monitor, .018, .012, [1.72, .9, -.05], ledMat, 'z'); monitorLed.name = 'monitorLed'
  cylinder(monitor, .055, .06, [0, 3.14, -.07], materials.black, 'z')
  torus(monitor, .038, .01, [0, 3.14, -.04], materials.metal, 'z')
  label(monitor, 'МОНІТОР · MONITOR', [0, .028, 1.22], 1.5, '#7d8276')
  const kbd = item('keyboard')
  box(kbd, [2.95, .06, .94], [0, .03, 0], dark, .05)
  box(kbd, [2.75, .012, .74], [0, .064, -.02], material('#343a35', .3, .55), .02)
  const keyMat = material('#d7d2c0', .05, .62), keyGeo = new THREE.BoxGeometry(.116, .018, .126)
  const keys: THREE.BufferGeometry[] = []
  for (let row = 0; row < 5; row++) for (let col = 0; col < 18; col++) {
    const key = keyGeo.clone(); key.translate(-1.12 + col * .132, .074, -.32 + row * .138); keys.push(key)
  }
  keyGeo.dispose()
  const keyMesh = new THREE.Mesh(mergeGeometries(keys)!, keyMat); keyMesh.castShadow = keyMesh.receiveShadow = true; kbd.add(keyMesh)
  keys.forEach(key => key.dispose())
  box(kbd, [.9, .02, .126], [.22, .075, .23], shell, .01)
  box(kbd, [.13, .022, .126], [-1.26, .076, -.32], materials.orange, .008)
  label(kbd, 'КЛАВІАТУРА · KEYBOARD', [0, .03, .92], 1.55, '#7d8276')
  const mouse = createMouse(kit.mouse)
  mouse.position.set(WORK.mouse.home[0], DESK.top, WORK.mouse.home[2])
  mouse.rotation.y = WORK.mouse.homeYaw
  g.add(mouse)
  const speaker = (id: WorkId) => {
    const sp = item(id)
    box(sp, [.6, 1.2, .55], [0, .6, 0], dark, .05)
    box(sp, [.5, 1.06, .025], [0, .6, .285], material('#39403a', .18, .62), .012)
    cylinder(sp, .155, .03, [0, .4, .305], materials.metal, 'z')
    torus(sp, .155, .011, [0, .4, .325], materials.orange, 'z')
    cylinder(sp, .072, .024, [0, .82, .305], materials.metal, 'z')
    const led = cylinder(sp, .016, .01, [.17, .13, .3], ledMat, 'z'); led.name = 'speakerLed'
    label(sp, 'SCHEMA', [0, .2, .3], .34, '#9aa091', false)
    label(sp, 'КОЛОНКА · SPEAKER', [0, .03, .68], .95, '#7d8276')
  }
  speaker('speakerL'); speaker('speakerR')
  const cable = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    new THREE.Vector3(.9, 1.02, -.22), new THREE.Vector3(1.2, .42, -.9), new THREE.Vector3(1.0, .07, -1.4)
  ]), 36, .022, 6, false), rubber)
  cable.castShadow = true; monitor.add(cable)
  const chair = new THREE.Group(); chair.name = 'chair'; chair.position.set(-4.45, 0, 5.35); chair.rotation.y = Math.PI; chair.scale.setScalar(4); g.add(chair)
  const fabric = material('#3c473e', .05, .85)
  box(chair, [1.02, .09, .98], [0, .46, 0], fabric, .05)
  box(chair, [1.08, .05, .9], [0, .51, .02], material('#4a554a', .04, .88), .04)
  const back = box(chair, [1.0, .58, .1], [0, .91, -.43], fabric, .05); back.rotation.x = -.08
  box(chair, [.72, .14, .06], [0, .82, -.37], materials.orange, .02)
  for (const x of [-.55, .55]) {
    box(chair, [.07, .05, .48], [x, .68, -.04], dark, .02)
    box(chair, [.05, .22, .05], [x, .56, .18], materials.metal, .01)
  }
  cylinder(chair, .055, .36, [0, .27, 0], materials.metal)
  cylinder(chair, .1, .05, [0, .44, 0], dark)
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 2 / 5
    const leg = box(chair, [.64, .06, .1], [Math.sin(a) * .33, .09, Math.cos(a) * .33], dark, .02)
    leg.rotation.y = a - Math.PI / 2
    const wheel = cylinder(chair, .055, .05, [Math.sin(a) * .62, .055, Math.cos(a) * .62], rubber, 'x')
    wheel.castShadow = true
  }
  label(g, 'МІСЦЕ УЧНЯ · STUDENT', [-4.45, .032, 8.55], 2.4, '#8b8f82')
  const guide = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-4.45, DESK.top + .035, -2.35), new THREE.Vector3(-4.45, DESK.top + .035, 1.85)]),
    new THREE.LineDashedMaterial({ color: '#c07a4e', dashSize: .2, gapSize: .14, transparent: true, opacity: .65 })
  )
  guide.computeLineDistances(); guide.name = 'workGuide'; g.add(guide)
  const guideLabel = label(g, 'ВІДСТАНЬ 50–70 СМ', [-4.45, DESK.top + .04, -.3], 1.5, '#b07850'); guideLabel.name = 'workGuideLabel'
  g.userData.workstation = true
  return g
}
function monitorTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 576
  const ctx = c.getContext('2d')!
  const bg = ctx.createLinearGradient(0, 0, 1024, 576)
  bg.addColorStop(0, '#111a15'); bg.addColorStop(.55, '#172620'); bg.addColorStop(1, '#0c120f')
  ctx.fillStyle = bg; ctx.fillRect(0, 0, 1024, 576)
  ctx.strokeStyle = '#2b443655'; ctx.lineWidth = 1
  for (let i = 0; i < 23; i++) { ctx.beginPath(); ctx.moveTo(0, 24 + i * 24); ctx.lineTo(1024, 24 + i * 24); ctx.stroke() }
  for (let i = 0; i < 35; i++) { ctx.beginPath(); ctx.moveTo(i * 32, 0); ctx.lineTo(i * 32, 576); ctx.stroke() }
  ctx.fillStyle = '#0a100dcc'; ctx.fillRect(0, 0, 1024, 48)
  ctx.fillStyle = '#e8e3d2'; ctx.font = '600 20px Arial'; ctx.fillText('СХЕМА · OS', 28, 31)
  ctx.fillStyle = '#d86231'; ctx.fillRect(158, 22, 8, 12); ctx.fillRect(170, 22, 8, 18)
  ctx.textAlign = 'right'; ctx.fillStyle = '#9aa091'; ctx.font = '16px Arial'; ctx.fillText('PC-01 · ONLINE', 996, 30); ctx.textAlign = 'left'
  ctx.fillStyle = '#121c16'; ctx.strokeStyle = '#2f4a3b'; ctx.lineWidth = 2
  ctx.beginPath(); ctx.roundRect(86, 92, 852, 400, 18); ctx.fill(); ctx.stroke()
  ctx.fillStyle = '#d86231'; ctx.beginPath(); ctx.roundRect(86, 92, 852, 7, 4); ctx.fill()
  ctx.fillStyle = '#e8e3d2'; ctx.font = '500 36px Arial'; ctx.fillText('Архітектура ПК', 124, 168)
  ctx.fillStyle = '#93a294'; ctx.font = '17px Arial'; ctx.fillText('Система готова · вісім деталей · чотири зв’язки', 124, 200)
  const metrics: [string, string][] = [['ПРОЦЕСОР', '8 ядер'], ['ПАМ’ЯТЬ', '16 ГБ'], ['ВІДЕОКАРТА', '8 ГБ'], ['SSD', '512 ГБ']]
  metrics.forEach(([name, value], i) => {
    const x = 124 + i * 198
    ctx.fillStyle = '#0d1511'; ctx.strokeStyle = '#2b4436'; ctx.lineWidth = 1
    ctx.beginPath(); ctx.roundRect(x, 230, 180, 92, 10); ctx.fill(); ctx.stroke()
    ctx.fillStyle = '#7f9385'; ctx.font = '600 12px Arial'; ctx.fillText(name, x + 16, 258)
    ctx.fillStyle = '#eee8d7'; ctx.font = '600 24px Arial'; ctx.fillText(value, x + 16, 294)
  })
  ctx.fillStyle = '#d86231'
  for (let i = 0; i < 22; i++) { const h = 10 + Math.abs(Math.sin(i * 1.7)) * 54; ctx.fillRect(124 + i * 34, 452 - h, 18, h) }
  ctx.fillStyle = '#6d8174'; ctx.font = '13px monospace'; ctx.fillText('LOAD 24%   TEMP 41°C   FAN 920 RPM', 124, 474)
  ctx.fillStyle = '#56705f'; ctx.font = '12px Arial'; ctx.textAlign = 'center'; ctx.fillText('СХЕМА · навчальна лабораторія', 512, 552); ctx.textAlign = 'left'
  const texture = new THREE.CanvasTexture(c); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4
  return texture
}
export function createPart(id: PartId, kit: Kit = DEFAULT_KIT) {
  const g = new THREE.Group(); g.userData.part = id
  const builds: Record<PartId, (group: THREE.Group) => void> = {
    board, cpu, ram, ssd, psu,
    cooler: group => cooler(group, kit.cooler === 'low'),
    gpu: group => gpu(group, kit.gpu === 'compact'),
    panel: group => {
      panel(group, kit.case === 'mini')
      group.userData.kind = kit.case === 'mini' ? 'mesh' : 'glass'
    }
  }
  builds[id](g)
  return g
}
