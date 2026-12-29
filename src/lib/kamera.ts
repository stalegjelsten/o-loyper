/**
 * Kameraet bak løperen i avspillingen («Bakfra»): løperen står nederst i
 * bildet og løper oppover, med veien videre foran seg, og kartet følger hele
 * tiden.
 *
 * Et bilde som flytter seg over hele synsfeltet mens kroppen sitter stille, gjør
 * folk kvalme, og aller mest når det dreies. Standardkameraet er derfor
 * **rolig**: det ser samme vei gjennom et strekk, dreier sjelden og sakte, og
 * holder én målestokk hele løpet. Det **levende** dreier med løperen og zoomer
 * til den neste posten.
 *
 * Alt er i kartets millimeter (y nordover) og ms; retninger er vinkler i
 * radianer mot klokka fra øst, og målestokken er skjermpiksler per millimeter.
 * Modulen er ren. Fra kartarkivet utenfor appen (`calmPlan`, `calmPlace`,
 * `aimBehind` og `damp` i `playback.js` der), der avstandene er meter: 1 mm er
 * 10 m her, som på et kart i 1:10 000, så et sprintkart vises tilsvarende nærmere.
 *
 * I 3D (lib/terreng.ts) ser det samme kameraet skrått ned på terrenget: `Skråkamera`
 * sier hvordan, og da tar veien videre mindre plass i bildet.
 */
import { posisjonVedTid } from './avspilling'
import { sistFør, type Tidspunkt } from './lopsspor'

/** Slik ser kameraet: `rolig` som standard, `levende` når brukeren har valgt det. */
export type Kameraslag = 'rolig' | 'levende'

/** Hvor langt ned i bildet løperen står. */
export const NEDE = 0.74

/** Ruta kameraet har (piksler), og hvor langt ut og inn kartet kan zoomes (piksler per mm). */
export interface Kameraflate {
  b: number
  h: number
  min: number
  maks: number
}

/** Kameraet i 3D: brennvidden i piksler, og hvor bratt det ser ned (radianer, π/2 er rett ned). */
export interface Skråkamera {
  brenn: number
  skrå: number
}

/** Dit kameraet skal: stedet som står ved `NEDE`, retningen som er opp, og målestokken. */
export interface Kameramål {
  x: number
  y: number
  opp: number
  skala: number
}

/** Kartet viser minst så mange mm langs den korteste siden. */
const MINST_MM = 45
/** I 3D er det så mange ved løperen: resten av bildet ser lenger fram. */
const MINST_MM_3D = 25
/** Kartet zoomes ikke lenger ut enn dette (mm i høyden) for å vise veien videre. */
const LENGST_FRAM_MM = 150
/** Stedet er et snitt over så mange sekunder av avspillingen på hver side, så småsvinger ikke rister kartet. */
const SNITT_S = 1.5
/** Et spor uten poster deles i biter på så mange sekunder. */
const BIT_S = 150

/** Det rolige: så mange sekunder (avspilling) før en post dreier det mot neste strekk. */
const FØR_POST_S = 3
/** Hva en dreining koster, i sekunder med veien på tvers: enhver, og mer for en halv. */
const DREIEKOST: readonly [number, number] = [3, 7]
/** Terrenget glir høyst så mange bildehøyder i sekundet. */
const GLI = 0.25
/** Retningene det velges mellom. */
const RETNINGER = 24

/** Det levende: retningen er snittet så mange sekunder av avspillingen fram, mellom grensene (s i løpet). */
const SE_FRAM_S = 11
const SE_FRAM_MINST_S = 50
const SE_FRAM_MEST_S = 200
/** Strekket ut fra posten vises når den er nærmere enn dette (s avspilling, og s i løpet). */
const SNART_S = 4.5
const SNART_LØPET_S = 15

/** Vinkelen mellom −π og π. */
export const vinkel = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a))

/** Plassen til løperen i bildet: opp til kanten, ned til den, og ut til siden. */
const rom = (f: Kameraflate) => ({ opp: f.h * (NEDE - 0.08), ned: f.h * (1 - NEDE - 0.04), side: f.b * 0.42 })

/** Stedet kameraet ser på: snittet rundt løperen, tyngst der hen er. */
export function kamerasted(punkter: readonly Tidspunkt[], t: number, fart: number): { x: number; y: number } {
  return { x: rundtLøperen(punkter, t, fart, SNITT_S, (p) => p.x), y: rundtLøperen(punkter, t, fart, SNITT_S, (p) => p.y) }
}

