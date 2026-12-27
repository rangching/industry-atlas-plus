/* 熔鋼、電弧、火花、煙塵與出鋼流。
   座標：爐缸內底中心為原點，y 向上，單位公尺。所有元件讀同一個可變狀態 Melt，
   動畫由外層在 useFrame 裡改欄位（不重繪 React）；reduced 時時間停在固定值。
   顏色以線性 HDR 輸出，交給 Post 的 Neutral 色調映射。 */
import { useContext, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { Ctx, SecCtx, reduced, type V3 } from '../../kit'
import { capPatch, finishTex } from '../../kit/studio'

/* ================= 狀態 ================= */
export type Melt = {
  /** 熔化程度：0＝一堆廢鋼，1＝全液態 */
  melt: number
  /** 全液態時的熔池高度（m，0.4–1.25） */
  level: number
  /** 電弧功率 0–1；0＝斷電 */
  power: number
  /** 出鋼流 0–1（流柱從出鋼口往下伸長） */
  flow: number
  /** 盛鋼桶內液面高度（m） */
  ladle: number
  /** 電極提升量（m）：0＝工作位置 */
  lift: number
  /** 出鋼後留在爐底的鋼水高度（m） */
  heel: number
  /** 投料進度 0–1：廢鋼依序從料籃掉進爐內 */
  charge: number
  /** 爐體傾動的斜率 tan θ（往 +x 傾為正）：液面保持水平 */
  slope: number
  /** 氧槍與碳粉噴槍強度 0–1 */
  jet: number
  /* 以下由 <MeltClock> 每影格算好，唯讀 */
  t: number
  /** 液面高度 */
  y: number
  /** 三支電極弧下表面高度、電極下端高度、電弧亮度 */
  surf: number[]; tip: number[]; arc: number[]
}
const STILL = 7.3
export const newMelt = (o: Partial<Melt> = {}): Melt => ({ melt: 1, level: 1, power: 1, flow: 0, ladle: .2, lift: 0, heel: 0, charge: 1, slope: 0, jet: 0, t: STILL, y: 1, surf: [1, 1, 1], tip: [1.4, 1.4, 1.4], arc: [1, 1, 1], ...o })

/** 爐缸：半徑 = a + b·(y/d)^p。熔池 1.0 m 深時液面半徑 2.4 m */
export type Vat = { a: number; b: number; d: number; p: number }
export const HEARTH: Vat = { a: 0, b: 2.4, d: 1, p: .34 }
export const LADLE: Vat = { a: .92, b: .2, d: 1.8, p: 1 }
export const vatR = (v: Vat, y: number) => v.a + v.b * Math.pow(Math.max(0, y) / v.d, v.p)
export const vatY = (v: Vat, r: number) => v.d * Math.pow(Math.max(0, r - v.a) / v.b, 1 / v.p)

/** 三支電極的位置（分布圓半徑 0.78 m） */
export const ELECTRODE_R = .3
export const POSTS: [number, number][] = [153.7, 273.7, 33.7].map(d => [.78 * Math.cos(d * Math.PI / 180), .78 * Math.sin(d * Math.PI / 180)])

const clamp = THREE.MathUtils.clamp, ss = (a: number, b: number, x: number) => THREE.MathUtils.smoothstep(x, a, b)
const hash = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s) }
/** 廢鋼堆頂面高度（相對爐缸底） */
const pileTop = (r: number) => 1.95 - .2 * r * r

/** 推動時間。手動控制整個循環的場景不用它，改在自己的 useFrame 裡呼叫 stepMelt */
export function MeltClock({ st }: { st: Melt }) {
  useFrame((_, dt) => stepMelt(st, reduced ? STILL : st.t + Math.min(dt, .1)))
  return null
}
/** 由時間與狀態算液面、電極高度、電弧亮度 */
export function stepMelt(st: Melt, t: number) {
  st.t = t
  st.y = Math.max(st.heel, st.level * Math.pow(clamp(st.melt, 0, 1), .8))
  const f = Math.floor(st.t * 17)
  // 電弧鑽進廢鋼堆：剛開始在堆頂，熔化越多鑽得越深
  const scrap = THREE.MathUtils.lerp(pileTop(.78) - .05, .42, ss(0, .45, st.melt))
  for (let i = 0; i < 3; i++) {
    st.surf[i] = Math.max(st.y, st.melt < .97 && st.charge > .5 ? scrap * (1 - ss(.6, .97, st.melt)) : 0)
    st.tip[i] = st.surf[i] + .2 + st.lift + (reduced ? 0 : Math.sin(t * 1.7 + i * 2.1) * .016)
    const flick = reduced ? 1 : .72 + .28 * hash(f * 3 + i + .37) + (hash(f * 7 + i * 13) > .9 ? .2 : 0)
    st.arc[i] = st.power * flick * (1 - ss(.08, .4, st.lift))
  }
}

/* ================= 著色器共用 ================= */
const NOISE = `
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * vn(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.1; a *= .5; } return s / .9375; }
`
/* 熾熱色階（線性 HDR）：0 冷黑、.3 暗紅、.55 橘紅、.75 橘黃、.9 黃白、1 近白 */
export const RAMP = `
vec3 ramp(float t){
  vec3 c = mix(vec3(.012, .004, .002), vec3(.055, .011, .005), smoothstep(.1, .3, t));
  c = mix(c, vec3(.2, .02, .003), smoothstep(.3, .46, t));
  c = mix(c, vec3(.55, .052, .002), smoothstep(.46, .6, t));
  c = mix(c, vec3(.92, .16, .003), smoothstep(.6, .72, t));
  c = mix(c, vec3(1.16, .41, .008), smoothstep(.72, .82, t));
  c = mix(c, vec3(1.55, .98, .11), smoothstep(.82, .91, t));
  return mix(c, vec3(3.4, 2.7, 1.1), smoothstep(.91, 1.02, t));
}
`
const END = `
#include <tonemapping_fragment>
#include <colorspace_fragment>`
/** 預乘透明：color 是加上去的光，alpha 是遮住背景的比例。淺色背景也看得出暖光 */
function premul(m: THREE.ShaderMaterial) {
  m.transparent = true; m.depthWrite = false; m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor
  return m
}
const useFade = () => useContext(Ctx) === 'dim' ? .12 : 1
function useDisposed<T extends { dispose(): void }>(make: () => T, deps: unknown[]): T {
  const v = useMemo(make, deps); useEffect(() => () => v.dispose(), [v]); return v
}
const none = () => null

