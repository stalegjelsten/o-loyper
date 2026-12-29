import {
  ARKIVKART_MAKS_SIDE,
  type Arkivhjørner,
  type Arkivkartinfo,
  erJpeg,
  jpegMål,
  lesArkivhjørner,
  lesMmboks,
  MAKS_ARKIVKART_BYTE,
  mmTilWgs84,
} from '../../../src/lib/arkivkart.ts'
import {
  byggLøpsløype,
  grunnløype,
  erPoengløp,
  type Løpspost,
  type Løpsresultat,
  stemplingsposter,
  type Klokkeløp,
} from '../../../src/lib/klokkelop.ts'
import { sporSomGpx } from '../../../src/lib/lopsspor.ts'
import { ENGANGSBILDE_MAKS_PIKSLER, ENGANGSBILDE_MAKS_SIDE } from '../../../src/lib/engangsloype.ts'
import {
  type Eksportbilde,
  erLøypebildeId,
  erLøypebildemerke,
  type Løypebildeinfo,
  MAKS_LØYPEBILDE_BYTE,
  MAKS_LØYPEBILDER,
  tilEksportbilde,
} from '../../../src/lib/loypebilder.ts'
import { HttpFeil, lesJson, lesKropp, send } from '../http.ts'
import type { LagretKlokkeløp } from '../klokkelop.ts'
import type { DelingsArrangement, Store } from '../store.ts'
import type { Rutekontekst } from '../api.ts'
import { type Arkivkart, type Kartslag, kartslag, normnavn } from '../../../src/lib/kartarkiv.ts'

/** Formen på eksporten. Økes når noe endres som en mottaker ikke tåler. */
export const EKSPORTVERSJON = 1

/** Kartet slik et kartarkiv får det: størrelsen og hjørnene, `[lat, lon]`. */
export interface Eksportkart {
  bredde: number
  hoyde: number
  hjorner: Arkivhjørner
}

/** Ett klokkeløp slik et kartarkiv henter det. Feltnavnene er uten æøå. */
export interface Klokkeløpseksport {
  versjon: typeof EKSPORTVERSJON
  kode: string
  tittel: string
  arrangement: string
  /** ÅÅÅÅ-MM-DD: arrangementets dato, ellers dagen løpet ble laget (norsk tid). */
  dato: string
  /** Kartets navn fra kartinfoen til arrangementet, eller tom. */
  kartnavn: string
  offentlig: boolean
  kanSes: boolean
  kart: Eksportkart | null
  loyper: {
    id: string
    navn: string
    lengde: number
    poengloep: boolean
    poster: Løpspost[]
    /**
     * Løypa tegnet på kartet slik utskriften gjør det, se src/lib/loypebilder.ts.
     * Bare når appen har lastet det opp; hentes med `…/eksport/loyper/<id>.jpg`.
     */
    bilde?: Eksportbilde
    /** Kodene `tider` i et resultat står for, i samme rekkefølge. Slås opp i `poster`. */
    stemplingsposter: string[]
  }[]
  resultater: {
    id: string
    navn: string
    klubb: string | null
    loype: string
    /** Sekunder siden 1970. */
    start: number
    /** Sekunder fra start til hver av `stemplingsposter`, `null` uten stempling. */
    tider: (number | null)[]
    ferdig: boolean
    spor: boolean
  }[]
}

/** Ett arrangement slik et kartarkiv henter det for en person. */
export interface Arrangementseksport {
  kode: string
  tittel: string
  dato: string | null
  kart: Eksportkart | null
  /** `bilde` som i `Klokkeløpseksport`, hentet med `…/arrangementer/<kode>/loyper/<id>.jpg`. */
  loyper: { id: string; navn: string; lengde: number; poster: Løpspost[]; bilde?: Eksportbilde }[]
  /**
   * Klokkeløpene i arrangementet der personen har et resultat, kjent på
   * Eventor-ID-en i resultatet (fra klokkeappen eller resultatlista). Sporet
   * hentes med `/api/klokkelop/<kode>/eksport/spor/<id>`.
   */
  klokkelop: EgneKlokkeløp[]
}

export interface EgneKlokkeløp {
  kode: string
  tittel: string
  resultater: {
    id: string
    loype: string
    loypenavn: string
    /** Sekunder siden 1970. */
    start: number
    ferdig: boolean
    spor: boolean
  }[]
}

