/**
 * Korteste vei utenom hindre, i et rutenett.
 *
 * Hindrene tegnes inn i et vindu av ruter (`Rutenett`) og veien søkes med Lazy
 * Theta*: som A*, men hver rute kan ha en hvilken som helst rute den ser, som
 * forelder. Veien blir da rette stykker fra hjørne til hjørne, ikke trapper, og
 * så strammes den (`stram`) til den ligger tett rundt hjørnene.
 *
 * To ting holder et tynt hinder tett, uansett hvor det ligger i rutene:
 * alt innenfor en halv rute fra en kant eller en strek er stengt, og veien går
 * bare gjennom ruter som deler en side. Av to slike ruter på hver sin side av en
 * strek er den ene alltid nærmere enn en halv rute, og dermed stengt. En åpning
 * på litt over en rute er på den andre siden nok til å komme gjennom.
 *
 * Modulen er ren og kjøres i veivalgsarbeideren (veivalg.worker.ts).
 */
import type { Boks, Punkt } from './types'

/** Et vindu av kartet delt i ruter. Rute (0, 0) har midten i (`x0`, `y0`). */
export interface Rutenett {
  x0: number
  y0: number
  /** Sida i en rute, i kartets millimeter. */
  rute: number
  bredde: number
  høyde: number
  /** 1 der det ikke går an å være. */
  stengt: Uint8Array
  /** Undergangene, fra ruta i den ene munningen. Begge veier er med. */
  hopp?: Map<number, Hopp[]>
}

/**
 * En forbindelse som ikke går i rutene: under det som er tegnet i kartet, fra
 * den ene munningen til den andre.
 */
export interface Hopp {
  /** Ruta i den andre munningen, eller -1 når den ligger utenfor vinduet. */
  til: number
  /** I ruter. */
  lengde: number
  /** Knekkene underveis, i kartets millimeter. */
  via: Punkt[]
}

/** Det tegnefunksjonene skriver i: hindrene, eller en annen verdi per rute. */
type Tegnelag = Omit<Rutenett, 'stengt' | 'hopp'> & { stengt: Uint8Array | Float32Array }

/** Et tomt rutenett over boksen. */
export function nyttRutenett(boks: Boks, rute: number): Rutenett {
  const bredde = Math.max(1, Math.ceil((boks.maxX - boks.minX) / rute))
  const høyde = Math.max(1, Math.ceil((boks.maxY - boks.minY) / rute))
  return {
    x0: boks.minX + rute / 2,
    y0: boks.minY + rute / 2,
    rute,
    bredde,
    høyde,
    stengt: new Uint8Array(bredde * høyde),
  }
}

const HALV = 0.5

/**
 * Setter rutene med midten innenfor `halv` millimeter fra linja til `verdi`.
 * Endene er butte, som strekene i OCAD: utenfor dem settes bare en halv rute,
 * så en åpning mellom to murer ikke blir smalere enn den er tegnet, mens et
 * lite glipp i tegningen tettes.
 */
export function tegnStrek(
  nett: Tegnelag,
  x: ArrayLike<number>,
  y: ArrayLike<number>,
  fra: number,
  antall: number,
  halv: number,
  verdi: number,
): void {
  const r = Math.max(halv / nett.rute, HALV)
  const gx = (i: number) => (x[i]! - nett.x0) / nett.rute
  const gy = (i: number) => (y[i]! - nett.y0) / nett.rute
  const til = fra + antall - 1
  const lukket = antall > 2 && Math.hypot(x[fra]! - x[til]!, y[fra]! - y[til]!) < nett.rute
  for (let i = fra; i <= til; i++) {
    const ende = (i === fra || i === til) && !lukket
    tegnSkive(nett, gx(i), gy(i), ende ? HALV : r, verdi)
    if (i < til) tegnStykke(nett, gx(i), gy(i), gx(i + 1), gy(i + 1), r, verdi)
  }
}

/** En rund flekk, i ruter. */
function tegnSkive(nett: Tegnelag, cx: number, cy: number, r: number, verdi: number): void {
  const y1 = Math.min(nett.høyde - 1, Math.floor(cy + r))
  for (let y = Math.max(0, Math.ceil(cy - r)); y <= y1; y++) {
    const d = r * r - (y - cy) * (y - cy)
    if (d < 0) continue
    const w = Math.sqrt(d)
    fyllRad(nett, y, cx - w, cx + w, verdi)
  }
}

