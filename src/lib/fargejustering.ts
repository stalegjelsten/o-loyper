/**
 * Justering av fargene i OCAD-kartet før utskrift.
 *
 * Et kart som er tegnet for én trykker, blir ofte for kraftig i noen farger på
 * en annen skriver: gult som dekker alt, grønt som blir mørkt. Justeringen
 * gjelder bare bakgrunnskartets fargetabell (ikke løypepåtrykket), og lagres
 * på arrangementet (`StoredEvent.kartfarger`) — kartfila endres ikke.
 *
 * Hver farge kan få en ny sammensetning (`cmyk`) og en styrke. Styrken
 * skalerer alle fire platene, så 60 % gir samme fargetone, bare lysere.
 * Fargene legges på i `medFargejustering` i `trykk/ocadTegner.ts`, så
 * forhåndsvisningen og PDF-en viser det samme.
 */

/** Endringen for én farge i kartets fargetabell. */
export interface Fargeendring {
  /** Andelen av fargen som trykkes, fra 0 til 1. Uten dette: 1. */
  styrke?: number
  /** Ny sammensetning i prosent (cyan, magenta, gult, svart), som i OCAD. */
  cmyk?: [number, number, number, number]
}

/** Endringene per fargenummer i kartets fargetabell. */
export type Fargejustering = Record<string, Fargeendring>

/** En farge i kartets fargetabell, slik utskriften viser den. */
export interface Kartfarge {
  nummer: number
  navn: string
  /** Prosent, 0–100, som i OCAD. */
  cmyk: [number, number, number, number]
  /** Plassen i fargetabellen; den første ligger øverst. */
  orden: number
}

const klem = (v: number, lav: number, høy: number) => Math.min(høy, Math.max(lav, v))

/** Fargen etter justeringen, i prosent. */
export function justertCmyk(
  original: readonly [number, number, number, number],
  endring: Fargeendring | undefined,
): [number, number, number, number] {
  if (!endring) return [...original] as [number, number, number, number]
  const grunn = endring.cmyk ?? original
  const styrke = klem(endring.styrke ?? 1, 0, 1)
  return grunn.map((v) => klem(v, 0, 100) * styrke) as [number, number, number, number]
}

/** Om endringen gjør noe med fargen. */
export function endrer(original: readonly number[], endring: Fargeendring | undefined): boolean {
  if (!endring) return false
  if (endring.styrke !== undefined && endring.styrke < 1) return true
  return Boolean(endring.cmyk && endring.cmyk.some((v, i) => Math.abs(v - (original[i] ?? 0)) > 1e-9))
}

/**
 * Justeringen uten endringer som ikke gjør noe, eller `undefined` når ingen
 * farger er endret — så «tilbake til kartfilas farger» ikke etterlater noe.
 */
export function rensJustering(
  justering: Fargejustering | undefined,
  farger: readonly Kartfarge[],
): Fargejustering | undefined {
  if (!justering) return undefined
  const perNummer = new Map(farger.map((f) => [String(f.nummer), f]))
  const ut: Fargejustering = {}
  for (const [nr, e] of Object.entries(justering)) {
    const f = perNummer.get(nr)
    // En farge som ikke finnes i denne kartfila, beholdes: den kan komme
    // tilbake med neste kartversjon.
    if (f && !endrer(f.cmyk, e)) continue
    const ny: Fargeendring = {}
    if (e.styrke !== undefined && e.styrke < 1) ny.styrke = klem(e.styrke, 0, 1)
    if (e.cmyk && (!f || e.cmyk.some((v, i) => Math.abs(v - f.cmyk[i]!) > 1e-9))) ny.cmyk = e.cmyk
    if (ny.styrke !== undefined || ny.cmyk) ut[nr] = ny
  }
  return Object.keys(ut).length > 0 ? ut : undefined
}

/** CSS-fargen for en CMYK i prosent, til fargeprøvene på skjermen. */
export function cssFarge([c, m, y, k]: readonly number[]): string {
  const kk = (k ?? 0) / 100
  const kanal = (v: number | undefined) => Math.round(255 * (1 - (v ?? 0) / 100) * (1 - kk))
  return `rgb(${kanal(c)}, ${kanal(m)}, ${kanal(y)})`
}

// --- Deling og fil --------------------------------------------------------------

/** Flere farger enn dette har ingen fargetabell; mer er tull. */
const MAKS_FARGER = 1000

const erTall = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/**
 * Leser en fargejustering som har kommet over nettet, fra lageret eller fra en
 * fil.
 *
 * Kaster når formen er gal — en styrke som ikke er et tall, en sammensetning
 * uten fire plater — framfor å ta vare på det som ser riktig ut: serveren skal
 * svare 400, ikke lagre halve beskjeden. Tallene klemmes inn i 0–1 og 0–100.
 * Ingen endringer blir `null`.
 */