/** Ett kart i kartarkivet slik et kartarkiv utenfor appen henter det for en person. */
export interface Kartarkiveksport {
  id: string
  navn: string
  beskrivelse: string
  /** Målestokken fra fila, eller `null`. */
  malestokk: number | null
  /** `[lon, lat]`, som `Arkivkart.omriss`. */
  omriss: [number, number][]
  /** Normen som tekst (`normnavn`): «ISSprOM 2019-2», eller tomt når den ikke er kjent. */
  norm: string
  /** Slaget kartet er (`kartslag`), som farger omrisset i oversiktskartet. */
  slag: Kartslag
  /** Kartopplysningene som kan vises fram; tomme felt er utelatt. */
  kartinfo: {
    navn?: string
    utgitt?: string
    revidert?: string
    ekvidistanse?: string
    karteier?: string
  }
  /** Kartet eies av en annen klubb (`Arkivkart.annenEier`). */
  annenEier: boolean
  /** Id-en til det større kartet dette er et utsnitt av, eller `null`. */
  utsnittAv: string | null
  /** Millisekunder. */
  lagtTil: number
}


export function tilKartarkiveksport(kart: Arkivkart): Kartarkiveksport {
  return {
    id: kart.id,
    navn: kart.navn,
    beskrivelse: kart.beskrivelse,
    malestokk: kart.målestokk,
    omriss: kart.omriss ?? [],
    norm: normnavn(kart),
    slag: kartslag(kart),
    kartinfo: utdragAvKartinfo(kart.kartinfo),
    annenEier: kart.annenEier,
    utsnittAv: kart.utsnittAv,
    lagtTil: kart.lagtTil,
  }
}

/**
 * Det av kartopplysningene som hører hjemme i en kartvelger: navn, år,
 * ekvidistanse og eier. Hvem som har laget kartet og merknadene blir i appen.
 */
function utdragAvKartinfo(info: Arkivkart['kartinfo']): Kartarkiveksport['kartinfo'] {
  const ut: Kartarkiveksport['kartinfo'] = {}
  for (const felt of ['navn', 'utgitt', 'revidert', 'ekvidistanse', 'karteier'] as const) {
    const v = info?.[felt]?.trim()
    if (v) ut[felt] = v
  }
  return ut
}

const likeNavn = (a: string, b: string) =>
  a.trim().replace(/\s+/g, ' ').toLocaleLowerCase('nb') === b.trim().replace(/\s+/g, ' ').toLocaleLowerCase('nb')

/**
 * Om resultatet er personens: Eventor-ID-en i resultatet, eller, når resultatet
 * ikke har noen, navnet personen har i Eventor. Mange løper uten å ha lagt inn
 * ID-en i klokkeappen.
 */
export function erPersonens(r: Pick<Løpsresultat, 'eventorPerson' | 'navn'>, personId: string, navn: string | null): boolean {
  if (r.eventorPerson) return r.eventorPerson === personId
  return !!navn && likeNavn(r.navn, navn)
}

/** Resultatene til én Eventor-person i løpene til et arrangement. Ren. */
export function egneKlokkeløp(
  løpene: (Pick<Klokkeløp, 'id' | 'kode' | 'tittel'> & { resultater: Løpsresultat[] })[],
  personId: string,
  navn: string | null,
  harSpor: (løpId: string, resultatId: string) => boolean,
): EgneKlokkeløp[] {
  return løpene.flatMap((løp) => {
    const resultater = løp.resultater
      .filter((r) => erPersonens(r, personId, navn))
      .map((r) => ({
        id: r.id,
        loype: r.løype,
        loypenavn: r.løypenavn,
        start: r.start,
        ferdig: r.ferdig,
        spor: harSpor(løp.id, r.id),
      }))
    return resultater.length ? [{ kode: løp.kode, tittel: løp.tittel, resultater }] : []
  })
}

const dagIOslo = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Oslo' })

/** ÅÅÅÅ-MM-DD fra datoen på et arrangement, eller `null`. */
function datoFra(eventDate: string | undefined): string | null {
  return eventDate && /^\d{4}-\d{2}-\d{2}/.test(eventDate) ? eventDate.slice(0, 10) : null
}

