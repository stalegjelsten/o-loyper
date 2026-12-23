/**
 * SVG som vektorgrafikk i layouten: en logo som er skarp i alle størrelser.
 *
 * Utskriften tegnes i en arbeider, og der finnes ingen `DOMParser`. Fila leses
 * derfor her, med en liten XML-leser, til flater og streker med hver sin
 * farge — i rekkefølgen de står i fila, slik SVG tegner dem. Kurvene beholdes
 * som Bézier-kurver (`KURVE` i `Bane`), så PDF-en får dem slik de er tegnet.
 *
 * Det som leses: `path`, `rect`, `circle`, `ellipse`, `line`, `polyline` og
 * `polygon`, med `fill`, `stroke`, `stroke-width`, `stroke-linejoin`,
 * `stroke-linecap`, `fill-rule` og `transform`, også fra `style` og arvet fra
 * `g`. Tekst, bilder, gradienter, `use` og CSS-klasser tegnes ikke; da sier
 * `utelatt` fra, så brukeren kan gjøre tekst om til stier i tegneprogrammet.
 *
 * Teksten leses likevel (`tekster`), til godkjenningsmerket, der året må være
 * tekst (`lib/godkjenningsmerke.ts`). Andre bilder tegnes uten den.
 */
import { FLYTT, KURVE, LINJE, LUKK, type Bane } from './trykk/bane'

/** En affin matrise som i SVG: a, b, c, d, e, f. */
type Matrise = [number, number, number, number, number, number]

export interface Vektorform {
  /** Delbanene i viewBox-rommet, med y nedover som i SVG. */
  bane: Bane
  /** Fyllfargen som `#rrggbb`, eller ingen. */
  fyll?: string
  jevnOdde: boolean
  strek?: { farge: string; bredde: number; ende: 'butt' | 'rund'; hjørne: 'gjæret' | 'rundt' | 'skåret' }
}

/** En tekstlinje i bildet, i viewBox-rommet. */
export interface Vektortekst {
  /** Grunnlinja der teksten er forankret (`juster`), med y nedover som i SVG. */
  x: number
  y: number
  /** Dreining i radianer, med klokka på skjermen, som i SVG. */
  vinkel: number
  størrelse: number
  tekst: string
  farge: string
  fet: boolean
  kursiv: boolean
  juster: 'venstre' | 'midt' | 'høyre'
}

export interface Vektorbilde {
  /** viewBox: øvre venstre hjørne og størrelse. */
  x: number
  y: number
  bredde: number
  høyde: number
  former: Vektorform[]
  tekster: Vektortekst[]
  /** Elementer som ikke kunne tegnes, som «text» eller «linearGradient». */
  utelatt: string[]
}

interface Node {
  navn: string
  attr: Record<string, string>
  barn: Node[]
  /** Teksten i en tekstnode (`navn` er `#text`). */
  tekst?: string
}

const TEKSTNODE = '#text'