/* ================= 受熱材質（磚、石墨、廢鋼） ================= */
/** 一個熱區：液面高度、液面半徑、強度。同一爐的內襯、電極、廢鋼共用 */
export type Heat = { uLv: { value: number }; uRs: { value: number }; uHot: { value: number }; uT: { value: number }; uSlope: { value: number } }
export const newHeat = (): Heat => ({ uLv: { value: 1 }, uRs: { value: 2.4 }, uHot: { value: 1 }, uT: { value: 0 }, uSlope: { value: 0 } })
export function HeatDriver({ st, heat, ladle = false }: { st: Melt; heat: Heat; ladle?: boolean }) {
  useFrame(() => {
    const y = ladle ? st.ladle : st.y
    heat.uT.value = st.t; heat.uLv.value = y; heat.uSlope.value = ladle ? 0 : st.slope; heat.uRs.value = Math.max(.3, vatR(ladle ? LADLE : HEARTH, y))
    const flick = (st.arc[0] + st.arc[1] + st.arc[2]) / 3
    heat.uHot.value = ladle ? ss(.02, .3, st.ladle) : clamp(.2 + ss(.15, .9, st.y) * .55 + flick * .35, 0, 1)
  })
  return null
}
type Kind = 'brick' | 'tip' | 'scrap'
/** 在 PBR 材質上加：熔池照過來的暖光，以及依種類的自發光。off＝網格相對爐缸原點的位置 */
function hotPatch(m: THREE.MeshPhysicalMaterial, kind: Kind, heat: Heat, off: THREE.Vector3, fade: { value: number }) {
  const prev = m.onBeforeCompile.bind(m), capped = m.side === THREE.DoubleSide
  m.onBeforeCompile = (sh, r) => {
    prev(sh, r)
    Object.assign(sh.uniforms, heat, { uOff: { value: off }, uFade: fade })
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
uniform float uLv; uniform float uRs; uniform vec3 uOff; varying vec3 vMP; varying vec3 vPL;
${kind === 'scrap' ? 'attribute float aHeat; varying float vHeat;' : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
vec4 mp = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
mp = instanceMatrix * mp;
#endif
vMP = mp.xyz + uOff;
vec2 lq = vMP.xz * min(1.0, uRs * .72 / max(length(vMP.xz), 1e-3));
vPL = (modelViewMatrix * vec4(vec3(lq.x, uLv + .25, lq.y) - uOff, 1.0)).xyz - mvPosition.xyz;
${kind === 'scrap' ? 'vHeat = aHeat;' : ''}`)
    const own = {
      brick: `
// 磚縫與每塊磚的深淺
float rr = length(vMP.xz), ang = atan(vMP.z, vMP.x);
float run = vMP.y > 1.02 ? vMP.y / .22 : rr / .3;
float row = floor(run), n = vMP.y > 1.02 ? 34.0 : max(8.0, floor(6.2832 * (row + .5) * .3 / .46));
float cell = ang / 6.2832 * n + .5 * mod(row, 2.0), col = mod(floor(cell), n);
float tone = h21(vec2(col, row));
float joint = max(1.0 - smoothstep(.03, .09, min(fract(run), 1.0 - fract(run))), 1.0 - smoothstep(.02, .06, min(fract(cell), 1.0 - fract(cell))));
diffuseColor.rgb *= (.8 + .36 * tone) * (1.0 - .45 * joint * step(.05, rr));
float above = vMP.y - uLv - uSlope * vMP.x;
// 渣線：液面上方掛渣，顏色深
diffuseColor.rgb *= mix(1.0, .4, (1.0 - smoothstep(.04, .3, above)) * step(-.3, above));
float nz = vn(vec2(ang * 11.0, vMP.y * 7.0 + uT * .12));
float glow = exp(-max(above, 0.0) / .36) * uHot * (.86 + .28 * nz);
vec3 own = ramp(.14 + .68 * glow) * smoothstep(.03, .35, glow) * (1.0 - .5 * joint * (1.0 - glow));`,
      tip: `
// 石墨電極：下端白熱，往上降到黑
float hy = vMP.y - uOff.y, nz = vn(vec2(atan(vMP.z - uOff.z, vMP.x - uOff.x) * 7.0, hy * 6.0));
float g = 1.0 - smoothstep(-.05, 1.5, hy + (nz - .5) * .1);
float power = .5 + .5 * uHot;
vec3 own = ramp(min(.93, .1 + .84 * pow(g, 1.35) * power)) * smoothstep(.02, .22, g);
own *= .93 + .14 * nz;`,
      scrap: `
float sn = vn(vMP.xz * 9.0 + vMP.y * 5.0);
float g = clamp(vHeat * (.7 + .6 * sn), 0.0, 1.0);
vec3 own = ramp(.14 + .7 * g * g + .06 * g) * smoothstep(.1, .45, g);
diffuseColor.rgb *= 1.0 - .5 * g;`,
    }[kind]
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uLv; uniform float uSlope; uniform float uHot; uniform float uT; uniform float uFade; uniform vec3 uOff; varying vec3 vMP; varying vec3 vPL;
${kind === 'scrap' ? 'varying float vHeat;' : ''}
${NOISE}${RAMP}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
${capped ? 'if (!isCap)' : ''} {
${own}
float d = length(vPL), nl = clamp(dot(normal, vPL / d) * .85 + .15, 0.0, 1.0);
totalEmissiveRadiance += (own + (diffuseColor.rgb * .8 + .05) * vec3(1.05, .3, .04) * uHot * nl / (1.0 + d * d * .34)) * uFade;
}`)
  }
  m.customProgramCacheKey = () => 'hot-' + kind + (capped ? '-cap' : '')
}
/** 受熱材質 hook：自動吃 Cut 剖面與 dim 狀態。kind：brick 耐火磚／tip 電極／scrap 廢鋼 */
export function useHot(kind: Kind, heat: Heat, params: THREE.MeshPhysicalMaterialParameters, off: V3 = [0, 0, 0]) {
  const sec = useContext(SecCtx), dim = useContext(Ctx) === 'dim'
  const k = useMemo(() => {
    const m = new THREE.MeshPhysicalMaterial(params), o = new THREE.Vector3(...off), fade = { value: 1 }
    if (sec && !dim) capPatch(m, sec.s); else if (sec) { m.clippingPlanes = sec.s.planes; m.clipIntersection = true }
    hotPatch(m, kind, heat, o, fade)
    if (dim) { m.transparent = true; m.opacity = .13; m.depthWrite = false; fade.value = .25 }
    return { m, off: o }
  }, [kind, heat, sec, dim])
  useEffect(() => () => k.m.dispose(), [k])
  return k
}

/* ---------- 旋轉剖面：封閉輪廓，每一段各自平滑 ---------- */
export function latheLoop(runs: [number, number][][], seg = 72) {
  const all = runs.flat(); let area = 0
  all.forEach((a, i) => { const b = all[(i + 1) % all.length]; area += a[0] * b[1] - b[0] * a[1] })
  return mergeGeometries(runs.map(run => new THREE.LatheGeometry((area < 0 ? [...run].reverse() : run).map(q => new THREE.Vector2(...q)), seg)))
}
const curve = (n: number, f: (u: number) => [number, number]) => Array.from({ length: n + 1 }, (_, i) => f(i / n))

/** 爐缸耐火襯：內面照 HEARTH，上接爐壁；外徑 2.92、上緣 2.3 */
export const LINING_TOP = 2.3
export const liningGeometry = () => latheLoop([
  curve(24, u => { const r = 2.41 * u; return [r, vatY(HEARTH, r)] }),
  [[2.41, vatY(HEARTH, 2.41)], [2.56, 1.5]], [[2.56, 1.5], [2.56, LINING_TOP]], [[2.56, LINING_TOP], [2.92, LINING_TOP]], [[2.92, LINING_TOP], [2.92, 1.1]],
  curve(14, u => { const a = u * Math.PI / 2; return [2.92 * Math.cos(a), 1.1 - 1.58 * Math.sin(a)] }),
  [[0, -.48], [0, 0]],
])
export function HotLining({ heat, geometry, color = '#93836e' }: { heat: Heat; geometry: THREE.BufferGeometry; color?: string }) {
  const k = useHot('brick', heat, { color, roughness: .92, metalness: 0, roughnessMap: finishTex('cast') })
  return <mesh geometry={geometry} material={k.m} castShadow receiveShadow />
}