function tilEksportkart(kart: Arkivkartinfo | null): Eksportkart | null {
  return kart ? { bredde: kart.bredde, hoyde: kart.høyde, hjorner: kart.hjørner } : null
}

/** Eksporten av et løp, av det serveren har. Ren, så den kan prøves for seg. */
export function byggKlokkeløpseksport(
  løp: LagretKlokkeløp,
  felt: {
    arrangement: { title: string; eventDate: string; kartinfo?: { navn?: string } | null } | null
    resultater: Løpsresultat[]
    harSpor: (resultatId: string) => boolean
    kanSes: boolean
    kart: Arkivkartinfo | null
    /** Løypebildene til arrangementet, etter løype. */
    bilder?: Map<string, Løypebildeinfo>
  },
): Klokkeløpseksport {
  return {
    versjon: EKSPORTVERSJON,
    kode: løp.kode,
    tittel: løp.tittel,
    arrangement: felt.arrangement?.title ?? '',
    dato: datoFra(felt.arrangement?.eventDate) ?? dagIOslo.format(new Date(løp.opprettet)),
    kartnavn: felt.arrangement?.kartinfo?.navn?.trim() ?? '',
    offentlig: løp.offentlig !== false,
    kanSes: felt.kanSes,
    kart: tilEksportkart(felt.kart),
    loyper: løp.løyper.map((l) => ({
      id: l.id,
      navn: l.navn,
      lengde: l.lengde,
      poengloep: erPoengløp(l),
      poster: l.poster,
      stemplingsposter: stemplingsposter(l).map((p) => p[0]),
      ...medBilde(felt.bilder, grunnløype(l)),
    })),
    resultater: felt.resultater.map((r) => ({
      id: r.id,
      navn: r.navn,
      klubb: r.klubb ?? null,
      loype: r.løype,
      start: r.start,
      tider: r.tider,
      ferdig: r.ferdig,
      spor: felt.harSpor(r.id),
    })),
  }
}

/** `{ bilde }` når løypa har et løypebilde, ellers ingenting: feltet er valgfritt. */
function medBilde(bilder: Map<string, Løypebildeinfo> | undefined, id: string): { bilde?: Eksportbilde } {
  const bilde = tilEksportbilde(bilder?.get(id))
  return bilde ? { bilde } : {}
}

/**
 * Løypene i versjonen som er i bruk (den IOF XML-fila gir), med postene i
 * WGS84 regnet med hjørnene til arkivkartet. Serveren har ikke kartfilas
 * georeferering, så uten arkivkart er lista tom.
 */
export function arrangementsløyper(
  store: Pick<Store, 'finnRevisjon'>,
  arrangement: DelingsArrangement,
  kart: Arkivkartinfo | null,
  bilder?: Map<string, Løypebildeinfo>,
): Arrangementseksport['loyper'] {
  if (!kart || !arrangement.courseRevId) return []
  const revisjon = store.finnRevisjon(arrangement.courseRevId)
  if (!revisjon || revisjon.kind !== 'løype' || revisjon.eventId !== arrangement.id) return []
  const { courses, controls } = revisjon.event
  const tilWgs84 = (x: number, y: number) => mmTilWgs84(kart, x, y)
  return courses.flatMap((c) => {
    const l = byggLøpsløype(c, controls, new Map(), tilWgs84)
    return l ? [{ id: l.id, navn: l.navn, lengde: l.lengde, poster: l.poster, ...medBilde(bilder, l.id) }] : []
  })
}

/**
 * Leser arkivkartet appen har tegnet: `{ fv, bredde, hoyde, omrade, hjorner:
 * { nw, ne, se, sw }, jpeg }`, med området i kartmillimeter, hjørnene som
 * [lat, lon] og bildet i base64. `område` er `null` når det mangler eller
 * ikke stemmer; den som trenger det, avviser.
 */