/** En enkel XML-leser: elementer, attributter og tekst. */
function lesXml(tekst: string): Node {
  const rot: Node = { navn: '#rot', attr: {}, barn: [] }
  const stabel: Node[] = [rot]
  let i = 0
  while (i < tekst.length) {
    const lt = tekst.indexOf('<', i)
    if (lt < 0) break
    if (lt > i) {
      const mellom = entiteter(tekst.slice(i, lt)).replace(/\s+/g, ' ')
      if (mellom.trim()) stabel[stabel.length - 1]!.barn.push({ navn: TEKSTNODE, attr: {}, barn: [], tekst: mellom })
    }
    if (tekst.startsWith('<!--', lt)) {
      const slutt = tekst.indexOf('-->', lt + 4)
      i = slutt < 0 ? tekst.length : slutt + 3
      continue
    }
    if (tekst.startsWith('<![CDATA[', lt)) {
      const slutt = tekst.indexOf(']]>', lt)
      i = slutt < 0 ? tekst.length : slutt + 3
      continue
    }
    if (tekst[lt + 1] === '?' || tekst[lt + 1] === '!') {
      // <?xml …?> og <!DOCTYPE …>, med en mulig intern del i hakeparenteser.
      let j = lt + 2
      let dybde = 0
      while (j < tekst.length) {
        const c = tekst[j]
        if (c === '[') dybde++
        else if (c === ']') dybde--
        else if (c === '>' && dybde <= 0) break
        j++
      }
      i = j + 1
      continue
    }
    if (tekst[lt + 1] === '/') {
      const gt = tekst.indexOf('>', lt)
      const navn = tekst.slice(lt + 2, gt < 0 ? tekst.length : gt).trim()
      // Lukk til elementet med samme navn; en feil i fila tar ikke med seg resten.
      for (let k = stabel.length - 1; k > 0; k--) {
        if (stabel[k]!.navn === navn) {
          stabel.length = k
          break
        }
      }
      i = gt < 0 ? tekst.length : gt + 1
      continue
    }
    // Et startmerke: navnet, så attributtene, med anførselstegn som kan inneholde «>».
    let j = lt + 1
    while (j < tekst.length && !/[\s/>]/.test(tekst[j]!)) j++
    const navn = tekst.slice(lt + 1, j)
    const attr: Record<string, string> = {}
    let lukket = false
    while (j < tekst.length) {
      while (j < tekst.length && /\s/.test(tekst[j]!)) j++
      const c = tekst[j]
      if (c === '>') {
        j++
        break
      }
      if (c === '/' && tekst[j + 1] === '>') {
        lukket = true
        j += 2
        break
      }
      const start = j
      while (j < tekst.length && !/[\s=/>]/.test(tekst[j]!)) j++
      const nøkkel = tekst.slice(start, j)
      while (j < tekst.length && /\s/.test(tekst[j]!)) j++
      let verdi = ''
      if (tekst[j] === '=') {
        j++
        while (j < tekst.length && /\s/.test(tekst[j]!)) j++
        const q = tekst[j]
        if (q === '"' || q === "'") {
          const slutt = tekst.indexOf(q, j + 1)
          verdi = tekst.slice(j + 1, slutt < 0 ? tekst.length : slutt)
          j = slutt < 0 ? tekst.length : slutt + 1
        } else {
          const start2 = j
          while (j < tekst.length && !/[\s>]/.test(tekst[j]!)) j++
          verdi = tekst.slice(start2, j)
        }
      }
      if (nøkkel) attr[nøkkel] = entiteter(verdi)
      if (j === start) j++
    }
    const node: Node = { navn, attr, barn: [] }
    stabel[stabel.length - 1]!.barn.push(node)
    if (!lukket) stabel.push(node)
    i = j
  }
  return rot
}

function entiteter(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e: string) => {
    const l = e.toLowerCase()
    if (l === 'amp') return '&'
    if (l === 'lt') return '<'
    if (l === 'gt') return '>'
    if (l === 'quot') return '"'
    if (l === 'apos') return "'"
    return String.fromCodePoint(l.startsWith('#x') ? parseInt(l.slice(2), 16) : parseInt(l.slice(1), 10))
  })
}

/** Navnet uten prefiks: «svg:path» er «path». */
const lokalt = (navn: string) => navn.slice(navn.indexOf(':') + 1)

const NAVNEFARGER: Record<string, string> = {
  black: '#000000',
  white: '#ffffff',
  red: '#ff0000',
  green: '#008000',
  lime: '#00ff00',
  blue: '#0000ff',
  yellow: '#ffff00',
  cyan: '#00ffff',
  aqua: '#00ffff',
  magenta: '#ff00ff',
  fuchsia: '#ff00ff',
  purple: '#800080',
  orange: '#ffa500',
  gray: '#808080',
  grey: '#808080',
  silver: '#c0c0c0',
  maroon: '#800000',
  navy: '#000080',
  olive: '#808000',
  teal: '#008080',
  brown: '#a52a2a',
  darkgreen: '#006400',
  darkred: '#8b0000',
}

const hex2 = (n: number) => Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, '0')

