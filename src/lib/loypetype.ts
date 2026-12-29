/**
 * Hvilken type løype det er, og hvilke valg løypeleggeren da viser.
 *
 * Gafling, drag, klyper og kartbytte er til hver sin slags løype, og de fleste
 * løyper har ingen av dem. Typen velges derfor øverst i løypeskjemaet, og
 * panelet for posten viser bare det som hører til den. Det løypa alt har, står
 * uansett framme: en gafling i en fil fra Purple Pen skal kunne endres uten at
 * noen har valgt «Gaflet» først, og en gaflet løype kan godt ha en klype.
 * En intervalløype gafles ofte, så der står gaflingen framme med dragene.
 */
// Endelsene står med vilje, som i klypeo.ts.
import type { Course, Løypetype } from './types.ts'

export type Løypetypevalg = 'vanlig' | Løypetype | 'poeng'

/**
 * Typene i den rekka de står i nedtrekket, med det som skjer når de velges.
 *
 * Teksten viser til postlista, ikke til kartet: en rad der velger alltid
 * posten, mens et trykk i kartet med «Sett post» — som er valgt mens løypa
 * legges — tar den med i løypa en gang til, og da kommer ikke panelet.
 */
export const LØYPETYPER: { verdi: Løypetypevalg; navn: string; hjelp: string | null }[] = [
  { verdi: 'vanlig', navn: 'Vanlig løype', hjelp: null },
  {
    verdi: 'gaflet',
    navn: 'Gaflet',
    hjelp: 'Trykk i postlista på posten løypa skal dele seg ved, og velg «+ Gafling», «+ Sommerfugl» eller «+ Diamant» i panelet for posten.',
  },
  {
    verdi: 'intervaller',
    navn: 'Intervaller',
    hjelp: 'Merk alle dragene med «Intervaller …», eller trykk på en post i postlista, og velg «Nytt drag». Løypa kan også gafles, som en gaflet løype.',
  },
  {
    verdi: 'klype',
    navn: 'Klype-O',
    hjelp: 'Trykk i postlista på posten klypene skal henge på, og «+ Ekstrapost for klyper …», eller bruk verktøyet Klype-O (E).',
  },
  {
    verdi: 'tsjekkisk',
    navn: 'Tsjekkisk stafett',
    hjelp: 'Legg én løype gjennom alle sløyfene, og lag så løypene til løperne av den.',
  },
  { verdi: 'poeng', navn: 'Poengløype (Score-O)', hjelp: null },
]

const harGaflinger = (l: Course) => Boolean(l.ledd?.some((d) => d.gafling))
/** Om løypa har drag på samme kart (en intervalløype). */
export const harDrag = (l: Course) => Boolean(l.kartbytter?.some((k) => k.drag) || l.ledd?.some((d) => d.drag))
const harKlyper = (l: Course) => Boolean(l.klyper?.length)

/** Om løypa har et kartbytte eller en kartvending på en av postene. */
export const harKartbytte = (l: Course) =>
  Boolean(l.kartbytter?.some((k) => !k.drag) || l.ledd?.some((d) => d.kartbytte && !d.drag))

/** Typen som står i nedtrekket: den som er valgt, ellers det løypa har i seg. */
export function løypetypeFor(l: Course): Løypetypevalg {
  if (l.art === 'poeng') return 'poeng'
  if (l.løypetype) return l.løypetype
  // En intervalløype kan være gaflet, så dragene sier mer enn gaflingene.
  if (harDrag(l)) return 'intervaller'
  if (harGaflinger(l)) return 'gaflet'
  if (l.tsjekkisk) return 'tsjekkisk'
  if (harKlyper(l)) return 'klype'
  return 'vanlig'
}

/** Det som må tas bort før løypa kan bli en vanlig løype, eller `null`. */
export function hvorforIkkeVanlig(l: Course): string | null {
  if (l.art === 'poeng') return null
  const har = [
    harGaflinger(l) && 'gaflinger',
    l.tsjekkisk && 'oppsettet av en tsjekkisk stafett',
    harDrag(l) && 'drag',
    harKlyper(l) && 'klyper',
  ].filter((t): t is string => Boolean(t))
  return har.length > 0 ? har.join(' og ') : null
}

export interface Løypevalg {
  gafling: boolean
  drag: boolean
  klyper: boolean
  tsjekkisk: boolean
  kartbytte: boolean
}

/** Valgene som skal stå framme for løypa. */
export function løypevalgFor(l: Course): Løypevalg {
  const ordnet = l.art !== 'poeng'
  return {
    gafling: ordnet && (l.løypetype === 'gaflet' || l.løypetype === 'intervaller' || harGaflinger(l)),
    drag: harDrag(l) || (ordnet && l.løypetype === 'intervaller'),
    klyper: ordnet && (l.løypetype === 'klype' || harKlyper(l)),
    tsjekkisk: ordnet && (l.løypetype === 'tsjekkisk' || Boolean(l.tsjekkisk)),
    kartbytte: Boolean(l.medKartbytte) || harKartbytte(l),
  }
}

/** Typene slik de står i `layout-course-type` i .ppen. */
export const LØYPETYPE_PPEN: Record<Løypetype, string> = {
  gaflet: 'forked',
  intervaller: 'intervals',
  klype: 'clothespins',
  tsjekkisk: 'czech-relay',
}

export function løypetypeFraAttributt(verdi: string | null): Løypetype | undefined {
  return (Object.keys(LØYPETYPE_PPEN) as Løypetype[]).find((t) => LØYPETYPE_PPEN[t] === verdi)
}
