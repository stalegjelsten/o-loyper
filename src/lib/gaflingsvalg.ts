/**
 * Å velge ut noen av variantene i en gaflet løype, som i Utskrift: fem
 * gaflinger med tre greiner gir 243 varianter, og ingen vil krysse av dem én og
 * én. Her velges de etter greinene de løper, eller som et jevnt utvalg.
 */
import { løypestruktur, type Strukturledd, type Variant } from './gafling'
import { spredteGaflinger } from './gaflingsfordeling'
import type { Course } from './types'

/** Et sted løperne skilles: en gafling, eller en sommerfugl der sløyfene løpes i ulik rekkefølge. */
export interface Greinsted {
  /** Leddet det går fra, som er unikt i løypa. */
  ledd: string
  /** Posten det går fra. */
  postId: string
  slag: 'gafling' | 'sløyfe'
  /** Bokstavene greinene har i variantkoden. Plassen er fargen, som i treet og på kartet. */
  greiner: string[]
  /** Greina stedet ligger inne i, når en grein gafles videre. */
  inni: string | null
}

type Kode = Pick<Variant, 'kode'>

/** Alle stedene i løypa der løperne skilles, i den rekkefølgen de kommer. */
export function greinsteder(løype: Course): Greinsted[] {
  const ut: Greinsted[] = []
  const perLedd = new Map((løype.ledd ?? []).map((l) => [l.id, l.postId]))
  const gå = (ledd: Strukturledd[], inni: string | null) => {
    for (const l of ledd) {
      if (l.slag === 'post') continue
      ut.push({
        ledd: l.fraLedd,
        postId: perLedd.get(l.fraLedd) ?? '',
        slag: l.type,
        greiner: l.greiner.map((g) => g.bokstav),
        inni,
      })
      for (const g of l.greiner) gå(g.innhold, g.bokstav)
    }
  }
  gå(løypestruktur(løype), null)
  return ut
}

/**
 * Greina varianten tar på stedet — den første sløyfa i en sommerfugl, der alle
 * sløyfene løpes. `null` når varianten ikke er innom.
 */
export function greinPåStedet(v: Kode, sted: Greinsted): string | null {
  for (const bokstav of v.kode) if (sted.greiner.includes(bokstav)) return bokstav
  return null
}

/** Greinene som er i bruk på hvert sted, blant variantene som er valgt. */
export function greinerIBruk(
  varianter: readonly Kode[],
  steder: readonly Greinsted[],
  valgte: ReadonlySet<string>,
): Map<string, Set<string>> {
  const ut = new Map(steder.map((s) => [s.ledd, new Set<string>()]))
  for (const v of varianter) {
    if (!valgte.has(v.kode)) continue
    for (const s of steder) {
      const grein = greinPåStedet(v, s)
      if (grein !== null) ut.get(s.ledd)!.add(grein)
    }
  }
  return ut
}

/**
 * Slår en grein av eller på. Av tar bort variantene som løper den. På tar med
 * dem som løper den og ellers bare greiner som alt er i bruk — er ingen i bruk
 * på et sted (ingenting er valgt, eller stedet ligger inne i denne greina),
 * teller alle der.
 */
export function medGrein(
  varianter: readonly Kode[],
  steder: readonly Greinsted[],
  valgte: ReadonlySet<string>,
  sted: Greinsted,
  bokstav: string,
  på: boolean,
): Set<string> {
  const neste = new Set(valgte)
  const iBruk = greinerIBruk(varianter, steder, valgte)
  for (const v of varianter) {
    if (greinPåStedet(v, sted) !== bokstav) continue
    if (!på) {
      neste.delete(v.kode)
      continue
    }
    const passer = steder.every((s) => {
      if (s.ledd === sted.ledd) return true
      const grein = greinPåStedet(v, s)
      const der = iBruk.get(s.ledd)!
      return grein === null || der.size === 0 || der.has(grein)
    })
    if (passer) neste.add(v.kode)
  }
  return neste
}

/**
 * Variantene i den rekkefølgen de bør velges ut: først så alle greinene kommer
 * med så fort som mulig, så den som bruker det som er minst brukt til nå. De
 * `antall` første er et jevnt utvalg. I en sommerfugl telles også plassen
 * sløyfa har, så ikke alle begynner med den samme.
 */
function utvalgsrekke(
  varianter: readonly Kode[],
  steder: readonly Greinsted[],
  ferdig: (antall: number, igjen: number) => boolean,
): string[] {
  const deler = varianter.map((v) => {
    const bokstaver = [...v.kode]
    return steder.flatMap((s) => bokstaver.filter((b) => s.greiner.includes(b)).map((b, i) => ({ grein: b, plass: `${b}${i}` })))
  })
  const igjen = new Set(varianter.map((_, i) => i))
  const mangler = new Set(deler.flat().map((d) => d.grein))
  const brukt = new Map<string, number>()
  const ut: string[] = []
  while (igjen.size > 0 && !ferdig(ut.length, mangler.size)) {
    let best = -1
    let bestNye = -1
    let bestSum = Infinity
    for (const i of igjen) {
      let nye = 0
      let sum = 0
      for (const d of deler[i]!) {
        if (mangler.has(d.grein)) nye++
        sum += brukt.get(d.plass) ?? 0
      }
      if (nye > bestNye || (nye === bestNye && sum < bestSum)) {
        best = i
        bestNye = nye
        bestSum = sum
      }
    }
    igjen.delete(best)
    for (const d of deler[best]!) {
      mangler.delete(d.grein)
      brukt.set(d.plass, (brukt.get(d.plass) ?? 0) + 1)
    }
    ut.push(varianter[best]!.kode)
  }
  return ut
}

/**
 * `antall` varianter så ulike hverandre som mulig (`spredteGaflinger`), når de
 * har med minst like mange av greinene som rekka over; ellers den.
 */
export function jevntUtvalg(varianter: readonly Kode[], steder: readonly Greinsted[], antall: number): Set<string> {
  const rekke = utvalgsrekke(varianter, steder, (n) => n >= antall)
  if (antall >= varianter.length) return new Set(rekke)
  const spredt = spredteGaflinger(
    varianter.map((v) => v.kode),
    antall,
  )
  const greiner = (koder: readonly string[]) => new Set(koder.join('')).size
  return new Set(greiner(spredt) >= greiner(rekke) ? spredt : rekke)
}

/** Så få varianter som skal til for at alle greinene er med på minst ett kart. */
export function antallForAlleGreinene(varianter: readonly Kode[], steder: readonly Greinsted[]): number {
  return utvalgsrekke(varianter, steder, (_, mangler) => mangler === 0).length
}