/** En SVG-farge til `#rrggbb`; `null` for «none», `undefined` for det som ikke kan leses. */
export function lesFarge(verdi: string, gjeldende = '#000000'): string | null | undefined {
  const v = verdi.trim().toLowerCase()
  if (v === 'none' || v === 'transparent') return null
  if (v === 'currentcolor') return gjeldende
  let m = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(v)
  if (m) return `#${m[1]}${m[1]}${m[2]}${m[2]}${m[3]}${m[3]}`
  m = /^#([0-9a-f]{6})$/.exec(v)
  if (m) return `#${m[1]}`
  m = /^rgba?\(\s*([\d.]+)(%?)[\s,]+([\d.]+)(%?)[\s,]+([\d.]+)(%?)/.exec(v)
  if (m) {
    const kanal = (tall: string, pst: string) => (pst ? (parseFloat(tall) * 255) / 100 : parseFloat(tall))
    return `#${hex2(kanal(m[1]!, m[2]!))}${hex2(kanal(m[3]!, m[4]!))}${hex2(kanal(m[5]!, m[6]!))}`
  }
  return NAVNEFARGER[v]
}

const gang = (a: Matrise, b: Matrise): Matrise => [
  a[0] * b[0] + a[2] * b[1],
  a[1] * b[0] + a[3] * b[1],
  a[0] * b[2] + a[2] * b[3],
  a[1] * b[2] + a[3] * b[3],
  a[0] * b[4] + a[2] * b[5] + a[4],
  a[1] * b[4] + a[3] * b[5] + a[5],
]

const IDENTITET: Matrise = [1, 0, 0, 1, 0, 0]

const tallIListe = (s: string) => (s.match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) ?? []).map(Number)

export function lesTransform(verdi: string): Matrise {
  let m = IDENTITET
  for (const [, navn, args] of verdi.matchAll(/(\w+)\s*\(([^)]*)\)/g)) {
    const a = tallIListe(args!)
    let t: Matrise = IDENTITET
    if (navn === 'matrix' && a.length === 6) t = a as Matrise
    else if (navn === 'translate') t = [1, 0, 0, 1, a[0] ?? 0, a[1] ?? 0]
    else if (navn === 'scale') t = [a[0] ?? 1, 0, 0, a[1] ?? a[0] ?? 1, 0, 0]
    else if (navn === 'rotate') {
      const v = ((a[0] ?? 0) * Math.PI) / 180
      const [cx, cy] = [a[1] ?? 0, a[2] ?? 0]
      t = gang(gang([1, 0, 0, 1, cx, cy], [Math.cos(v), Math.sin(v), -Math.sin(v), Math.cos(v), 0, 0]), [1, 0, 0, 1, -cx, -cy])
    } else if (navn === 'skewX') t = [1, 0, Math.tan(((a[0] ?? 0) * Math.PI) / 180), 1, 0, 0]
    else if (navn === 'skewY') t = [1, Math.tan(((a[0] ?? 0) * Math.PI) / 180), 0, 1, 0, 0]
    m = gang(m, t)
  }
  return m
}

/**
 * En SVG-sti (`d`) til en bane med bare flytt, linje, kubisk kurve og lukk,
 * lagt gjennom matrisen.
 */