/** En rund flekk i kartets millimeter. */
export function tegnFlekk(nett: Rutenett, p: Punkt, radius: number, verdi: number): void {
  tegnSkive(nett, (p.x - nett.x0) / nett.rute, (p.y - nett.y0) / nett.rute, Math.max(radius / nett.rute, HALV), verdi)
}

/** Et rektangel langs stykket a–b, `r` til hver side. Alt i ruter. */
function tegnStykke(
  nett: Tegnelag,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  r: number,
  verdi: number,
): void {
  const dx = bx - ax
  const dy = by - ay
  const lengde = Math.hypot(dx, dy)
  if (lengde < 1e-9) return
  const ux = dx / lengde
  const uy = dy / lengde
  const y0 = Math.max(0, Math.ceil(Math.min(ay, by) - r))
  const y1 = Math.min(nett.høyde - 1, Math.floor(Math.max(ay, by) + r))
  for (let y = y0; y <= y1; y++) {
    const ry = y - ay
    // 0 ≤ (x − ax)·ux + ry·uy ≤ lengde  og  −r ≤ −(x − ax)·uy + ry·ux ≤ r
    let lav = -Infinity
    let høy = Infinity
    if (Math.abs(ux) < 1e-9) {
      const langs = ry * uy
      if (langs < 0 || langs > lengde) continue
    } else {
      const p = -ry * uy / ux
      const q = (lengde - ry * uy) / ux
      lav = Math.max(lav, Math.min(p, q))
      høy = Math.min(høy, Math.max(p, q))
    }
    if (Math.abs(uy) < 1e-9) {
      if (Math.abs(ry * ux) > r) continue
    } else {
      const p = (ry * ux - r) / uy
      const q = (ry * ux + r) / uy
      lav = Math.max(lav, Math.min(p, q))
      høy = Math.min(høy, Math.max(p, q))
    }
    if (lav <= høy) fyllRad(nett, y, ax + lav, ax + høy, verdi)
  }
}

function fyllRad(nett: Tegnelag, y: number, fra: number, til: number, verdi: number): void {
  const a = Math.max(0, Math.ceil(fra - 1e-6))
  const b = Math.min(nett.bredde - 1, Math.floor(til + 1e-6))
  if (a <= b) nett.stengt.fill(verdi, y * nett.bredde + a, y * nett.bredde + b + 1)
}

/**
 * Fyller en flate (partall-ulik over alle ringene, så hull er hull). Med
 * `medKant` blir også rutene langs kanten satt, en halv rute ut, så en flate som
 * er smalere enn en rute ikke lekker.
 */
export function tegnFlate(
  nett: Tegnelag,
  x: ArrayLike<number>,
  y: ArrayLike<number>,
  ringer: readonly (readonly [fra: number, antall: number])[],
  verdi: number,
  medKant: boolean,
): void {
  const { bredde, høyde, rute, x0, y0 } = nett
  const kryss: number[][] = []
  let minRad = høyde
  let maksRad = -1
  for (const [fra, antall] of ringer) {
    for (let i = 0; i < antall; i++) {
      const j = fra + i
      const k = fra + ((i + 1) % antall)
      let ax = (x[j]! - x0) / rute
      let ay = (y[j]! - y0) / rute
      let bx = (x[k]! - x0) / rute
      let by = (y[k]! - y0) / rute
      if (ay === by) continue
      if (ay > by) [ax, ay, bx, by] = [bx, by, ax, ay]
      const r0 = Math.max(0, Math.ceil(ay))
      // En rad som går akkurat gjennom et hjørne, skal bare krysse én gang.
      const r1 = Math.min(høyde - 1, Math.ceil(by) - 1)
      if (r0 > r1) continue
      const stigning = (bx - ax) / (by - ay)
      for (let r = r0; r <= r1; r++) (kryss[r] ??= []).push(ax + (r - ay) * stigning)
      minRad = Math.min(minRad, r0)
      maksRad = Math.max(maksRad, r1)
    }
  }
  for (let r = minRad; r <= maksRad; r++) {
    const rad = kryss[r]
    if (!rad) continue
    rad.sort((a, b) => a - b)
    for (let i = 0; i + 1 < rad.length; i += 2) {
      const a = Math.max(0, Math.ceil(rad[i]!))
      const b = Math.min(bredde - 1, Math.floor(rad[i + 1]!))
      if (a <= b) nett.stengt.fill(verdi, r * bredde + a, r * bredde + b + 1)
    }
  }
  if (!medKant) return
  for (const [fra, antall] of ringer) {
    tegnStrek(nett, x, y, fra, antall, 0, verdi)
    // Ringen lukkes selv om fila ikke gjentar det første punktet.
    const siste = fra + antall - 1
    tegnStykke(
      nett,
      (x[siste]! - x0) / rute,
      (y[siste]! - y0) / rute,
      (x[fra]! - x0) / rute,
      (y[fra]! - y0) / rute,
      HALV,
      verdi,
    )
  }
}