export async function lesArkivbilde(req: import('node:http').IncomingMessage): Promise<{
  fv: string
  bredde: number
  høyde: number
  område: ReturnType<typeof lesMmboks>
  hjørner: Arkivhjørner
  jpeg: Buffer
}> {
  // Bildet er base64 i JSON: en tredjedel større enn fila.
  const kropp = await lesJson<Record<string, unknown>>(req, Math.ceil((MAKS_ARKIVKART_BYTE * 4) / 3) + 64 * 1024)
  const side = (n: unknown): n is number =>
    typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= ARKIVKART_MAKS_SIDE
  if (!kropp || typeof kropp.fv !== 'string' || !/^[\w-]{1,40}$/.test(kropp.fv)) {
    throw new HttpFeil(400, 'Ugyldig arkivkart.')
  }
  if (!side(kropp.bredde) || !side(kropp.hoyde)) {
    throw new HttpFeil(400, 'Ugyldig størrelse på arkivkartet.')
  }
  const hjørner = lesArkivhjørner(kropp.hjorner)
  if (!hjørner) throw new HttpFeil(400, 'Ugyldige hjørner i arkivkartet.')
  if (typeof kropp.jpeg !== 'string') throw new HttpFeil(400, 'Arkivkartet mangler bildet.')
  const jpeg = Buffer.from(kropp.jpeg, 'base64')
  if (jpeg.length > MAKS_ARKIVKART_BYTE || !erJpeg(jpeg)) {
    throw new HttpFeil(400, 'Arkivkartet er ikke et JPEG, eller for stort.')
  }
  return { fv: kropp.fv, bredde: kropp.bredde, høyde: kropp.hoyde, område: lesMmboks(kropp.omrade), hjørner, jpeg }
}

/**
 * Arkivkartet (src/lib/arkivkart.ts), og det et kartarkiv hos verten henter
 * med tjenestenøkkelen: klokkeløpene, og arrangementene en Eventor-person har
 * tilgang til, med kartet som bakgrunn.
 *
 * Rutene for kartarkivet ligger med `lukket` (innlogging kreves), men uten
 * `:kode` i mønsteret, så sjekken av nivået i et arrangement ikke slår inn;
 * tjenestenøkkelen sjekkes i hver rute. De gir navn, klubb, tider og
 * GPS-spor, også fra det som ikke er offentlig, og det er mottakeren som
 * avgjør hvem som får se dem der.
 */
