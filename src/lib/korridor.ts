/**
 * Korridor: kartet synes bare i et belte langs en linje, resten er hvitt.
 *
 * I korridor-O skal løperen holde seg innenfor et smalt belte av kartet.
 * Korridoren er en midtlinje med en bredde i hvert punkt: mellom punktene
 * glir bredden jevnt fra den ene til den andre, så beltet kan snevres inn og
 * åpnes underveis.
 *
 * Kanten regnes ikke ut som to parallelle linjer. De krysser seg selv i
 * krappe svinger, og en korridor som går i sløyfe eller krysser en annen,
 * ville måtte slås sammen bit for bit. I stedet måles avstanden til
 * midtlinja i et fint rutenett — minus den halve bredden der — og kanten er
 * der den avstanden er null (marching squares). Svingene blir runde av seg
 * selv, og flere korridorer i samme løype blir én åpning.
 *
 * Midtlinja går som en myk kurve gjennom punktene (en sentripetal
 * Catmull–Rom-kurve, som er kubiske Bézier-stykker), så korridoren svinger
 * jevnt slik den gjør når den tegnes med Bézier-kurver i et tegneprogram.
 * Med `kantet` går den i rette stykker fra punkt til punkt.
 *
 * Alt er i kartets millimeter, som resten av layouten.
 */
import type { Punkt } from './types'

/** En korridor: midtlinja og bredden (hele, ikke den halve) i hvert punkt. */
export interface Korridor {
  punkter: Punkt[]
  bredder?: number[]
  /** Rette stykker mellom punktene, i stedet for en myk kurve gjennom dem. */
  kantet?: boolean
}

/** Bredden en ny korridor får, i meter i terrenget. */
export const STANDARD_KORRIDORBREDDE_M = 60
/** Smalere enn dette blir ikke korridoren, i millimeter i kartet. */
export const MINSTE_KORRIDORBREDDE = 0.5

/** Bredden i punkt `i`, i millimeter i kartet. */
export function korridorbredde(k: Korridor, i: number, standard: number): number {
  const b = k.bredder?.[i]
  return Math.max(MINSTE_KORRIDORBREDDE, typeof b === 'number' && Number.isFinite(b) && b > 0 ? b : standard)
}

/** Meter i terrenget som millimeter i kartet. */
export function meterTilKartMm(meter: number, kartmålestokk: number): number {
  return (meter * 1000) / kartmålestokk
}

/** Millimeter i kartet som meter i terrenget. */
export function kartMmTilMeter(mm: number, kartmålestokk: number): number {
  return (mm * kartmålestokk) / 1000
}

/**
 * Breddene etter at et punkt er satt inn etter punkt `etter`: det nye får
 * bredden midt mellom naboene, så beltet ikke endrer seg.
 */
export function bredderMedNyttPunkt(k: Korridor, etter: number, standard: number): number[] {
  const n = k.punkter.length
  const alle = Array.from({ length: n }, (_, i) => korridorbredde(k, i, standard))
  const a = alle[etter] ?? standard
  const b = alle[Math.min(n - 1, etter + 1)] ?? a
  return [...alle.slice(0, etter + 1), (a + b) / 2, ...alle.slice(etter + 1)]
}

/** Breddene etter at punkt `i` er tatt bort. */
export function bredderUtenPunkt(k: Korridor, i: number, standard: number): number[] {
  return k.punkter.map((_, j) => korridorbredde(k, j, standard)).filter((_, j) => j !== i)
}

/**
 * Der kanten står ved punkt `i`: til venstre og høyre for midtlinja, en halv
 * bredde ut, på tvers av retningen gjennom punktet. Til breddehåndtakene.
 */
export function kantpunkter(k: Korridor, i: number, standard: number): { venstre: Punkt; høyre: Punkt } | null {
  const p = k.punkter[i]
  if (!p) return null
  const før = k.punkter[i - 1] ?? p
  const etter = k.punkter[i + 1] ?? p
  // Retningen kurven har gjennom punktet, så knottene står på kanten.
  const myk = !k.kantet && k.punkter.length > 2
  const a = myk && i > 0 ? kurvepunkt(k.punkter, i - 1, 0.97) : før
  const b = myk && i < k.punkter.length - 1 ? kurvepunkt(k.punkter, i, 0.03) : etter
  let dx = b.x - a.x
  let dy = b.y - a.y
  const len = Math.hypot(dx, dy)
  if (len === 0) {
    dx = 1
    dy = 0
  } else {
    dx /= len
    dy /= len
  }
  const h = korridorbredde(k, i, standard) / 2
  return {
    venstre: { x: p.x - dy * h, y: p.y + dx * h },
    høyre: { x: p.x + dy * h, y: p.y - dx * h },
  }
}