/** Ruta punktet ligger i, eller -1 utenfor rutenettet. */
export function ruteVed(nett: Rutenett, p: Punkt): number {
  const x = Math.round((p.x - nett.x0) / nett.rute)
  const y = Math.round((p.y - nett.y0) / nett.rute)
  return x < 0 || y < 0 || x >= nett.bredde || y >= nett.høyde ? -1 : y * nett.bredde + x
}

/** Midten av en rute, i kartets millimeter. */
export function midtAvRute(nett: Rutenett, i: number): Punkt {
  return {
    x: nett.x0 + (i % nett.bredde) * nett.rute,
    y: nett.y0 + Math.floor(i / nett.bredde) * nett.rute,
  }
}

/**
 * Om det er fri vei rett fram mellom to ruter: alle rutene linja går gjennom,
 * er åpne. Går linja akkurat gjennom et hjørne, må begge rutene ved siden av
 * være åpne, så den aldri smetter mellom to som møtes i hjørnet.
 */
export function serRett(nett: Rutenett, a: number, b: number): boolean {
  const { bredde, stengt } = nett
  if (stengt[a] || stengt[b]) return false
  let x = a % bredde
  let y = (a - x) / bredde
  const x1 = b % bredde
  const y1 = (b - x1) / bredde
  const dx = Math.abs(x1 - x)
  const dy = Math.abs(y1 - y)
  const sx = x1 > x ? 1 : -1
  const sy = y1 > y ? 1 : -1
  let feil = dx - dy
  let igjen = dx + dy
  const ddx = 2 * dx
  const ddy = 2 * dy
  while (igjen > 0) {
    if (feil > 0) {
      x += sx
      feil -= ddy
      igjen--
    } else if (feil < 0) {
      y += sy
      feil += ddx
      igjen--
    } else {
      if (stengt[y * bredde + x + sx] || stengt[(y + sy) * bredde + x]) return false
      x += sx
      y += sy
      feil += ddx - ddy
      igjen -= 2
    }
    if (stengt[y * bredde + x]) return false
  }
  return true
}

/** Undergangen mellom to ruter i en vei, når den ikke går rett fram på bakken. */
export function hoppMellom(nett: Rutenett, a: number, b: number): Hopp | undefined {
  const her = nett.hopp?.get(a)?.filter((h) => h.til === b)
  if (!her?.length || serRett(nett, a, b)) return undefined
  return her.reduce((x, y) => (y.lengde < x.lengde ? y : x))
}

/** Naboene til en rute: de fire med felles side, og så de fire på skrå. */
export const NX = [1, -1, 0, 0, 1, 1, -1, -1]
export const NY = [0, 0, 1, -1, 1, -1, 1, -1]

/**
 * Om det finnes en vei i det hele tatt: fyller ut fra begge endene, et lag om
 * gangen, til de møtes eller den ene har vært overalt den kommer. Et
 * innestengt punkt gir da svar med en gang, uten at resten av vinduet letes
 * gjennom. `kant` er at den som gikk tom, kom til kanten av vinduet: da kan
 * det finnes en vei i et større.
 */