/** Snittet av `verdi` så mange sekunder (avspilling) på hver side av løperen, tyngst der hen er. */
export function rundtLøperen(
  punkter: readonly Tidspunkt[],
  t: number,
  fart: number,
  sekunder: number,
  verdi: (p: Tidspunkt) => number,
): number {
  const nær = Math.max(0, Math.min(sekunder * 1000 * fart, t - punkter[0].t, punkter[punkter.length - 1].t - t))
  let sum = 0
  let vekter = 0
  for (let k = -4; k <= 4; k++) {
    const vekt = 5 - Math.abs(k)
    sum += verdi(posisjonVedTid(punkter, t + (nær * k) / 4)) * vekt
    vekter += vekt
  }
  return sum / vekter
}

/** Hvordan det rolige kameraet følger et spor: én målestokk, og retningen som er opp ved en tid. */
export interface Kameraplan {
  skala: number
  opp: (t: number) => number
}

/**
 * Planen for det rolige kameraet. Retningene velges samlet: hvert sekund av
 * avspillingen koster mer jo lenger veien er fra rett opp, og hver dreining koster
 * også. Et langt strekk får dermed sin egen retning, mens korte strekk fram og
 * tilbake, eller en rask avspilling, ikke dreier kartet. `poster` er tidene ved
 * postene.
 */
export function roligPlan(
  punkter: readonly Tidspunkt[],
  poster: readonly number[],
  fart: number,
  flate: Kameraflate,
  i3d: Skråkamera | null = null,
): Kameraplan {
  const start = punkter[0].t
  const slutt = punkter[punkter.length - 1].t
  const grenser = [start]
  const kjente = [...poster].filter((t) => t > start && t < slutt).sort((a, b) => a - b)
  if (kjente.length > 0) {
    for (const t of kjente) if (t > grenser[grenser.length - 1]) grenser.push(t)
  } else for (let t = start + BIT_S * 1000; t < slutt; t += BIT_S * 1000) grenser.push(t)
  grenser.push(slutt)
  const biter = grenser.slice(1).map((til, i) => {
    const fra = grenser[i]
    const p = posisjonVedTid(punkter, fra)
    const q = posisjonVedTid(punkter, til)
    const lengde = Math.hypot(q.x - p.x, q.y - p.y)
    return {
      fra,
      til,
      retning: Math.atan2(q.y - p.y, q.x - p.x),
      vekt: ((til - fra) / 1000 / fart) * Math.min(1, lengde / 10),
      opp: 0,
    }
  })

  const vei = (k: number) => (k / RETNINGER) * 2 * Math.PI
  let kost: number[] | null = null
  const forrige: number[][] = []
  for (const bit of biter) {
    const neste: number[] = []
    const fra: number[] = []
    for (let k = 0; k < RETNINGER; k++) {
      let best = kost ? Infinity : 0
      let b = k
      for (let j = 0; kost && j < RETNINGER; j++) {
        const dreining = j === k ? 0 : DREIEKOST[0] + (DREIEKOST[1] * Math.abs(vinkel(vei(k) - vei(j)))) / Math.PI
        if (kost[j] + dreining < best) {
          best = kost[j] + dreining
          b = j
        }
      }
      fra.push(b)
      neste.push(best + bit.vekt * (1 - Math.cos(bit.retning - vei(k))))
    }
    forrige.push(fra)
    kost = neste
  }
  let k = kost!.indexOf(Math.min(...kost!))
  for (let n = biter.length - 1; n >= 0; n--) {
    biter[n].opp = vei(k)
    k = forrige[n][k]
  }

  // Målestokken: de fleste strekkene får plass fra der de begynner, og
  // terrenget farer ikke forbi.
  const { opp, ned, side } = rom(flate)
  let løpt = 0
  const passer = biter
    .map((bit) => {
      const p = posisjonVedTid(punkter, bit.fra)
      const [ux, uy] = [Math.cos(bit.opp), Math.sin(bit.opp)]
      let mest = 0
      let sist: { x: number; y: number } = p
      for (let j = sistFør(punkter, bit.fra) + 1; j < punkter.length && punkter[j].t <= bit.til; j++) {
        const [dx, dy] = [punkter[j].x - p.x, punkter[j].y - p.y]
        const v = dx * ux + dy * uy
        const h = Math.abs(dy * ux - dx * uy)
        // Målestokken som setter stedet akkurat inni bildet, som 1/skala. Skrått
        // ovenfra kommer den av avstanden til kameraet.
        const [n, c] = i3d ? [Math.sin(i3d.skrå), Math.cos(i3d.skrå) / i3d.brenn] : [1, 0]
        mest = Math.max(mest, Math.max(v > 0 ? (v * n) / opp : (-v * n) / ned, h / side) - v * c)
        løpt += Math.hypot(punkter[j].x - sist.x, punkter[j].y - sist.y)
        sist = punkter[j]
      }
      return mest > 0 ? 1 / mest : Infinity
    })
    .sort((a, b) => a - b)
  const gli = løpt > 0 ? (GLI * flate.h * ((slutt - start) / 1000)) / (løpt * fart) : Infinity
  return {
    skala: Math.max(
      flate.min,
      flate.h / LENGST_FRAM_MM,
      Math.min(flate.maks, Math.min(flate.b, flate.h) / (i3d ? MINST_MM_3D : MINST_MM), gli, passer[Math.floor(passer.length * 0.3)]),
    ),
    opp(t) {
      const snart = t + FØR_POST_S * 1000 * fart
      let ut = biter[0].opp
      for (const bit of biter) if (bit.fra <= snart) ut = bit.opp
      return ut
    },
  }
}

