/**
 * Lista over arrangementene på startsida (`ImportView`).
 *
 * Det som ligger på enheten, og det brukeren har tilgang til på serveren, står
 * i én liste, delt etter hva det er og når det er — ikke etter hvor det
 * ligger:
 *
 * - **slag**: løp, trening eller kart uten løp (`Startslag`). En trening er
 *   et arrangement med treningens trinn (`erTreningstrinn`), som
 *   oppsettveiviseren setter i steget «Løpet».
 * - **tid**: denne uka (i dag og de seks neste dagene), kommende, og
 *   tidligere per år. Kart uten løp har ingen dato og står for seg, sist
 *   endret først.
 *
 * Valget øverst (`Startfilter`) og søket siler lista før den deles opp.
 * Arrangementer i samme serie (lib/serie.ts) samles så til ett kort
 * (`samleSerier`), som står der det neste i serien står.
 *
 * Ren modul uten React.
 */
import { vaskSerie } from './serie'
import { erTreningstrinn } from './trinnoppsett'
import type { ControlState } from './types'

export type Startslag = 'løp' | 'trening' | 'kart'
export type Startfilter = 'alle' | Startslag

export const STARTFILTER: readonly { id: Startfilter; navn: string }[] = [
  { id: 'alle', navn: 'Alle' },
  { id: 'løp', navn: 'Løp' },
  { id: 'trening', navn: 'Treninger' },
  { id: 'kart', navn: 'Kart' },
]

/** Det lista trenger å vite om et arrangement. */
export interface Startoppføring {
  title: string
  /** ÅÅÅÅ-MM-DD, eller tom. */
  eventDate: string
  updatedAt?: string
  slag: Startslag
  /** Serien det hører til, se lib/serie.ts. */
  serie?: string
}

/** Slaget til et arrangement på enheten. */
export function slagFor(e: { kartprosjekt?: boolean; steg?: ControlState[] }): Startslag {
  if (e.kartprosjekt) return 'kart'
  return erTreningstrinn(e.steg) ? 'trening' : 'løp'
}

/** Hvor mange det er av hvert slag. */
export function tellSlag(liste: readonly Startoppføring[]): Record<Startslag, number> {
  const antall: Record<Startslag, number> = { løp: 0, trening: 0, kart: 0 }
  for (const e of liste) antall[e.slag]++
  return antall
}

/** Små bokstaver, uten aksent og grav (é, è) og ekstra mellomrom; å og ø står. */
function vask(tekst: string): string {
  return tekst
    .toLocaleLowerCase('nb')
    .normalize('NFD')
    .replace(/[\u0300\u0301]/g, '')
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Arrangementene som passer valget og søket. Hvert ord i søket må stå i
 * navnet, datoen eller serien (så «2025 sprint» finner sprinten i 2025).
 */
export function silStartliste<T extends Startoppføring>(
  liste: readonly T[],
  filter: Startfilter,
  søk: string,
): T[] {
  const ord = vask(søk).split(' ').filter(Boolean)
  return liste.filter((e) => {
    if (filter !== 'alle' && e.slag !== filter) return false
    if (ord.length === 0) return true
    const tekst = vask(`${e.title} ${e.eventDate} ${e.serie ?? ''}`)
    return ord.every((o) => tekst.includes(o))
  })
}

/** Datoen `dager` dager etter `iso` (ÅÅÅÅ-MM-DD). */
export function dagerEtter(iso: string, dager: number): string {
  const [å, m, d] = iso.split('-').map(Number)
  const dato = new Date(Date.UTC(å, m - 1, d + dager))
  return dato.toISOString().slice(0, 10)
}

export interface Startgrupper<T> {
  /** I dag og de seks neste dagene, nærmeste først. */
  uka: T[]
  /** Senere, nærmeste først; uten dato sist. */
  kommende: T[]
  /** Før i dag, per år, det nyeste først. */
  tidligere: { år: string; liste: T[] }[]
  /** Kart uten løp, sist endret først. */
  kart: T[]
}

/** Deler lista i denne uka, kommende, tidligere per år og kart. */
export function grupperStartliste<T extends Startoppføring>(
  liste: readonly T[],
  iDag: string,
): Startgrupper<T> {
  const ukeslutt = dagerEtter(iDag, 6)
  const uka: T[] = []
  const kommende: T[] = []
  const tidligere: T[] = []
  const kart: T[] = []
  for (const e of liste) {
    if (e.slag === 'kart') kart.push(e)
    else if (!e.eventDate) kommende.push(e)
    else if (e.eventDate < iDag) tidligere.push(e)
    else if (e.eventDate <= ukeslutt) uka.push(e)
    else kommende.push(e)
  }
  const tittel = (a: T, b: T) => a.title.localeCompare(b.title, 'nb')
  const fram = (a: T, b: T) => {
    if (!a.eventDate || !b.eventDate) return a.eventDate ? -1 : b.eventDate ? 1 : tittel(a, b)
    return a.eventDate.localeCompare(b.eventDate) || tittel(a, b)
  }
  uka.sort(fram)
  kommende.sort(fram)
  tidligere.sort((a, b) => b.eventDate.localeCompare(a.eventDate) || tittel(a, b))
  kart.sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? '') || tittel(a, b))

  const perÅr: { år: string; liste: T[] }[] = []
  for (const e of tidligere) {
    const år = e.eventDate.slice(0, 4)
    const siste = perÅr[perÅr.length - 1]
    if (siste?.år === år) siste.liste.push(e)
    else perÅr.push({ år, liste: [e] })
  }
  return { uka, kommende, tidligere: perÅr, kart }
}

