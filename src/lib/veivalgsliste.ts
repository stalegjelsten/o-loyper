/**
 * Veivalgene på et strekk slik de vises: bokstavene, fargene, lengdene og hvem
 * som er lik hvem. Rene funksjoner; kroken som holder dem oppdatert, er
 * components/veivalgene.ts.
 */
import { banelengde } from './legs'
import { objektfarge } from './layoutverktoy'
import { besteValg } from './strekkmal'
import { avstandTilBane, prøver, skillerSeg } from './veilikhet'
import type { Avvistvei, Control, Punkt, Veialternativ } from './types'

/**
 * Fargene på veivalgene i kartet, som CMYK, i den rekkefølgen bokstavene har. De
 * er langt fra hverandre, og ingen er lilla (løypa), gul eller lys grønn, som
 * forsvinner i kartet. De skrives aldri på arket.
 */
const FARGER = ['0,0.95,0.85,0.05', '1,0.45,0,0.1', '0,0.6,1,0', '0.85,0,0.6,0.3', '0.1,0.7,1,0.55', '0,0.7,0.1,0.1'] as const

export const veivalgfarge = (plass: number): string => FARGER[plass % FARGER.length]!
/** Den samme fargen til knapper og lapper. */
export const veivalgCss = (plass: number): string => objektfarge(veivalgfarge(plass))

/** Flest veivalg på et strekk. */
export const MAKS_VALG = FARGER.length

/** Ett veivalg slik det vises. */
export interface VistValg {
  bokstav: string
  valg: Veialternativ
  /** Fra post til post langs veien, i kartets millimeter. */
  bane: Punkt[]
  lengdeM: number
  /** Meter opp og ned, når høydene er hentet. */
  stigning: { opp: number; ned: number } | null
  /** Regnet for løypa slik den er nå. Ellers er det den forrige veien med enden flyttet. */
  fersk: boolean
  /** Kartet viser ingen lovlig vei innom punktene. Da er den tegnet rett mellom dem. */
  ulovlig: boolean
}

export interface VistStrekk {
  nøkkel: string
  fra: Control
  til: Control
  luftM: number
  valg: VistValg[]
  /** Plassen til det beste veivalget, eller -1. */
  beste: number
  /** Det veier som regnes nå, er regnet av (`strekkgrunnlag`). */
  grunnlag: string
  /** Valgene er foreslått av appen, og ligger ikke i løypefila. */
  foreslått: boolean
  /** Forslagene løypeleggeren har avvist på strekket. */
  avvist: Avvistvei[]
  /** Forslagene er ikke regnet ennå. */
  venter: boolean
}

export const bokstav = (plass: number) => String.fromCharCode(65 + plass)

/** Hvor mye lenger veivalget er enn det korteste på strekket, i meter. */
export function lengreEnnKortest(strekk: Pick<VistStrekk, 'valg'>, plass: number): number {
  const kortest = Math.min(...strekk.valg.map((v) => Math.round(v.lengdeM)))
  return Math.round(strekk.valg[plass]!.lengdeM) - kortest
}

/** Om to veier i praksis er den samme: ingen steder mer enn `mm` fra hverandre. */
export function sammeVei(a: readonly Punkt[], b: readonly Punkt[], mm: number): boolean {
  return !skillerSeg(a, b, { avstand: mm, andel: 1e-6 }) && !skillerSeg(b, a, { avstand: mm, andel: 1e-6 })
}

/**
 * Plassen til veien som ligner mest på banen, når noen av dem i praksis er den
 * samme, ellers -1. Postene kan være flyttet litt siden banen ble regnet.
 */
function mestLik(bane: readonly Punkt[], veier: readonly Avvistvei[], ender: readonly [Punkt, Punkt], meterPerMm: number): number {
  const avstand = Math.max(6 / meterPerMm, banelengde([...bane]) * 0.05)
  const utenom = (a: readonly Punkt[], b: readonly Punkt[]) => {
    const unna = prøver(a, Math.max(0.3, avstand / 3)).map((p) => avstandTilBane(b, p))
    // Den lille andelen av avstanden skiller to som begge ligger nær nok.
    return unna.reduce((sum, d) => sum + (d > avstand ? 1 : 0) + (d / avstand) * 1e-3, 0) / unna.length
  }
  const ulikhet = veier.map((v) => {
    const vei = [ender[0], ...v.punkter, ender[1]]
    return Math.max(utenom(vei, bane), utenom(bane, vei))
  })
  const minst = Math.min(...ulikhet)
  return minst < 0.25 ? ulikhet.indexOf(minst) : -1
}

