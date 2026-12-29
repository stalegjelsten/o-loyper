/**
 * Tegner kartet av trekantene i karttrekanter.ts, som et eget lag i MapLibre.
 *
 * MapLibre har fortsatt kameraet, bakgrunnskartene, postene og sporene; bare
 * selve o-kartet er byttet ut. Trekantene lastes opp til skjermkortet én gang.
 * For hvert bilde regnes det ut hvor kartet står, og hvert fargelag tegnes med
 * ett kall per slag, bare med rutene som synes.
 */
import type { CustomLayerInterface, CustomTerrainRenderInput, Map as MapLibreMap } from 'maplibre-gl'
import { mmToSynth, synthToMm, type MapCrs } from './geo'
import { TETT_SKJERM } from './karttegner'
import {
  FYLL,
  GROV_FYLL,
  GROV_STREK,
  HJØRNEBYTE,
  KANT,
  RUND,
  STREK,
  objektbiter,
  type Geometribit,
  type Geometrilag,
  type Kartgeometri,
} from './karttrekanter'

/** Plassen til laget i stilen: et tomt lag det nye legges rett under. */
export const KARTPLASS = 'kart-plass'
/** Id-en til laget som tegner kartet. */
export const KARTLAG = 'kart-tegnet'

/** Piksler per millimeter før de runde endene på tynne streker tegnes. */
const RUNDT_FRA = 14
/** Under så mange piksler per millimeter er kartet en oversikt, og de grove formene holder. */
const GROVT_UNDER = 5

const HJØRNEPROGRAM = `#version 300 es
layout(location = 0) in vec2 plass;
layout(location = 1) in ivec2 pakket;
uniform vec2 midt;     // midten av skjermen, i mm fra origo i kartet
uniform mat2 tilSkjerm;
uniform float px;      // piksler per mm
uniform bool kant;
out highp float v;
void main() {
  int side = (pakket.x & 1) | ((pakket.y & 1) << 1);
  vec2 f = vec2(pakket >> 1) * 0.002;
  v = 0.0;
  if (side == 1 || side == 2) {
    v = side == 1 ? 1.0 : -1.0;
    // En halv piksel utenfor kanten, der dekningen er null.
    float l = max(length(f), 1e-4);
    f *= kant ? 0.5 / px : 1.0 + 0.5 / (l * px);
  }
  gl_Position = vec4(tilSkjerm * (plass - midt + f), 0.0, 1.0);
}`

const FYLLPROGRAM = `#version 300 es
precision mediump float;
uniform vec4 farge;
out vec4 ut;
void main() { ut = farge; }`

/** Dekningen går fra én til null over den siste pikselen av streken. */
const STREKPROGRAM = `#version 300 es
precision highp float;
uniform vec4 farge;
in highp float v;
out vec4 ut;
void main() {
  float bratt = max(length(vec2(dFdx(v), dFdy(v))), 1e-5);
  ut = farge * clamp((1.0 - abs(v)) / bratt, 0.0, 1.0);
}`

interface Program {
  program: WebGLProgram
  midt: WebGLUniformLocation | null
  tilSkjerm: WebGLUniformLocation | null
  px: WebGLUniformLocation | null
  kant: WebGLUniformLocation | null
  farge: WebGLUniformLocation | null
}

function lagProgram(gl: WebGL2RenderingContext, hjørner: string, piksler: string): Program {
  const program = gl.createProgram()!
  for (const [slag, kilde] of [
    [gl.VERTEX_SHADER, hjørner],
    [gl.FRAGMENT_SHADER, piksler],
  ] as const) {
    const del = gl.createShader(slag)!
    gl.shaderSource(del, kilde)
    gl.compileShader(del)
    gl.attachShader(program, del)
    gl.deleteShader(del)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) {
    throw new Error(`Karttegneren kunne ikke startes: ${gl.getProgramInfoLog(program) ?? ''}`)
  }
  const plass = (navn: string) => gl.getUniformLocation(program, navn)
  return {
    program,
    midt: plass('midt'),
    tilSkjerm: plass('tilSkjerm'),
    px: plass('px'),
    kant: plass('kant'),
    farge: plass('farge'),
  }
}

