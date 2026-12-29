/**
 * Søket etter veien en løper velger, i et rutenett der hver rute har en
 * kostnad etter underlaget (`UNDERLAG` i passerbarhet.ts).
 *
 * Korteste lovlige vei (rutesok.ts) er rette stykker fra hjørne til hjørne. Med
 * underlag er den ikke det: en sti som svinger, kan være raskere enn å gå rett
 * gjennom skogen. Her søkes det derfor fra rute til rute i seksten retninger, og
 * så rettes veien ut der en rett strek er like god (`rettUt`), og strammes som en
 * strikk rundt hindrene (`stramGjennom`). Det er de samme rutene som er stengt,
 * så veien går aldri et annet sted enn den lovlige kan gå.
 *
 * Kostnaden er i ruter på hardt underlag, som er det billigste. Den kan derfor
 * aldri være mindre enn avstanden, og det er det A* og vinduene bygger på.
 */
import type { Løpenett } from './hinderkart'
import { Haug, hoppMellom, NX, NY, serRett } from './rutesok'

/** Springertrekkene, som gir retningene mellom rett fram og på skrå. */
const SX = [2, 2, -2, -2, 1, 1, -1, -1]
const SY = [1, -1, 1, -1, 2, -2, 2, -2]
const SKRÅ = Math.SQRT2
const SPRANG = Math.sqrt(5)

/** Det et søk fra en rute vet om rutene det har vært i. */
export interface Løpefelt {
  /** Kostnaden fra ruta søket begynte i. Gjelder bare der `ferdig` er 1. */
  g: Float32Array
  /** Ruta før denne på veien dit. */
  forelder: Int32Array
  ferdig: Uint8Array
  /** Søket kom ut til kanten av vinduet. */
  vedKant: boolean
}

/**
 * Søker fra rute `a` mot rute `b`. Uten `maks` slutter det når `b` er nådd. Med
 * `maks` går det videre til alle rutene en vei med høyst den kostnaden kan gå
 * innom, er ferdige.
 */
export function søkFra(nett: Løpenett, a: number, b: number, maks?: number): Løpefelt {
  const { bredde, høyde, stengt, kost, hopp } = nett
  const g = new Float32Array(stengt.length).fill(Infinity)
  const forelder = new Int32Array(stengt.length).fill(-1)
  const ferdig = new Uint8Array(stengt.length)
  let vedKant = false
  const mx = b % bredde
  const my = (b - mx) / bredde
  const haug = new Haug()
  g[a] = 0
  forelder[a] = a
  haug.inn(a, 0)
  while (haug.antall > 0) {
    const s = haug.ut()
    if (ferdig[s]) continue
    const x = s % bredde
    const y = (s - x) / bredde
    const her = g[s]!
    if (maks !== undefined && her + Math.hypot(x - mx, y - my) > maks) break
    ferdig[s] = 1
    if (maks === undefined && s === b) break
    if (x < 2 || y < 2 || x >= bredde - 2 || y >= høyde - 2) vedKant = true
    const k0 = kost[s]!
    const prøv = (n: number, nx: number, ny: number, pris: number) => {
      const ny_ = her + pris
      if (ny_ >= g[n]! - 1e-4) return
      g[n] = ny_
      forelder[n] = s
      haug.inn(n, ny_ + Math.hypot(nx - mx, ny - my))
    }
    for (let k = 0; k < 8; k++) {
      const nx = x + NX[k]!
      const ny = y + NY[k]!
      if (nx < 0 || ny < 0 || nx >= bredde || ny >= høyde) continue
      const n = ny * bredde + nx
      if (stengt[n] || ferdig[n]) continue
      if (k > 3 && (stengt[y * bredde + nx] || stengt[ny * bredde + x])) continue
      prøv(n, nx, ny, ((k0 + kost[n]!) / 2) * (k > 3 ? SKRÅ : 1))
    }
    for (let k = 0; k < 8; k++) {
      const dx = SX[k]!
      const dy = SY[k]!
      const nx = x + dx
      const ny = y + dy
      if (nx < 0 || ny < 0 || nx >= bredde || ny >= høyde) continue
      const n = ny * bredde + nx
      if (stengt[n] || ferdig[n]) continue
      // De to rutene et springertrekk går gjennom.
      const i = dx === 2 || dx === -2 ? y * bredde + x + dx / 2 : (y + dy / 2) * bredde + x
      const j = dx === 2 || dx === -2 ? ny * bredde + x + dx / 2 : (y + dy / 2) * bredde + nx
      if (stengt[i] || stengt[j]) continue
      prøv(n, nx, ny, ((k0 + kost[i]! + kost[j]! + kost[n]!) / 4) * SPRANG)
    }
    for (const { til, lengde } of hopp?.get(s) ?? []) {
      if (til < 0) vedKant = true
      else if (!ferdig[til]) prøv(til, til % bredde, Math.floor(til / bredde), lengde)
    }
  }
  return { g, forelder, ferdig, vedKant }
}