export function arkivkartruter(k: Rutekontekst) {
  const { lukket, krev, spørrer, krevTjenesten, kartarkivFor, kartarkiv, klokkeløp, løpsspor, store, adgang } = k

  // --- Arkivkartet -----------------------------------------------------------

  /**
   * Kroppen er `{ fv, bredde, hoyde, omrade, hjorner: { nw, ne, se, sw },
   * jpeg }`: området i kartmillimeter, hjørnene som [lat, lon] og bildet i
   * base64. Erstatter det som var.
   */
  lukket('PUT', '/api/events/:kode/arkivkart', async ({ req, res, params }) => {
    const arrangement = krev(params.kode)
    const { fv, bredde, høyde, område, hjørner, jpeg } = await lesArkivbilde(req)
    if (!område) throw new HttpFeil(400, 'Ugyldig område i arkivkartet.')
    store.skrivArkivkart(arrangement.id, { fv, bredde, høyde, område, hjørner }, jpeg)
    send(res, 200, { fv })
  })

  /**
   * Merket til arkivkartet serveren har, så appen slipper å tegne det på nytt,
   * og området og hjørnene, som gir postene bredde- og lengdegrad for den som
   * ikke har kartfila (`mmTilWgs84`; MCP bruker det).
   */
  lukket('GET', '/api/events/:kode/arkivkart', ({ res, params }) => {
    const arrangement = krev(params.kode)
    const info = store.hentArkivkartinfo(arrangement.id)
    if (!info) throw new HttpFeil(404, 'Arrangementet har ikke noe arkivkart.', 'ingen-arkivkart')
    send(res, 200, { fv: info.fv, omrade: info.område, hjorner: info.hjørner })
  })

  // --- Løypebildene ------------------------------------------------------------
  //
  // Se src/lib/loypebilder.ts. Appen spør først hvilke merker serveren har,
  // og laster bare opp løypene der merket er et annet.

  /** `{ loyper: { <løype>: <merke> } }` for bildene serveren har. */
  lukket('GET', '/api/events/:kode/loypebilder', ({ res, params }) => {
    const arrangement = krev(params.kode)
    const loyper: Record<string, string> = {}
    for (const [id, b] of store.hentLøypebilder(arrangement.id)) loyper[id] = b.fv
    send(res, 200, { loyper }, { 'cache-control': 'no-store' })
  })

  /**
   * Bildet av én løype: JPEG rett i kroppen, med merket og hjørnene
   * (`{ nw, ne, se, sw }`, [lat, lon], JSON) i adressen. Størrelsen leses av
   * fila. Erstatter et bilde av samme løype.
   */
  lukket('PUT', '/api/events/:kode/loypebilder/:loype', async ({ req, res, params, url }) => {
    const arrangement = krev(params.kode)
    if (!erLøypebildeId(params.loype)) throw new HttpFeil(400, 'Ugyldig løype.', 'ugyldig-loype')
    const fv = url.searchParams.get('fv')
    if (!erLøypebildemerke(fv)) throw new HttpFeil(400, 'Ugyldig merke.', 'ugyldig-merke')
    let hjørner = null
    try {
      hjørner = lesArkivhjørner(JSON.parse(url.searchParams.get('hjorner') ?? ''))
    } catch {
      // Avvist under.
    }
    if (!hjørner) throw new HttpFeil(400, 'Ugyldige hjørner.', 'ugyldige-hjorner')
    const type = String(req.headers['content-type'] ?? '').split(';')[0]!.trim().toLowerCase()
    if (type !== 'image/jpeg') throw new HttpFeil(415, 'Bildet må være et JPEG.', 'ikke-jpeg')
    const oppgitt = Number(req.headers['content-length'])
    if (Number.isFinite(oppgitt) && oppgitt > MAKS_LØYPEBILDE_BYTE) {
      throw new HttpFeil(413, 'Bildet er for stort.', 'for-stort')
    }
    const jpeg = await lesKropp(req, MAKS_LØYPEBILDE_BYTE)
    const mål = jpegMål(jpeg)
    if (!mål) throw new HttpFeil(400, 'Bildet er ikke et JPEG som kan leses.', 'ikke-jpeg')
    if (
      mål.bredde > ENGANGSBILDE_MAKS_SIDE ||
      mål.høyde > ENGANGSBILDE_MAKS_SIDE ||
      mål.bredde * mål.høyde > ENGANGSBILDE_MAKS_PIKSLER
    ) {
      throw new HttpFeil(400, 'Bildet har for mange piksler.', 'for-stort')
    }
    const info = { fv, bredde: mål.bredde, høyde: mål.høyde, hjørner }
    if (!store.skrivLøypebilde(arrangement.id, params.loype, info, jpeg, MAKS_LØYPEBILDER)) {
      throw new HttpFeil(400, `Det kan høyst være ${MAKS_LØYPEBILDER} løypebilder.`, 'for-mange-bilder')
    }
    send(res, 200, { fv, bredde: mål.bredde, hoyde: mål.høyde }, { 'cache-control': 'no-store' })
  })

  /** Sletter bildet av en løype som ikke finnes lenger. Også et som ikke finnes. */
  lukket('DELETE', '/api/events/:kode/loypebilder/:loype', ({ res, params }) => {
    const arrangement = krev(params.kode)
    if (erLøypebildeId(params.loype)) store.slettLøypebilde(arrangement.id, params.loype)
    res.writeHead(204, { 'cache-control': 'no-store' }).end()
  })

  type Req = Parameters<typeof spørrer>[0]

  /** Løype-id-en i `<id>.jpg`, eller `null`. */
  const løypeIFil = (fil: string | undefined): string | null => {
    const id = /^(.+)\.jpg$/.exec(fil ?? '')?.[1]
    return erLøypebildeId(id) ? id : null
  }

  const sendJpeg = (req: Req, res: import('node:http').ServerResponse, jpeg: Buffer) => {
    res.writeHead(200, {
      'content-type': 'image/jpeg',
      'content-length': jpeg.length,
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    })
    res.end(req.method === 'HEAD' ? undefined : jpeg)
  }

  // --- Klokkeløpene -----------------------------------------------------------
  //
  // Løpet finnes på den sekssifrede løpskoden, som et kartarkiv får av den
  // som løp. Kartet er arkivkartet til arrangementet løpet hører til.

  const løpForTjenesten = (req: Req, lopskode: string | undefined) => {
    krevTjenesten(req)
    const løp = klokkeløp.medKode(lopskode ?? '')
    if (!løp) throw new HttpFeil(404, 'Ukjent løp.')
    return løp
  }

  lukket('GET', '/api/klokkelop/:lopskode/eksport', ({ req, res, params }) => {
    const løp = løpForTjenesten(req, params.lopskode)
    const eksport = byggKlokkeløpseksport(løp, {
      arrangement: store.finnArrangementPåId(løp.eventId),
      resultater: klokkeløp.resultater(løp.id),
      harSpor: (id) => løpsspor.harSpor(løp.id, id),
      kanSes: klokkeløp.kanSes(løp),
      kart: store.hentArkivkartinfo(løp.eventId),
      bilder: store.hentLøypebilder(løp.eventId),
    })
    send(res, 200, eksport, { 'cache-control': 'no-store' }, req)
  })

  lukket('GET', '/api/klokkelop/:lopskode/eksport/kart.jpg', ({ req, res, params }) => {
    const løp = løpForTjenesten(req, params.lopskode)
    const jpeg = store.hentArkivkartbilde(løp.eventId)
    if (!jpeg) throw new HttpFeil(404, 'Løpet har ikke noe kart ennå.', 'ingen-arkivkart')
    sendJpeg(req, res, jpeg)
  })

  /** Bildet av en løype i løpet (src/lib/loypebilder.ts), som JPEG. */
  lukket('GET', '/api/klokkelop/:lopskode/eksport/loyper/:fil', ({ req, res, params }) => {
    const løp = løpForTjenesten(req, params.lopskode)
    const id = løypeIFil(params.fil)
    // En gafling har bildet av løypa den er en variant av.
    const løype = løp.løyper.find((l) => l.id === id || grunnløype(l) === id)
    const jpeg = løype ? store.hentLøypebilde(løp.eventId, grunnløype(løype)) : null
    if (!jpeg) throw new HttpFeil(404, 'Løypa har ikke noe bilde.', 'ukjent-bilde')
    sendJpeg(req, res, jpeg)
  })

  /** Sporet til ett resultat som GPX. `.gpx` på slutten er valgfritt. */
  lukket('GET', '/api/klokkelop/:lopskode/eksport/spor/:resultat', ({ req, res, params }) => {
    const løp = løpForTjenesten(req, params.lopskode)
    const id = (params.resultat ?? '').replace(/\.gpx$/i, '')
    const resultat = klokkeløp.resultat(løp.id, id)
    const punkter = resultat ? løpsspor.forResultat(løp.id, id) : null
    if (!resultat || !punkter || punkter.length === 0) throw new HttpFeil(404, 'Resultatet har ikke noe spor.')
    const gpx = Buffer.from(sporSomGpx(resultat.navn, punkter), 'utf8')
    res.writeHead(200, {
      'content-type': 'application/gpx+xml',
      'content-length': gpx.length,
      'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(`${id}.gpx`)}`,
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    })
    res.end(req.method === 'HEAD' ? undefined : gpx)
  })

  // --- Arrangementene til en Eventor-person -------------------------------------
  //
  // Det personen selv ser i appen: arrangementene hen står i tilgangslista
  // til, med et nivå som slipper hen inn. Rollen gir ingenting her — en
  // administrator ser ikke løypene (CLAUDE.md, «Innlogging og tilgang»). En
  // person som ikke finnes, får en tom liste, så svaret ikke røper hvem som
  // har en bruker.

  /** Navnet Eventor-personen har som bruker her, eller `null`. */
  const navnTil = (personId: string): string | null => {
    const brukerId = adgang.brukere.brukerIdFor('eventor', personId)
    return brukerId ? (adgang.brukere.finnBruker(brukerId)?.navn ?? null) : null
  }

  const arrangementerFor = (personId: string | undefined): DelingsArrangement[] => {
    if (!personId || !/^\d{1,20}$/.test(personId)) return []
    const brukerId = adgang.brukere.brukerIdFor('eventor', personId)
    if (!brukerId) return []
    // `mineArrangementer` ser bort fra det som ligger i papirkurven.
    return adgang.brukere.mineArrangementer(brukerId).flatMap((m) => {
      const a = store.finnArrangementPåId(m.id)
      return a ? [a] : []
    })
  }

  lukket('GET', '/api/tjeneste/eventor/:personId/arrangementer', ({ req, res, params }) => {
    krevTjenesten(req)
    const arrangementer: Arrangementseksport[] = arrangementerFor(params.personId).map((a) => {
      const kart = store.hentArkivkartinfo(a.id)
      return {
        kode: a.shareCode,
        tittel: a.title,
        dato: datoFra(a.eventDate),
        kart: tilEksportkart(kart),
        loyper: arrangementsløyper(store, a, kart, store.hentLøypebilder(a.id)),
        klokkelop: egneKlokkeløp(klokkeløp.liste(a.id), params.personId!, navnTil(params.personId!), (l, r) =>
          løpsspor.harSpor(l, r),
        ),
      }
    })
    send(res, 200, { arrangementer }, { 'cache-control': 'no-store' }, req)
  })

  /**
   * Alle klokkeløpene personen har løpt, på tvers av arrangementene, med
   * arrangementets navn og dato. Tilgangslista til arrangementet spiller ingen
   * rolle: det er personens egne resultater. Nyeste først.
   */
  lukket('GET', '/api/tjeneste/eventor/:personId/klokkelop', ({ req, res, params }) => {
    krevTjenesten(req)
    const personId = params.personId ?? ''
    if (!/^\d{1,20}$/.test(personId)) {
      send(res, 200, { klokkelop: [] }, { 'cache-control': 'no-store' }, req)
      return
    }
    const navn = navnTil(personId)
    const løpene = klokkeløp.alle().map((l) => ({ ...l, resultater: klokkeløp.resultater(l.id) }))
    const harSpor = (l: string, r: string) => løpsspor.harSpor(l, r)
    const eventId = new Map(løpene.map((l) => [l.kode, l.eventId]))
    const ut = egneKlokkeløp(løpene, personId, navn, harSpor).map((k) => {
      const a = store.finnArrangementPåId(eventId.get(k.kode) ?? '')
      return { ...k, arrangement: a?.title ?? '', dato: datoFra(a?.eventDate) }
    })
    const nyeste = (k: EgneKlokkeløp) => Math.max(...k.resultater.map((r) => r.start))
    ut.sort((a, b) => nyeste(b) - nyeste(a))
    send(res, 200, { klokkelop: ut }, { 'cache-control': 'no-store' }, req)
  })

  /** Bildet i arkivkartet, bare når personen har tilgang til arrangementet; ellers 404. */
  lukket(
    'GET',
    '/api/tjeneste/eventor/:personId/arrangementer/:arrangement/arkivkart.jpg',
    ({ req, res, params }) => {
      krevTjenesten(req)
      const a = arrangementerFor(params.personId).find((x) => x.shareCode === params.arrangement)
      const jpeg = a ? store.hentArkivkartbilde(a.id) : null
      if (!jpeg) throw new HttpFeil(404, 'Fant ikke kartet.')
      sendJpeg(req, res, jpeg)
    },
  )

  /** Bildet av en løype i arrangementet, med samme krav som arkivkartet. */
  lukket(
    'GET',
    '/api/tjeneste/eventor/:personId/arrangementer/:arrangement/loyper/:fil',
    ({ req, res, params }) => {
      krevTjenesten(req)
      const a = arrangementerFor(params.personId).find((x) => x.shareCode === params.arrangement)
      const id = løypeIFil(params.fil)
      const jpeg = a && id ? store.hentLøypebilde(a.id, id) : null
      if (!jpeg) throw new HttpFeil(404, 'Fant ikke bildet.', 'ukjent-bilde')
      sendJpeg(req, res, jpeg)
    },
  )

  // --- Kartarkivet for et medlem ------------------------------------------------
  //
  // Kartene i kartarkivet en Eventor-person ser her (`kartarkivFor`: rollen og
  // retten til kartarkivet brukeren har). Uten tilgang er lista tom, så
  // svaret ikke røper noe. Bilder av kartet tegner appen når personen sender
  // en engangsløype, se `ruter/engangsloyper.ts`.

  /** Kartene personen får, eller en tom liste. */
  const utlagteKart = async (personId: string | undefined) => {
    const ser = await kartarkivFor(personId)
    return kartarkiv.liste().filter(ser)
  }

  lukket('GET', '/api/tjeneste/eventor/:personId/kartarkiv', async ({ req, res, params }) => {
    krevTjenesten(req)
    const kart = (await utlagteKart(params.personId)).map(tilKartarkiveksport)
    send(res, 200, { kart }, { 'cache-control': 'no-store' }, req)
  })
}