/** Hvor kartet står på skjermen. */
export interface Kartplassering {
  /** Midten av skjermen, i millimeter fra origo i geometrien. */
  midt: [number, number]
  /** Fra millimeter til skjermrommet i WebGL (kolonnevis). */
  tilSkjerm: [number, number, number, number]
  /** Fysiske piksler per millimeter. */
  px: number
  /** Det som synes, i millimeter fra origo: [minX, minY, maxX, maxY]. */
  synlig: [number, number, number, number]
}

/**
 * Regner ut plasseringen av tre punkter rundt midten av skjermen. Midten
 * rundes av til float32 først, slik skyggeleggeren ser den, så kartet ikke
 * skjelver når man er zoomet langt inn.
 */
export function finnPlassering(
  map: Pick<MapLibreMap, 'getCenter' | 'project' | 'getContainer'>,
  crs: MapCrs,
  origo: [number, number],
  pikseltetthet: number,
): Kartplassering | null {
  const { clientWidth: b, clientHeight: h } = map.getContainer()
  if (b === 0 || h === 0) return null
  const senter = map.getCenter()
  return plasser(b, h, [senter.lng, senter.lat], (lonLat) => map.project(lonLat), crs, origo, pikseltetthet)
}

/**
 * Plasseringen i en flis av terrenget (z/x/y i webmercator), når kartet
 * draperes over det i 3D: flisa er da skjermen, nord opp.
 */
