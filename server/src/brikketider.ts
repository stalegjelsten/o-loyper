import {
  løypefelt,
  type Brikkekilde,
  klasseI,
  lesEventorPerson,
  type Løpsløype,
  type Løpsresultat,
  stemplingsposter,
} from '../../src/lib/klokkelop.ts'
import { elementer, EventorNede, tekst } from './eventor.ts'
import { SIGNATUR_HODE, signer } from './varsel.ts'

/**
 * Brikketidene fra resultatlista i Eventor, inn i et klokkeløp.
 *
 * Løperne som stemplet med brikke på stevnet, kommer i resultatlista med
 * strekktidene derfra (`kilde: 'eventor'`), og den som også har et spor i
 * løpet, får brikketidene i avspillingen i stedet for tidene sporet ga
 * (`Klokkeløplager.passeringer`).
 *
 * Resultatlista hentes på to måter:
 * - Fra arrangørsystemet, når arrangementet er koblet til et løp der. Arrangørsystemet
 *   har lenka til løpet i Eventor og klubbens API-nøkkel, og henter
 *   lista selv (`/api/loypelegging/resultater/:eventId` der). Spørsmålet
 *   signeres med den samme hemmeligheten som pinget om nye løypeversjoner
 *   (`VARSEL_HEMMELIGHET`), og går til adressen ved siden av `VARSEL_URL`.
 * - Rett fra Eventor med `EVENTOR_API_KEY`, når verten har limt inn lenka
 *   til løpet i Eventor selv.
 *
 * Lista er IOF XML 3.0 (`results/event/iofxml` med `includeSplitTimes`), lest
 * med de samme enkle mønstrene som resten av Eventor-svarene (`eventor.ts`).
 * Hver løper føres i løypa som har de samme postkodene i samme rekkefølge,
 * og ellers i løypa som har klassen og like mange poster.
 */

export interface Splitt {
  kode: string
  /** Sekunder fra start; `null` er ikke stemplet. */
  tid: number | null
}

/** Ett løp for en løper: et arrangement med flere dager har ett per dag. */
export interface Eventorløp {
  /** Dagen løpet startet, norsk tid (ÅÅÅÅ-MM-DD). */
  dato: string | null
  /** Starttiden, ms siden 1970. */
  start: number | null
  /** Tiden i mål, sekunder. */
  tid: number | null
  /** `OK`, `MissingPunch`, `DidNotFinish` … */
  status: string
  splitter: Splitt[]
}

export interface Eventorløper {
  personId: string | null
  navn: string
  /** Klubben i resultatlista (`Organisation`), helst det fulle navnet. */
  klubb: string | null
  klasse: string
  løp: Eventorløp[]
}

/** De som ikke løp: de føres ikke. */
const IKKE_STARTET = new Set(['DidNotStart', 'DidNotEnter', 'Cancelled', 'Inactive'])

/** Et navnerom foran elementnavnene (`<iof:Name>`) tas bort, så mønstrene treffer. */
function utenPrefiks(xml: string): string {
  return xml.replace(/<(\/?)[A-Za-z_][\w.-]*:/g, '<$1')
}

const dagIOslo = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Oslo' })

/** Hvor mange ms Oslo er foran UTC i dette øyeblikket. */
function osloForskyvning(ms: number): number {
  const deler = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/Oslo',
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(ms))
  const v = Object.fromEntries(deler.map((d) => [d.type, Number(d.value)]))
  return Date.UTC(v.year, v.month - 1, v.day, v.hour, v.minute, v.second) - Math.floor(ms / 1000) * 1000
}

/** Et tidspunkt fra lista. Uten sone er det norsk tid, som i Eventor. */
export function lesTidspunkt(t: string | null): number | null {
  if (!t) return null
  if (/(Z|[+-]\d{2}:?\d{2})$/.test(t)) {
    const ms = Date.parse(t)
    return Number.isNaN(ms) ? null : ms
  }
  const somUtc = Date.parse(`${t}Z`)
  if (Number.isNaN(somUtc)) return null
  return somUtc - osloForskyvning(somUtc)
}

function sekunder(t: string | null): number | null {
  if (t === null) return null
  const n = Number.parseFloat(t)
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : null
}

const SPLITT = /<SplitTime\b([^>]*?)(?:\/>|>([\s\S]*?)<\/SplitTime>)/g

