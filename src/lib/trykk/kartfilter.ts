/**
 * Kartfilter: forenklede kart til teknikktrening, uten å røre kartfila.
 *
 * Et kurvekart er det vanlige kartet med bare det brune igjen. Et kart uten
 * stier tvinger løperen ut i terrenget, og uten nordlinjer må kartet
 * orienteres etter terrenget alene. Alt dette er det samme kartet med noen
 * symbolgrupper tatt bort, så det gjøres når kartet tegnes til utskrift:
 * objektene i gruppene som er skjult, hoppes over.
 *
 * Gruppene følger nummereringen i ISOM og ISSprOM, som i `strektynning.ts`:
 * 1xx terreng, 2xx stein, 3xx vann, 4xx vegetasjon, 5xx menneskeskapt. Stier
 * og veier (501–509) er skilt ut, siden «uten stier» er den vanligste
 * øvelsen, og nordlinjene (601) er sin egen gruppe. Andre tekniske symboler
 * og det som ikke har et nummer å kjenne igjen, tegnes alltid.
 *
 * Gråtoner er ikke et filter på symbolene, men på fargene: hver farge i
 * kartet blir en gråtone med samme lyshet. Løypepåtrykket står i lilla.
 */
import { erNordlinje } from '../nordlinjer'
import type { Farge } from './tegneliste'

export type Filtergruppe =
  | 'terreng'
  | 'stein'
  | 'vann'
  | 'vegetasjon'
  | 'stier'
  | 'menneskeskapt'
  | 'nordlinjer'

export interface Kartfilter {
  /** Gruppene som ikke tegnes. */
  skjul: Filtergruppe[]
  /** Kartet i gråtoner. Løypepåtrykket er fortsatt lilla. */
  gråtoner?: boolean
}

export const FILTERGRUPPER: { gruppe: Filtergruppe; navn: string }[] = [
  { gruppe: 'terreng', navn: 'Høydekurver og terrengformer (1xx)' },
  { gruppe: 'stein', navn: 'Stein og stup (2xx)' },
  { gruppe: 'vann', navn: 'Vann og myr (3xx)' },
  { gruppe: 'vegetasjon', navn: 'Vegetasjon (4xx)' },
  { gruppe: 'stier', navn: 'Stier og veier (501–509)' },
  { gruppe: 'menneskeskapt', navn: 'Annet menneskeskapt (5xx)' },
  { gruppe: 'nordlinjer', navn: 'Nordlinjer (601)' },
]

const ALLE = FILTERGRUPPER.map((g) => g.gruppe)
const bare = (...vis: Filtergruppe[]): Filtergruppe[] => ALLE.filter((g) => !vis.includes(g))

/** De ferdige kartene. «normalt» er kartet som det er. */
export const FORHÅNDSVALG: { id: string; navn: string; hjelp: string; filter: Kartfilter }[] = [
  { id: 'normalt', navn: 'Normalt kart', hjelp: '', filter: { skjul: [] } },
  {
    id: 'kurvekart',
    navn: 'Kurvekart',
    hjelp: 'Bare høydekurvene og de andre terrengformene, med nordlinjer.',
    filter: { skjul: bare('terreng', 'nordlinjer') },
  },
  {
    id: 'kurver-vann',
    navn: 'Kurver, vann og myr',
    hjelp: 'Kurvekart med vann, bekker og myrer som holdepunkter.',
    filter: { skjul: bare('terreng', 'vann', 'nordlinjer') },
  },
  {
    id: 'uten-stier',
    navn: 'Uten stier og veier',
    hjelp: 'Stier, tråkk og veier er tatt bort, så løperen må bruke terrenget.',
    filter: { skjul: ['stier'] },
  },
  {
    id: 'uten-vegetasjon',
    navn: 'Uten vegetasjon',
    hjelp: 'Grønt, gult og vegetasjonsgrenser er tatt bort.',
    filter: { skjul: ['vegetasjon'] },
  },
  {
    id: 'uten-nordlinjer',
    navn: 'Uten nordlinjer',
    hjelp: 'Nordlinjene er tatt bort, også i hvite felt som ellers slipper dem gjennom.',
    filter: { skjul: ['nordlinjer'] },
  },
  {
    id: 'gråtoner',
    navn: 'Gråtoner',
    hjelp: 'Kartet i gråtoner. Løypa er fortsatt lilla.',
    filter: { skjul: [], gråtoner: true },
  },
]