export function lesSti(d: string, m: Matrise = IDENTITET): Bane {
  const ut: Bane = []
  const p = (x: number, y: number) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]] as const
  const flytt = (x: number, y: number) => ut.push(FLYTT, ...p(x, y))
  const linje = (x: number, y: number) => ut.push(LINJE, ...p(x, y))
  const kurve = (x1: number, y1: number, x2: number, y2: number, x: number, y: number) =>
    ut.push(KURVE, ...p(x1, y1), ...p(x2, y2), ...p(x, y))

  const deler = d.match(/[a-df-z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) ?? []
  let i = 0
  let kommando = ''
  let x = 0
  let y = 0
  let sx = 0
  let sy = 0
  // Det siste kontrollpunktet, for S og T, som speiler det.
  let kx = 0
  let ky = 0
  let forrige = ''
  const neste = () => Number(deler[i++])
  const harTall = () => i < deler.length && !/^[a-z]$/i.test(deler[i]!)

  while (i < deler.length) {
    if (/^[a-z]$/i.test(deler[i]!)) kommando = deler[i++]!
    else if (!kommando) {
      i++
      continue
    }
    const rel = kommando === kommando.toLowerCase()
    const K = kommando.toUpperCase()
    const bx = rel ? x : 0
    const by = rel ? y : 0
    if (K === 'Z') {
      ut.push(LUKK)
      x = sx
      y = sy
      forrige = 'Z'
      kommando = ''
      continue
    }
    if (!harTall()) {
      kommando = ''
      continue
    }
    switch (K) {
      case 'M': {
        x = bx + neste()
        y = by + neste()
        sx = x
        sy = y
        flytt(x, y)
        // Flere par etter M er linjer.
        kommando = rel ? 'l' : 'L'
        break
      }
      case 'L':
        x = bx + neste()
        y = by + neste()
        linje(x, y)
        break
      case 'H':
        x = bx + neste()
        linje(x, y)
        break
      case 'V':
        y = (rel ? y : 0) + neste()
        linje(x, y)
        break
      case 'C': {
        const x1 = bx + neste()
        const y1 = by + neste()
        kx = bx + neste()
        ky = by + neste()
        x = bx + neste()
        y = by + neste()
        kurve(x1, y1, kx, ky, x, y)
        break
      }
      case 'S': {
        const glatt = forrige === 'C' || forrige === 'S'
        const x1 = glatt ? 2 * x - kx : x
        const y1 = glatt ? 2 * y - ky : y
        kx = bx + neste()
        ky = by + neste()
        x = bx + neste()
        y = by + neste()
        kurve(x1, y1, kx, ky, x, y)
        break
      }
      case 'Q':
      case 'T': {
        let qx: number
        let qy: number
        if (K === 'Q') {
          qx = bx + neste()
          qy = by + neste()
        } else {
          const glatt = forrige === 'Q' || forrige === 'T'
          qx = glatt ? 2 * x - kx : x
          qy = glatt ? 2 * y - ky : y
        }
        const nx = bx + neste()
        const ny = by + neste()
        // En kvadratisk kurve er en kubisk med kontrollpunktene to tredjedeler ut.
        kurve(x + (2 / 3) * (qx - x), y + (2 / 3) * (qy - y), nx + (2 / 3) * (qx - nx), ny + (2 / 3) * (qy - ny), nx, ny)
        kx = qx
        ky = qy
        x = nx
        y = ny
        break
      }
      case 'A': {
        const rx = neste()
        const ry = neste()
        const vinkel = neste()
        const stor = neste()
        const sveip = neste()
        const nx = bx + neste()
        const ny = by + neste()
        for (const k of bue(x, y, rx, ry, vinkel, stor !== 0, sveip !== 0, nx, ny)) kurve(...k)
        x = nx
        y = ny
        break
      }
      default:
        // En kommando vi ikke kjenner: hopp over tallene den har.
        while (harTall()) i++
    }
    forrige = K === 'M' ? 'M' : K
  }
  return ut
}

/** En elliptisk bue som kubiske kurver, etter SVG-spesifikasjonens vedlegg F.6. */
function bue(
  x1: number,
  y1: number,
  rx: number,
  ry: number,
  vinkelGrader: number,
  stor: boolean,
  sveip: boolean,
  x2: number,
  y2: number,
): [number, number, number, number, number, number][] {
  if (rx === 0 || ry === 0) return [[x1, y1, x2, y2, x2, y2]]
  rx = Math.abs(rx)
  ry = Math.abs(ry)
  const φ = (vinkelGrader * Math.PI) / 180
  const cos = Math.cos(φ)
  const sin = Math.sin(φ)
  const dx = (x1 - x2) / 2
  const dy = (y1 - y2) / 2
  const x1p = cos * dx + sin * dy
  const y1p = -sin * dx + cos * dy
  const λ = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry)
  if (λ > 1) {
    rx *= Math.sqrt(λ)
    ry *= Math.sqrt(λ)
  }
  const teller = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p
  const nevner = rx * rx * y1p * y1p + ry * ry * x1p * x1p
  let k = Math.sqrt(Math.max(0, teller / nevner))
  if (stor === sveip) k = -k
  const cxp = (k * rx * y1p) / ry
  const cyp = (-k * ry * x1p) / rx
  const cx = cos * cxp - sin * cyp + (x1 + x2) / 2
  const cy = sin * cxp + cos * cyp + (y1 + y2) / 2
  const vinkelMellom = (ux: number, uy: number, vx: number, vy: number) =>
    Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)
  const θ1 = vinkelMellom(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry)
  let Δθ = vinkelMellom((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry)
  if (!sveip && Δθ > 0) Δθ -= 2 * Math.PI
  if (sveip && Δθ < 0) Δθ += 2 * Math.PI
  const n = Math.max(1, Math.ceil(Math.abs(Δθ) / (Math.PI / 2)))
  const steg = Δθ / n
  const t = (4 / 3) * Math.tan(steg / 4)
  const punkt = (θ: number) => {
    const ex = rx * Math.cos(θ)
    const ey = ry * Math.sin(θ)
    return [cx + cos * ex - sin * ey, cy + sin * ex + cos * ey] as const
  }
  const deriv = (θ: number) => {
    const ex = -rx * Math.sin(θ)
    const ey = ry * Math.cos(θ)
    return [cos * ex - sin * ey, sin * ex + cos * ey] as const
  }
  const ut: [number, number, number, number, number, number][] = []
  for (let i = 0; i < n; i++) {
    const a = θ1 + i * steg
    const b = a + steg
    const [ax, ay] = punkt(a)
    const [bx, by] = punkt(b)
    const [dax, day] = deriv(a)
    const [dbx, dby] = deriv(b)
    ut.push([ax + t * dax, ay + t * day, bx - t * dbx, by - t * dby, bx, by])
  }
  return ut
}