export function lesFargejustering(verdi: unknown): Fargejustering | null {
  if (verdi === null || verdi === undefined) return null
  if (typeof verdi !== 'object' || Array.isArray(verdi)) {
    throw new Error('Fargejusteringen må være et objekt.')
  }
  const oppføringer = Object.entries(verdi as Record<string, unknown>)
  if (oppføringer.length > MAKS_FARGER) throw new Error('Fargejusteringen har for mange farger.')
  const ut: Fargejustering = {}
  for (const [nr, e] of oppføringer) {
    if (!/^\d{1,6}$/.test(nr)) throw new Error(`«${nr.slice(0, 20)}» er ikke et fargenummer.`)
    if (typeof e !== 'object' || e === null || Array.isArray(e)) {
      throw new Error(`Endringen for farge ${nr} må være et objekt.`)
    }
    const { styrke, cmyk } = e as Record<string, unknown>
    const ny: Fargeendring = {}
    if (styrke !== undefined && styrke !== null) {
      if (!erTall(styrke)) throw new Error(`Styrken for farge ${nr} må være et tall.`)
      ny.styrke = klem(styrke, 0, 1)
    }
    if (cmyk !== undefined && cmyk !== null) {
      if (!Array.isArray(cmyk) || cmyk.length !== 4 || !cmyk.every(erTall)) {
        throw new Error(`Sammensetningen for farge ${nr} må være fire tall.`)
      }
      ny.cmyk = cmyk.map((v) => klem(v, 0, 100)) as [number, number, number, number]
    }
    if (ny.styrke !== undefined || ny.cmyk) ut[nr] = ny
  }
  return Object.keys(ut).length > 0 ? ut : null
}

/** Om to fargejusteringer sier det samme. Tomt og fraværende er det samme. */
export function sammeFargejustering(
  a: Fargejustering | null | undefined,
  b: Fargejustering | null | undefined,
): boolean {
  const nøkler = (j: Fargejustering | null | undefined) => Object.keys(j ?? {}).sort()
  const ka = nøkler(a)
  const kb = nøkler(b)
  if (ka.length !== kb.length || ka.some((k, i) => k !== kb[i])) return false
  return ka.every((k) => {
    const x = a![k]!
    const y = b![k]!
    if ((x.styrke ?? 1) !== (y.styrke ?? 1)) return false
    if (!x.cmyk !== !y.cmyk) return false
    return !x.cmyk || x.cmyk.every((v, i) => v === y.cmyk![i])
  })
}

/** Merket i fila, så en annen JSON-fil ikke leses som fargeoppsett. */
const FILTYPE = 'o-loyper-kartfarger'

/**
 * Fargeoppsettet som en liten JSON-fil, til å bruke i et annet arrangement med
 * samme kart. Fargenes navn følger med, så importen kan si fra når kartet er et
 * annet.
 */
export function fargefil(
  justering: Fargejustering,
  farger: readonly Kartfarge[],
  oppsettnavn?: string,
): string {
  const navn = new Map(farger.map((f) => [String(f.nummer), f.navn]))
  const fil = {
    type: FILTYPE,
    versjon: 1,
    ...(oppsettnavn ? { navn: oppsettnavn } : {}),
    farger: Object.fromEntries(
      Object.entries(justering).map(([nr, e]) => [nr, { ...(navn.get(nr) ? { navn: navn.get(nr) } : {}), ...e }]),
    ),
  }
  return JSON.stringify(fil, null, 2) + '\n'
}

export interface LestFargefil {
  justering: Fargejustering
  /** Navnet oppsettet hadde der det ble eksportert, om fila har det. */
  navn?: string
  /** Fargene i fila som ikke finnes i dette kartet, eller har et annet navn. */
  avvik: string[]
}

/**
 * Leser en fil laget av `fargefil`. Kaster med en tekst til brukeren når fila
 * ikke er et fargeoppsett.
 */
export function lesFargefil(tekst: string, farger: readonly Kartfarge[]): LestFargefil {
  let data: unknown
  try {
    data = JSON.parse(tekst)
  } catch {
    throw new Error('Fila er ikke JSON.')
  }
  const d = data as { type?: unknown; farger?: unknown; navn?: unknown }
  if (typeof d !== 'object' || d === null || typeof d.type !== 'string' || d.type !== FILTYPE) {
    throw new Error('Fila er ikke et fargeoppsett for kartet.')
  }
  const rå = (d.farger ?? {}) as Record<string, unknown>
  const justering = lesFargejustering(
    typeof rå === 'object' && !Array.isArray(rå)
      ? Object.fromEntries(
          Object.entries(rå).map(([nr, e]) => {
            if (typeof e !== 'object' || e === null) return [nr, e]
            const { navn: _navn, ...resten } = e as Record<string, unknown>
            return [nr, resten]
          }),
        )
      : rå,
  )
  if (!justering) throw new Error('Fila endrer ingen farger.')
  const perNummer = new Map(farger.map((f) => [String(f.nummer), f]))
  const avvik: string[] = []
  for (const nr of Object.keys(justering)) {
    const navn = (rå[nr] as { navn?: unknown } | undefined)?.navn
    const f = perNummer.get(nr)
    const vist = typeof navn === 'string' && navn ? navn : `farge ${nr}`
    if (!f) avvik.push(vist)
    else if (typeof navn === 'string' && navn && f.navn && navn !== f.navn) avvik.push(vist)
  }
  const navn = typeof d.navn === 'string' && d.navn.trim() ? d.navn.trim().slice(0, 80) : undefined
  return { justering, avvik, ...(navn ? { navn } : {}) }
}