/* ================= 熔池 ================= */
/* 缸底高度：半徑 rd 以內是 Vat 曲線，外面是較陡的爐坡。液面（世界水平）在爐體座標是 uY + uSlope·x */
const VAT_GLSL = `
uniform vec4 uVat; uniform vec2 uBank; uniform float uY; uniform float uSlope;
float vatY(float r){ float rd = uVat.x + uVat.y; return r <= rd ? uVat.z * pow(max(r - uVat.x, 0.) / uVat.y, 1. / uVat.w) : uVat.z + (r - rd) * uBank.x; }
float vatEdge(float ca){ float lo = 0., hi = uBank.y; for (int i = 0; i < 14; i++) { float m = .5 * (lo + hi); if (vatY(m) < uY + uSlope * m * ca) lo = m; else hi = m; } return lo; }`
const BATH_VS = `
#include <common>
#include <clipping_planes_pars_vertex>
attribute float aU; attribute float aA; attribute float aTop;
uniform float uT; uniform vec4 uSpot[3];
varying vec3 vL; varying vec3 vW; varying float vE; varying float vTop;
${VAT_GLSL}
void main(){
  float ca = cos(aA), sa = sin(aA), rs = vatEdge(ca) - .004, r = aU * rs;
  vec3 p = vec3(r * ca, uY + uSlope * r * ca, r * sa);
  if (aTop > .5) {
    float edge = smoothstep(1., .9, aU);
    for (int i = 0; i < 3; i++) { float d = distance(p.xz, uSpot[i].xy), k = uSpot[i].z;
      p.y += k * edge * (-.09 * exp(-d * d / .12) + .04 * exp(-pow(d - .55, 2.) / .02) + .01 * sin(d * 17. - uT * 9.) * exp(-d * 1.6)); }
    p.y += edge * .006 * (sin(p.x * 3.1 + uT * 1.3) + sin(p.z * 3.7 - uT * 1.1));
  } else p.y = min(vatY(r), p.y) + .004;
  vL = p; vE = aU; vTop = aTop;
  vW = (modelMatrix * vec4(p, 1.)).xyz;
  vec4 mvPosition = viewMatrix * vec4(vW, 1.);
  gl_Position = projectionMatrix * mvPosition;
  #include <clipping_planes_vertex>
}`
const BATH_FS = `
#include <common>
#include <clipping_planes_pars_fragment>
uniform float uT; uniform float uFade; uniform float uCalm; uniform float uBase; uniform vec4 uSpot[3]; uniform vec4 uCutA;
varying vec3 vL; varying vec3 vW; varying float vE; varying float vTop;
${NOISE}${RAMP}
/* 浮渣上的裂紋：兩個最近格點距離相等處 */
float crack(vec2 p){ vec2 i = floor(p), f = fract(p); float a = 8., b = 8.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), o = vec2(h21(i + g), h21(i + g + 17.3)), v = g + o - f; float d = dot(v, v); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
  return sqrt(b) - sqrt(a); }
void main(){
  #include <clipping_planes_fragment>
  vec3 col;
  if (!gl_FrontFacing) {
    // 剖面：切開的鋼液，表層亮黃、往下轉橘
    vec3 rd = normalize(vW - cameraPosition); float dn = dot(uCutA.xyz, rd), th = -(dot(uCutA.xyz, cameraPosition) + uCutA.w) / (abs(dn) < 1e-5 ? 1e-5 : dn);
    vec3 cp = cameraPosition + rd * th; float depth = clamp(uBase - cp.y, 0., 2.);
    float n = fbm(cp.xy * vec2(.9, 2.6) + vec2(uT * .04, -uT * .06) + fbm(cp.xy * 1.6 - uT * .03) * 1.6);
    float T = .9 - .25 * smoothstep(0., 1., depth) + (n - .5) * .09;
    T = mix(T, .97, 1. - smoothstep(.015, .07, depth));
    col = ramp(T);
  } else if (vTop < .5) col = ramp(.7);
  else {
    vec2 p = vL.xz; float e = vE, fl = uT * .025;
    float near = 0., hot = 0., disc = 0.; vec2 dir = p * .12;
    for (int i = 0; i < 3; i++) { vec2 v = p - uSpot[i].xy; float d2 = dot(v, v), k = uSpot[i].z;
      near += k * exp(-d2 / .5); hot += k * exp(-d2 / .42); disc = max(disc, k * (1. - smoothstep(.3, .62, sqrt(d2) + (vn(v * 9. + uT * 4.) - .5) * .16))); dir += v * (.25 + .75 * k) / (d2 + .45); }
    float conv = fbm(p * 1.1 + vec2(fl, -fl));
    float T = .935 - .17 * smoothstep(.2, 1., e) + (conv - .5) * .09 + hot * .06;
    // 浮渣島：由電弧往外慢慢漂（兩個相位交替，避免拉花）
    vec2 warp = vec2(fbm(p * 1.7), fbm(p * 1.7 + 7.1)) - .5;
    float ph = fract(uT / 11.), ph2 = fract(ph + .5), m = abs(ph * 2. - 1.);
    vec2 a = p + warp * .55 - dir * (ph - .5) * .42, b = p + warp * .55 - dir * (ph2 - .5) * .42 + 3.7;
    float n0 = fbm(a * 1.25) - .5 + (fbm(a * 6.) - .5) * .34, n1 = fbm(b * 1.25) - .5 + (fbm(b * 6.) - .5) * .34;
    float s = .5 + mix(n0, n1, m) / sqrt(m * m + (1. - m) * (1. - m));
    float thr = .625 - .18 * e * e + near * .3 + uCalm * .005;
    float skin = smoothstep(thr, thr + .018, s);
    float grain = fbm(p * 9. + warp * 3.);
    float Ts = .715 + (grain - .5) * .2 - .06 * smoothstep(thr + .03, thr + .14, s);
    T = mix(T, Ts, skin);
    // 島緣一圈亮邊、島面細裂紋
    T += .045 * smoothstep(thr - .025, thr, s) * (1. - skin);
    float cr = 1. - smoothstep(.0, .075, crack((p + warp * .5) * 3.4));
    T = mix(T, .89, cr * skin * smoothstep(.42, .62, fbm(p * 2.3 - fl)));
    // 液面細亮紋
    float f = 1. - abs(fbm((p - dir * .05 * sin(fl * 3.)) * 3.1 + warp * 2.) * 2. - 1.);
    T += pow(f, 24.) * .05 * (1. - skin);
    // 與內襯接觸
    T -= .08 * smoothstep(.93, .97, e) * (1. - smoothstep(.97, .99, e));
    T = mix(T, .88, smoothstep(.978, .996, e));
    // 弧下白熱亮斑
    T = mix(T, 1.04, disc);
    col = ramp(T);
  }
  gl_FragColor = vec4(col, uFade);${END}
}`
/** 封閉的液體：上表面與缸底共用外緣，液面高度在頂點著色器裡算 */
function bathGeometry(nr = 34, na = 96) {
  const g = new THREE.BufferGeometry(), U: number[] = [], A: number[] = [], T: number[] = [], idx: number[] = []
  for (const top of [1, 0]) {
    const base = U.length
    for (let i = 0; i <= nr; i++) for (let j = 0; j <= na; j++) { U.push(i / nr); A.push(j / na * Math.PI * 2); T.push(top) }
    for (let i = 0; i < nr; i++) for (let j = 0; j < na; j++) {
      const a = base + i * (na + 1) + j, b = a + na + 1
      if (top) idx.push(a, a + 1, b, a + 1, b + 1, b); else idx.push(a, b, a + 1, a + 1, b, b + 1)
    }
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(U.length * 3), 3))
  g.setAttribute('aU', new THREE.Float32BufferAttribute(U, 1)); g.setAttribute('aA', new THREE.Float32BufferAttribute(A, 1)); g.setAttribute('aTop', new THREE.Float32BufferAttribute(T, 1))
  g.setIndex(idx); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 3)
  return g
}
const wp = new THREE.Vector3()
/** 熔池。kind='hearth' 讀 st.y、st.slope 與三支電弧；kind='ladle' 讀 st.ladle，spot 為鋼流落點（桶中心座標） */
export function Bath({ st, kind = 'hearth', spot = [0, 0] }: { st: Melt; kind?: 'hearth' | 'ladle'; spot?: [number, number] }) {
  const sec = useContext(SecCtx), dim = useContext(Ctx) === 'dim', vat = kind === 'ladle' ? LADLE : HEARTH
  const g = useDisposed(() => bathGeometry(), [])
  const m = useDisposed(() => {
    const m = new THREE.ShaderMaterial({
      vertexShader: BATH_VS, fragmentShader: BATH_FS, side: THREE.DoubleSide, clipping: !!sec,
      uniforms: { uVat: { value: new THREE.Vector4(vat.a, vat.b, vat.d, vat.p) }, uBank: { value: kind === 'ladle' ? new THREE.Vector2(9, 1.16) : new THREE.Vector2(3.3, 2.555) }, uY: { value: 1 }, uSlope: { value: 0 }, uT: { value: 0 }, uFade: { value: dim ? .12 : 1 }, uCalm: { value: 0 }, uBase: { value: 0 }, uSpot: { value: [0, 1, 2].map(() => new THREE.Vector4()) }, uCutA: { value: new THREE.Vector4(0, 0, -1, 1e5) } },
    })
    if (sec) { m.clippingPlanes = sec.s.planes; m.clipIntersection = true; m.uniforms.uCutA = sec.s.a }
    if (dim) { m.transparent = true; m.depthWrite = false }
    return m
  }, [sec, dim, vat])
  const ref = useRef<THREE.Mesh>(null)
  useFrame(() => {
    const u = m.uniforms, y = kind === 'ladle' ? st.ladle : st.y
    u.uY.value = Math.max(.02, y); u.uT.value = st.t; u.uCalm.value = 1 - st.power; u.uSlope.value = kind === 'ladle' ? 0 : st.slope
    ref.current!.updateWorldMatrix(true, false); u.uBase.value = wp.set(0, y, 0).applyMatrix4(ref.current!.matrixWorld).y
    const sp = u.uSpot.value as THREE.Vector4[]
    if (kind === 'ladle') { sp[0].set(spot[0], spot[1], st.flow * .9, 0); sp[1].set(0, 0, 0, 0); sp[2].set(0, 0, 0, 0) }
    else for (let i = 0; i < 3; i++) sp[i].set(POSTS[i][0], POSTS[i][1], Math.min(1, st.arc[i] * 1.15) * (1 - ss(.06, .3, st.surf[i] - st.y)), 0)
    ref.current!.visible = y > .06
  })
  return <mesh ref={ref} geometry={g} material={m} frustumCulled={false} />
}

