/**
 * Strekkanalysen til resultatsida og resultatene i appen: det som kan leses
 * ut av strekktabellen (`sammenlign`) utover tidene selv — plassen underveis,
 * tiden bak «idealløperen» (beste strekk lagt sammen), anslått bomtid per
 * strekk og farten per kilometer.
 *
 * Ren, uten React: serveren bruker den (`lopsside.ts`).
 */
import { type Løpsløype, type Sammenlignet, strekknøkler, tiderIRekkefølge } from './klokkelop.ts'

/** Én løper i analysen, i samme rekkefølge som strekktabellen. */
export interface Strekkrad {
  s: Sammenlignet
  /**
   * Anslått tid tapt på hvert strekk (sekunder), mot det løperen ellers holdt:
   * strekktiden minus beste strekktid ganger løperens vanlige forhold til den
   * beste (`normal`). `null` når strekket ikke regnes som et bom.
   */
  bom: (number | null)[]
  /** Bomtiden lagt sammen. */
  bomSum: number
  /**
   * Løperens vanlige forhold til beste strekktid (midtverdien, 1 = som den
   * beste på hvert strekk). `null` med for få strekk.
   */
  normal: number | null
  /** Plassen på sammenlagttiden ved hver post, blant dem som har tid der. */
  plassUnderveis: (number | null)[]
  /** Sammenlagttiden ved hver post minus idealløperens, i sekunder. */
  bakIdeal: (number | null)[]
  /** Sekunder per kilometer (rette strekk) for de fullførte. */
  perKm: number | null
  /** Beste tid på hvert av strekkene løperen løp, og de lagt sammen. */
  beste: (number | null)[]
  ideal: (number | null)[]
}

export interface Strekkanalyse {
  rader: Strekkrad[]
  /**
   * Beste strekktid på hvert strekk (uten strekk løpt med hjelp). I en gaflet
   * løype `null` der gaflingene har ulike strekk (`Strekkolonne.felles`).
   */
  beste: (number | null)[]
  /** Idealløperen: beste strekk lagt sammen, ved hver post. Tom i en gaflet løype. */
  ideal: (number | null)[]
}

/** En kolonne i strekktabellen til en gaflet løype. */
export interface Strekkolonne {
  /** Alle gaflingene har den samme posten her. */
  sammePost: boolean
  /** Alle har det samme strekket hit. */
  felles: boolean
}

/**
 * Kolonnen en post står i: plassen i løypa, og målet sist, også når en gafling
 * har færre poster enn de andre.
 */
export function kolonneFor(antallEgne: number, kolonner: number, i: number): number {
  return i === antallEgne - 1 ? kolonner - 1 : i
}

/** Kolonnene i tabellen, når løypa har én eller flere gaflinger. */
export function strekkolonner(varianter: readonly Løpsløype[]): Strekkolonne[] {
  const poster = varianter.map((l) => {
    const start = l.poster.find((p) => p[3] === 's')
    const etter = l.poster.filter((p) => p[3] !== 's')
    return etter.map((p, i) => {
      const fra = i === 0 ? start : etter[i - 1]
      return { her: `${p[1]},${p[2]}`, fra: fra ? `${fra[1]},${fra[2]}` : '' }
    })
  })
  const antall = Math.max(0, ...poster.map((p) => p.length))
  return Array.from({ length: antall }, (_, k) => {
    const her = poster.map((p) => p.find((_x, i) => kolonneFor(p.length, antall, i) === k))
    const lik = (f: (x: { her: string; fra: string }) => string) =>
      her.every((x) => x !== undefined) && new Set(her.map((x) => f(x!))).size === 1
    return { sammePost: lik((x) => x.her), felles: lik((x) => `${x.fra}>${x.her}`) }
  })
}

/** Et strekk regnes som et bom når det tapte så mye, både i tid og andel. */
export const BOM_MINST_S = 15
export const BOM_MINST_ANDEL = 0.2