export function finnFlisplassering(
  flis: { z: number; x: number; y: number },
  piksler: number,
  crs: MapCrs,
  origo: [number, number],
): Kartplassering | null {
  const n = 2 ** flis.z
  const midt: [number, number] = [
    ((flis.x + 0.5) / n) * 360 - 180,
    (Math.atan(Math.sinh(Math.PI * (1 - (2 * (flis.y + 0.5)) / n))) * 180) / Math.PI,
  ]
  const på = ([lon, lat]: [number, number]) => ({
    x: (((lon + 180) / 360) * n - flis.x) * piksler,
    y: (((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n - flis.y) * piksler,
  })
  return plasser(piksler, piksler, midt, på, crs, origo, 1)
}

function plasser(
  b: number,
  h: number,
  senter: [number, number],
  tilPiksler: (lonLat: [number, number]) => { x: number; y: number },
  crs: MapCrs,
  origo: [number, number],
  pikseltetthet: number,
): Kartplassering | null {
  const [sx, sy] = synthToMm(senter[0], senter[1], crs)
  const mx = Math.fround(sx - origo[0])
  const my = Math.fround(sy - origo[1])
  const steg = 10
  const på = (x: number, y: number) => tilPiksler(mmToSynth(x + origo[0], y + origo[1], crs))
  const o = på(mx, my)
  const x = på(mx + steg, my)
  const y = på(mx, my + steg)
  const ax = (x.x - o.x) / steg
  const ay = (x.y - o.y) / steg
  const bx = (y.x - o.x) / steg
  const by = (y.y - o.y) / steg
  const det = ax * by - ay * bx
  if (!Number.isFinite(det) || det === 0) return null
  // Midten av kartet er ikke midten av lerretet når det er luft (padding) på
  // én side. Da flyttes midten dit lerretet har sin, i kartets millimeter.
  const tilMm = (px: number, py: number): [number, number] => {
    const u = px - o.x
    const v = py - o.y
    return [mx + (u * by - v * bx) / det, my + (v * ax - u * ay) / det]
  }
  const [cx, cy] = tilMm(b / 2, h / 2)
  const hjørner = [tilMm(0, 0), tilMm(b, 0), tilMm(0, h), tilMm(b, h)]
  return {
    midt: [Math.fround(cx), Math.fround(cy)],
    tilSkjerm: [(2 * ax) / b, (-2 * ay) / h, (2 * bx) / b, (-2 * by) / h],
    px: Math.sqrt(Math.abs(det)) * pikseltetthet,
    synlig: [
      Math.min(...hjørner.map((p) => p[0])),
      Math.min(...hjørner.map((p) => p[1])),
      Math.max(...hjørner.map((p) => p[0])),
      Math.max(...hjørner.map((p) => p[1])),
    ],
  }
}

/** Bitene som skal tegnes, slått sammen der de ligger etter hverandre. */
export function velgBiter(
  biter: Geometribit[],
  slag: number,
  synlig: [number, number, number, number],
  antall: number[],
  fra: number[],
): void {
  antall.length = 0
  fra.length = 0
  let slutt = -1
  for (const b of biter) {
    if (b.slag !== slag) continue
    const k = b.boks
    if (k[0] > synlig[2] || k[2] < synlig[0] || k[1] > synlig[3] || k[3] < synlig[1]) continue
    if (b.fra === slutt) antall[antall.length - 1]! += b.antall
    else {
      antall.push(b.antall)
      fra.push(b.fra * 4)
    }
    slutt = b.fra + b.antall
  }
}

interface FlereKall {
  multiDrawElementsWEBGL(
    slag: number,
    antall: Int32List,
    antallFra: number,
    type: number,
    fra: Int32List,
    fraFra: number,
    kall: number,
  ): void
}

/** En geometri lastet opp til skjermkortet. */
class Opplastet {
  readonly vao: WebGLVertexArrayObject | null
  private readonly hjørner: WebGLBuffer | null
  private readonly indekser: WebGLBuffer | null

  constructor(
    private readonly gl: WebGL2RenderingContext,
    readonly geometri: Kartgeometri,
  ) {
    this.vao = gl.createVertexArray()
    gl.bindVertexArray(this.vao)
    this.hjørner = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, this.hjørner)
    gl.bufferData(gl.ARRAY_BUFFER, geometri.hjørner, gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, HJØRNEBYTE, 0)
    gl.enableVertexAttribArray(1)
    gl.vertexAttribIPointer(1, 2, gl.SHORT, HJØRNEBYTE, 8)
    this.indekser = gl.createBuffer()
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.indekser)
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geometri.indekser, gl.STATIC_DRAW)
    gl.bindVertexArray(null)
  }

  /** Skriver over indeksene til et objekt: med nuller når det skjules, ellers med sine egne. */
  settSynlig(objekt: number, synlig: boolean): void {
    const { gl } = this
    gl.bindVertexArray(this.vao)
    for (const [fra, antall] of objektbiter(this.geometri, objekt)) {
      gl.bufferSubData(
        gl.ELEMENT_ARRAY_BUFFER,
        fra * 4,
        synlig ? new Uint32Array(this.geometri.indekser, fra * 4, antall) : new Uint32Array(antall),
      )
    }
    gl.bindVertexArray(null)
  }

  slett(): void {
    this.gl.deleteVertexArray(this.vao)
    this.gl.deleteBuffer(this.hjørner)
    this.gl.deleteBuffer(this.indekser)
  }
}