/** Gruppa et symbol hører til, ut fra nummeret («101.0», «505») og navnet. */
export function filtergruppe(symbolnummer: string, navn = ''): Filtergruppe | null {
  if (erNordlinje(symbolnummer, navn)) return 'nordlinjer'
  const hel = Number.parseInt(symbolnummer, 10)
  if (!Number.isFinite(hel)) return null
  if (hel >= 501 && hel <= 509) return 'stier'
  switch (Math.floor(hel / 100)) {
    case 1:
      return 'terreng'
    case 2:
      return 'stein'
    case 3:
      return 'vann'
    case 4:
      return 'vegetasjon'
    case 5:
      return 'menneskeskapt'
    default:
      return null
  }
}

/** Om symbolet skal tegnes med filteret. Uten filter tegnes alt. */
export function skalTegneSymbol(
  symbolnummer: string,
  navn: string,
  filter: Kartfilter | undefined,
): boolean {
  if (!filter || filter.skjul.length === 0) return true
  const gruppe = filtergruppe(symbolnummer, navn)
  return !gruppe || !filter.skjul.includes(gruppe)
}

/** Om filteret tar bort nordlinjene. */
export function skjulerNordlinjer(filter: Kartfilter | undefined): boolean {
  return Boolean(filter?.skjul.includes('nordlinjer'))
}

/**
 * Filteret ryddet: bare kjente grupper, i fast rekkefølge. `undefined` når
 * det ikke gjør noe, så et tomt filter ikke skiller to ellers like valg.
 */
export function rensKartfilter(v: unknown): Kartfilter | undefined {
  if (!v || typeof v !== 'object') return undefined
  const o = v as { skjul?: unknown; gråtoner?: unknown }
  const valgt = new Set(Array.isArray(o.skjul) ? o.skjul : [])
  const skjul = ALLE.filter((g) => valgt.has(g))
  const gråtoner = o.gråtoner === true
  if (skjul.length === 0 && !gråtoner) return undefined
  return { skjul, ...(gråtoner ? { gråtoner } : {}) }
}

/** En nøkkel for hva filteret tar bort, til mellomlageret av tegnede kart. */
export function filternøkkel(filter: Kartfilter | undefined): string {
  return rensKartfilter(filter)?.skjul.join(',') ?? ''
}

/** Id-en til det ferdige kartet filteret svarer til, eller `null` for et eget. */
export function forhåndsvalgFor(filter: Kartfilter | undefined): string | null {
  const nøkkel = JSON.stringify(rensKartfilter(filter) ?? null)
  return FORHÅNDSVALG.find((f) => JSON.stringify(rensKartfilter(f.filter) ?? null) === nøkkel)?.id ?? null
}

/**
 * Fargene som gråtoner med samme lyshet: bare svart, i den styrken som gir
 * fargen den lysheten øyet ser. Rekkefølgen og overtrykket er som før.
 */
export function iGråtoner(farger: Farge[]): Farge[] {
  return farger.map((f) => {
    const [c, m, y, k] = f.cmyk
    const kanal = (v: number) => (1 - Math.min(1, Math.max(0, v))) * (1 - Math.min(1, Math.max(0, k)))
    const lyshet = 0.2126 * kanal(c) + 0.7152 * kanal(m) + 0.0722 * kanal(y)
    return { ...f, cmyk: [0, 0, 0, Math.round((1 - lyshet) * 1000) / 1000] }
  })
}