/** Egenskapene som arves nedover, fra attributter og `style`. */
interface Stil {
  fill: string
  stroke: string
  'stroke-width': string
  'stroke-linejoin': string
  'stroke-linecap': string
  'fill-rule': string
  color: string
  'font-size': string
  'font-weight': string
  'font-style': string
  'text-anchor': string
  display: string
  visibility: string
}

const ARVET: (keyof Stil)[] = [
  'fill',
  'stroke',
  'stroke-width',
  'stroke-linejoin',
  'stroke-linecap',
  'fill-rule',
  'color',
  'font-size',
  'font-weight',
  'font-style',
  'text-anchor',
  'visibility',
]

function stilFor(node: Node, forelder: Stil): Stil {
  const egen: Partial<Record<keyof Stil, string>> = {}
  for (const k of [...ARVET, 'display' as const]) if (node.attr[k] !== undefined) egen[k] = node.attr[k]
  for (const del of (node.attr.style ?? '').split(';')) {
    const kolon = del.indexOf(':')
    if (kolon < 0) continue
    const k = del.slice(0, kolon).trim() as keyof Stil
    if ([...ARVET, 'display'].includes(k)) egen[k] = del.slice(kolon + 1).trim()
  }
  const ut: Stil = { ...forelder, display: 'inline' }
  for (const [k, v] of Object.entries(egen) as [keyof Stil, string][]) {
    if (v !== 'inherit') ut[k] = v
  }
  return ut
}

const tallAttr = (node: Node, navn: string) => {
  const v = parseFloat(node.attr[navn] ?? '')
  return Number.isFinite(v) ? v : 0
}

/** Formen til et grunnelement, som en SVG-sti. */
function stiFor(node: Node, navn: string): string | null {
  const a = (n: string) => tallAttr(node, n)
  switch (navn) {
    case 'path':
      return node.attr.d ?? ''
    case 'rect': {
      const [x, y, b, h] = [a('x'), a('y'), a('width'), a('height')]
      if (b <= 0 || h <= 0) return ''
      let rx = node.attr.rx !== undefined ? a('rx') : node.attr.ry !== undefined ? a('ry') : 0
      let ry = node.attr.ry !== undefined ? a('ry') : rx
      rx = Math.min(rx, b / 2)
      ry = Math.min(ry, h / 2)
      if (rx <= 0 || ry <= 0) return `M${x},${y}H${x + b}V${y + h}H${x}Z`
      return (
        `M${x + rx},${y}H${x + b - rx}A${rx},${ry} 0 0 1 ${x + b},${y + ry}V${y + h - ry}` +
        `A${rx},${ry} 0 0 1 ${x + b - rx},${y + h}H${x + rx}A${rx},${ry} 0 0 1 ${x},${y + h - ry}` +
        `V${y + ry}A${rx},${ry} 0 0 1 ${x + rx},${y}Z`
      )
    }
    case 'circle':
    case 'ellipse': {
      const [cx, cy] = [a('cx'), a('cy')]
      const rx = navn === 'circle' ? a('r') : a('rx')
      const ry = navn === 'circle' ? a('r') : a('ry')
      if (rx <= 0 || ry <= 0) return ''
      return `M${cx - rx},${cy}A${rx},${ry} 0 1 0 ${cx + rx},${cy}A${rx},${ry} 0 1 0 ${cx - rx},${cy}Z`
    }
    case 'line':
      return `M${a('x1')},${a('y1')}L${a('x2')},${a('y2')}`
    case 'polyline':
    case 'polygon': {
      const t = tallIListe(node.attr.points ?? '')
      if (t.length < 4) return ''
      let d = `M${t[0]},${t[1]}`
      for (let i = 2; i + 1 < t.length; i += 2) d += `L${t[i]},${t[i + 1]}`
      return navn === 'polygon' ? d + 'Z' : d
    }
    default:
      return null
  }
}