/* ================= 廢鋼 ================= */
type Piece = { x: number; y: number; z: number; q: THREE.Quaternion; s: number; key: number; drop: number }
const rng = (s: number) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296 }
/** 把頂點依座標雜湊推開，同一點的重複頂點一起動，不會裂開 */
function crumple(g: THREE.BufferGeometry, amp: number) {
  const p = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = Math.round(x * 61) * 13 + Math.round(y * 61) * 71 + Math.round(z * 61) * 151
    p.setXYZ(i, x + (hash(k) - .5) * amp, y + (hash(k + 1) - .5) * amp, z + (hash(k + 2) - .5) * amp)
  }
  g.computeVertexNormals(); return g
}
type Shape = { g: THREE.BufferGeometry; n: number; size: [number, number]; flat: boolean; faceted: boolean; colors: string[] }
function scrapShapes(): Shape[] {
  // 壓塊：打包壓扁的方磚，一層層的摺痕
  const bale = new THREE.BoxGeometry(.6, .4, .46, 6, 6, 5)
  {
    const p = bale.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) { const k = 1 + .07 * Math.sin(p.getY(i) * 46) - .05 * Math.abs(Math.sin(p.getX(i) * 17)); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * (1 + .06 * Math.sin(p.getY(i) * 46 + 2))) }
    crumple(bale, .045)
  }
  // 剪切薄板：折一道、邊角翹起
  const sheet = new THREE.BoxGeometry(.78, .03, .5, 8, 1, 2)
  {
    const p = sheet.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, p.getY(i) + Math.max(0, x - .08) * .75 + z * z * .35); p.setX(i, x + z * .28 * (x > .2 ? 1 : 0)) }
    sheet.computeVertexNormals()
  }
  // 短鋼筋：圓鋼加竹節，略彎
  const bar = (() => {
    const c = new THREE.CatmullRomCurve3([[-.66, 0, 0], [-.22, 0, .01], [.2, .03, 0], [.44, .16, .02], [.58, .34, .04]].map(q => new THREE.Vector3(...q as V3)))
    const list: THREE.BufferGeometry[] = [new THREE.TubeGeometry(c, 24, .034, 8)]
    for (let i = 0; i < 17; i++) { const u = (i + .5) / 17, t = c.getTangentAt(u), r = new THREE.TorusGeometry(.035, .009, 4, 10); r.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), t)); const at = c.getPointAt(u); r.translate(at.x, at.y, at.z); list.push(r) }
    for (const u of [0, 1]) { const d = new THREE.CircleGeometry(.034, 8); d.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), c.getTangentAt(u).multiplyScalar(u ? 1 : -1))); const at = c.getPointAt(u); d.translate(at.x, at.y, at.z); list.push(d) }
    return mergeGeometries(list)
  })()
  // H 型鋼切頭
  const h = new THREE.Shape([[-.17, -.15], [-.115, -.15], [-.115, -.022], [.115, -.022], [.115, -.15], [.17, -.15], [.17, .15], [.115, .15], [.115, .022], [-.115, .022], [-.115, .15], [-.17, .15]].map(q => new THREE.Vector2(...q as [number, number])))
  const beam = new THREE.ExtrudeGeometry(h, { depth: .86, bevelEnabled: false }).translate(0, 0, -.43)
  // 鋼管段：厚壁圓管
  const pipe = latheLoop([[[.11, -.38], [.14, -.38]], [[.14, -.38], [.14, .38]], [[.14, .38], [.11, .38]], [[.11, .38], [.11, -.38]]], 18)
  return [
    { g: bale, n: 40, size: [.8, 1.2], flat: true, faceted: true, colors: ['#6f7477', '#575048', '#7a4f36', '#8a9093', '#3e4446'] },
    { g: sheet, n: 80, size: [.7, 1.15], flat: false, faceted: true, colors: ['#8d9395', '#6f7477', '#9aa0a2', '#6c402c', '#575048'] },
    { g: bar, n: 120, size: [.75, 1.15], flat: false, faceted: false, colors: ['#6c402c', '#83563a', '#503226', '#744a32'] },
    { g: beam, n: 55, size: [.75, 1.1], flat: false, faceted: true, colors: ['#59666d', '#46535a', '#6c402c', '#6f7477'] },
    { g: pipe, n: 55, size: [.75, 1.15], flat: false, faceted: false, colors: ['#9aa0a2', '#7b8386', '#83563a', '#555e62'] },
  ]
}
function scrapLayout(n: number, seed: number, size: [number, number], flat: boolean): Piece[] {
  const R = rng(seed), out: Piece[] = [], e = new THREE.Euler()
  for (let i = 0; i < n; i++) {
    const r = Math.sqrt(R()) * 2.1, a = R() * Math.PI * 2, x = r * Math.cos(a), z = r * Math.sin(a)
    const lo = vatY(HEARTH, r) + .14, hi = Math.max(lo + .1, pileTop(r)), y = lo + (hi - lo) * (1 - Math.pow(R(), 1.5) * .98)
    e.set((R() - .5) * (flat ? .7 : 2.2), R() * Math.PI * 2, (R() - .5) * (flat ? .7 : 2.2))
    // key＝熔掉的順序：電弧下方、低處先熔
    const near = Math.min(...POSTS.map(([px, pz]) => Math.hypot(x - px, z - pz)))
    const key = clamp(.1 + .24 * Math.min(near, 1.7) + .3 * R() + .14 * (y / 2), .02, .86)
    out.push({ x, y, z, q: new THREE.Quaternion().setFromEuler(e), s: size[0] + (size[1] - size[0]) * R(), key, drop: clamp((y - lo) / 2.2 + R() * .35, 0, 1) })
  }
  return out
}
const O = new THREE.Object3D(), C = new THREE.Color()
/** 投料時廢鋼從這個高度落下（料籃底，爐缸座標） */
export const CHARGE_Y = 4.9
function ScrapKind({ st, heat, shape, seed }: { st: Melt; heat: Heat; shape: Shape; seed: number }) {
  const ref = useRef<THREE.InstancedMesh>(null), last = useRef(-1)
  const pieces = useMemo(() => scrapLayout(shape.n, seed, shape.size, shape.flat), [shape, seed])
  const attr = useMemo(() => new THREE.InstancedBufferAttribute(new Float32Array(shape.n), 1), [shape])
  const g = useDisposed(() => { const c = shape.g.clone(); c.setAttribute('aHeat', attr); return c }, [shape, attr])
  const k = useHot('scrap', heat, { color: '#ffffff', metalness: .68, roughness: .56, roughnessMap: finishTex('cast'), flatShading: shape.faceted })
  useLayoutEffect(() => { const R = rng(seed + 9); pieces.forEach((_, i) => ref.current!.setColorAt(i, C.set(shape.colors[(R() * shape.colors.length) | 0]).multiplyScalar(.82 + R() * .34))); ref.current!.instanceColor!.needsUpdate = true }, [pieces])
  useFrame(() => {
    const me = ref.current!, m = st.melt, c = st.charge
    me.visible = m < .985 && c > .001
    const key = m * 1000 + c * 7 + st.y * .01
    if (!me.visible || Math.abs(key - last.current) < .0005) return
    last.current = key
    for (let i = 0; i < pieces.length; i++) {
      const p = pieces[i], gone = ss(p.key, p.key + .14, m), floor = vatY(HEARTH, Math.hypot(p.x, p.z))
      let near = 9; for (const q of POSTS) near = Math.min(near, Math.hypot(p.x - q[0], p.z - q[1]))
      // 電弧先在堆裡鑽出三個洞，整堆再往下塌
      const bore = (1 - ss(.36, .56, near)) * ss(0, .05, m) * ss(.35, .7, p.y)
      const fall = clamp((c * 1.35 - p.drop) / .35, 0, 1)
      let open = 0; for (const q of POSTS) if (Math.abs(p.x - q[0]) < .5 && p.z - q[1] > -.2 && p.y > .55) open = 1
      const s = p.s * (1 - gone) * (1 - bore) * (1 - open * ss(.08, .24, m)) * (fall > 0 ? 1 : 0)
      const rest = floor + (p.y - floor) * (1 - .6 * ss(.05, .9, m)) - gone * .12
      const y = fall < 1 ? rest + (CHARGE_Y - rest) * (1 - fall * fall) : rest
      O.position.set(p.x * (.6 + .4 * fall), y, p.z * (.6 + .4 * fall))
      O.quaternion.copy(p.q); O.scale.setScalar(s < .04 ? 0 : s); O.updateMatrix(); me.setMatrixAt(i, O.matrix)
      // 只有靠近電弧、或泡進鋼水的才發紅
      const arc = (1 - ss(.34, .8, near)) * ss(0, .06, m) * ss(.2, .9, y)
      attr.array[i] = clamp(Math.max(arc, (1 - ss(st.y, st.y + .2, y)) * ss(.02, .2, m) * .6), 0, 1)
    }
    me.instanceMatrix.needsUpdate = true; attr.needsUpdate = true
  })
  return <instancedMesh ref={ref} args={[g, k.m, shape.n]} castShadow receiveShadow frustumCulled={false} />
}
/** 爐內廢鋼：壓塊、薄板、短鋼筋、H 型鋼切頭、鋼管段（5 個 draw call），隨 st.charge 落下、st.melt 熔掉 */
export function Scrap({ st, heat }: { st: Melt; heat: Heat }) {
  const shapes = useMemo(scrapShapes, [])
  useEffect(() => () => shapes.forEach(s => s.g.dispose()), [shapes])
  return <group>{shapes.map((s, i) => <ScrapKind key={i} st={st} heat={heat} shape={s} seed={41 + i * 17} />)}</group>
}
/** 料籃裡看得到的廢鋼（靜態，一個 InstancedMesh／形狀） */
export function ScrapHeap({ r, h, seed = 5 }: { r: number; h: number; seed?: number }) {
  const shapes = useMemo(scrapShapes, []), dim = useContext(Ctx) === 'dim'
  const m = useDisposed(() => new THREE.MeshStandardMaterial({ color: '#ffffff', metalness: .68, roughness: .55, flatShading: true, transparent: dim, opacity: dim ? .13 : 1, depthWrite: !dim }), [dim])
  const meshes = useMemo(() => shapes.map((sh, k) => {
    const n = Math.round(sh.n * .22), me = new THREE.InstancedMesh(sh.g, m, n), R = rng(seed + k * 31), e = new THREE.Euler()
    for (let i = 0; i < n; i++) {
      const rr = Math.sqrt(R()) * r * .76, a = R() * Math.PI * 2
      O.position.set(rr * Math.cos(a), R() * h * (1 - .35 * (rr / r) ** 2), rr * Math.sin(a)); e.set(R() * 3, R() * 6, R() * 3); O.quaternion.setFromEuler(e); O.scale.setScalar(sh.size[0] * .9); O.updateMatrix(); me.setMatrixAt(i, O.matrix)
      me.setColorAt(i, C.set(sh.colors[(R() * sh.colors.length) | 0]))
    }
    me.castShadow = me.receiveShadow = true; return me
  }), [shapes, m, r, h, seed])
  useEffect(() => () => { shapes.forEach(s => s.g.dispose()); meshes.forEach(x => x.dispose()) }, [shapes, meshes])
  return <group>{meshes.map((x, i) => <primitive key={i} object={x} />)}</group>
}