/**
 * De nye forslagene i den rekkefølgen de gamle hadde, så et veivalg beholder
 * bokstaven og fargen når en post flyttes og appen foreslår på nytt. De som ikke
 * var der før, kommer etter.
 */
export function iSammeRekkefølge(
  gamle: readonly Punkt[][],
  nye: readonly Veialternativ[],
  ender: readonly [Punkt, Punkt],
  meterPerMm: number,
): Veialternativ[] {
  const igjen = [...nye]
  const ut: Veialternativ[] = []
  for (const bane of gamle) {
    const i = mestLik(bane, igjen, ender, meterPerMm)
    if (i >= 0) ut.push(...igjen.splice(i, 1))
  }
  return [...ut, ...igjen]
}

/** Forslagene uten dem løypeleggeren har avvist. Hvert avvist tar bort høyst ett: det som ligner mest. */
export function utenAvviste(
  forslag: readonly Veialternativ[],
  avvist: readonly Avvistvei[],
  ender: readonly [Punkt, Punkt],
  meterPerMm: number,
): Veialternativ[] {
  const igjen = [...forslag]
  for (const a of avvist) {
    const i = mestLik([ender[0], ...a.punkter, ender[1]], igjen, ender, meterPerMm)
    if (i >= 0) igjen.splice(i, 1)
  }
  return igjen
}

/** Valgene som `VistStrekk` viser, med bokstav og det beste merket. */
export function medBokstaver(fra: Control, til: Control, valg: readonly Omit<VistValg, 'bokstav'>[]): Pick<VistStrekk, 'valg' | 'beste'> {
  return {
    valg: valg.map((v, i) => ({ ...v, bokstav: bokstav(i) })),
    beste: besteValg(fra, til, valg.map((v) => ({ ...v.valg, punkter: v.bane.slice(1, -1) }))),
  }
}

/** Plassen i `via` et nytt punkt skal ha, når veien gripes i punktet `p`. */
export function viaplass(bane: readonly Punkt[], via: readonly Punkt[], p: Punkt): number {
  const langs = (q: Punkt) => {
    let best = Infinity
    let her = 0
    let hittil = 0
    for (let i = 1; i < bane.length; i++) {
      const [a, b] = [bane[i - 1]!, bane[i]!]
      const l = Math.hypot(b.x - a.x, b.y - a.y)
      const t = l > 0 ? Math.max(0, Math.min(1, ((q.x - a.x) * (b.x - a.x) + (q.y - a.y) * (b.y - a.y)) / (l * l))) : 0
      const d = Math.hypot(q.x - a.x - t * (b.x - a.x), q.y - a.y - t * (b.y - a.y))
      if (d < best - 1e-9) {
        best = d
        her = hittil + t * l
      }
      hittil += l
    }
    return her
  }
  const ny = langs(p)
  const i = via.findIndex((q) => langs(q) > ny)
  return i < 0 ? via.length : i
}

/**
 * Der lappen med bokstaven og lengden skal stå: på veien, lengst fra de andre
 * veiene og lappene, og ikke oppå postene.
 */
export function lappeplasser(baner: readonly (readonly Punkt[])[], luft: number): Punkt[] {
  const satt: Punkt[] = []
  baner.forEach((bane, k) => {
    const l = banelengde([...bane])
    const punkter = prøver(bane, Math.max(0.5, l / 60))
    const andre = baner.filter((_, i) => i !== k)
    let best = { p: punkter[Math.floor(punkter.length / 2)]!, verdi: -Infinity }
    punkter.forEach((p, i) => {
      const andel = i / Math.max(1, punkter.length - 1)
      if (andel < 0.12 || andel > 0.88) return
      const tilVei = andre.length > 0 ? Math.min(...andre.map((b) => avstandTilBane(b, p))) : 0
      const tilLapp = satt.length > 0 ? Math.min(...satt.map((q) => Math.hypot(q.x - p.x, q.y - p.y))) : Infinity
      // Avstand utover det lappen trenger, er ikke verdt noe; da er midten bedre.
      const verdi = Math.min(tilVei, luft) + 2 * Math.min(tilLapp, luft) - Math.abs(andel - 0.5) * luft * 0.5
      if (verdi > best.verdi) best = { p, verdi }
    })
    satt.push(best.p)
  })
  return satt
}