/** Bredden et breddehåndtak dratt til `p` gir punkt `i`: to ganger avstanden til midtlinja. */
export function breddeFraHåndtak(k: Korridor, i: number, p: Punkt): number {
  const m = k.punkter[i]
  if (!m) return MINSTE_KORRIDORBREDDE
  return Math.max(MINSTE_KORRIDORBREDDE, 2 * Math.hypot(p.x - m.x, p.y - m.y))
}

/** Så mange ruter regnes det i på det meste; over det blir rutene større. */
const MAKS_RUTER = 2_000_000

interface Stykke {
  ax: number
  ay: number
  bx: number
  by: number
  /** Halv bredde i hver ende. */
  ha: number
  hb: number
}

function stykker(korridorer: readonly Korridor[], standard: number): Stykke[] {
  const ut: Stykke[] = []
  for (const k of korridorer) {
    const p = k.punkter
    if (p.length === 0) continue
    if (p.length === 1) {
      const h = korridorbredde(k, 0, standard) / 2
      ut.push({ ax: p[0]!.x, ay: p[0]!.y, bx: p[0]!.x, by: p[0]!.y, ha: h, hb: h })
      continue
    }
    const myk = !k.kantet && p.length > 2
    for (let i = 1; i < p.length; i++) {
      const ha = korridorbredde(k, i - 1, standard) / 2
      const hb = korridorbredde(k, i, standard) / 2
      // En myk kurve deles i korte, rette biter; bredden glir jevnt langs den.
      const biter = myk ? kurvebiter(p[i - 1]!, p[i]!) : 1
      let forrige = p[i - 1]!
      for (let j = 1; j <= biter; j++) {
        const u = j / biter
        const her = j === biter ? p[i]! : kurvepunkt(p, i - 1, u)
        ut.push({
          ax: forrige.x,
          ay: forrige.y,
          bx: her.x,
          by: her.y,
          ha: ha + ((j - 1) / biter) * (hb - ha),
          hb: ha + u * (hb - ha),
        })
        forrige = her
      }
    }
  }
  return ut
}

/** Så mange rette biter et stykke av kurven deles i: én per knappe millimeter. */
function kurvebiter(a: Punkt, b: Punkt): number {
  return Math.min(40, Math.max(4, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 0.8)))
}

/**
 * Punktet på kurven mellom punkt `i` og `i + 1`, `u` av veien (0–1).
 * Sentripetal Catmull–Rom: kurven går gjennom alle punktene, og slår ikke
 * sløyfer eller skyter over når punktene står ujevnt. I endene speiles
 * naboen, og en korridor som ender der den begynner, lukkes mykt.
 */
function kurvepunkt(p: readonly Punkt[], i: number, u: number): Punkt {
  const n = p.length
  const p1 = p[i]!
  const p2 = p[i + 1]!
  const lukket = n > 3 && p[0]!.x === p[n - 1]!.x && p[0]!.y === p[n - 1]!.y
  const p0 = p[i - 1] ?? (lukket ? p[n - 2]! : { x: 2 * p1.x - p2.x, y: 2 * p1.y - p2.y })
  const p3 = p[i + 2] ?? (lukket ? p[1]! : { x: 2 * p2.x - p1.x, y: 2 * p2.y - p1.y })
  const steg = (a: Punkt, b: Punkt) => Math.max(1e-4, Math.sqrt(Math.hypot(b.x - a.x, b.y - a.y)))
  const t1 = steg(p0, p1)
  const t2 = t1 + steg(p1, p2)
  const t3 = t2 + steg(p2, p3)
  const t = t1 + u * (t2 - t1)
  const bland = (a: Punkt, b: Punkt, ta: number, tb: number): Punkt => {
    const v = (t - ta) / (tb - ta)
    return { x: a.x + v * (b.x - a.x), y: a.y + v * (b.y - a.y) }
  }
  const a1 = bland(p0, p1, 0, t1)
  const a2 = bland(p1, p2, t1, t2)
  const a3 = bland(p2, p3, t2, t3)
  return bland(bland(a1, a2, 0, t2), bland(a2, a3, t1, t3), t1, t2)
}