export function henger(nett: Rutenett, a: number, b: number): 'ja' | 'kant' | 'innestengt' {
  const { bredde, høyde, stengt, hopp } = nett
  if (stengt[a] || stengt[b]) return 'innestengt'
  if (a === b) return 'ja'
  const vedKant: [boolean, boolean] = [false, false]
  const sett = new Uint8Array(stengt.length)
  let fronter: [number[], number[]] = [[a], [b]]
  sett[a] = 1
  sett[b] = 2
  while (fronter[0].length > 0 && fronter[1].length > 0) {
    // Den minste fronten først, så begge vokser omtrent like mye.
    const side = fronter[0].length <= fronter[1].length ? 0 : 1
    const merke = side + 1
    const neste: number[] = []
    for (const i of fronter[side]) {
      const x = i % bredde
      const y = (i - x) / bredde
      if (x === 0 || y === 0 || x === bredde - 1 || y === høyde - 1) vedKant[side] = true
      for (const { til } of hopp?.get(i) ?? []) {
        if (til < 0) vedKant[side] = true
        else if (sett[til] !== merke) {
          if (sett[til]) return 'ja'
          sett[til] = merke
          neste.push(til)
        }
      }
      for (let k = 0; k < 4; k++) {
        const nx = x + NX[k]!
        const ny = y + NY[k]!
        if (nx < 0 || ny < 0 || nx >= bredde || ny >= høyde) continue
        const n = ny * bredde + nx
        if (stengt[n]) continue
        if (sett[n] === merke) continue
        if (sett[n]) return 'ja'
        sett[n] = merke
        neste.push(n)
      }
    }
    fronter = side === 0 ? [neste, fronter[1]] : [fronter[0], neste]
  }
  return vedKant[fronter[0].length === 0 ? 0 : 1] ? 'kant' : 'innestengt'
}

/** Haug med rutene som venter, den med minst anslått lengde øverst. */
export class Haug {
  private f = new Float64Array(1024)
  private i = new Int32Array(1024)
  antall = 0

  inn(rute: number, f: number): void {
    if (this.antall === this.f.length) {
      const nf = new Float64Array(this.f.length * 2)
      nf.set(this.f)
      const ni = new Int32Array(this.i.length * 2)
      ni.set(this.i)
      this.f = nf
      this.i = ni
    }
    let k = this.antall++
    while (k > 0) {
      const over = (k - 1) >> 1
      if (this.f[over]! <= f) break
      this.f[k] = this.f[over]!
      this.i[k] = this.i[over]!
      k = over
    }
    this.f[k] = f
    this.i[k] = rute
  }

  ut(): number {
    const topp = this.i[0]!
    const n = --this.antall
    const f = this.f[n]!
    const i = this.i[n]!
    let k = 0
    while (true) {
      let under = 2 * k + 1
      if (under >= n) break
      if (under + 1 < n && this.f[under + 1]! < this.f[under]!) under++
      if (this.f[under]! >= f) break
      this.f[k] = this.f[under]!
      this.i[k] = this.i[under]!
      k = under
    }
    this.f[k] = f
    this.i[k] = i
    return topp
  }
}

/**
 * Korteste vei fra rute `a` til rute `b`, som rutene den knekker i (endene
 * med), eller `null` når det ikke finnes noen. Spør `henger` først: uten en vei
 * leter dette gjennom hele vinduet.
 */