/* ================= 電極 ================= */
/** 一支石墨電極：原點在下端面，直徑 0.6 m、長 len；每 1.5 m 一個接頭，上端是螺紋接頭公頭 */
export function electrodeGeometry(len = 4.6) {
  const r = ELECTRODE_R, runs: [number, number][][] = [[[0, .03], [r * .55, 0], [r * .82, .045], [r * .93, .14], [r * .985, .34], [r, .6]]]
  let y = .6
  for (let j = 1.5; j < len - .2; j += 1.5) { runs.push([[r, y], [r, j - .022]], [[r, j - .022], [r * .93, j - .012]], [[r * .93, j - .012], [r * .93, j + .012]], [[r * .93, j + .012], [r, j + .022]]); y = j + .022 }
  runs.push([[r, y], [r, len - .03]], [[r, len - .03], [r - .03, len]], [[r - .03, len], [.15, len]], [[.15, len], [.11, len + .12]])
  for (let i = 0; i < 4; i++) runs.push([[.11 - i * .008, len + .12 + i * .035], [.09 - i * .008, len + .1375 + i * .035]], [[.09 - i * .008, len + .1375 + i * .035], [.102 - i * .008, len + .155 + i * .035]])
  runs.push([[.078, len + .26], [0, len + .26]], [[0, len + .26], [0, .03]])
  return latheLoop(runs, 40)
}
function Electrode({ st, heat, i, g }: { st: Melt; heat: Heat; i: number; g: THREE.BufferGeometry }) {
  const ref = useRef<THREE.Mesh>(null)
  const k = useHot('tip', heat, { color: '#3a4043', metalness: .35, roughness: .62, roughnessMap: finishTex('cast') }, [POSTS[i][0], 1, POSTS[i][1]])
  useFrame(() => { ref.current!.position.y = st.tip[i]; k.off.y = st.tip[i] })
  return <mesh ref={ref} geometry={g} material={k.m} position={[POSTS[i][0], st.tip[i], POSTS[i][1]]} castShadow receiveShadow />
}
export function Electrodes({ st, heat, len = 4.6 }: { st: Melt; heat: Heat; len?: number }) {
  const g = useDisposed(() => electrodeGeometry(len), [len])
  return <group>{POSTS.map((_, i) => <Electrode key={i} st={st} heat={heat} i={i} g={g} />)}</group>
}