const midtverdi = (tall: number[]): number | null => {
  if (tall.length === 0) return null
  const s = [...tall].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

/**
 * `varianter` er gaflingene når løypa er gaflet: hvert strekk holdes da opp mot
 * dem som løp det samme strekket, og idealtiden er løperens egen vei gjennom
 * løypa. Plassen underveis står bare ved postene alle gaflingene har.
 */
export function strekkanalyse(
  tabell: Sammenlignet[],
  lengde = 0,
  varianter: readonly Løpsløype[] = [],
): Strekkanalyse {
  const gaflet = varianter.length > 1
  const antall = Math.max(0, ...tabell.map((s) => s.strekk.length))
  const nøkler = strekknøkler(tabell.map((s) => s.resultat), varianter)
  const per = new Map<string, number>()
  tabell.forEach((s, n) =>
    s.strekk.forEach((st, i) => {
      if (st.tid === null || st.tid <= 0 || st.hjelp) return
      const k = nøkler[n][i]
      per.set(k, Math.min(per.get(k) ?? Infinity, st.tid))
    }),
  )
  const summer = (beste: (number | null)[]) => {
    let sum: number | null = 0
    return beste.map((b) => (sum = sum !== null && b !== null ? sum + b : null))
  }
  const kolonner = gaflet ? strekkolonner(varianter) : []
  const beste = gaflet
    ? kolonner.map((k, i) => {
        if (!k.felles) return null
        const n = tabell.findIndex((_, m) => nøkler[m].length === kolonner.length)
        return n < 0 ? null : (per.get(nøkler[n][i]) ?? null)
      })
    : Array.from({ length: antall }, (_, i) => per.get(String(i)) ?? null)
  const ideal = gaflet ? [] : summer(beste)
  const lengder = new Map(varianter.map((l) => [l.id, l.lengde]))

  const rader = tabell.map((s, n): Strekkrad => {
    const egne = nøkler[n].map((k) => per.get(k) ?? null)
    const egenIdeal = summer(egne)
    const forhold = s.strekk
      .map((st, i) => (st.tid !== null && !st.hjelp && egne[i] ? st.tid / (egne[i] as number) : null))
      .filter((f): f is number => f !== null)
    // Med færre enn tre strekk sier midtverdien lite om løperens vanlige fart.
    const normal = forhold.length >= 3 ? midtverdi(forhold) : null
    const bom = s.strekk.map((st, i) => {
      if (normal === null || st.tid === null || st.hjelp || !egne[i]) return null
      const ventet = (egne[i] as number) * normal
      const tap = st.tid - ventet
      return tap >= BOM_MINST_S && tap >= ventet * BOM_MINST_ANDEL ? Math.round(tap) : null
    })
    const egenLengde = lengder.get(s.resultat.løype) ?? lengde
    return {
      s,
      bom,
      bomSum: bom.reduce<number>((a, b) => a + (b ?? 0), 0),
      normal,
      plassUnderveis: [],
      bakIdeal: tiderIRekkefølge(s.resultat).map((t, i) =>
        t !== null && egenIdeal[i] != null ? t - (egenIdeal[i] as number) : null,
      ),
      perKm: s.tid !== null && egenLengde > 0 ? s.tid / (egenLengde / 1000) : null,
      beste: egne,
      ideal: egenIdeal,
    }
  })
  const vedPost = rader.map((r) => tiderIRekkefølge(r.s.resultat))
  const bredde = gaflet ? kolonner.length : antall
  for (let k = 0; k < bredde; k++) {
    if (gaflet && !kolonner[k].sammePost) {
      rader.forEach((r, n) => vedPost[n].forEach((_, i) => {
        if (kolonneFor(vedPost[n].length, bredde, i) === k) r.plassUnderveis[i] = null
      }))
      continue
    }
    const plassen = vedPost.map((t) => (gaflet ? t.findIndex((_, i) => kolonneFor(t.length, bredde, i) === k) : k))
    const tider = vedPost.map((t, n) => t[plassen[n]] ?? null)
    rader.forEach((r, n) => {
      const t = tider[n]
      if (gaflet && plassen[n] < 0) return
      r.plassUnderveis[plassen[n]] = t === null ? null : 1 + tider.filter((u) => u !== null && u < t).length
    })
  }
  return { rader, beste, ideal }
}