function lesLøp(xml: string): Eventorløp {
  // Tiden og statusen til løpet, ikke til en post eller sammenlagt.
  const eget = xml
    .replace(/<SplitTime\b[^>]*?(?:\/>|>[\s\S]*?<\/SplitTime>)/g, '')
    .replace(/<OverallResult\b[^>]*?(?:\/>|>[\s\S]*?<\/OverallResult>)/g, '')
  const start = lesTidspunkt(tekst(eget, 'StartTime'))
  const mål = lesTidspunkt(tekst(eget, 'FinishTime'))
  const splitter: Splitt[] = []
  for (const [, attributter, innhold = ''] of xml.matchAll(SPLITT)) {
    const status = /\bstatus="([^"]*)"/.exec(attributter)?.[1] ?? ''
    // Stemplinger utenfor løypa.
    if (status === 'Additional') continue
    const kode = tekst(innhold, 'ControlCode')
    if (!kode) continue
    splitter.push({ kode, tid: status === 'Missing' ? null : sekunder(tekst(innhold, 'Time')) })
  }
  return {
    dato: start === null ? null : dagIOslo.format(new Date(start)),
    start,
    tid: sekunder(tekst(eget, 'Time')) ?? (start !== null && mål !== null ? Math.round((mål - start) / 1000) : null),
    status: tekst(eget, 'Status') ?? 'OK',
    splitter,
  }
}

/** Klubben til en løper i resultatlista: `Organisation` ved siden av `Person`. */
function klubbI(personResultat: string): string | null {
  const org = elementer(personResultat, 'Organisation')[0]
  if (!org) return null
  return tekst(org, 'Name') ?? tekst(org, 'ShortName') ?? null
}

/** Løperne i en resultatliste (IOF XML 3.0). Lag og stafett leses ikke. */
export function lesResultatliste(rå: string): Eventorløper[] {
  const xml = utenPrefiks(rå)
  if (!/<ResultList[\s>]/.test(xml)) throw new Error('Svaret fra Eventor er ikke en resultatliste.')
  const ut: Eventorløper[] = []
  for (const gruppe of elementer(xml, 'ClassResult')) {
    const klasseXml = elementer(gruppe, 'Class')[0] ?? ''
    const klasse = tekst(klasseXml, 'Name') ?? tekst(klasseXml, 'ShortName') ?? ''
    for (const pr of elementer(gruppe, 'PersonResult')) {
      const person = elementer(pr, 'Person')[0] ?? ''
      const navnXml = elementer(person, 'Name')[0] ?? ''
      const navn = [tekst(navnXml, 'Given'), tekst(navnXml, 'Family')].filter(Boolean).join(' ')
      if (!navn) continue
      ut.push({
        personId: tekst(person, 'Id'),
        navn,
        klubb: klubbI(pr),
        klasse,
        løp: elementer(pr, 'Result').map(lesLøp),
      })
    }
  }
  return ut
}

/** Postkoden slik to kilder kan sammenlignes: «031» og «31» er samme post. */
function kodenøkkel(kode: string): string {
  const k = kode.trim().toUpperCase()
  return /^\d+$/.test(k) ? String(Number(k)) : k
}

const klassenøkkel = (k: string) => k.toLocaleLowerCase('nb').replace(/[\s-]+/g, '')

/** Klassen slik løypa skriver den, når løypa har den. */
function klassenI(løype: Løpsløype, klasse: string): string | undefined {
  const n = klassenøkkel(klasse)
  return løype.klasser?.find((k) => klassenøkkel(k) === n)
}

/** Løpet den dagen, det ene løpet, eller det første med strekktider. */
function velgLøp(løp: Eventorløp[], dato: string | null): Eventorløp | undefined {
  if (dato) {
    const samme = løp.find((l) => l.dato === dato)
    if (samme) return samme
  }
  return løp.length === 1 ? løp[0] : løp.find((l) => l.splitter.length > 0)
}

/**
 * Løperne fra Eventor som resultater i klokkeløpet. Løperen føres i løypa som
 * har de samme postkodene i samme rekkefølge (den med klassen, når flere har
 * det), og ellers i løypa som har klassen og like mange poster: koder kan ha
 * blitt rettet i skogen. `utenLøype` er de som løp, men ikke passet noe sted.
 */