/* ================= 電弧 ================= */
function quads(count: number, seed = 3) {
  const g = new THREE.InstancedBufferGeometry(), R = rng(seed), s = new Float32Array(count * 4), id = new Float32Array(count)
  for (let i = 0; i < count; i++) { id[i] = i; for (let k = 0; k < 4; k++) s[i * 4 + k] = R() }
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3])
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(s, 4)); g.setAttribute('aId', new THREE.InstancedBufferAttribute(id, 1)); g.instanceCount = count
  return g
}
const ARC_VS = `
attribute float aId; uniform vec4 uTop[3]; uniform float uBot[3];
varying vec2 vUv; varying float vI; varying float vSeed;
void main(){
  int i = int(aId); vec3 a = uTop[i].xyz, b = vec3(a.x, uBot[i] - .09, a.z); vI = uTop[i].w;
  vec3 w = (modelMatrix * vec4(mix(a + vec3(0., .06, 0.), b, position.y), 1.)).xyz;
  vec3 toCam = normalize(cameraPosition - w), side = normalize(cross(vec3(0., 1., 0.), toCam));
  float wid = mix(.28, .46, position.y * position.y) * (.85 + .25 * vI);
  w += side * position.x * wid + toCam * .34;
  vUv = vec2(position.x, position.y); vSeed = aId * 7.3;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
}`
const ARC_FS = `
uniform float uT; uniform float uFade; varying vec2 vUv; varying float vI; varying float vSeed;
${NOISE}
void main(){
  float t = floor(uT * 19.), v = vUv.y, x = vUv.x, s = sin(v * 3.14159);
  // 弧柱：抖動的白熱弧芯＋一條游走的細弧絲，外圍很窄的藍紫光
  float b1 = ((vn(vec2(v * 4. + t * 1.7, vSeed)) - .5) * .5 + (vn(vec2(v * 13. + t * 3.1, vSeed + 2.)) - .5) * .2) * s;
  float b2 = ((vn(vec2(v * 5. - t * 2.3, vSeed + 9.)) - .5) * 1.1 + (vn(vec2(v * 17. + t, vSeed)) - .5) * .25) * s;
  float thick = .7 + .7 * vn(vec2(v * 8. - uT * 23., vSeed + t)) + smoothstep(.6, 1., v) * .5;
  float d = abs(x - b1) / thick;
  float core = 1. - smoothstep(.09, .19, d), strand = exp(-pow((x - b2) / .045, 2.)) * s;
  float halo = exp(-pow(d / .36, 2.)) * (.55 + .9 * vn(vec2(x * 7. + t, v * 6. - uT * 15.)));
  float root = exp(-pow(x / .5, 2.) - pow((v - .76) / .07, 2.)) * (.6 + .8 * vn(vec2(x * 11. + t, v * 9.)));
  float ends = smoothstep(0., .1, v) * smoothstep(.93, .76, v), side = 1. - smoothstep(.75, .98, abs(x)), k = min(vI * 1.15, 1.2) * side * uFade;
  float white = max(max(core, strand * .85) * ends, root);
  vec3 col = white * vec3(10., 11.5, 13.) + halo * ends * (1. - white) * vec3(.3, .38, 2.4);
  float al = clamp(white + halo * ends * .6, 0., 1.);
  gl_FragColor = vec4(col * k, al * min(k, 1.));${END}
}`
export function Arcs({ st }: { st: Melt }) {
  const fade = useFade(), g = useDisposed(() => quads(3), [])
  const m = useDisposed(() => premul(new THREE.ShaderMaterial({ vertexShader: ARC_VS, fragmentShader: ARC_FS, side: THREE.DoubleSide, uniforms: { uTop: { value: [0, 1, 2].map(() => new THREE.Vector4()) }, uBot: { value: [0, 0, 0] }, uT: { value: 0 }, uFade: { value: 1 } } })), [])
  const ref = useRef<THREE.Mesh>(null)
  useFrame(() => {
    const u = m.uniforms; u.uT.value = st.t; u.uFade.value = fade
    for (let i = 0; i < 3; i++) { (u.uTop.value as THREE.Vector4[])[i].set(POSTS[i][0], st.tip[i], POSTS[i][1], st.arc[i]); u.uBot.value[i] = st.surf[i] }
    ref.current!.visible = st.power > .01
  })
  return <mesh ref={ref} geometry={g} material={m} frustumCulled={false} raycast={none} renderOrder={3} />
}