/** Rutene på veien fra der søket begynte, til en rute som er ferdig, med begge endene. */
export function veiTil(felt: Pick<Løpefelt, 'forelder'>, rute: number): number[] {
  const vei = [rute]
  for (let i = rute; felt.forelder[i] !== i; ) {
    i = felt.forelder[i]!
    vei.push(i)
  }
  return vei.reverse()
}

/** Kostnaden rett fram mellom to ruter, eller uendelig når noe er i veien. */
export function linjekost(nett: Løpenett, a: number, b: number): number {
  if (a === b) return 0
  if (!serRett(nett, a, b)) return Infinity
  const { bredde, kost } = nett
  const ax = a % bredde
  const ay = (a - ax) / bredde
  const bx = b % bredde
  const by = (b - bx) / bredde
  const n = Math.max(Math.abs(bx - ax), Math.abs(by - ay))
  let sum = (kost[a]! + kost[b]!) / 2
  for (let i = 1; i < n; i++) {
    sum += kost[Math.round(ay + ((by - ay) * i) / n) * bredde + Math.round(ax + ((bx - ax) * i) / n)]!
  }
  return (sum / n) * Math.hypot(bx - ax, by - ay)
}

/** Om to ruter etter hverandre i en vei er munningene i en undergang. */
const erHopp = (nett: Løpenett, a: number, b: number) => Boolean(nett.hopp && hoppMellom(nett, a, b))

/** Kostnaden for en vei av rette stykker. */
export function veikost(nett: Løpenett, vei: readonly number[]): number {
  let sum = 0
  for (let i = 1; i < vei.length; i++) sum += hoppMellom(nett, vei[i - 1]!, vei[i]!)?.lengde ?? linjekost(nett, vei[i - 1]!, vei[i]!)
  return sum
}

/** Trekkene fra rute til rute som lange rette stykker, der det ikke koster mer. */
export function rettUt(nett: Løpenett, vei: readonly number[]): number[] {
  if (vei.length < 3) return [...vei]
  const hittil = [0]
  for (let i = 1; i < vei.length; i++) hittil.push(hittil[i - 1]! + veikost(nett, [vei[i - 1]!, vei[i]!]))
  const ut = [vei[0]!]
  for (let i = 0; i < vei.length - 1; ) {
    let til = i + 1
    // Dobler skrittet så lenge streken er god nok, og halverer det når den ikke er det.
    if (!erHopp(nett, vei[i]!, vei[til]!)) {
      for (let steg = 1; steg >= 1; ) {
        const neste = til + steg
        const god =
          neste < vei.length && linjekost(nett, vei[i]!, vei[neste]!) <= (hittil[neste]! - hittil[i]!) * 1.002 + 0.05
        if (god) {
          til = neste
          steg *= 2
        } else steg = Math.floor(steg / 2)
      }
    }
    ut.push(vei[til]!)
    i = til
  }
  return ut
}

/** Om trekanten mellom tre ruter er helt åpen, så veien kan trekkes over den uten å hoppe over et hinder. */
function trekantFri(nett: Løpenett, a: number, b: number, c: number): boolean {
  const { bredde, stengt } = nett
  const [p, q, r] = [a, b, c]
    .map((i): [number, number] => [i % bredde, Math.floor(i / bredde)])
    .sort((m, n) => m[1] - n[1]) as [[number, number], [number, number], [number, number]]
  const ved = (fra: [number, number], til: [number, number], y: number) =>
    til[1] === fra[1] ? til[0] : fra[0] + ((til[0] - fra[0]) * (y - fra[1])) / (til[1] - fra[1])
  for (let y = p[1]; y <= r[1]; y++) {
    const flat = p[1] === r[1]
    const x1 = flat ? Math.min(p[0], q[0], r[0]) : ved(p, r, y)
    const x2 = flat ? Math.max(p[0], q[0], r[0]) : y <= q[1] && q[1] > p[1] ? ved(p, q, y) : ved(q, r, y)
    const til = Math.floor(Math.max(x1, x2))
    for (let x = Math.ceil(Math.min(x1, x2)); x <= til; x++) if (stengt[y * bredde + x]) return false
  }
  return true
}