export function brikkeresultater(
  løyper: readonly Løpsløype[],
  løpere: readonly Eventorløper[],
  valg: { dato: string | null; nå: number },
): { resultater: Løpsresultat[]; utenLøype: number } {
  const koder = new Map(
    løyper.map((l) => [
      l.id,
      stemplingsposter(l)
        .filter((p) => p[3] !== 'm')
        .map((p) => kodenøkkel(p[0]))
        .join(','),
    ]),
  )
  const antallPoster = new Map(løyper.map((l) => [l.id, stemplingsposter(l).filter((p) => p[3] !== 'm').length]))
  const resultater: Løpsresultat[] = []
  const brukt = new Set<string>()
  let utenLøype = 0
  for (const løper of løpere) {
    const løp = velgLøp(løper.løp, valg.dato)
    if (!løp || IKKE_STARTET.has(løp.status) || løp.start === null) continue
    const egne = løp.splitter.map((s) => kodenøkkel(s.kode)).join(',')
    let kandidater = løyper.filter((l) => koder.get(l.id) === egne)
    if (kandidater.length === 0) {
      kandidater = løyper.filter(
        (l) => klassenI(l, løper.klasse) !== undefined && antallPoster.get(l.id) === løp.splitter.length,
      )
    }
    // Blant gaflingene i en løype er det den med flest av de samme kodene.
    const like = (l: Løpsløype) => {
      const egen = koder.get(l.id)!.split(',')
      return løp.splitter.filter((s, i) => kodenøkkel(s.kode) === egen[i]).length
    }
    if (kandidater.some((l) => l.gafling)) kandidater = [...kandidater].sort((a, b) => like(b) - like(a))
    const løype = kandidater.find((l) => klassenI(l, løper.klasse) !== undefined) ?? kandidater[0]
    if (!løype) {
      utenLøype++
      continue
    }
    let n = 0
    const tider = stemplingsposter(løype).map((p) =>
      p[3] === 'm' ? (løp.status === 'OK' ? løp.tid : null) : (løp.splitter[n++]?.tid ?? null),
    )
    const klasse = klassenI(løype, løper.klasse) ?? klasseI(løype, undefined)
    let id = `eventor-${løper.personId ?? løper.navn.replace(/[^\p{L}\d]+/gu, '-').toLowerCase()}`
    for (let i = 2; brukt.has(id); i++) id = `${id.replace(/~\d+$/, '')}~${i}`
    brukt.add(id)
    resultater.push({
      id,
      navn: løper.navn,
      ...(løper.klubb ? { klubb: løper.klubb } : {}),
      ...(løper.personId && lesEventorPerson(løper.personId)
        ? { eventorPerson: lesEventorPerson(løper.personId)! }
        : {}),
      ...løypefelt(løype),
      ...(klasse ? { klasse } : {}),
      start: Math.round(løp.start / 1000),
      tider,
      manuelle: [],
      ferdig: true,
      oppdatert: valg.nå,
      kilde: 'eventor',
    })
  }
  return { resultater, utenLøype }
}

// --- Kildene -------------------------------------------------------------------

/** Hodet med tidspunktet (ms) spørsmålet til arrangørsystemet er signert med. */
export const TID_HODE = 'x-loypelegging-tid'

/** Det som signeres: arrangementet og tidspunktet, så et spørsmål ikke kan brukes om igjen senere. */
export function resultatsignatur(hemmelighet: string, eventId: string, tid: number): string {
  return signer(`${eventId}\n${tid}`, hemmelighet)
}

/** Adressen ved siden av pinget: `…/api/loypelegging/varsel` → `…/resultater/<id>`. */
export function arrangørResultatUrl(varselUrl: string, eventId: string, rute = 'resultater'): string {
  return new URL(`${rute}/${encodeURIComponent(eventId)}`, varselUrl).href
}

/** Løpet i Eventor som arrangørsystemet har for arrangementet, uten resultatene. */
export interface Arrangørløp {
  eventorId: string
  url: string | null
  /** Navnet på løpet i arrangørsystemet. */
  løp: string
  dato: string | null
}

/**
 * Slår opp løpet i Eventor arrangementet er koblet til i arrangørsystemet, før
 * brikketidene hentes, så dialogen kan vise det. `{ feil }` når arrangørsystemet
 * sier hva som mangler; `undefined` uten arrangørsystemet i oppsettet.
 */
export function lagArrangørløpoppslag(
  oppsett: Brikkeoppsett,
): ((eventId: string) => Promise<Arrangørløp | { feil: string }>) | undefined {
  const { arrangør } = oppsett
  if (!arrangør) return undefined
  const hent = oppsett.fetch ?? fetch
  const nå = oppsett.nå ?? Date.now
  return async (eventId) => {
    const tid = nå()
    let svar: Response
    try {
      svar = await hent(arrangørResultatUrl(arrangør.varselUrl, eventId, 'eventorlop'), {
        headers: {
          [SIGNATUR_HODE]: resultatsignatur(arrangør.hemmelighet, eventId, tid),
          [TID_HODE]: String(tid),
          accept: 'application/json',
        },
        signal: AbortSignal.timeout(10_000),
      })
    } catch {
      return { feil: 'Fikk ikke kontakt med arrangørsystemet.' }
    }
    const kropp = (await svar.json().catch(() => null)) as Record<string, unknown> | null
    if (!svar.ok || !kropp || typeof kropp.eventorId !== 'string') {
      return {
        feil:
          typeof kropp?.feil === 'string' ? kropp.feil : `Arrangørsystemet svarte med en feil (${svar.status}).`,
      }
    }
    return {
      eventorId: kropp.eventorId,
      url: typeof kropp.url === 'string' ? kropp.url : null,
      løp: typeof kropp.lop === 'string' ? kropp.lop : '',
      dato: typeof kropp.dato === 'string' ? kropp.dato : null,
    }
  }
}