/* ================= 光暈 ================= */
export type Glow = { p: THREE.Vector3; r: number; color: THREE.Color; k: number; cover: number; flat?: number }
const GLOW_VS = `
attribute float aId; uniform vec4 uAt[6]; uniform vec4 uCol[6]; uniform float uFlat[6]; varying vec2 vUv; varying vec4 vCol;
void main(){
  int i = int(aId); vCol = uCol[i];
  vec4 mv = modelViewMatrix * vec4(uAt[i].xyz, 1.); float r = uAt[i].w;
  vUv = vec2(position.x, position.y * 2. - 1.);
  mv.xyz += normalize(-mv.xyz) * min(r * .7, 1.3);
  mv.xy += vUv * r * vec2(1., uFlat[i]);
  gl_Position = projectionMatrix * mv;
}`
const GLOW_FS = `
uniform float uFade; varying vec2 vUv; varying vec4 vCol;
void main(){
  float d = length(vUv); if (d > 1.) discard;
  float a = pow(1. - d, 2.2);
  gl_FragColor = vec4(vCol.rgb * a * uFade, vCol.a * a * uFade);${END}
}`
/** 最多 6 團柔光（1 個 draw call）。每影格由 update 改內容 */
export function Glows({ update }: { update: (g: Glow[]) => void }) {
  const fade = useFade(), g = useDisposed(() => quads(6), [])
  const list = useMemo<Glow[]>(() => Array.from({ length: 6 }, () => ({ p: new THREE.Vector3(), r: 1, color: new THREE.Color(), k: 0, cover: 0 })), [])
  const m = useDisposed(() => premul(new THREE.ShaderMaterial({ vertexShader: GLOW_VS, fragmentShader: GLOW_FS, uniforms: { uAt: { value: list.map(() => new THREE.Vector4()) }, uCol: { value: list.map(() => new THREE.Vector4()) }, uFlat: { value: list.map(() => 1) }, uFade: { value: 1 } } })), [list])
  useFrame(() => {
    update(list); const u = m.uniforms; u.uFade.value = fade
    list.forEach((o, i) => { (u.uAt.value as THREE.Vector4[])[i].set(o.p.x, o.p.y, o.p.z, o.r); (u.uCol.value as THREE.Vector4[])[i].set(o.color.r * o.k, o.color.g * o.k, o.color.b * o.k, o.cover); u.uFlat.value[i] = o.flat ?? 1 })
  })
  return <mesh geometry={g} material={m} frustumCulled={false} raycast={none} renderOrder={4} />
}
/** 電弧三團＋熔池上方一團暖光 */
export function ArcGlows({ st }: { st: Melt }) {
  return <Glows update={list => {
    for (let i = 0; i < 3; i++) { const o = list[i]; o.p.set(POSTS[i][0], st.surf[i] + .08, POSTS[i][1]); o.r = .58 + .1 * st.arc[i]; o.color.setRGB(1.25, 1.05, 1.35); o.k = .55 * st.arc[i]; o.cover = .2 * st.arc[i] }
    const h = ss(.1, .9, st.y), o = list[3]; o.p.set(0, st.y + .55, 0); o.r = 3.3; o.flat = .62; o.color.setRGB(1, .34, .04); o.k = .14 * h + .05 * st.power; o.cover = .09 * h
  }} />
}

/* ================= 火花 ================= */
const SPARK_VS = `
attribute float aId; attribute vec4 aSeed; uniform vec4 uEm[4]; uniform float uFloor[4]; uniform float uT;
varying vec2 vUv; varying float vHeat; varying float vA;
${NOISE}
void main(){
  int i = int(mod(aId, 4.)); vec4 em = uEm[i];
  float life = .35 + aSeed.y * .75, c = uT / life + aSeed.x, phase = fract(c), age = phase * life, gen = floor(c);
  float r1 = h21(vec2(aId, gen)), r2 = h21(vec2(gen, aId + 17.)), r3 = h21(vec2(aId + 31., gen * 1.7));
  float an = r1 * 6.2832, side = .6 + r2 * r2 * 3.6, up = 1.2 + r3 * r3 * 4.6;
  if (i == 3) { side *= .55; up *= .7; }
  vec3 v = vec3(cos(an) * side, up, sin(an) * side), p0 = em.xyz + vec3(cos(an), 0., sin(an)) * .08;
  float a0 = max(age - .055, 0.);
  vec3 head = p0 + v * age + vec3(0., -4.9 * age * age, 0.), tail = p0 + v * a0 + vec3(0., -4.9 * a0 * a0, 0.);
  vec4 h = modelViewMatrix * vec4(head, 1.), t = modelViewMatrix * vec4(tail, 1.);
  vec2 dir = h.xy - t.xy; float len = length(dir); dir = len > 1e-4 ? dir / len : vec2(0., 1.);
  vec4 mv = mix(t, h, position.y);
  float wid = (.011 + .013 * aSeed.z) * (1. - .45 * phase);
  mv.xy += vec2(-dir.y, dir.x) * position.x * wid + dir * (position.y * 2. - 1.) * wid;
  vUv = vec2(position.x, position.y); vHeat = .99 - phase * .46;
  // 只讓一部分火花亮著，數量跟功率走
  vA = step(aSeed.w, em.w) * smoothstep(.02, .16, age) * (1. - smoothstep(.65, 1., phase)) * step(uFloor[i] - .05, head.y);
  gl_Position = projectionMatrix * mv;
}`
const SPARK_FS = `
uniform float uFade; varying vec2 vUv; varying float vHeat; varying float vA;
${RAMP}
void main(){
  float s = (1. - vUv.x * vUv.x) * (.35 + .65 * vUv.y), a = s * vA * uFade;
  if (a < .01) discard;
  gl_FragColor = vec4(ramp(vHeat) * a * 1.25, min(a * 1.3, 1.));${END}
}`
/** 火花：三支電弧各一組，加上鋼流落點一組（splash，回傳強度並寫入座標，爐缸座標系） */
export function Sparks({ st, splash }: { st: Melt; splash?: (out: THREE.Vector3) => number }) {
  const fade = useFade(), g = useDisposed(() => quads(520, 11), [])
  const m = useDisposed(() => premul(new THREE.ShaderMaterial({ vertexShader: SPARK_VS, fragmentShader: SPARK_FS, side: THREE.DoubleSide, uniforms: { uEm: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, uFloor: { value: [0, 0, 0, 0] }, uT: { value: 0 }, uFade: { value: 1 } } })), [])
  const tmp = useMemo(() => new THREE.Vector3(), [])
  useFrame(() => {
    const u = m.uniforms; u.uT.value = st.t; u.uFade.value = fade
    const em = u.uEm.value as THREE.Vector4[]
    for (let i = 0; i < 3; i++) { em[i].set(POSTS[i][0], st.surf[i] + .03, POSTS[i][1], st.arc[i] * .9); u.uFloor.value[i] = st.y }
    const k = splash ? splash(tmp) : 0; em[3].set(tmp.x, tmp.y, tmp.z, k); u.uFloor.value[3] = tmp.y
  })
  return <mesh geometry={g} material={m} frustumCulled={false} raycast={none} renderOrder={5} />
}

/* ================= 煙塵 ================= */
const FUME_VS = `
attribute float aId; attribute vec4 aSeed; uniform float uT; uniform float uY; uniform float uRise; uniform vec2 uOut;
varying vec2 vUv; varying float vPh; varying float vSeed;
void main(){
  float phase = fract(uT * (.11 + .06 * aSeed.y) + aSeed.x);
  float an = aSeed.z * 6.2832, r = sqrt(aSeed.w) * 1.9;
  vec3 p = vec3(cos(an) * r, uY + .9 + phase * uRise, sin(an) * r);
  p.xz = mix(p.xz, uOut, phase * phase * .8); p.x += sin(phase * 5. + aSeed.y * 9.) * .3 * phase;
  vec4 mv = modelViewMatrix * vec4(p, 1.);
  float s = .3 + phase * .7, c = cos(an + phase), sn = sin(an + phase);
  vec2 q = vec2(position.x, position.y * 2. - 1.);
  mv.xy += mat2(c, sn, -sn, c) * q * s;
  vUv = q; vPh = phase; vSeed = aSeed.y * 31.;
  gl_Position = projectionMatrix * mv;
}`
const FUME_FS = `
uniform float uK; uniform float uFade; varying vec2 vUv; varying float vPh; varying float vSeed;
${NOISE}
void main(){
  float d = length(vUv), n = fbm(vUv * 2.6 + vSeed + vPh * 2.);
  float a = smoothstep(1., .2, d + (n - .5) * 1.3) * smoothstep(0., .14, vPh) * (1. - smoothstep(.6, 1., vPh)) * uK * uFade;
  vec3 col = mix(vec3(.5, .17, .05), vec3(.085, .06, .048), smoothstep(0., .45, vPh)) * (.7 + .7 * n);
  gl_FragColor = vec4(col * a, a);${END}
}`
/** 爐內煙塵：從液面升起、往集塵孔（out：x,z）收攏 */
export function Fumes({ st, rise = 2.2, out = [.87, -1.52] }: { st: Melt; rise?: number; out?: [number, number] }) {
  const fade = useFade(), g = useDisposed(() => quads(46, 23), [])
  const m = useDisposed(() => premul(new THREE.ShaderMaterial({ vertexShader: FUME_VS, fragmentShader: FUME_FS, side: THREE.DoubleSide, uniforms: { uT: { value: 0 }, uY: { value: 1 }, uRise: { value: 2 }, uOut: { value: new THREE.Vector2(...out) }, uK: { value: .2 }, uFade: { value: 1 } } })), [])
  useFrame(() => { const u = m.uniforms; u.uT.value = st.t; u.uY.value = Math.max(st.y, st.surf[0] - .5); u.uRise.value = rise; u.uK.value = Math.max(.34 * st.power * (1 - ss(.1, .5, st.lift)), .12 * ss(.3, .9, st.y), .3 * st.jet); u.uFade.value = fade })
  return <mesh geometry={g} material={m} frustumCulled={false} raycast={none} renderOrder={2} />
}

