/**
 * Strekkanalysen til resultatsida og resultatene i appen: det som kan leses
 * ut av strekktabellen (`sammenlign`) utover tidene selv — plassen underveis,
 * tiden bak «idealløperen» (beste strekk lagt sammen), anslått bomtid per
 * strekk og farten per kilometer.
 *
 * Ren, uten React: serveren bruker den (`lopsside.ts`).
 */
import { tiderIRekkefølge, type Sammenlignet } from './klokkelop.ts'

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
}

export interface Strekkanalyse {
  rader: Strekkrad[]
  /** Beste strekktid på hvert strekk (uten strekk løpt med hjelp). */
  beste: (number | null)[]
  /** Idealløperen: beste strekk lagt sammen, ved hver post. */
  ideal: (number | null)[]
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

export function strekkanalyse(tabell: Sammenlignet[], lengde = 0): Strekkanalyse {
  const antall = Math.max(0, ...tabell.map((s) => s.strekk.length))
  const beste: (number | null)[] = []
  for (let i = 0; i < antall; i++) {
    const tider = tabell
      .map((s) => s.strekk[i])
      .filter((st) => st && st.tid !== null && st.tid > 0 && !st.hjelp)
      .map((st) => st.tid as number)
    beste.push(tider.length > 0 ? Math.min(...tider) : null)
  }
  const ideal: (number | null)[] = []
  let sum: number | null = 0
  for (const b of beste) {
    sum = sum !== null && b !== null ? sum + b : null
    ideal.push(sum)
  }

  const rader = tabell.map((s): Strekkrad => {
    const forhold = s.strekk
      .map((st, i) => (st.tid !== null && !st.hjelp && beste[i] ? st.tid / (beste[i] as number) : null))
      .filter((f): f is number => f !== null)
    // Med færre enn tre strekk sier midtverdien lite om løperens vanlige fart.
    const normal = forhold.length >= 3 ? midtverdi(forhold) : null
    const bom = s.strekk.map((st, i) => {
      if (normal === null || st.tid === null || st.hjelp || !beste[i]) return null
      const ventet = (beste[i] as number) * normal
      const tap = st.tid - ventet
      return tap >= BOM_MINST_S && tap >= ventet * BOM_MINST_ANDEL ? Math.round(tap) : null
    })
    return {
      s,
      bom,
      bomSum: bom.reduce<number>((a, b) => a + (b ?? 0), 0),
      normal,
      plassUnderveis: [],
      bakIdeal: tiderIRekkefølge(s.resultat).map((t, i) => (t !== null && ideal[i] != null ? t - (ideal[i] as number) : null)),
      perKm: s.tid !== null && lengde > 0 ? s.tid / (lengde / 1000) : null,
    }
  })
  const vedPost = rader.map((r) => tiderIRekkefølge(r.s.resultat))
  for (let i = 0; i < antall; i++) {
    const tider = vedPost.map((t) => t[i] ?? null)
    rader.forEach((r, n) => {
      const t = tider[n]
      r.plassUnderveis[i] = t === null ? null : 1 + tider.filter((u) => u !== null && u < t).length
    })
  }
  return { rader, beste, ideal }
}