/** Midtlinja slik korridoren følger den: kurven gjennom punktene, eller de rette stykkene. */
export function midtlinje(k: Korridor): Punkt[] {
  const p = k.punkter
  if (k.kantet || p.length <= 2) return [...p]
  const ut: Punkt[] = [p[0]!]
  for (let i = 1; i < p.length; i++) {
    const biter = kurvebiter(p[i - 1]!, p[i]!)
    for (let j = 1; j < biter; j++) ut.push(kurvepunkt(p, i - 1, j / biter))
    ut.push(p[i]!)
  }
  return ut
}

const lager = new Map<string, Punkt[][]>()
const MAKS_LAGER = 24

/**
 * Kanten rundt korridorene, som lukkede ringer: ytterkanten av hvert belte,
 * og øyer av hvitt der en korridor går i sløyfe. Ringene overlapper ikke, så
 * de kan fylles med partall-ulik sammen med en ytre ramme: det som da fylles,
 * er alt utenfor korridorene.
 */
export function korridorRinger(korridorer: readonly Korridor[], standard: number): Punkt[][] {
  const biter = stykker(korridorer, standard)
  if (biter.length === 0) return []
  const nøkkel = JSON.stringify(biter)
  const husket = lager.get(nøkkel)
  if (husket) return husket

  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  let smalest = Infinity
  for (const s of biter) {
    const h = Math.max(s.ha, s.hb)
    minX = Math.min(minX, s.ax - h, s.bx - h)
    minY = Math.min(minY, s.ay - h, s.by - h)
    maxX = Math.max(maxX, s.ax + h, s.bx + h)
    maxY = Math.max(maxY, s.ay + h, s.by + h)
    smalest = Math.min(smalest, s.ha, s.hb)
  }
  // Rutene er små nok til at det smaleste stedet får en jevn kant, men ikke
  // flere enn at et stort kart går fort.
  let h = Math.min(0.3, Math.max(0.08, smalest / 8))
  const areal = (maxX - minX + 6 * h) * (maxY - minY + 6 * h)
  if (areal / (h * h) > MAKS_RUTER) h = Math.sqrt(areal / MAKS_RUTER)
  const x0 = minX - 3 * h
  const y0 = minY - 3 * h
  const B = Math.ceil((maxX - minX) / h) + 7
  const H = Math.ceil((maxY - minY) / h) + 7

  // Avstanden til nærmeste midtlinje, minus den halve bredden der. Negativ
  // inne i korridoren. Bare rutene nær et stykke regnes; resten er langt ute.
  const felt = new Float32Array(B * H).fill(1e6)
  for (const s of biter) {
    const dx = s.bx - s.ax
    const dy = s.by - s.ay
    const len2 = dx * dx + dy * dy
    const luft = Math.max(s.ha, s.hb) + 2 * h
    const i0 = Math.max(0, Math.floor((Math.min(s.ax, s.bx) - luft - x0) / h))
    const i1 = Math.min(B - 1, Math.ceil((Math.max(s.ax, s.bx) + luft - x0) / h))
    const j0 = Math.max(0, Math.floor((Math.min(s.ay, s.by) - luft - y0) / h))
    const j1 = Math.min(H - 1, Math.ceil((Math.max(s.ay, s.by) + luft - y0) / h))
    for (let j = j0; j <= j1; j++) {
      const py = y0 + j * h
      for (let i = i0; i <= i1; i++) {
        const px = x0 + i * h
        let t = len2 > 0 ? ((px - s.ax) * dx + (py - s.ay) * dy) / len2 : 0
        t = t < 0 ? 0 : t > 1 ? 1 : t
        const d = Math.hypot(px - (s.ax + t * dx), py - (s.ay + t * dy)) - (s.ha + t * (s.hb - s.ha))
        const k = j * B + i
        if (d < felt[k]!) felt[k] = d
      }
    }
  }

  const ringer = nivåkurver(felt, B, H, x0, y0, h, Math.min(0.02, h / 8))

  if (lager.size >= MAKS_LAGER) lager.delete(lager.keys().next().value!)
  lager.set(nøkkel, ringer)
  return ringer
}