/* ================= 噴槍射流 ================= */
const JET_VS = `
attribute float aId; uniform vec3 uFrom[2]; uniform vec3 uTo[2];
varying vec2 vUv; varying float vId;
void main(){
  int i = int(aId); vec3 p = mix(uFrom[i], uTo[i], position.y);
  vec4 w = modelMatrix * vec4(p, 1.), a = modelMatrix * vec4(uFrom[i], 1.), b = modelMatrix * vec4(uTo[i], 1.);
  vec3 side = normalize(cross(b.xyz - a.xyz, cameraPosition - w.xyz));
  w.xyz += side * position.x * mix(.07, aId < .5 ? .3 : .34, position.y);
  vUv = position.xy; vId = aId;
  gl_Position = projectionMatrix * viewMatrix * w;
}`
const JET_FS = `
uniform float uT; uniform float uK; uniform float uFade; varying vec2 vUv; varying float vId;
${NOISE}${RAMP}
void main(){
  float x = abs(vUv.x), v = vUv.y, k = uK * uFade * smoothstep(0., .04, v);
  if (vId < .5) {
    // 氧氣射流：噴口白熱，往熔池散成橘焰
    float n = fbm(vec2(vUv.x * 3., v * 7. - uT * 16.));
    float a = smoothstep(1., .2, x + (n - .5) * .9) * k * (1. - .35 * v);
    gl_FragColor = vec4(ramp(.99 - .3 * v + (n - .5) * .2) * a, a * .9);
  } else {
    // 碳粉：暗色顆粒束
    float n = vn(vec2(vUv.x * 26., v * 62. - uT * 44.));
    float a = smoothstep(.42, .85, n) * smoothstep(1., .1, x) * k * .9;
    gl_FragColor = vec4(vec3(.02, .016, .014) * a, a);
  }${END}
}`
/** 兩道射流：氧槍（0）與碳粉噴槍（1），from／to 為爐缸座標，強度讀 st.jet */
export function Jets({ st, from, to }: { st: Melt; from: [V3, V3]; to: [V3, V3] }) {
  const fade = useFade(), g = useDisposed(() => quads(2), [])
  const m = useDisposed(() => premul(new THREE.ShaderMaterial({ vertexShader: JET_VS, fragmentShader: JET_FS, side: THREE.DoubleSide, uniforms: { uFrom: { value: from.map(v => new THREE.Vector3(...v)) }, uTo: { value: to.map(v => new THREE.Vector3(...v)) }, uT: { value: 0 }, uK: { value: 0 }, uFade: { value: 1 } } })), [])
  const ref = useRef<THREE.Mesh>(null)
  useFrame(() => { const u = m.uniforms; u.uT.value = st.t; u.uK.value = st.jet; u.uFade.value = fade; (u.uTo.value as THREE.Vector3[]).forEach((v, i) => v.y = Math.max(st.y, to[i][1])); ref.current!.visible = st.jet > .01 })
  return <mesh ref={ref} geometry={g} material={m} frustumCulled={false} raycast={none} renderOrder={3} />
}

/* ================= 出鋼流 ================= */
const TAP_VS = `
uniform vec3 uFrom; uniform vec3 uTo; uniform float uT; uniform float uHead; uniform float uR;
varying vec2 vUv; varying vec3 vN; varying vec3 vV;
${NOISE}
vec3 path(float s){ return vec3(mix(uFrom.x, uTo.x, s), mix(uFrom.y, uTo.y, s * (.3 + .7 * s)), mix(uFrom.z, uTo.z, s)); }
void main(){
  float s = (1. - uv.y) * uHead, a = uv.x * 6.2832;
  // 擾動往下流，越往下越不穩，也因加速而變細
  float wave = vn(vec2(s * 13. - uT * 17., cos(a) * 1.3)) - .5;
  float r = uR * (1. - .38 * s) * (1. + wave * (.22 + .6 * s)) * step(.001, uHead);
  vec3 c = path(s); c.x += (vn(vec2(s * 5. - uT * 9., 1.7)) - .5) * .09 * s; c.z += (vn(vec2(s * 5. - uT * 9., 8.1)) - .5) * .09 * s;
  vec3 T = normalize(path(s + .02) - path(s)), X = normalize(cross(T, vec3(0., 0., 1.))), Z = cross(X, T);
  vec3 n = X * cos(a) + Z * sin(a);
  vec4 mv = modelViewMatrix * vec4(c + n * r, 1.);
  vUv = vec2(uv.x, s); vN = normalize(normalMatrix * n); vV = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}`
const TAP_FS = `
uniform float uT; uniform float uFade; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
${NOISE}${RAMP}
void main(){
  float f = abs(dot(normalize(vN), normalize(vV)));
  float streak = vn(vec2(vUv.x * 14., vUv.y * 9. - uT * 14.)) * .6 + vn(vec2(vUv.x * 31., vUv.y * 22. - uT * 31.)) * .4;
  float T = .76 + .18 * f + (streak - .5) * .22 - .03 * vUv.y;
  gl_FragColor = vec4(ramp(T), uFade);${END}
}`
/** 鋼流：from 出鋼口（傳 Vector3 可每影格移動）、to 落點（y 會跟著 st.ladle 更新，floorY＝桶內底高度） */
export function TapStream({ st, from, to, floorY }: { st: Melt; from: V3 | THREE.Vector3; to: V3; floorY: number }) {
  const dim = useContext(Ctx) === 'dim'
  const g = useDisposed(() => new THREE.CylinderGeometry(1, 1, 1, 14, 48, true), [])
  const m = useDisposed(() => new THREE.ShaderMaterial({ vertexShader: TAP_VS, fragmentShader: TAP_FS, transparent: dim, depthWrite: !dim, uniforms: { uFrom: { value: new THREE.Vector3() }, uTo: { value: new THREE.Vector3() }, uT: { value: 0 }, uHead: { value: 0 }, uR: { value: .12 }, uFade: { value: dim ? .12 : 1 } } }), [dim])
  const ref = useRef<THREE.Mesh>(null)
  useFrame(() => {
    const u = m.uniforms; u.uT.value = st.t; u.uHead.value = ss(0, .5, st.flow); u.uR.value = .155 * (.35 + .65 * ss(0, 1, st.flow))
    if (Array.isArray(from)) u.uFrom.value.set(...from); else u.uFrom.value.copy(from); u.uTo.value.set(to[0], floorY + st.ladle, to[2]); ref.current!.visible = st.flow > .005
  })
  return <mesh ref={ref} geometry={g} material={m} frustumCulled={false} raycast={none} />
}