// --- Fargeoppsett å velge mellom ------------------------------------------------

/**
 * Et fargeoppsett som er tatt vare på, så man kan bytte mellom det, kartfilas
 * egne farger og andre oppsett uten å miste noe (`StoredEvent.kartfargeoppsett`).
 *
 * Et importert oppsett endres aldri: justeres fargene videre fra det, blir
 * resultatet et nytt eget oppsett. Et eget oppsett som er valgt, endres når
 * fargene justeres. Klubbens oppsett (`klubb`, se `lib/klubbfarger.ts`) står
 * på serveren og legges til lista i utskriften; de lagres aldri på
 * arrangementet, og endres heller ikke av justeringen.
 */
export interface Fargeoppsett {
  id: string
  navn: string
  kilde: 'import' | 'egen' | 'klubb'
  justering: Fargejustering
}

/** Valget for kartfilas egne farger, altså ingen justering. */
export const KARTFILAS_FARGER = 'kartfila'

/**
 * Hvilket oppsett fargene som gjelder nå, er: `KARTFILAS_FARGER` uten
 * justering, ellers id-en til det første oppsettet som sier det samme (egne
 * før klubbens og importerte, så videre justering havner i et eget), eller `null` når
 * fargene ikke er lagret i noe oppsett (endret av laget, eller fra før
 * oppsettene fantes).
 */
export function valgtFargeoppsett(
  justering: Fargejustering | undefined,
  oppsett: readonly Fargeoppsett[],
): string | null {
  if (!justering || Object.keys(justering).length === 0) return KARTFILAS_FARGER
  const treff =
    oppsett.find((o) => o.kilde === 'egen' && sammeFargejustering(o.justering, justering)) ??
    oppsett.find((o) => o.kilde === 'klubb' && sammeFargejustering(o.justering, justering)) ??
    oppsett.find((o) => o.kilde === 'import' && sammeFargejustering(o.justering, justering))
  return treff?.id ?? null
}

/** Et navn som ikke er brukt: «Egendefinert», «Egendefinert 2» … */
export function ledigNavn(oppsett: readonly Fargeoppsett[], grunn = 'Egendefinert'): string {
  const brukt = new Set(oppsett.map((o) => o.navn))
  if (!brukt.has(grunn)) return grunn
  for (let n = 2; ; n++) if (!brukt.has(`${grunn} ${n}`)) return `${grunn} ${n}`
}

/** Navnet et importert oppsett får av fila, uten «.json» og « – kartfarger». */
export function navnFraFil(filnavn: string): string {
  const navn = filnavn
    .replace(/\.json$/i, '')
    .replace(/\s*[–-]\s*kartfarger$/i, '')
    .trim()
  return navn || 'Importert'
}

/**
 * Fargene etter en justering i lista: er et eget oppsett valgt, endres det.
 * Ellers (kartfilas farger, et importert oppsett eller farger som ikke står i
 * noe oppsett) blir justeringen et nytt eget oppsett, så kartfilas farger og
 * det importerte står igjen å velge. Uten justering endres ingen oppsett.
 */
export function medJustertOppsett(
  oppsett: readonly Fargeoppsett[],
  forrige: Fargejustering | undefined,
  neste: Fargejustering | undefined,
  lagId: () => string = () => crypto.randomUUID(),
): Fargeoppsett[] {
  if (!neste || Object.keys(neste).length === 0) return [...oppsett]
  const valgt = valgtFargeoppsett(forrige, oppsett)
  const eget = oppsett.find((o) => o.id === valgt && o.kilde === 'egen')
  if (eget) return oppsett.map((o) => (o === eget ? { ...o, justering: neste } : o))
  return [...oppsett, { id: lagId(), navn: ledigNavn(oppsett), kilde: 'egen', justering: neste }]
}

/**
 * Oppsettene med fargene som gjelder nå, når de ikke står i noe oppsett —
 * så de ikke går tapt når et annet oppsett velges.
 */
export function medUlagret(
  oppsett: readonly Fargeoppsett[],
  justering: Fargejustering | undefined,
  lagId: () => string = () => crypto.randomUUID(),
): Fargeoppsett[] {
  if (valgtFargeoppsett(justering, oppsett) !== null) return [...oppsett]
  return [...oppsett, { id: lagId(), navn: ledigNavn(oppsett), kilde: 'egen', justering: justering! }]
}