/**
 * Kurvene der feltet går gjennom null (marching squares), som lukkede ringer
 * med det negative på venstre hånd. `felt` har `B` × `H` verdier, rad for
 * rad fra (`x0`, `y0`) med rutestørrelse `h`. Ringene forenkles med
 * `toleranse`, og overlapper ikke, så de kan fylles med partall-ulik.
 */
export function nivåkurver(
  felt: Float32Array,
  B: number,
  H: number,
  x0: number,
  y0: number,
  h: number,
  toleranse: number,
): Punkt[][] {
  // Marching squares. Hver rute gir null, ett eller to stykker av kanten, fra
  // én rutekant til en annen, med korridoren på venstre hånd. Rutekantene har
  // hvert sitt nummer, så stykkene kan hektes sammen til ringer.
  const vannrett = (i: number, j: number) => 2 * (j * B + i)
  const loddrett = (i: number, j: number) => 2 * (j * B + i) + 1
  const neste = new Map<number, number>()
  const sted = new Map<number, Punkt>()
  const kryss = (kant: number, ax: number, ay: number, fa: number, bx: number, by: number, fb: number) => {
    if (!sted.has(kant)) {
      const t = fa / (fa - fb)
      sted.set(kant, { x: ax + t * (bx - ax), y: ay + t * (by - ay) })
    }
    return kant
  }
  for (let j = 0; j < H - 1; j++) {
    for (let i = 0; i < B - 1; i++) {
      const f00 = felt[j * B + i]!
      const f10 = felt[j * B + i + 1]!
      const f01 = felt[(j + 1) * B + i]!
      const f11 = felt[(j + 1) * B + i + 1]!
      const kode = (f00 < 0 ? 1 : 0) | (f10 < 0 ? 2 : 0) | (f11 < 0 ? 4 : 0) | (f01 < 0 ? 8 : 0)
      if (kode === 0 || kode === 15) continue
      const xa = x0 + i * h
      const xb = xa + h
      const ya = y0 + j * h
      const yb = ya + h
      const nede = () => kryss(vannrett(i, j), xa, ya, f00, xb, ya, f10)
      const oppe = () => kryss(vannrett(i, j + 1), xa, yb, f01, xb, yb, f11)
      const venstre = () => kryss(loddrett(i, j), xa, ya, f00, xa, yb, f01)
      const høyre = () => kryss(loddrett(i + 1, j), xb, ya, f10, xb, yb, f11)
      const fra = (a: number, b: number) => neste.set(a, b)
      switch (kode) {
        case 1: fra(nede(), venstre()); break
        case 2: fra(høyre(), nede()); break
        case 3: fra(høyre(), venstre()); break
        case 4: fra(oppe(), høyre()); break
        case 6: fra(oppe(), nede()); break
        case 7: fra(oppe(), venstre()); break
        case 8: fra(venstre(), oppe()); break
        case 9: fra(nede(), oppe()); break
        case 11: fra(høyre(), oppe()); break
        case 12: fra(venstre(), høyre()); break
        case 13: fra(nede(), høyre()); break
        case 14: fra(venstre(), nede()); break
        // To hjørner på skrå er inne: midten av ruta avgjør om de henger sammen.
        case 5:
          if (f00 + f10 + f01 + f11 < 0) {
            fra(oppe(), venstre())
            fra(nede(), høyre())
          } else {
            fra(nede(), venstre())
            fra(oppe(), høyre())
          }
          break
        case 10:
          if (f00 + f10 + f01 + f11 < 0) {
            fra(høyre(), oppe())
            fra(venstre(), nede())
          } else {
            fra(høyre(), nede())
            fra(venstre(), oppe())
          }
          break
      }
    }
  }

  const ringer: Punkt[][] = []
  const brukt = new Set<number>()
  for (const start of neste.keys()) {
    if (brukt.has(start)) continue
    const ring: Punkt[] = []
    let k: number | undefined = start
    while (k !== undefined && !brukt.has(k)) {
      brukt.add(k)
      ring.push(sted.get(k)!)
      k = neste.get(k)
    }
    if (k === start && ring.length >= 3) ringer.push(forenklet(ring, toleranse))
  }
  return ringer
}

