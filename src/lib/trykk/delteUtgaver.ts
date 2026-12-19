/**
 * Utgavene og utskriftsinnstillingene slik de deles med laget.
 *
 * Utgavene av hver løype og de lagrede innstillingene hører til
 * arrangementet, og følger det til de andre enhetene gjennom serveren —
 * på samme måte som kartopplysningene og kartets farger: den siste som
 * sender, vinner (`synkUtgaver` i lib/deltarrangement.ts). Det som bare er
 * arbeidet på enheten, er ikke med: hvilke innstillinger som sist ble
 * brukt (`aktiv`), og trykket som står nå (`trykk`).
 *
 * Fila leses også av serveren, og har derfor ingenting med seg fra resten av
 * appen — heller ikke typene. Det som står her, er så mye av `Utgave` og
 * `Utskriftsinnstilling` (utgaver.ts) som serveren sjekker; appen gjør om
 * med `delteUtgaver` og `medDelte` der.
 */

/** En utgave slik serveren ser den: navnet, og nok av arket til å vite at det er et ark. */
export interface DeltUtgave {
  id: string
  navn: string
  valg: { løypeId: string | null; målestokk: number; papir: string }
  innstilling?: string
}

/** Innstillinger slik serveren ser dem. */
export interface DeltInnstilling {
  id: string
  navn: string
  lilla: string
  strek: number | null
  grupper: string[]
}

/** Det laget deler: utgavene per løype, og innstillingene de kan tegnes med. */
export interface DelteUtgaver {
  utgaver: Record<string, DeltUtgave[]>
  innstillinger: DeltInnstilling[]
}

/** Så mye får utgavene fylle på serveren. En egen form i en maske kan ha mange punkter. */
const MAKS_TEGN = 1_000_000

/** Nøklene sortert, så rekkefølgen de ble satt i, ikke teller. */
function ordnet(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(ordnet)
  if (!v || typeof v !== 'object') return v
  const o = v as Record<string, unknown>
  return Object.fromEntries(
    Object.keys(o)
      .filter((k) => o[k] !== undefined)
      .sort()
      .map((k) => [k, ordnet(o[k])]),
  )
}

/** Om det ikke er noe å dele. */
export function ingenDelte(d: DelteUtgaver | null | undefined): boolean {
  return !d || (Object.keys(d.utgaver).length === 0 && d.innstillinger.length === 0)
}

/** Om to enheter har det samme. Ingenting og tomt er likt. */
export function sammeDelte(a: DelteUtgaver | null | undefined, b: DelteUtgaver | null | undefined): boolean {
  if (ingenDelte(a) || ingenDelte(b)) return ingenDelte(a) && ingenDelte(b)
  return JSON.stringify(ordnet(a)) === JSON.stringify(ordnet(b))
}

const erObjekt = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === 'object' && !Array.isArray(v)
const erTall = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const erNavn = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 200

const GYLDIGE_PAPIR = new Set(['a4-stående', 'a4-liggende', 'a3-stående', 'a3-liggende', 'utsnitt'])

function lesUtgave(v: unknown): DeltUtgave {
  if (!erObjekt(v) || !erNavn(v.id) || !erNavn(v.navn)) throw new Error('En utgave mangler id eller navn.')
  const valg = v.valg
  if (
    !erObjekt(valg) ||
    !(valg.løypeId === null || typeof valg.løypeId === 'string') ||
    !erTall(valg.målestokk) ||
    valg.målestokk <= 0 ||
    typeof valg.papir !== 'string' ||
    // Arket i løypefila er løypas eget; en utgave har alltid sitt.
    !GYLDIGE_PAPIR.has(valg.papir)
  ) {
    throw new Error(`Utgaven «${v.navn}» har ikke et gyldig ark.`)
  }
  if (v.innstilling !== undefined && !erNavn(v.innstilling)) throw new Error(`Utgaven «${v.navn}» viser til ugyldige innstillinger.`)
  return v as unknown as DeltUtgave
}

function lesInnstilling(v: unknown): DeltInnstilling {
  if (!erObjekt(v) || !erNavn(v.id) || !erNavn(v.navn)) throw new Error('Innstillinger mangler id eller navn.')
  if (
    typeof v.lilla !== 'string' ||
    !(v.strek === null || erTall(v.strek)) ||
    !Array.isArray(v.grupper) ||
    v.grupper.some((g) => typeof g !== 'string')
  ) {
    throw new Error(`Innstillingene «${v.navn}» har ikke et gyldig trykk.`)
  }
  return v as unknown as DeltInnstilling
}

/**
 * Leser det en enhet har sendt. `null` er at ingenting er sendt. Formen
 * sjekkes så langt serveren trenger; det som ligger dypere (kartfilter,
 * maske, påtrykk), renses av appen der det brukes. Kaster med en tekst som
 * sier hva som var galt.
 */
export function lesDelteUtgaver(verdi: unknown): DelteUtgaver | null {
  if (verdi === null || verdi === undefined) return null
  if (!erObjekt(verdi) || !erObjekt(verdi.utgaver) || !Array.isArray(verdi.innstillinger)) {
    throw new Error('Utgavene har ikke riktig form.')
  }
  const utgaver: Record<string, DeltUtgave[]> = {}
  for (const [nøkkel, liste] of Object.entries(verdi.utgaver)) {
    if (!Array.isArray(liste)) throw new Error('Utgavene for en løype er ikke en liste.')
    if (liste.length > 0) utgaver[nøkkel] = liste.map(lesUtgave)
  }
  const ut: DelteUtgaver = { utgaver, innstillinger: verdi.innstillinger.map(lesInnstilling) }
  if (JSON.stringify(ut).length > MAKS_TEGN) throw new Error('Utgavene og innstillingene er for store til å deles.')
  return ut
}