/** Det som står i `defs` og lignende, og ikke tegnes der det står. */
const IKKE_TEGNET = new Set(['defs', 'title', 'desc', 'metadata', 'style', 'script', 'clipPath', 'mask', 'symbol', 'marker', 'pattern'])
const FORMER = new Set(['path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon'])

/** Leser en SVG-fil til former i viewBox-rommet. Kaster om det ikke er en SVG. */
export function lesSvg(tekst: string): Vektorbilde {
  const rot = lesXml(tekst)
  const svg = rot.barn.find((n) => lokalt(n.navn) === 'svg')
  if (!svg) throw new Error('Fila er ikke en SVG.')
  const vb = tallIListe(svg.attr.viewBox ?? svg.attr.viewbox ?? '')
  const mål = (v?: string) => {
    const t = parseFloat(v ?? '')
    return Number.isFinite(t) && t > 0 && !/%$/.test(v ?? '') ? t : undefined
  }
  const bredde = vb.length === 4 && vb[2]! > 0 ? vb[2]! : (mål(svg.attr.width) ?? 100)
  const høyde = vb.length === 4 && vb[3]! > 0 ? vb[3]! : (mål(svg.attr.height) ?? 100)
  const x = vb.length === 4 ? vb[0]! : 0
  const y = vb.length === 4 ? vb[1]! : 0

  const former: Vektorform[] = []
  const tekster: Vektortekst[] = []
  const utelatt = new Set<string>()
  const start: Stil = {
    fill: 'black',
    stroke: 'none',
    'stroke-width': '1',
    'stroke-linejoin': 'miter',
    'stroke-linecap': 'butt',
    'fill-rule': 'nonzero',
    color: 'black',
    'font-size': '16',
    'font-weight': 'normal',
    'font-style': 'normal',
    'text-anchor': 'start',
    display: 'inline',
    visibility: 'visible',
  }

  /** Linjene i et `text`-element: en ny når en `tspan` har egen plass, ellers fortsetter den forrige. */
  const lesTekst = (rot: Node, rotstil: Stil, m: Matrise) => {
    const plass = { x: 0, y: 0 }
    let linje: Vektortekst | null = null
    const gå = (node: Node, stil: Stil) => {
      if (node.navn === TEKSTNODE) {
        if (stil.visibility === 'hidden') return
        if (linje) {
          linje.tekst += node.tekst!
          return
        }
        const farge = lesFarge(stil.fill, lesFarge(stil.color) ?? '#000000')
        if (!farge) return
        const vekt = stil['font-weight']
        linje = {
          x: m[0] * plass.x + m[2] * plass.y + m[4],
          y: m[1] * plass.x + m[3] * plass.y + m[5],
          vinkel: Math.atan2(m[1], m[0]),
          størrelse: (parseFloat(stil['font-size']) || 16) * Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])),
          tekst: node.tekst!,
          farge,
          fet: vekt === 'bold' || Number(vekt) >= 600,
          kursiv: stil['font-style'] === 'italic' || stil['font-style'] === 'oblique',
          juster: stil['text-anchor'] === 'middle' ? 'midt' : stil['text-anchor'] === 'end' ? 'høyre' : 'venstre',
        }
        tekster.push(linje)
        return
      }
      const navn = lokalt(node.navn)
      if (navn !== 'text' && navn !== 'tspan') return
      const lengde = (felt: string) => {
        const v = parseFloat(node.attr[felt] ?? '')
        if (!Number.isFinite(v)) return undefined
        return /em\s*$/.test(node.attr[felt]!) ? v * (parseFloat(stil['font-size']) || 16) : v
      }
      const [nx, ny, dx, dy] = [lengde('x'), lengde('y'), lengde('dx'), lengde('dy')]
      if (nx !== undefined || ny !== undefined || dx !== undefined || dy !== undefined) {
        plass.x = (nx ?? plass.x) + (dx ?? 0)
        plass.y = (ny ?? plass.y) + (dy ?? 0)
        linje = null
      }
      for (const b of node.barn) {
        const s = b.navn === TEKSTNODE ? stil : stilFor(b, stil)
        if (s.display !== 'none') gå(b, s)
      }
    }
    const fra = tekster.length
    gå(rot, rotstil)
    for (const t of tekster.slice(fra)) t.tekst = t.tekst.trim()
  }

  const besøk = (node: Node, forelder: Stil, matrise: Matrise) => {
    if (node.navn === TEKSTNODE) return
    const navn = lokalt(node.navn)
    if (IKKE_TEGNET.has(navn)) return
    const stil = stilFor(node, forelder)
    if (stil.display === 'none') return
    const m = node.attr.transform ? gang(matrise, lesTransform(node.attr.transform)) : matrise
    if (navn === 'svg' || navn === 'g' || navn === 'a' || navn === 'switch') {
      for (const b of node.barn) besøk(b, stil, m)
      return
    }
    if (!FORMER.has(navn)) {
      if (navn === 'text') lesTekst(node, stil, m)
      if (navn !== 'sodipodi:namedview' && !node.navn.includes(':')) utelatt.add(navn)
      return
    }
    if (stil.visibility === 'hidden') return
    const d = stiFor(node, navn)
    if (!d) return
    const bane = lesSti(d, m)
    if (bane.length === 0) return
    const gjeldende = lesFarge(stil.color) ?? '#000000'
    const fyll = navn === 'line' ? null : lesFarge(stil.fill, gjeldende)
    if (stil.fill.startsWith('url(')) utelatt.add('gradient eller mønster')
    const strekfarge = lesFarge(stil.stroke, gjeldende)
    if (stil.stroke.startsWith('url(')) utelatt.add('gradient eller mønster')
    // Strekbredden følger skaleringen; en skjev matrise gir et snitt.
    const skala = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]))
    const strekbredde = parseFloat(stil['stroke-width']) * skala
    const form: Vektorform = { bane, jevnOdde: stil['fill-rule'] === 'evenodd', ...(fyll ? { fyll } : {}) }
    if (strekfarge && strekbredde > 0) {
      const j = stil['stroke-linejoin']
      form.strek = {
        farge: strekfarge,
        bredde: strekbredde,
        ende: stil['stroke-linecap'] === 'round' ? 'rund' : 'butt',
        hjørne: j === 'round' ? 'rundt' : j === 'bevel' ? 'skåret' : 'gjæret',
      }
    }
    if (form.fyll || form.strek) former.push(form)
  }
  for (const b of svg.barn) besøk(b, stilFor(svg, start), IDENTITET)
  return { x, y, bredde, høyde, former, tekster, utelatt: [...utelatt] }
}