/** Løpet finnes ikke i kilden, eller arrangementet er ikke koblet til noe. Verten må gjøre noe. */
export class IkkeKoblet extends Error {}

export interface Resultatliste {
  xml: string
  eventorId: string
  /** Dagen løpet i arrangørsystemet går, til arrangementer med flere dager. */
  dato: string | null
  kilde: Brikkekilde
}

export interface Brikkeoppsett {
  /** arrangørsystemet: adressen til pinget og hemmeligheten det signeres med. */
  arrangør?: { varselUrl: string; hemmelighet: string }
  /** Eventor direkte, med en API-nøkkel. */
  eventor?: { nøkkel: string; url: string }
  fetch?: typeof fetch
  nå?: () => number
}

/**
 * Henter resultatlista for arrangementet. Har verten limt inn løpet i
 * Eventor og serveren har en nøkkel, går det rett dit; ellers spørres
 * arrangørsystemet, som også tar løpet verten har oppgitt. `undefined` når serveren
 * har ingen av delene.
 */
export function lagBrikkehenter(
  oppsett: Brikkeoppsett,
): ((eventId: string, eventorId: string | null) => Promise<Resultatliste>) | undefined {
  const { arrangør, eventor } = oppsett
  if (!arrangør && !eventor) return undefined
  const hent = oppsett.fetch ?? fetch
  const nå = oppsett.nå ?? Date.now
  return async (eventId, eventorId) => {
    if (eventor && eventorId) {
      return { xml: await fraEventor(eventor, eventorId, hent), eventorId, dato: null, kilde: 'eventor' }
    }
    if (arrangør) return { ...(await fraArrangørsystem(arrangør, eventId, eventorId, hent, nå())), kilde: 'arrangør' }
    throw new IkkeKoblet('Lim inn lenka til løpet i Eventor.')
  }
}

async function fraEventor(
  eventor: NonNullable<Brikkeoppsett['eventor']>,
  eventorId: string,
  hent: typeof fetch,
): Promise<string> {
  let svar: Response
  try {
    svar = await hent(
      `${eventor.url}/api/results/event/iofxml?eventId=${encodeURIComponent(eventorId)}&includeSplitTimes=true`,
      { headers: { ApiKey: eventor.nøkkel, Accept: 'application/xml' }, signal: AbortSignal.timeout(30_000) },
    )
  } catch {
    throw new EventorNede('Fikk ikke kontakt med Eventor. Prøv igjen om litt.')
  }
  if (svar.status === 404) throw new IkkeKoblet('Fant ikke løpet i Eventor. Sjekk lenka.')
  if (!svar.ok) throw new EventorNede(`Eventor svarte med en feil (${svar.status}). Prøv igjen om litt.`)
  try {
    return await svar.text()
  } catch {
    throw new EventorNede('Fikk ikke lest svaret fra Eventor. Prøv igjen om litt.')
  }
}

async function fraArrangørsystem(
  arrangør: NonNullable<Brikkeoppsett['arrangør']>,
  eventId: string,
  eventorId: string | null,
  hent: typeof fetch,
  tid: number,
): Promise<Omit<Resultatliste, 'kilde'>> {
  const url = new URL(arrangørResultatUrl(arrangør.varselUrl, eventId))
  if (eventorId) url.searchParams.set('eventorId', eventorId)
  let svar: Response
  try {
    svar = await hent(url, {
      headers: {
        [SIGNATUR_HODE]: resultatsignatur(arrangør.hemmelighet, eventId, tid),
        [TID_HODE]: String(tid),
        accept: 'application/json',
      },
      signal: AbortSignal.timeout(45_000),
    })
  } catch {
    throw new EventorNede('Fikk ikke kontakt med arrangørsystemet. Prøv igjen om litt.')
  }
  const kropp = (await svar.json().catch(() => null)) as Record<string, unknown> | null
  const feil = typeof kropp?.feil === 'string' ? kropp.feil : null
  if (svar.status === 404) {
    throw new IkkeKoblet(
      feil ??
        'Arrangementet er ikke koblet til et løp i arrangørsystemet med lenke til Eventor. Lim inn lenka til løpet i Eventor.',
    )
  }
  if (!svar.ok || !kropp) throw new EventorNede(feil ?? `Arrangørsystemet svarte med en feil (${svar.status}).`)
  const { xml, eventorId: id, dato } = kropp
  if (typeof xml !== 'string' || typeof id !== 'string') throw new EventorNede('Ugyldig svar fra arrangørsystemet.')
  return { xml, eventorId: id, dato: typeof dato === 'string' ? dato : null }
}
