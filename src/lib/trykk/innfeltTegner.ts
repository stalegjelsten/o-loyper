/**
 * Legger et innfelt kart (`lib/innfelt.ts`) i tegnelista til arket.
 *
 * Lista er sortert etter farge, ikke etter hva som ligger foran: et svart gjerde
 * i kartet under ville kommet over det grønne i det innfelte kartet. Det innfelte
 * kartet får derfor sine egne fargenumre, med plass over kartet og
 * løypetrykket og under resten av layouten, og et hvitt felt i bunnen. Slik
 * blir PDF-en, forhåndsvisningen og bildene like uten at tegnerne vet om det.
 */
import type { Punkt } from '../types'
import { FLYTT, KURVE, LINJE, LUKK, type Bane } from './bane'
import type { Farge, Primitiv, Tegneliste } from './tegneliste'

/** Fargene i de innfelte kartene får nummer herfra og nedover. */
const FARGE_INNFELT = -10_000_000
/** Så mange fargenumre er satt av til hvert innfelt kart. */
const PER_KART = 100_000

/** Avbildningen fra området til ramma: større, og flyttet dit ramma står. */
export interface Innfeltplass {
  fra: Punkt
  til: Punkt
  skala: number
}

function flyttetBane(bane: Bane, x: (v: number) => number, y: (v: number) => number): Bane {
  const ut: Bane = []
  let i = 0
  while (i < bane.length) {
    const op = bane[i]!
    ut.push(op)
    i++
    const punkter = op === LUKK ? 0 : op === KURVE ? 3 : 1
    for (let k = 0; k < punkter; k++) {
      ut.push(x(bane[i]!), y(bane[i + 1]!))
      i += 2
    }
  }
  return ut
}

/** En form flyttet og forstørret, med strekene og skriften i samme forhold. */
export function forstørret(p: Primitiv, { fra, til, skala }: Innfeltplass): Primitiv {
  const x = (v: number) => til.x + (v - fra.x) * skala
  const y = (v: number) => til.y + (v - fra.y) * skala
  const en = (q: Primitiv): Primitiv => {
    switch (q.t) {
      case 'strek':
        return { ...q, bane: flyttetBane(q.bane, x, y), bredde: q.bredde * skala }
      case 'fyll':
        return { ...q, bane: flyttetBane(q.bane, x, y) }
      case 'klipp':
        return { ...q, klipp: flyttetBane(q.klipp, x, y), innhold: q.innhold.map(en) }
      case 'tekst':
        return {
          ...q,
          x: x(q.x),
          y: y(q.y),
          størrelse: q.størrelse * skala,
          linjeavstand: q.linjeavstand * skala,
          ...(q.bokstavrom !== undefined ? { bokstavrom: q.bokstavrom * skala } : {}),
          ...(q.ordrom !== undefined ? { ordrom: q.ordrom * skala } : {}),
          ...(q.omriss !== undefined ? { omriss: q.omriss * skala } : {}),
        }
      case 'bilde': {
        const [a, b, c, d, e, f] = q.matrise ?? [q.bredde, 0, 0, q.høyde, q.x, q.y]
        return { ...q, matrise: [a * skala, b * skala, c * skala, d * skala, x(e), y(f)] }
      }
    }
  }
  return en(p)
}

/**
 * Legger det innfelte kartet `inn` i `liste`, klippet til `omriss` (ramma på
 * arket). `øverst` er plassen over kartets egne farger, som løypetrykket
 * regnes fra; `nr` er 0 for det første innfelte kartet på arket.
 */
export function leggInnfelt(
  liste: Tegneliste,
  farger: Farge[],
  inn: { liste: Tegneliste; farger: readonly Farge[] },
  omriss: readonly Punkt[],
  plass: Innfeltplass,
  øverst: number,
  nr: number,
): void {
  const klipp: Bane = []
  omriss.forEach((p, i) => klipp.push(i === 0 ? FLYTT : LINJE, p.x, p.y))
  klipp.push(LUKK)
  const første = FARGE_INNFELT - nr * PER_KART
  // Løypetrykket ligger på trinn 2, og fylte flater i layouten på 2,5.
  const orden = (i: number) => øverst - 2.1 - nr * 0.01 - i * 1e-6

  farger.push({ nummer: første, navn: 'Bunnen i et innfelt kart', cmyk: [0, 0, 0, 0], orden: orden(0) })
  liste.fyll(første, klipp)

  const sett = new Set<number>()
  const nedenfra = inn.farger
    .filter((f) => !sett.has(f.nummer) && Boolean(sett.add(f.nummer)))
    .sort((a, b) => b.orden - a.orden)
  nedenfra.forEach(({ kilde: _, ...farge }, i) => {
    const lag = inn.liste.lag.get(farge.nummer)
    if (!lag?.length) return
    const nummer = første - 1 - i
    farger.push({ ...farge, nummer, navn: `Innfelt: ${farge.navn}`, orden: orden(i + 1) })
    liste.klipp(nummer, klipp, lag.map((p) => forstørret(p, plass)))
  })
}