const TONEHJØRNER = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`

const TONEPIKSLER = `#version 300 es
precision mediump float;
uniform sampler2D kartet;
uniform float dekkevne;
out vec4 ut;
void main() { ut = texelFetch(kartet, ivec2(gl_FragCoord.xy), 0) * dekkevne; }`

/**
 * Bildet kartet tegnes i når det skal tones ned: hele kartet samlet, så det som
 * ligger under i kartet, ikke skinner gjennom det som ligger over.
 */
class Tonebilde {
  private readonly program: WebGLProgram
  private readonly dekkevne: WebGLUniformLocation | null
  private readonly vao: WebGLVertexArrayObject | null
  private readonly bilde: WebGLTexture | null
  private readonly ramme: WebGLFramebuffer | null
  private størrelse = ''

  constructor(private readonly gl: WebGL2RenderingContext) {
    this.program = lagProgram(gl, TONEHJØRNER, TONEPIKSLER).program
    this.dekkevne = gl.getUniformLocation(this.program, 'dekkevne')
    this.vao = gl.createVertexArray()
    this.bilde = gl.createTexture()
    this.ramme = gl.createFramebuffer()
  }

  begynn(): void {
    const { gl } = this
    const b = gl.drawingBufferWidth
    const h = gl.drawingBufferHeight
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.bilde)
    if (this.størrelse !== `${b}x${h}`) {
      this.størrelse = `${b}x${h}`
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, b, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.ramme)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.bilde, 0)
    gl.viewport(0, 0, b, h)
    gl.disable(gl.SCISSOR_TEST)
    gl.colorMask(true, true, true, true)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
  }

  slutt(dekkevne: number): void {
    const { gl } = this
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.useProgram(this.program)
    gl.bindVertexArray(this.vao)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.bilde)
    gl.uniform1f(this.dekkevne, dekkevne)
    gl.enable(gl.BLEND)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.bindVertexArray(null)
  }

  slett(): void {
    const { gl } = this
    gl.deleteProgram(this.program)
    gl.deleteVertexArray(this.vao)
    gl.deleteTexture(this.bilde)
    gl.deleteFramebuffer(this.ramme)
  }
}

const lagene = new WeakMap<MapLibreMap, Karttegnelag>()

/** Laget som tegner kartet i `map`, når den raske tegneren er i bruk der. */
export function karttegnelaget(map: MapLibreMap): Karttegnelag | undefined {
  return lagene.get(map)
}

/**
 * Laget som tegner kartet. Ett per kart, siden bufferne hører til skjermbildet.
 *
 * Det som endres mens kartet står — objekter som skjules, utkastet i
 * kartredigereren, dekkevnen — huskes her og tas i bruk i neste `render`:
 * utenfor den er det MapLibre som eier tilstanden i WebGL.
 */
export class Karttegnelag implements CustomLayerInterface {
  readonly id = KARTLAG
  readonly type = 'custom' as const
  readonly renderingMode = '2d' as const
  private map: MapLibreMap | null = null
  private fyll: Program | null = null
  private strek: Program | null = null
  private grunnkart: Opplastet | null = null
  private utkast: Opplastet | null = null
  private tone: Tonebilde | null = null
  private flere: FlereKall | null = null
  /** Objektene som er skjult på skjermkortet nå, og de som skal være det. */
  private skjult = new Set<number>()
  private skalSkjules: ReadonlySet<number> = new Set()
  private nyttUtkast: Kartgeometri | null = null
  private dekkevne = 1
  /** Telles opp når det som tegnes, er endret, så flisene i 3D tegnes på nytt. */
  terrainTileRevision = 0
  private readonly antall: number[] = []
  private readonly fra: number[] = []

  constructor(
    private readonly geometri: Kartgeometri,
    private readonly crs: MapCrs,
  ) {}

  /** Objektene i kartfila som ikke skal vises, fordi de er slettet eller endret. */
  settSkjulte(objekter: Iterable<number>): void {
    this.skalSkjules = new Set(objekter)
    this.terrainTileRevision++
    this.map?.triggerRepaint()
  }

  /** Nye og endrede objekter, tegnet over grunnkartet i hvert sitt fargelag. */
  settUtkast(geometri: Kartgeometri | null): void {
    this.nyttUtkast = geometri && geometri.lag.length > 0 ? geometri : null
    this.terrainTileRevision++
    this.map?.triggerRepaint()
  }

  /** Hvor mye kartet dekker det som ligger under, fra 0 til 1. */
  settDekkevne(k: number): void {
    if (k === this.dekkevne) return
    this.dekkevne = k
    this.map?.triggerRepaint()
  }

  onAdd(map: MapLibreMap, kontekst: WebGLRenderingContext | WebGL2RenderingContext): void {
    const gl = kontekst as WebGL2RenderingContext
    this.map = map
    this.fyll = lagProgram(gl, HJØRNEPROGRAM, FYLLPROGRAM)
    this.strek = lagProgram(gl, HJØRNEPROGRAM, STREKPROGRAM)
    this.flere = gl.getExtension('WEBGL_multi_draw') as FlereKall | null
    // Feil fra før hører ikke til oss.
    while (gl.getError() !== gl.NO_ERROR && !gl.isContextLost());
    this.grunnkart = new Opplastet(gl, this.geometri)
    if (gl.getError() === gl.OUT_OF_MEMORY) {
      throw new Error('Skjermkortet har ikke plass til kartet.')
    }
    this.skjult = new Set()
    lagene.set(map, this)
  }

  /** Tar i bruk det som er endret siden forrige bilde. */
  private oppdater(gl: WebGL2RenderingContext): void {
    const ny = this.nyttUtkast
    if ((this.utkast?.geometri ?? null) !== ny) {
      this.utkast?.slett()
      this.utkast = ny ? new Opplastet(gl, ny) : null
    }
    for (const o of this.skjult) {
      if (this.skalSkjules.has(o)) continue
      this.grunnkart!.settSynlig(o, true)
      this.skjult.delete(o)
    }
    for (const o of this.skalSkjules) {
      if (this.skjult.has(o)) continue
      this.grunnkart!.settSynlig(o, false)
      this.skjult.add(o)
    }
  }

  render(kontekst: WebGLRenderingContext | WebGL2RenderingContext): void {
    const gl = kontekst as WebGL2RenderingContext
    const { map, fyll, strek, grunnkart } = this
    if (!map || !fyll || !strek || !grunnkart) return
    this.oppdater(gl)
    if (this.dekkevne <= 0) return
    const lerret = map.getCanvas()
    const tetthet = lerret.width / Math.max(1, lerret.clientWidth)
    const p = finnPlassering(map, this.crs, this.geometri.midt, tetthet)
    if (!p) return

    // Dybdetesten står slik MapLibre har satt den for laget. Heldekkende flater
    // over kartet, som det hvite rundt et arbeidsområde, tegnes før laget her, og
    // bare dybden holder dem øverst.
    gl.disable(gl.STENCIL_TEST)
    gl.disable(gl.CULL_FACE)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    const tones = this.dekkevne < 1
    if (tones) (this.tone ??= new Tonebilde(gl)).begynn()
    this.tegn(gl, p, tetthet)
    if (tones) this.tone!.slutt(this.dekkevne)
  }

  /**
   * Med terreng (avspillingen i 3D, `useTerreng`) tegnes kartet i fliser som MapLibre legger
   * over bakken, sammen med lagene rundt. Da er det alltid fullt dekkende.
   */
  renderToTerrainTile(gl: WebGL2RenderingContext, { tileID, width }: CustomTerrainRenderInput): void {
    if (!this.map || !this.grunnkart) return
    this.oppdater(gl)
    const p = finnFlisplassering(tileID.canonical, width, this.crs, this.geometri.midt)
    if (!p) return
    gl.disable(gl.DEPTH_TEST)
    gl.disable(gl.STENCIL_TEST)
    gl.disable(gl.CULL_FACE)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    this.tegn(gl, p, 1)
  }

  /** Tegner kartet slik `p` sier. `tetthet` er skjermens: på en tett skjerm trengs ikke kantene. */
  private tegn(gl: WebGL2RenderingContext, p: Kartplassering, tetthet: number): void {
    const [fyll, strek, grunnkart] = [this.fyll!, this.strek!, this.grunnkart!]
    for (const q of [fyll, strek]) {
      gl.useProgram(q.program)
      gl.uniformMatrix2fv(q.tilSkjerm, false, p.tilSkjerm)
      gl.uniform1f(q.px, p.px)
      gl.uniform1i(q.kant, 0)
    }
    const slag: number[] =
      p.px < GROVT_UNDER
        ? [GROV_FYLL, GROV_STREK]
        : [
            FYLL,
            ...(tetthet < TETT_SKJERM ? [KANT] : []),
            STREK,
            ...(p.px >= RUNDT_FRA ? [RUND] : []),
          ]
    for (const { kilde, lag } of flettetEtterFarge(grunnkart, this.utkast)) {
      this.tegnLag(gl, fyll, strek, kilde, lag, slag, p)
    }
    gl.enable(gl.BLEND)
    gl.bindVertexArray(null)
  }

  private tegnLag(
    gl: WebGL2RenderingContext,
    fyll: Program,
    strek: Program,
    kilde: Opplastet,
    lag: Geometrilag,
    slag: readonly number[],
    p: Kartplassering,
  ): void {
    // Utkastet har sitt eget origo.
    const dx = this.geometri.midt[0] - kilde.geometri.midt[0]
    const dy = this.geometri.midt[1] - kilde.geometri.midt[1]
    const synlig: Kartplassering['synlig'] = [
      p.synlig[0] + dx,
      p.synlig[1] + dy,
      p.synlig[2] + dx,
      p.synlig[3] + dy,
    ]
    let bruker: Program | null = null
    for (const s of slag) {
      velgBiter(lag.biter, s, synlig, this.antall, this.fra)
      if (this.antall.length === 0) continue
      const q: Program = s === FYLL || s === GROV_FYLL ? fyll : strek
      if (q !== bruker) {
        bruker = q
        gl.useProgram(q.program)
        gl.bindVertexArray(kilde.vao)
        gl.uniform2f(q.midt, p.midt[0] + dx, p.midt[1] + dy)
        gl.uniform4f(q.farge, lag.farge[0], lag.farge[1], lag.farge[2], 1)
        // Flatene dekker det under, og slipper da å leses tilbake.
        if (q === fyll) gl.disable(gl.BLEND)
        else gl.enable(gl.BLEND)
      }
      if (q === strek) gl.uniform1i(q.kant, s === KANT ? 1 : 0)
      if (this.flere) {
        this.flere.multiDrawElementsWEBGL(
          gl.TRIANGLES,
          this.antall,
          0,
          gl.UNSIGNED_INT,
          this.fra,
          0,
          this.antall.length,
        )
      } else {
        for (let i = 0; i < this.antall.length; i++) {
          gl.drawElements(gl.TRIANGLES, this.antall[i]!, gl.UNSIGNED_INT, this.fra[i]!)
        }
      }
    }
  }

  onRemove(map: MapLibreMap, kontekst: WebGLRenderingContext | WebGL2RenderingContext): void {
    const gl = kontekst as WebGL2RenderingContext
    this.grunnkart?.slett()
    this.utkast?.slett()
    this.tone?.slett()
    for (const q of [this.fyll, this.strek]) if (q) gl.deleteProgram(q.program)
    this.grunnkart = null
    this.utkast = null
    this.tone = null
    this.fyll = null
    this.strek = null
    this.map = null
    lagene.delete(map)
  }
}

/**
 * Fargelagene i to geometrier i den rekkefølgen de skal tegnes: det nederste
 * først, og `over` rett etter `under` i den samme fargen.
 */
export function flettetEtterFarge<T extends { geometri: Pick<Kartgeometri, 'lag'> }>(
  under: T,
  over: T | null,
): { kilde: T; lag: Geometrilag }[] {
  const ut: { kilde: T; lag: Geometrilag }[] = []
  const nye = over?.geometri.lag ?? []
  let n = 0
  for (const lag of under.geometri.lag) {
    while (n < nye.length && nye[n]!.orden > lag.orden) ut.push({ kilde: over!, lag: nye[n++]! })
    ut.push({ kilde: under, lag })
    while (n < nye.length && nye[n]!.orden === lag.orden) ut.push({ kilde: over!, lag: nye[n++]! })
  }
  while (n < nye.length) ut.push({ kilde: over!, lag: nye[n++]! })
  return ut
}