/** Startsida viser valget og søket først når lista er så lang. */
export const VERKTØY_FRA = 5

/** Tidligere løp deles per år først når de er så mange. */
export const ÅR_FRA = 7

/** Flere arrangementer i samme serie, samlet til ett kort på startsida. */
export interface Seriekort<T extends Startoppføring> extends Startoppføring {
  erSerie: true
  /** Arrangementene i serien, i datorekkefølge (uten dato sist). */
  medlemmer: T[]
  /** Første og siste dato i serien, når noen har dato. */
  fra: string
  til: string
}

/**
 * Samler arrangementene i samme serie til ett kort når det er minst to av
 * dem. Kortet står med datoen til det neste i serien (i dag eller senere),
 * ellers det siste som har vært, så en serie som pågår, står under
 * «Kommende», og en som er over, under «Tidligere». En serie av bare kart
 * står blant kartene.
 */
export function samleSerier<T extends Startoppføring>(
  liste: readonly T[],
  iDag: string,
): (T | Seriekort<T>)[] {
  const perSerie = new Map<string, T[]>()
  for (const e of liste) {
    const s = vaskSerie(e.serie)
    if (!s) continue
    const nøkkel = s.toLocaleLowerCase('nb')
    perSerie.set(nøkkel, [...(perSerie.get(nøkkel) ?? []), e])
  }
  const ferdig = new Set<string>()
  const ut: (T | Seriekort<T>)[] = []
  for (const e of liste) {
    const s = vaskSerie(e.serie)
    const nøkkel = s?.toLocaleLowerCase('nb')
    const medlemmer = nøkkel ? perSerie.get(nøkkel)! : []
    if (!s || !nøkkel || medlemmer.length < 2) {
      ut.push(e)
      continue
    }
    if (ferdig.has(nøkkel)) continue
    ferdig.add(nøkkel)
    const ordnet = [...medlemmer].sort((a, b) => {
      if (!a.eventDate || !b.eventDate) return a.eventDate ? -1 : b.eventDate ? 1 : 0
      return a.eventDate.localeCompare(b.eventDate) || a.title.localeCompare(b.title, 'nb')
    })
    const datoer = ordnet.map((m) => m.eventDate).filter(Boolean)
    const neste = datoer.find((d) => d >= iDag)
    const alleKart = ordnet.every((m) => m.slag === 'kart')
    const slag: Startslag = alleKart
      ? 'kart'
      : ordnet.every((m) => m.slag === 'trening' || m.slag === 'kart')
        ? 'trening'
        : 'løp'
    ut.push({
      erSerie: true,
      title: s,
      serie: s,
      slag,
      // Kart har ingen dato: en serie av bare kart står blant dem.
      eventDate: alleKart ? '' : (neste ?? datoer[datoer.length - 1] ?? ''),
      updatedAt: ordnet.reduce((sist, m) => ((m.updatedAt ?? '') > sist ? (m.updatedAt ?? '') : sist), ''),
      medlemmer: ordnet,
      fra: datoer[0] ?? '',
      til: datoer[datoer.length - 1] ?? '',
    })
  }
  return ut
}

export function erSeriekort<T extends Startoppføring>(e: T | Seriekort<T>): e is Seriekort<T> {
  return (e as Seriekort<T>).erSerie === true
}