/** SVG-teksten i et layoutbilde (`bilde.data` er base64 av UTF-8). */
export function svgTekst(base64: string): string {
  const binær = atob(base64)
  const bytes = new Uint8Array(binær.length)
  for (let i = 0; i < binær.length; i++) bytes[i] = binær.charCodeAt(i)
  return new TextDecoder().decode(bytes)
}

/** SVG-tekst til base64, slik den lagres i `bilde.data`. */
export function svgData(tekst: string): string {
  const bytes = new TextEncoder().encode(tekst)
  let binær = ''
  for (let i = 0; i < bytes.length; i += 0x8000) binær += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(binær)
}

/** Medietypen til et layoutbilde, for en `data:`-adresse på skjermen. */
export function bildetype(format: string): string {
  if (format === 'svg') return 'image/svg+xml'
  if (format === 'jpeg' || format === 'jpg') return 'image/jpeg'
  return 'image/png'
}

const svgCache = new Map<string, Vektorbilde | null>()

/** Leser et layoutbilde i SVG, husket etter dataene. `null` om det ikke kan leses. */
export function vektorbilde(base64: string): Vektorbilde | null {
  const husket = svgCache.get(base64)
  if (husket !== undefined) return husket
  let lest: Vektorbilde | null
  try {
    lest = lesSvg(svgTekst(base64))
  } catch {
    lest = null
  }
  if (svgCache.size >= 16) svgCache.delete(svgCache.keys().next().value!)
  svgCache.set(base64, lest)
  return lest
}