/** Flest runder veien strammes. Hver runde flytter en knekk én rute. */
const MAKS_RUNDER = 150

/**
 * Strammer veien som en strikk, uten å flytte den til en annen side av et
 * hinder: en knekk faller bare bort når det ikke er noe mellom den og den rette
 * streken. Rutene på plassene i `via` er punkter veien skal innom. De kan flytte
 * seg høyst `slakk` ruter fra der de sto, så et trykk midt i smuget ikke gir en
 * knekk midt i smuget.
 */
export function stramGjennom(
  nett: Løpenett,
  vei: readonly number[],
  via: ReadonlySet<number> = new Set(),
  slakk = 0,
): number[] {
  const { bredde, høyde, stengt } = nett
  const avstand = (i: number, j: number) => {
    const ix = i % bredde
    const jx = j % bredde
    return Math.hypot(ix - jx, (i - ix) / bredde - (j - jx) / bredde)
  }
  /** `hjem` er der punktet veien skal innom, ble satt. */
  const ut = vei.map((rute, k) => ({ rute, hjem: via.has(k) ? rute : -1 }))
  const fast = (i: number) =>
    erHopp(nett, ut[i - 1]!.rute, ut[i]!.rute) || erHopp(nett, ut[i]!.rute, ut[i + 1]!.rute)
  for (let runde = 0; runde < MAKS_RUNDER; runde++) {
    let endret = false
    for (let i = 1; i < ut.length - 1; ) {
      const a = ut[i - 1]!.rute
      const { rute: s, hjem } = ut[i]!
      const c = ut[i + 1]!.rute
      if (hjem < 0 && (s === a || s === c)) {
        ut.splice(i, 1)
        continue
      }
      if (fast(i)) {
        i++
        continue
      }
      const nå = linjekost(nett, a, s) + linjekost(nett, s, c)
      if (hjem < 0 && linjekost(nett, a, c) <= nå + 0.02 && trekantFri(nett, a, s, c)) {
        ut.splice(i, 1)
        endret = true
        continue
      }
      const x = s % bredde
      const y = (s - x) / bredde
      let best = nå - 0.02
      let til = -1
      // Et punkt med slakk kan ha langt å gå, og tar lange skritt først.
      for (let steg = hjem < 0 ? 1 : 16; steg >= 1 && til < 0; steg >>= 1) {
        for (let k = 0; k < 8; k++) {
          const nx = x + NX[k]! * steg
          const ny = y + NY[k]! * steg
          if (nx < 0 || ny < 0 || nx >= bredde || ny >= høyde) continue
          const n = ny * bredde + nx
          if (stengt[n] || (hjem >= 0 && avstand(hjem, n) > slakk)) continue
          // Rett fram på hardt underlag er det minste det kan koste.
          if (avstand(a, n) + avstand(n, c) >= best) continue
          const pris = linjekost(nett, a, n) + linjekost(nett, n, c)
          if (pris >= best || !(trekantFri(nett, a, s, n) && trekantFri(nett, s, n, c))) continue
          best = pris
          til = n
        }
      }
      if (til >= 0) {
        ut[i]!.rute = til
        endret = true
      }
      i++
    }
    if (!endret) break
  }
  // Punktene veien skal innom, er ikke knekk i seg selv når den går rett.
  for (let i = 1; i < ut.length - 1; ) {
    const [a, s, c] = [ut[i - 1]!.rute, ut[i]!.rute, ut[i + 1]!.rute]
    const rett = s === a || s === c || (avstand(a, s) + avstand(s, c) - avstand(a, c) < 0.05 && serRett(nett, a, c))
    if (rett && !fast(i)) ut.splice(i, 1)
    else i++
  }
  return ut.map((p) => p.rute)
}