/** Tar bort punktene som ligger nærmere enn `toleranse` fra linja mellom naboene (Douglas–Peucker). */
function forenklet(ring: Punkt[], toleranse: number): Punkt[] {
  const n = ring.length
  if (n < 8) return ring
  // En ring har ingen ender: del den i to buer mellom to punkter langt fra hverandre.
  let fjernest = 0
  let lengst = -1
  for (let i = 1; i < n; i++) {
    const d = Math.hypot(ring[i]!.x - ring[0]!.x, ring[i]!.y - ring[0]!.y)
    if (d > lengst) {
      lengst = d
      fjernest = i
    }
  }
  const behold = new Uint8Array(n + 1)
  behold[0] = behold[fjernest] = behold[n] = 1
  const p = (i: number) => ring[i % n]!
  const stabel: [number, number][] = [
    [0, fjernest],
    [fjernest, n],
  ]
  while (stabel.length > 0) {
    const [a, b] = stabel.pop()!
    if (b - a < 2) continue
    const pa = p(a)
    const pb = p(b)
    const dx = pb.x - pa.x
    const dy = pb.y - pa.y
    const len = Math.hypot(dx, dy)
    let verst = -1
    let størst = toleranse
    for (let i = a + 1; i < b; i++) {
      const q = p(i)
      const d = len > 0 ? Math.abs((q.x - pa.x) * dy - (q.y - pa.y) * dx) / len : Math.hypot(q.x - pa.x, q.y - pa.y)
      if (d > størst) {
        størst = d
        verst = i
      }
    }
    if (verst < 0) continue
    behold[verst] = 1
    stabel.push([a, verst], [verst, b])
  }
  return ring.filter((_, i) => behold[i] === 1)
}

/** Boksen rundt ringene, med `luft` på hver side. `null` uten ringer. */
export function boksRundtRinger(
  ringer: readonly (readonly Punkt[])[],
  luft: number,
): { minX: number; minY: number; maxX: number; maxY: number } | null {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const r of ringer) {
    for (const q of r) {
      if (q.x < minX) minX = q.x
      if (q.y < minY) minY = q.y
      if (q.x > maxX) maxX = q.x
      if (q.y > maxY) maxY = q.y
    }
  }
  if (!Number.isFinite(minX)) return null
  return { minX: minX - luft, minY: minY - luft, maxX: maxX + luft, maxY: maxY + luft }
}

/**
 * Det hvite rundt korridorene: en ramme langt utenfor arket, og ringene som
 * hull i den. Fylles med partall-ulik. Tom uten korridorer.
 */
export function hvittRundtKorridorer(korridorer: readonly Korridor[], standard: number): Punkt[][] {
  const ringer = korridorRinger(korridorer, standard)
  // To meter kart til hver kant: lenger ut enn noe ark rekker.
  const ytre = boksRundtRinger(ringer, 2000)
  if (!ytre) return []
  return [
    [
      { x: ytre.minX, y: ytre.minY },
      { x: ytre.maxX, y: ytre.minY },
      { x: ytre.maxX, y: ytre.maxY },
      { x: ytre.minX, y: ytre.maxY },
    ],
    ...ringer,
  ]
}

/** Om punktet ligger inne i en av korridorene. */
export function iKorridor(korridorer: readonly Korridor[], standard: number, p: Punkt): boolean {
  for (const s of stykker(korridorer, standard)) {
    const dx = s.bx - s.ax
    const dy = s.by - s.ay
    const len2 = dx * dx + dy * dy
    let t = len2 > 0 ? ((p.x - s.ax) * dx + (p.y - s.ay) * dy) / len2 : 0
    t = t < 0 ? 0 : t > 1 ? 1 : t
    if (Math.hypot(p.x - (s.ax + t * dx), p.y - (s.ay + t * dy)) <= s.ha + t * (s.hb - s.ha)) return true
  }
  return false
}