export function finnVei(nett: Rutenett, a: number, b: number): number[] | null {
  if (serRett(nett, a, b)) return [a, b]
  const { bredde, høyde, stengt, hopp } = nett
  const g = new Float32Array(stengt.length).fill(Infinity)
  const forelder = new Int32Array(stengt.length).fill(-1)
  const ferdig = new Uint8Array(stengt.length)
  /** Munningene det er kortest å komme til gjennom undergangen. */
  const gjennom = new Set<number>()
  const mx = b % bredde
  const my = (b - mx) / bredde
  const avstand = (i: number, j: number) => {
    const ix = i % bredde
    const jx = j % bredde
    return Math.hypot(ix - jx, (i - ix) / bredde - (j - jx) / bredde)
  }
  const haug = new Haug()
  g[a] = 0
  forelder[a] = a
  haug.inn(a, avstand(a, b))
  while (haug.antall > 0) {
    const s = haug.ut()
    if (ferdig[s]) continue
    const sx = s % bredde
    const sy = (s - sx) / bredde
    // Forelderen ble antatt å se hit. Gjør den ikke det, er den beste naboen
    // som er ferdig, forelder.
    if (s !== a && !gjennom.has(s) && !serRett(nett, forelder[s]!, s)) {
      let best = Infinity
      let fra = -1
      for (let k = 0; k < 8; k++) {
        const nx = sx + NX[k]!
        const ny = sy + NY[k]!
        if (nx < 0 || ny < 0 || nx >= bredde || ny >= høyde) continue
        const n = ny * bredde + nx
        if (!ferdig[n]) continue
        if (k > 3 && (stengt[sy * bredde + nx] || stengt[ny * bredde + sx])) continue
        const lengde = g[n]! + (k > 3 ? Math.SQRT2 : 1)
        if (lengde < best) {
          best = lengde
          fra = n
        }
      }
      if (fra < 0) continue
      // Naboens egen forelder kan se hit selv om den antatte ikke gjorde det.
      const over = forelder[fra]!
      const viaOver = g[over]! + avstand(over, s)
      if (viaOver < best && serRett(nett, over, s)) {
        best = viaOver
        fra = over
      }
      g[s] = best
      forelder[s] = fra
      // Veien hit var lengre enn antatt: ruta venter til det er dens tur, ellers
      // ville naboene arvet omveien og stengt for en kortere som er på vei.
      haug.inn(s, best + Math.hypot(sx - mx, sy - my))
      continue
    }
    ferdig[s] = 1
    if (s === b) break
    // Fra munningen måles det videre derfra, ikke fra den andre siden.
    const p = gjennom.has(s) ? s : forelder[s]!
    const px = p % bredde
    const py = (p - px) / bredde
    for (let k = 0; k < 8; k++) {
      const nx = sx + NX[k]!
      const ny = sy + NY[k]!
      if (nx < 0 || ny < 0 || nx >= bredde || ny >= høyde) continue
      const n = ny * bredde + nx
      if (stengt[n] || ferdig[n]) continue
      if (k > 3 && (stengt[sy * bredde + nx] || stengt[ny * bredde + sx])) continue
      const lengde = g[p]! + Math.hypot(nx - px, ny - py)
      if (lengde < g[n]! - 1e-4) {
        g[n] = lengde
        forelder[n] = p
        if (hopp) gjennom.delete(n)
        haug.inn(n, lengde + Math.hypot(nx - mx, ny - my))
      }
    }
    for (const { til, lengde: l } of hopp?.get(s) ?? []) {
      if (til < 0 || ferdig[til] || g[s]! + l >= g[til]! - 1e-4) continue
      g[til] = g[s]! + l
      forelder[til] = s
      gjennom.add(til)
      haug.inn(til, g[til]! + avstand(til, b))
    }
  }
  if (!ferdig[b]) return null
  const vei = [b]
  while (vei[vei.length - 1] !== a) vei.push(forelder[vei[vei.length - 1]!]!)
  vei.reverse()
  // Munningene ligger fast; det er bare veien mellom dem som strammes.
  const ut: number[] = []
  let fra = 0
  for (let i = 1; i <= vei.length; i++) {
    if (i < vei.length && !hoppMellom(nett, vei[i - 1]!, vei[i]!)) continue
    ut.push(...stram(nett, vei.slice(fra, i)))
    fra = i
  }
  return ut
}

/** Lengden på en vei, i ruter. */
export function veilengde(nett: Rutenett, vei: readonly number[]): number {
  let sum = 0
  for (let i = 1; i < vei.length; i++) {
    const a = vei[i - 1]!
    const b = vei[i]!
    const ax = a % nett.bredde
    const bx = b % nett.bredde
    sum += Math.hypot(ax - bx, (a - ax) / nett.bredde - (b - bx) / nett.bredde)
  }
  return sum
}

/**
 * Strammer veien som en strikk: knekk som ikke trengs, faller bort, og resten
 * trekkes rute for rute innover så lenge veien blir kortere og fortsatt er fri.
 */
export function stram(nett: Rutenett, vei: number[]): number[] {
  const { bredde, høyde, stengt } = nett
  const ut = [...vei]
  const avstand = (i: number, j: number) => {
    const ix = i % bredde
    const jx = j % bredde
    return Math.hypot(ix - jx, (i - ix) / bredde - (j - jx) / bredde)
  }
  for (let runde = 0; runde < 200; runde++) {
    let endret = false
    for (let i = 1; i < ut.length - 1; ) {
      const a = ut[i - 1]!
      const c = ut[i + 1]!
      if (serRett(nett, a, c)) {
        ut.splice(i, 1)
        endret = true
        continue
      }
      const s = ut[i]!
      const sx = s % bredde
      const sy = (s - sx) / bredde
      let best = avstand(a, s) + avstand(s, c) - 1e-6
      let til = -1
      for (let k = 0; k < 8; k++) {
        const nx = sx + NX[k]!
        const ny = sy + NY[k]!
        if (nx < 0 || ny < 0 || nx >= bredde || ny >= høyde) continue
        const n = ny * bredde + nx
        if (stengt[n]) continue
        const lengde = avstand(a, n) + avstand(n, c)
        if (lengde < best && serRett(nett, a, n) && serRett(nett, n, c)) {
          best = lengde
          til = n
        }
      }
      if (til >= 0) {
        ut[i] = til
        endret = true
      }
      i++
    }
    if (!endret) break
  }
  return ut
}