/**
 * Dit det levende kameraet skal: retningen er mot snittet av der løperen er en
 * stund framover, så kartet begynner å dreie i god tid før en post, og
 * målestokken har plass til veien fram til neste post. `sist` er forrige svar,
 * og `oppNå` retningen som er opp nå: veien skal ha plass mens kartet dreier også.
 */
export function levendeMål(
  punkter: readonly Tidspunkt[],
  poster: readonly number[],
  t: number,
  fart: number,
  flate: Kameraflate,
  sist: Kameramål | null = null,
  oppNå: number | null = null,
  i3d: Skråkamera | null = null,
): Kameramål {
  const slutt = punkter[punkter.length - 1].t
  const her = posisjonVedTid(punkter, t)
  const { x, y } = kamerasted(punkter, t, fart)
  const fram = Math.min(SE_FRAM_MEST_S, Math.max(SE_FRAM_MINST_S, SE_FRAM_S * fart)) * 1000
  let ax = 0
  let ay = 0
  for (let k = 1; k <= 8; k++) {
    const p = posisjonVedTid(punkter, Math.min(slutt, t + (fram * k) / 8))
    ax += (p.x - x) / 8
    ay += (p.y - y) / 8
  }
  const opp = Math.hypot(ax, ay) > 1.2 ? Math.atan2(ay, ax) : (sist?.opp ?? Math.PI / 2)
  const snart = t + Math.max(SNART_S * fart, SNART_LØPET_S) * 1000
  const til = Math.min(slutt, poster.find((p) => p >= snart) ?? (poster.length ? slutt : snart + BIT_S * 1000))
  const plass = rom(flate)
  let skala = Math.min(flate.maks, Math.min(flate.b, flate.h) / (i3d ? MINST_MM_3D : MINST_MM))
  const minst = i3d ? skala / 4 : flate.h / LENGST_FRAM_MM
  for (let j = sistFør(punkter, t) + 1; j < punkter.length && punkter[j].t <= til; j++) {
    const [dx, dy] = [punkter[j].x - her.x, punkter[j].y - her.y]
    for (const e of oppNå === null ? [opp] : [opp, oppNå]) {
      const [ux, uy] = [Math.cos(e), Math.sin(e)]
      const v = dx * ux + dy * uy
      const h = Math.abs(dy * ux - dx * uy)
      if (i3d) {
        // Avstanden til kameraet som setter stedet akkurat inni bildet.
        const n = Math.sin(i3d.skrå)
        const d =
          i3d.brenn * Math.max(v > 0 ? (v * n) / plass.opp : (-v * n) / plass.ned, h / plass.side) - v * Math.cos(i3d.skrå)
        if (d > 0) skala = Math.min(skala, i3d.brenn / d)
        continue
      }
      if (v !== 0) skala = Math.min(skala, v > 0 ? plass.opp / v : plass.ned / -v)
      if (h > 0) skala = Math.min(skala, plass.side / h)
    }
  }
  skala = Math.max(flate.min, minst, skala)
  // Litt mer plass enn før er ikke verdt en zoom.
  if (sist && skala >= sist.skala && skala < sist.skala * 1.5) skala = sist.skala
  return { x, y, opp, skala }
}

/** Et tall som glir mot et mål, med farten det har. */
export interface Glidende {
  v: number
  fart: number
}

/** Flytter `g` mykt mot `til` på omtrent `tid` sekunder, uten å gå forbi (kritisk dempet). */
export function demp(g: Glidende, til: number, tid: number, dt: number): void {
  const w = 2 / tid
  const e = Math.exp(-w * dt)
  const d = g.v - til
  const k = (g.fart + w * d) * dt
  g.v = til + (d + k) * e
  g.fart = (g.fart - w * k) * e
}

/** Hvor mye større løperne tegnes på en TV-visning av `b` × `h` piksler: en skjerm ses fra tre meter, ikke en halv. */
export const tvSkala = (b: number, h: number): number => Math.min(2.2, Math.max(1, Math.min(b / 1000, h / 600)))
