import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { createReadStream, statSync } from 'node:fs'
import type { Annotation } from '../../src/lib/annotations.ts'
import { medFeltendringer } from '../../src/lib/commit.ts'
import { byggIofXml } from '../../src/lib/iofXml.ts'
import { lesKlokkeoppsett } from '../../src/lib/klokke.ts'
import { lesFlisId, lesKlokkekart, MAKS_BILDE_BYTE, MAKS_FLISER } from '../../src/lib/klokkekart.ts'
import { lesKlokkemerker } from '../../src/lib/klokkemerke.ts'
import {
  erOffentlig,
  type Klokkeløp,
  lesEventorId,
  lesLøpsmelding,
  lesNyttløp,
  lesOpplasting,
  lesVisningFra,
  iSammeKlasse,
  plassering,
  stemplingsposter,
} from '../../src/lib/klokkelop.ts'
import { stemple } from '../../src/lib/stempling.ts'
import { klokkestrekk } from '../../src/lib/klokkestrekk.ts'
import {
  lesKlokkebit,
  LEVETID_DAGER,
  MAKS_KLOKKEBIT,
  MAKS_SPORFIL,
  navnFraFil,
  pakk,
  pakkUt,
  sporSomGpx,
  iTidsrekkefølge,
  tilBase64,
} from '../../src/lib/lopsspor.ts'
import type { Oppgave } from '../../src/lib/oppgaver.ts'
import { lesSporbytes } from '../../src/lib/sporfil.ts'
import { erGyldigNøkkel } from '../../src/lib/deling.ts'
import {
  type Lenkemodus,
  lesLenkemodus,
  løypeIder,
  posterILøypene,
  silArrangement,
  silPpen,
} from '../../src/lib/gjestelenke.ts'
import { lesDeltGeoref } from '../../src/lib/georefsynk.ts'
import { lesKartinfo, type Kartinfo } from '../../src/lib/kartinfo.ts'
import { lesFargejustering, type Fargejustering } from '../../src/lib/fargejustering.ts'
import { lesModuler, type Modul } from '../../src/lib/moduler.ts'
import { lesTrinnoppsett, type Trinnoppsett } from '../../src/lib/trinnoppsett.ts'
import { lesKartrapport, type Kartrapport } from '../../src/lib/kartrapport.ts'
import { lesDelteUtgaver, type DelteUtgaver } from '../../src/lib/trykk/delteUtgaver.ts'
import { lesKartkropp, type Kartkropp } from '../../src/lib/kartkropp.ts'
import { lesPostregister, type Postregister } from '../../src/lib/postregister.ts'
import {
  erGyldigEnhet,
  lesKlokkespor,
  lesPosisjon,
  Posisjonslager,
} from '../../src/lib/posisjon.ts'
import { lesTilstede, Tilstedelager } from '../../src/lib/tilstede.ts'
import type { Revision } from '../../src/lib/revisions.ts'
import { aktiveSteg, normaliserState } from '../../src/lib/status.ts'
import { løpsstatus, type Løpsstatus } from '../../src/lib/lopsstatus.ts'
import type { ControlStatus, EventData } from '../../src/lib/types.ts'
import {
  byggUtkastPpen,
  byggUtkastCsv,
  byggUtkastTekst,
  lesPlan,
  type Klasseplan,
} from '../../src/lib/utkast.ts'
import {
  harRett,
  lesLenkenivå,
  lesNivå,
  lesTilgangsnivå,
  type Nivå,
  type Rett,
  type Tilgangsliste,
  type Tilgangsnivå,
} from '../../src/lib/tilgang.ts'
import { Adgang, type Hvem } from './adgang.ts'
import { erSikker, klientadresse, lesCookie, Portvakt } from './auth.ts'
import { Brukerlager } from './brukere.ts'
import {
  GJEST_COOKIE,
  gjestekapsel,
  Gjestelager,
  type LagretGjestelenke,
  lesLenkeløype,
} from './gjester.ts'
import { somValg } from './innloggingsmater.ts'
import { Kartrapportlager } from './kartrapporter.ts'
import { Lokalfeil, type Lokalbrukere } from './lokale.ts'
import type { Medlemsliste } from './medlemmer.ts'
import { PasskeyFeil, type Passnøkler } from './passkey.ts'
import {
  lesPng,
  MAKS_RADER_PER_DEL,
  RADER_PER_DEL,
  raderEtterStørrelse,
  raderIDelen,
  tilKlokkerader,
} from './klokkebilde.ts'
import { type Handler, HttpFeil, lesJson, lesKropp, MAKS_KROPP, Ruter, send } from './http.ts'
import { Løpssporlager } from './lopsspor.ts'
import { personvernside, type Personvernoppsett } from './personvern.ts'
import { kildekodeside } from './kildekode.ts'
import { lesProfilmappe } from './klubbprofil.ts'
import { lesUtvalg, type Personverntreff, treffer } from '../../src/lib/personvern.ts'
import { Kartarkivdata } from './kartarkiv.ts'
import { Klubbfargedata } from './klubbfarger.ts'
import { Klubblogodata } from './klubblogoer.ts'
import type { lagSponsorhenter } from './sponsorer.ts'
import { lesKlubblogofelt, MAKS_KLUBBLOGOER, MAKS_LOGODATA, type Klubblogoliste } from '../../src/lib/klubblogoer.ts'
import { anbefaltFor, lesKlubbfargefelt, type Klubbfargeliste } from '../../src/lib/klubbfarger.ts'
import {
  kanSeKart,
  kanVæreUtsnittAv,
  lesKartsynlighet,
  MAKS_MERKNADER,
  lesArkivnorm,
  lesMålestokk,
  lesOmriss,
  MAKS_NORMANNET,
  medEtternavn,
  omrissTvil,
  ryddFilnavn,
  type Kartarkivliste,
  type Arkivkart,
} from '../../src/lib/kartarkiv.ts'

/**
 * Største vedlegg på en kommentar. Telefonen krymper bildene til rundt en
 * halv megabyte og lydklippene er korte, så dette er bare et tak.
 */
const MAKS_VEDLEGG = 15 * 1024 * 1024
/** Et spor lastet opp på resultatsida, der hvem som helst med koden kan sende. */
const MAKS_FIL_PÅ_RESULTATSIDA = 10 * 1024 * 1024
/** Spor fra filer i ett klokkeløp. Bare et tak, mot den som fyller opp disken. */
const MAKS_FILER_PER_LØP = 300
/**
 * Klokker (og spor fra dem) i ett klokkeløp. Koden er adgangen, og den deles
 * vidt; taket gjør at en som har den, ikke kan fylle opp basen og disken.
 * Godt over det et stort løp har av løpere.
 */
export const MAKS_KLOKKER_PER_LØP = 500
import {
  byggKlokkedelta,
  byggKlokkepakke,
  Klokkekoder,
  kommentarerFraKlokke,
  lesKlokkemeldinger,
  statusFraKlokke,
} from './klokke.ts'
import { Klokkeløplager, klokkeløpsoversikt, klokkeløype, resultatId } from './klokkelop.ts'
import { brikkeresultater, IkkeKoblet, lagBrikkehenter, lagArrangørløpoppslag, lesResultatliste } from './brikketider.ts'
import { EventorNede } from './eventor.ts'
import { løpsarkiv, løpsside } from './lopsside.ts'
import type { DelingsArrangement, Store } from './store.ts'
import type { Versjonsvarsel } from './varsel.ts'

/**
 * `content-disposition` for en fil med et vilkårlig navn.
 *
 * Node nekter å sende en header med tegn utenfor latin-1, og et filnavn som
 * «Løype_Ørnes.ocd» ga derfor serverfeil. Det ekte navnet går i `filename*`
 * (RFC 6266/5987, UTF-8 og prosentkodet), og `filename` får en ren
 * ASCII-utgave for klienter som ikke leser den.
 */
export function vedlegg(filnavn: string): string {
  const ascii =
    filnavn
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[æÆ]/g, (t) => (t === 'æ' ? 'ae' : 'AE'))
      .replace(/[øØ]/g, (t) => (t === 'ø' ? 'o' : 'O'))
      .replace(/[^\x20-\x7e]|["\\]/g, '_') || 'fil'
  const kodet = encodeURIComponent(filnavn).replace(
    /['()*]/g,
    (t) => `%${t.charCodeAt(0).toString(16).toUpperCase()}`,
  )
  return `attachment; filename="${ascii}"; filename*=UTF-8''${kodet}`
}

/**
 * Endepunktene for delt løypelegging.
 *
 * Sikkerheten står i to lag. Ytterst passordet: ingen kommer inn i tjenesten i
 * det hele tatt uten å ha skrevet det på enheten sin én gang, se `auth.ts`.
 * Innenfor er det som før — den som har delingsnøkkelen, er med i det
 * arrangementet. At laget deler ett passord er et bevisst valg; en innlogging
 * med brukernavn i skogen, med hansker og flekkvis dekning, koster mer enn den
 * gir for et lag som allerede kjenner hverandre.
 *
 * Konsekvensen er at delingsnøkkelen fortsatt må behandles som en hemmelighet,
 * og at et arrangement må deles på nytt hvis den kommer på avveie. Formen på
 * nøkkelen er definert ett sted, i `src/lib/deling.ts`, som både appen og
 * serveren leser — en server som hadde sitt eget mønster ville før eller siden
 * avvist nøkler appen selv laget.
 */

/** Taket for kroppen til innloggingen: ett passord, ikke en fil. */
const MAKS_INNLOGGING = 4 * 1024
/** Kartopplysninger og omriss til et kart i kartarkivet. */
const MAKS_KROPP_KARTINFO = 64 * 1024
/** Svaret fra en passnøkkel: signaturen og det enheten sier om seg selv, noen kB. */
const MAKS_PASSKEY = 64 * 1024
/** Et utvalg til innsyn eller sletting per løper, se `lib/personvern.ts`. */
const MAKS_PERSONVERNUTVALG = 256 * 1024

/**
 * Løpsdatoen slik appen lagrer den, se `StoredEvent.eventDate`.
 *
 * Bare starten sjekkes: oppryddingen leser de ti første tegnene, og en avsender
 * som sender med et klokkeslett skal ikke avvises for det.
 */
const DATO = /^\d{4}-\d{2}-\d{2}/

/** Formen `Store` krever av en id som skal bli et filnavn. */
const UUID = /^[0-9a-f-]{36}$/i

export interface Oppsett {
  /**
   * Adressen appen bor på utenfra, uten skråstrek på slutten.
   *
   * Tom når den ikke er satt, og da klarer appen seg med adressen den selv ble
   * hentet fra. Se `/api/konfig` under for hva den er god for.
   */
  serverUrl?: string
  /**
   * Sier fra utad når et arrangement har fått en ny løypeversjon i bruk.
   *
   * Mangler når verten ikke har satt opp noen mottaker. Se `varsel.ts`.
   */
  varsle?: (varsel: Versjonsvarsel) => void
  /**
   * Sier fra utad når laget har ført noe på postene i et arrangement.
   *
   * Mangler når verten ikke har satt opp noen mottaker. Se `lagStatusvarsler`
   * i `varsel.ts`.
   */
  varsleStatus?: (eventId: string) => void
  /**
   * Hvem som slipper inn, og med hvilket nivå. Se `adgang.ts`.
   *
   * Uten: det felles passordet alene, slik tjenesten virket før
   * innloggingsmåtene. Da er alle som er inne, eiere i alle arrangementene.
   */
  adgang?: Adgang
  /** Passnøklene, når verten har slått dem på. Uten: rutene svarer 404. */
  passkey?: Passnøkler
  /** Gjestelenkene. Uten: et eget lager i samme base, se `gjester.ts`. */
  gjester?: Gjestelager
  /** Klokkeløpene. Uten: et eget lager i samme base, se `klokkelop.ts`. */
  klokkeløp?: Klokkeløplager
  /** Løpssporene. Uten: et eget lager i samme base, se `lopsspor.ts`. */
  løpsspor?: Løpssporlager
  /**
   * Medlemslista til klubben, når innloggingen er Eventor. Lar en eier gi
   * tilgang til et medlem som ikke har vært innom ennå. Se `medlemmer.ts`.
   */
  medlemmer?: Medlemsliste
  /** De lokale brukerne, når verten har `lokal` i `INNLOGGING`. Se `lokale.ts`. */
  lokale?: Lokalbrukere
  /**
   * Sjekker en Eventor-bruker fra hvilken som helst klubb, når serveren har
   * Eventor. Til opplasting av spor i klokkeløp som slipper alle med Eventor
   * til. `null`: feil brukernavn eller passord. Kaster `EventorNede`.
   */
  eventorperson?: (brukernavn: string, passord: string) => Promise<{ personId: string; navn: string } | null>
  /**
   * Henter resultatlista med brikketidene til et klokkeløp: fra arrangørsystemet
   * eller rett fra Eventor, se `brikketider.ts`. Uten: verken arrangørsystemet
   * eller en Eventor-nøkkel er satt opp, og ruta svarer med det.
   */
  brikketider?: ReturnType<typeof lagBrikkehenter>
  /** Løpet i Eventor arrangørsystemet har for arrangementet, før brikketidene hentes. */
  arrangørløp?: ReturnType<typeof lagArrangørløpoppslag>
  /** Sponsorene til arrangementet fra arrangørsystemet, se `sponsorer.ts`. */
  sponsorer?: ReturnType<typeof lagSponsorhenter>
  /**
   * Koblingen til arrangørsystemet (`ARRANGORSYSTEM`, se `konfig.ts`). Uten: serveren
   * tar ikke imot og gir ikke ut klasseplanen og postregisteret, og utkastene
   * av klasseplanen finnes ikke. Det som står lagret fra før, blir liggende.
   */
  arrangørsystem?: boolean
  /** Mappa med klubbprofilen, se `klubbprofil.ts`. Uten: ingen profil. */
  klubbprofil?: string
  /**
   * Det personvernerklæringen på `/personvern` sier om oppsettet, se
   * `personvern.ts`. Navnet på tjenesten og arrangørsystemet tas herfra. Uten:
   * det felles passordet og standard levetid for sporene.
   */
  personvern?: Omit<Personvernoppsett, 'instansnavn' | 'arrangørsystem'>
  /**
   * Hvor kildekoden ligger, til `/kildekode` (se `kildekode.ts`): en lenke
   * (`KILDEKODE_URL`) og fila bildet bygger (`KILDEKODE_FIL`). Uten: sida sier
   * at kildekoden fås av verten.
   */
  kildekode?: { url?: string; fil?: string }
  /**
   * Navnet på tjenesten slik løperne kjenner den, til spørsmålet på klokka om
   * sporet skal være offentlig her (`INSTANSNAVN`). Uten: vertsnavnet i
   * `serverUrl`.
   */
  instansnavn?: string
  /**
   * Serverer app-skallet (`index.html`) for adresser som `/lop/:kode/kart`,
   * etter at ruta har verifisert tilgang og satt gjestekapselen.
   */
  serverApp?: (
    req: import('node:http').IncomingMessage,
    res: import('node:http').ServerResponse,
  ) => void
}

/**
 * Retten hver rute som endrer noe i et arrangement, krever.
 *
 * Samlet i én tabell framfor spredt på rutene: dette er hele svaret på «hvem
 * får gjøre hva», og det skal kunne leses i ett blikk. En rute som endrer noe
 * og ikke står her, stanser serveren ved oppstart (se `lukket`) — å glemme en
 * linje skal ikke kunne gi en åpen dør.
 *
 * Å lese (`GET`) krever `se` når ikke annet står. Rutene som står med `se` her,
 * avgjør selv hva som kreves ut fra innholdet: en ny versjon krever `løyper`
 * eller `kart` etter arten, og en endring av arrangementet sjekkes felt for felt.
 */
export const KREVER: Record<string, Rett> = {
  'PUT /api/events/:kode': 'se',
  'POST /api/events/:kode/status': 'felt',
  'POST /api/events/:kode/annotations': 'felt',
  'PUT /api/events/:kode/vedlegg/:id': 'felt',
  'DELETE /api/events/:kode/spor/:enhet': 'felt',
  // Løpssporene, til avspilling. Se docs/avspilling-av-spor.md.
  'POST /api/events/:kode/lopsspor': 'felt',
  'DELETE /api/events/:kode/lopsspor/:id': 'felt',
  'PUT /api/events/:kode/lopsspor/:id/navn': 'felt',
  'PUT /api/events/:kode/lopsspor/:id/skjult': 'felt',
  'PUT /api/events/:kode/posisjoner/:enhet': 'felt',
  'DELETE /api/events/:kode/posisjoner/:enhet': 'felt',
  // Hvem som er inne, se src/lib/tilstede.ts. Også den med innsyn sier fra
  // om seg selv, og ser de andre.
  'PUT /api/events/:kode/tilstede/:enhet': 'se',
  'POST /api/events/:kode/klokke/koblingskode': 'felt',
  // Klokkeoppsettet og kartbildene regnes ut av telefonen til den som har
  // klokka, ikke av løypeleggeren.
  'PUT /api/events/:kode/klokke/oppsett': 'felt',
  'PUT /api/events/:kode/klokke/kart': 'felt',
  'PUT /api/events/:kode/klokke/kart/stor': 'felt',
  'PUT /api/events/:kode/klokke/kart/fliser': 'felt',
  'POST /api/events/:kode/oppgaver': 'felt',
  'PUT /api/events/:kode/georef': 'kart',
  'POST /api/events/:kode/revisions': 'se',
  'PUT /api/events/:kode/revisions/:id/file': 'se',
  'GET /api/events/:kode/tilganger': 'styre',
  'PUT /api/events/:kode/tilganger': 'styre',
  'PUT /api/events/:kode/tilganger/tjeneste': 'styre',
  // Rapportene til karttegneren, se src/lib/kartrapport.ts. Å lese dem
  // krever bare å se arrangementet (standarden for GET).
  'PUT /api/events/:kode/kartrapporter/:id': 'kart',
  'DELETE /api/events/:kode/kartrapporter/:id': 'kart',
  'GET /api/events/:kode/gjestelenker': 'styre',
  'POST /api/events/:kode/gjestelenker': 'styre',
  'PUT /api/events/:kode/gjestelenker/:id': 'styre',
  'DELETE /api/events/:kode/gjestelenker/:id': 'styre',
  // Et klokkeløp gir løypene til alle som har koden, som en gjestelenke.
  'GET /api/events/:kode/klokkelop': 'styre',
  'POST /api/events/:kode/klokkelop': 'styre',
  'DELETE /api/events/:kode/klokkelop/:id': 'styre',
  'PATCH /api/events/:kode/klokkelop/:id': 'styre',
  // Henter brikketidene fra Eventor inn i løpet, og husker løpet der.
  'POST /api/events/:kode/klokkelop/:id/brikketider': 'styre',
}

/**
 * Rutene en gjestelenke slipper til, og modusen de krever. Se
 * `src/lib/gjestelenke.ts`.
 *
 * En egen hvitliste framfor nivåene i `KREVER`: en gjest skal ikke få alt
 * nivået ellers gir, bare det som er silt for løypene i lenka. Hver rute her
 * spør derfor selv `gjestI` og siler svaret. En rute som ikke står her, er
 * stengt for gjester — å glemme en linje gir en lukket dør, ikke en åpen.
 */
export const GJEST: Record<string, Lenkemodus> = {
  'GET /api/events/:kode': 'visning',
  'PUT /api/events/:kode': 'visning',
  'GET /api/events/:kode/tilgang': 'visning',
  'GET /api/events/:kode/status': 'visning',
  'POST /api/events/:kode/status': 'kontroll',
  'GET /api/events/:kode/annotations': 'visning',
  'POST /api/events/:kode/annotations': 'kontroll',
  'PUT /api/events/:kode/vedlegg/:id': 'kontroll',
  'GET /api/events/:kode/vedlegg/:id': 'kontroll',
  'GET /api/events/:kode/posisjoner': 'visning',
  'GET /api/events/:kode/spor': 'visning',
  'GET /api/events/:kode/oppgaver': 'visning',
  'GET /api/events/:kode/georef': 'visning',
  'GET /api/events/:kode/revisions': 'visning',
  'GET /api/events/:kode/revisions/:id': 'visning',
  'GET /api/events/:kode/revisions/:id/file': 'visning',
  // Bare for lenka «Se sporene» gir (`løpId`), og bare sporene i løpet.
  'GET /api/events/:kode/lopsspor': 'visning',
  'GET /api/events/:kode/lopsspor/:id': 'visning',
}

/** Ruter utenfor arrangementene en gjest likevel kan spørre: appen gjør det ved start. */
const GJEST_UTENFOR = new Set(['GET /api/konfig'])

/** Retten som kreves for å endre hvert felt på selve arrangementet. */
const FELTRETT = {
  title: 'løyper',
  eventDate: 'løyper',
  courseRevId: 'løyper',
  controlCount: 'løyper',
  plan: 'løyper',
  postregister: 'løyper',
  kartfarger: 'løyper',
  moduler: 'løyper',
  trinnoppsett: 'løyper',
  utskriftsutgaver: 'løyper',
  mapRevId: 'kart',
  kartinfo: 'kart',
  kartkropp: 'kart',
} as const satisfies Record<string, Rett>

/**
 * Vasker adressen verten har satt i `SERVER_URL`, eller sier fra med `undefined`.
 *
 * Vaskes ett sted framfor der den brukes: en adresse med skråstrek på slutten,
 * eller uten `https://`, gir feil som først dukker opp i nettleseren til en som
 * prøvde å bli med i en deling.
 */
export function normaliserServerUrl(rå: string | undefined): string | undefined {
  const tekst = rå?.trim()
  if (!tekst) return undefined

  let adresse: URL
  try {
    adresse = new URL(tekst)
  } catch {
    return undefined
  }
  if (adresse.protocol !== 'https:' && adresse.protocol !== 'http:') {
    return undefined
  }
  // `origin` alene: en sti, et spørsmålstegn eller et fragment i variabelen ville
  // blitt limt inn midt i adressen til hvert api-kall.
  return adresse.origin
}

export function byggRuter(
  store: Store,
  portvakt: Portvakt,
  oppsett: Oppsett = {},
): Ruter {
  const ruter = new Ruter()
  /** Om koblingen til arrangørsystemet er på, se `Oppsett.arrangørsystem`. */
  const medArrangør = oppsett.arrangørsystem === true
  /**
   * Arrangementet uten det som kommer fra arrangørsystemet, når koblingen er av.
   * Alt som går ut av serveren, går gjennom `krev` eller hit.
   */
  const utenArrangørsystem = <A extends DelingsArrangement | null>(a: A): A =>
    medArrangør || !a ? a : { ...a, plan: null, postregister: null }
  // Sporene skrives til basen, så de overlever en omstart. Posisjonene selv
  // gjør det ikke: de er ferskvare, se `src/lib/posisjon.ts`.
  const posisjoner = new Posisjonslager(store)
  const tilstede = new Tilstedelager()
  const klokkekoder = new Klokkekoder()
  const adgang = oppsett.adgang ?? new Adgang(portvakt, new Brukerlager(store.db))
  const gjester = oppsett.gjester ?? new Gjestelager(store.db)
  const klokkeløp = oppsett.klokkeløp ?? new Klokkeløplager(store.db)
  const løpsspor = oppsett.løpsspor ?? new Løpssporlager(store.db)
  const kartarkiv = new Kartarkivdata(store.db)
  const kartrapporter = new Kartrapportlager(store.db)
  const klubbfarger = new Klubbfargedata(store.db)
  const klubblogoer = new Klubblogodata(store.db)

  /** Hvem hver forespørsel kom fra, og nivået i arrangementet den gjelder. */
  /** Navnet klokka viser når den spør om sporet skal være offentlig. */
  const instansnavn = (() => {
    if (oppsett.instansnavn?.trim()) return oppsett.instansnavn.trim().slice(0, 40)
    try {
      return oppsett.serverUrl ? new URL(oppsett.serverUrl).hostname : 'serveren'
    } catch {
      return 'serveren'
    }
  })()

  /** Om forespørselen kommer fra en som er logget inn: en bruker, eller med det felles passordet. */
  const erInnlogget = (req: import('node:http').IncomingMessage) => {
    const hvem = adgang.hvem(req)
    return hvem?.slag === 'bruker' || hvem?.slag === 'felles'
  }

  const spørrere = new WeakMap<
    import('node:http').IncomingMessage,
    { hvem: Hvem; nivå: Nivå | null }
  >()

  /** Den som spør. Bare til bruk i ruter lagt med `lukket`. */
  const spørrer = (req: import('node:http').IncomingMessage) => {
    const funnet = spørrere.get(req)
    if (!funnet) throw new Error('Ruta er ikke lagt med «lukket».')
    return funnet
  }

  const manglerRett = () =>
    new HttpFeil(403, 'Du har ikke tilgang til å gjøre dette i arrangementet.', 'mangler-rett')

  /** Avviser den som spør, når nivået i arrangementet ikke gir retten. */
  const krevRett = (req: import('node:http').IncomingMessage, rett: Rett) => {
    if (!harRett(spørrer(req).nivå, rett)) throw manglerRett()
  }

  /**
   * Legger en rute bare godkjente enheter slipper til.
   *
   * Alt utenom innloggingen selv og helsesjekken skal ligge bak denne. Står det
   * `ruter.legg` et sted lenger nede i fila, er det med andre ord en åpen dør, og
   * den skal det være en grunn til.
   *
   * En rute med `:kode` gjelder ett arrangement, og da sjekkes nivået til den
   * som spør her, før handleren kjører: `se` for å lese, og det som står i
   * `KREVER` for å endre.
   */
  const lukket = (metode: string, mønster: string, handler: Handler) => {
    const iArrangement = mønster.split('/').includes(':kode')
    const rett: Rett | undefined =
      KREVER[`${metode} ${mønster}`] ?? (metode === 'GET' ? 'se' : undefined)
    if (iArrangement && !rett) {
      throw new Error(`«${metode} ${mønster}» mangler i KREVER, se api.ts.`)
    }

    const gjestekrav = GJEST[`${metode} ${mønster}`]
    const nøkkel = `${metode} ${mønster}`

    ruter.legg(metode, mønster, (ctx) => {
      // En gjestelenke kjennes på nøkkelen i adressen, uansett kapsel: den som
      // åpner lenka på en enhet som alt er inne, skal se det lenka gir.
      const lenke = iArrangement ? gjester.finn(ctx.params.kode) : null
      if (lenke) {
        if (!gjestekrav || (gjestekrav === 'kontroll' && lenke.modus !== 'kontroll')) {
          throw manglerRett()
        }
        // Lenka fra «Se sporene» slipper inn først når verten sier det, sjekket
        // hver gang, så verten kan stenge igjen ved å flytte tidspunktet.
        if (lenke.løpId) {
          const løp = klokkeløp.finn(lenke.løpId)
          if (!løp || !klokkeløp.kanSes(løp)) {
            throw new HttpFeil(403, 'Kartet og sporene er ikke åpne ennå.', 'ikke-ennå')
          }
          // Et løp som ikke er offentlig, slipper bare innloggede inn, også
          // med lenka: nøkkelen alene er ikke nok.
          if (!erOffentlig(løp) && !erInnlogget(ctx.req)) {
            throw new HttpFeil(403, 'Sporene i løpet er bare for innloggede.', 'ikke-offentlig')
          }
        }
        gjester.brukt(lenke)
        const hvem: Hvem = { slag: 'gjest', lenke }
        spørrere.set(ctx.req, { hvem, nivå: adgang.nivå(hvem, lenke.eventId) })
        return handler(ctx)
      }

      const hvem = adgang.hvem(ctx.req)
      if (!hvem && GJEST_UTENFOR.has(nøkkel) && gjestFraKapsel(ctx.req)) {
        spørrere.set(ctx.req, { hvem: { slag: 'gjest', lenke: gjestFraKapsel(ctx.req)! }, nivå: null })
        return handler(ctx)
      }
      if (!hvem) {
        // Koden er den maskinlesbare halvdelen: appen ber om passordet på nytt
        // når den ser den, framfor å vise en feilmelding det ikke går an å gjøre
        // noe med. Se `nårIkkeInnlogget` i `src/lib/server.ts`.
        throw new HttpFeil(
          401,
          'Denne enheten er ikke godkjent. Logg inn.',
          'ikke-innlogget',
        )
      }
      if (!iArrangement || !rett) {
        spørrere.set(ctx.req, { hvem, nivå: null })
        return handler(ctx)
      }

      const nivå = adgang.nivå(hvem, krevId(ctx.params.kode))
      if (!nivå) {
        // Egen kode: appen skal kunne si «be eieren om tilgang» framfor å late
        // som at arrangementet ikke finnes.
        throw new HttpFeil(
          403,
          'Du har ikke tilgang til dette arrangementet. Be eieren slippe deg inn.',
          'ingen-tilgang',
        )
      }
      spørrere.set(ctx.req, { hvem, nivå })
      if (!harRett(nivå, rett)) throw manglerRett()
      return handler(ctx)
    })
  }

  /** Lenka i gjestekapselen på enheten, om den fortsatt gjelder. */
  const gjestFraKapsel = (req: import('node:http').IncomingMessage) => {
    const kode = lesCookie(req.headers.cookie, GJEST_COOKIE)
    return kode ? gjester.finn(kode) : null
  }

  /** Lenka den som spør, er inne med, eller `null` for alle andre. */
  const gjestI = (req: import('node:http').IncomingMessage): LagretGjestelenke | null => {
    const { hvem } = spørrer(req)
    return hvem.slag === 'gjest' ? hvem.lenke : null
  }

  /** Slår opp arrangementet, eller avviser med en gang. */
  const krev = (kode: string): DelingsArrangement => {
    if (!erGyldigNøkkel(kode)) {
      throw new HttpFeil(400, 'Ugyldig delingsnøkkel.')
    }
    const lenke = gjester.finn(kode)
    const arrangement = lenke
      ? store.finnArrangementPåId(lenke.eventId)
      : store.finnArrangement(kode)
    // Koden er den maskinlesbare halvdelen: appen skiller «ukjent nøkkel» fra
    // «feil adresse» på den, ikke på teksten, som skal kunne skrives om fritt.
    if (!arrangement) {
      throw new HttpFeil(404, 'Ukjent delingsnøkkel.', 'ukjent-nøkkel')
    }
    return utenArrangørsystem(arrangement)
  }

  /** Lettvekts oppslag som bare henter id-en uten å parse plan/register/kartinfo. */
  const krevId = (kode: string): string => {
    if (!erGyldigNøkkel(kode)) {
      throw new HttpFeil(400, 'Ugyldig delingsnøkkel.')
    }
    const id = store.finnArrangementId(kode) ?? gjester.finn(kode)?.eventId ?? null
    if (!id) {
      throw new HttpFeil(404, 'Ukjent delingsnøkkel.', 'ukjent-nøkkel')
    }
    return id
  }

  // --- Det en gjest får se ----------------------------------------------------
  //
  // Alt en gjestelenke får ut av serveren, går gjennom disse. Se
  // `src/lib/gjestelenke.ts` og `GJEST` over.

  const løyperFor = (lenke: LagretGjestelenke, event: EventData) =>
    løypeIder(event.courses, lenke.løyper)

  /**
   * Versjonen slik gjesten ser den: bare løypene i lenka, uten løypeleggerens
   * merknad (den kan handle om andre løyper), og med lenkas id som
   * arrangementets — gjestens enhet skal ikke blande den sammen med
   * arrangementet om det alt ligger der.
   */
  const silRevisjon = <R extends { kind: string; eventId: string; note?: string }>(
    lenke: LagretGjestelenke,
    rev: R,
  ): R => {
    const { note: _note, ...uten } = rev
    const ut = { ...uten, eventId: lenke.id } as R
    const event = (rev as { event?: EventData }).event
    if (rev.kind === 'løype' && event) {
      ;(ut as { event?: EventData }).event = silArrangement(event, løyperFor(lenke, event))
    }
    return ut
  }

  /** Bare en Purple Pen-fil kan siles. En OCAD-løypefil gis ikke ut til gjester. */
  const kanSiles = (rev: Revision) => rev.kind === 'løype' && /\.ppen$/i.test(rev.fileName)

  /** Postene i løypene lenka gjelder, i versjonen laget bruker nå. */
  const gjesteposter = (lenke: LagretGjestelenke, a: DelingsArrangement): Set<string> => {
    const rev = a.courseRevId ? store.finnRevisjon(a.courseRevId) : null
    if (!rev || rev.kind !== 'løype') return new Set()
    return posterILøypene(silArrangement(rev.event, løyperFor(lenke, rev.event)))
  }

  /**
   * Arrangementet slik gjesten ser det: uten klasseplanen og postregisteret
   * fra arrangørsystemet, og med lenkas id og nøkkel i stedet for arrangementets.
   */
  const forGjest = (lenke: LagretGjestelenke, a: DelingsArrangement): DelingsArrangement => ({
    ...a,
    id: lenke.id,
    shareCode: lenke.nøkkel,
    plan: null,
    postregister: null,
    // Utgavene nevner alle løypene, også dem lenka ikke gir.
    utskriftsutgaver: null,
    controlCount: gjesteposter(lenke, a).size,
  })

  /** Kommentarene gjesten skrev, med svarene på dem. Visning ser ingen. */
  const gjestekommentarer = (lenke: LagretGjestelenke, eventId: string): Annotation[] => {
    if (lenke.modus !== 'kontroll') return []
    const egne = gjester.egneKommentarer(lenke.id)
    return store
      .hentAnnotasjoner(eventId)
      .filter((a) => egne.has(a.id))
      .map((a) => ({ ...a, eventId: lenke.id }))
  }

  // Små LRU-cacher for klokkepakker og RLE-kodede kartbilder på Pi-en.
  const MAKS_KLOKKE_CACHE = 32
  const klokkebildeCache = new Map<string, ReturnType<typeof tilKlokkerader>>()
  const klokkepakkeCache = new Map<
    string,
    { tilstand: string; pakke: ReturnType<typeof byggKlokkepakke>; delta?: ReturnType<typeof byggKlokkedelta> }
  >()
  const settLru = <V>(cache: Map<string, V>, nøkkel: string, verdi: V) => {
    if (cache.has(nøkkel)) cache.delete(nøkkel)
    else if (cache.size >= MAKS_KLOKKE_CACHE) {
      const eldste = cache.keys().next().value
      if (eldste !== undefined) cache.delete(eldste)
    }
    cache.set(nøkkel, verdi)
  }

  // --- Innlogging ----------------------------------------------------------
  //
  // De åpne endepunktene: disse fire, og innloggingen med passnøkkel under. Helsesjekken må være åpen for at appen
  // skal kunne si fra om at adressen ikke peker på en løypeleggingsserver, og
  // den røper ingenting utover at det står en her.

  ruter.legg('GET', '/api/helse', ({ res }) => {
    send(res, 200, { ok: true })
  })

  /**
   * Er denne enheten godkjent? Appen spør for å vite om den skal be om passord.
   *
   * Uten «ø» i adressen med vilje: ruteren sammenlikner stier tegn for tegn, og
   * en nettleser sender «ø» prosentkodet — da ville ruta aldri truffet.
   */
  ruter.legg('GET', '/api/okt', ({ req, res }) => {
    const hvem = adgang.hvem(req)
    send(res, 200, {
      innlogget: hvem !== null,
      // Hvem serveren mener du er. `null` med det felles passordet: da er det
      // enheten som er godkjent, og navnet er det du selv har skrevet i appen.
      bruker: hvem?.slag === 'bruker' ? hvem.bruker : null,
      // Måtene verten har valgt, så appen kan vise riktig skjema.
      måter: adgang.måter.map(somValg),
      // Kan enheten logge inn med en passnøkkel her?
      passkey: oppsett.passkey !== undefined,
      // Superadmin-modus: om den som spør, kan slå den på (en administrator),
      // og når den går ut om den står på. Se `POST /api/superadmin`.
      superadmin: {
        kan: hvem?.slag === 'bruker' && hvem.bruker.rolle === 'admin',
        til: hvem?.slag === 'bruker' && hvem.superadmin ? adgang.superadminTil(req) : null,
      },
      // Har serveren egne brukere, og er den som spør, en av dem? Avgjør om
      // appen tilbyr å styre brukerne og å bytte passord.
      lokale: oppsett.lokale !== undefined,
      egetPassord:
        hvem?.slag === 'bruker' && oppsett.lokale?.erLokal(hvem.bruker.id) === true,
    })
  })

  /**
   * Logger inn med en av måtene verten har valgt, se `innloggingsmater.ts`.
   *
   * Kroppen er `{ måte, …feltene måten ber om }`. Uten `måte` gjelder den
   * første — det er slik arrangørsystemet og eldre utgaver av appen sender det
   * felles passordet.
   */
  ruter.legg('POST', '/api/logg-inn', async ({ req, res }) => {
    const avsender = klientadresse(req)
    const venteMs = portvakt.sperretI(avsender)
    if (venteMs > 0) {
      throw new HttpFeil(
        429,
        `For mange forsøk. Prøv igjen om ${Math.ceil(venteMs / 60000)} minutter.`,
        'for-mange-forsøk',
      )
    }

    // Det eneste endepunktet som leser en kropp fra en enhet som ikke er
    // godkjent, og et passord trenger ikke plassen en løypefil gjør.
    const kropp = await lesJson<Record<string, unknown>>(req, MAKS_INNLOGGING)
    const svar: Record<string, string> = {}
    for (const [navn, verdi] of Object.entries(kropp ?? {})) {
      if (typeof verdi === 'string') svar[navn] = verdi
    }
    const måte = typeof kropp?.['måte'] === 'string' ? kropp['måte'] : undefined

    const resultat = await adgang.loggInn(måte, svar, erSikker(req))
    if (!resultat.ok) {
      // Bare et feil passord teller som et gjett. At Eventor er nede, eller at
      // personen ikke er medlem, sier ingenting om noen prøver seg.
      if (resultat.status === 401) portvakt.registrerFeil(avsender)
      throw new HttpFeil(resultat.status, resultat.melding, resultat.kode)
    }

    portvakt.glemFeil(avsender)
    res.setHeader('set-cookie', resultat.kapsel)
    send(res, 200, { ok: true, bruker: resultat.bruker })
  })

  /** Tar godkjenningen fra enheten igjen — for en telefon som skal gis bort. */
  ruter.legg('POST', '/api/logg-ut', ({ req, res }) => {
    adgang.loggUt(req)
    res.setHeader('set-cookie', Portvakt.glemCookie(erSikker(req)))
    send(res, 200, { ok: true })
  })

  /**
   * Slipper en gjestelenke forbi innloggingssida.
   *
   * Nøkkelen står i fragmentet til lenka (`#/del/…`), som aldri når serveren.
   * Innloggingssida sender den hit når den ser en, og får en kapsel som lar
   * enheten laste appen — se `gjestekapsel` og porten i `index.ts`. Et feil
   * forsøk teller som et feil passord.
   */
  ruter.legg('POST', '/api/gjest', async ({ req, res }) => {
    const avsender = klientadresse(req)
    const venteMs = portvakt.sperretI(avsender)
    if (venteMs > 0) {
      throw new HttpFeil(
        429,
        `For mange forsøk. Prøv igjen om ${Math.ceil(venteMs / 60000)} minutter.`,
        'for-mange-forsøk',
      )
    }
    const kropp = await lesJson<{ nøkkel?: unknown }>(req, MAKS_INNLOGGING)
    const nøkkel = typeof kropp?.nøkkel === 'string' ? kropp.nøkkel : ''
    const lenke = gjester.finn(nøkkel)
    if (!lenke) {
      // En vanlig delelenke kommer også hit fra innloggingssida. Den er ikke et
      // gjett, og skal ikke telle mot den som etterpå skriver passordet.
      if (!store.finnArrangementId(nøkkel)) portvakt.registrerFeil(avsender)
      throw new HttpFeil(404, 'Lenka gjelder ikke lenger.', 'ukjent-nøkkel')
    }
    res.setHeader('set-cookie', gjestekapsel(lenke.nøkkel, erSikker(req)))
    send(res, 200, { ok: true })
  })

  /**
   * Slår superadmin-modus på eller av for den som spør: `{ på }`.
   *
   * En administrator er til vanlig som alle andre, og ser og endrer bare det
   * hen har fått tilgang til. I superadmin-modus er hen eier i alle
   * arrangementer — til å rydde og redde. Modusen ligger på økta, gjelder
   * derfor bare nettleseren den ble slått på i, og slår seg av selv (se
   * `SUPERADMIN_LEVETID_MS`). Appen viser en ramme rundt skjermen så lenge.
   */
  lukket('POST', '/api/superadmin', async ({ req, res }) => {
    const { hvem } = spørrer(req)
    if (hvem.slag !== 'bruker' || hvem.bruker.rolle !== 'admin') {
      throw new HttpFeil(403, 'Bare en administrator kan bruke superadmin-modus.', 'ikke-admin')
    }
    const kropp = await lesJson<{ på?: unknown }>(req, MAKS_INNLOGGING)
    const til = adgang.settSuperadmin(req, kropp?.på === true)
    console.info(
      `[server] superadmin-modus ${til ? 'på' : 'av'} for ${hvem.bruker.navn} (${hvem.bruker.id})`,
    )
    send(res, 200, { til })
  })

  // --- Lokale brukere og invitasjoner --------------------------------------
  //
  // Se `lokale.ts`. Den første er åpen, for den som bruker lenka, har ingen
  // bruker ennå; resten er for en administrator, og passordbyttet for en selv.

  const lokale = () => {
    if (!oppsett.lokale) {
      throw new HttpFeil(404, 'Denne tjenesten har ikke egne brukere.', 'lokale-av')
    }
    return oppsett.lokale
  }

  /** Gjør en avvisning fra `lokale.ts` om til et svar, og slipper resten videre. */
  const medLokale = async <T>(arbeid: () => T | Promise<T>): Promise<T> => {
    try {
      return await arbeid()
    } catch (feil) {
      if (feil instanceof Lokalfeil) throw new HttpFeil(feil.status, feil.message, feil.kode)
      throw feil
    }
  }

  /** Administratoren som spør. Brukerne er klubbens, ikke et arrangements. */
  const administrator = (req: import('node:http').IncomingMessage) => {
    const { hvem } = spørrer(req)
    if (hvem.slag !== 'bruker' || hvem.bruker.rolle !== 'admin') {
      throw new HttpFeil(403, 'Bare en administrator kan styre brukerne.', 'ikke-admin')
    }
    return hvem.bruker
  }

  // --- Innsyn og sletting per løper ------------------------------------------
  //
  // Resultatene og sporene til én løper, på tvers av løpene og arrangementene,
  // for den som svarer for personvernet: en administrator, eller alle med det
  // felles passordet (de er eiere overalt). Se `lib/personvern.ts`.

  const personvernansvarlig = (req: import('node:http').IncomingMessage) => {
    const { hvem } = spørrer(req)
    const ok = hvem.slag === 'felles' || (hvem.slag === 'bruker' && hvem.bruker.rolle === 'admin')
    if (!ok) {
      throw new HttpFeil(403, 'Bare en administrator kan se og slette for en løper.', 'ikke-admin')
    }
    return hvem.slag === 'bruker' ? hvem.bruker.navn : 'felles passord'
  }

  const arrangementsnavn = (() => {
    const kjent = new Map<string, string | null>()
    return (eventId: string) => {
      if (!kjent.has(eventId)) kjent.set(eventId, store.finnArrangementPåId(eventId)?.title ?? null)
      return kjent.get(eventId) ?? null
    }
  })

  /** Søker etter en løper på navnet eller Eventor-ID-en: `?q=`. */
  lukket('GET', '/api/personvern/sok', ({ req, res, url }) => {
    personvernansvarlig(req)
    const søk = (url.searchParams.get('q') ?? '').trim().slice(0, 100)
    if (søk.length < 2) throw new HttpFeil(400, 'Skriv minst to tegn.', 'for-kort')
    const navn = arrangementsnavn()
    const løpene = new Map(klokkeløp.alle().map((l) => [l.id, l]))
    const treff: Personverntreff[] = []
    const medResultat = new Set<string>()
    for (const { løpId, resultat: r } of klokkeløp.alleResultater()) {
      if (!treffer(søk, r.navn, r.eventorPerson)) continue
      const løp = løpene.get(løpId)
      medResultat.add(`${løpId}|${r.id}`)
      treff.push({
        slag: 'resultat',
        løpId,
        løpTittel: løp?.tittel ?? '',
        kode: løp?.kode ?? '',
        arrangement: løp ? navn(løp.eventId) : null,
        id: r.id,
        navn: r.navn,
        ...(r.klubb ? { klubb: r.klubb } : {}),
        ...(r.eventorPerson ? { eventorPerson: r.eventorPerson } : {}),
        kilde: r.kilde ?? 'klokke',
        start: r.start,
        harSpor: løpsspor.harSpor(løpId, r.id),
      })
    }
    for (const s of løpsspor.alle()) {
      if (s.løp && s.resultat && medResultat.has(`${s.løp}|${s.resultat}`)) continue
      if (!treffer(søk, s.navn)) continue
      treff.push({
        slag: 'spor',
        eventId: s.eventId,
        arrangement: navn(s.eventId),
        id: s.id,
        navn: s.navn,
        kilde: s.kilde,
        start: s.start,
        antall: s.antall,
      })
    }
    treff.sort((a, b) => b.start - a.start)
    send(res, 200, { treff })
  })

  /**
   * Et utdrag av det som er valgt, til løperen: resultatene og sporene som
   * GPX. Kroppen er et `Personvernutvalg`.
   */
  lukket('POST', '/api/personvern/utdrag', async ({ req, res }) => {
    personvernansvarlig(req)
    const utvalg = lesUtvalg(await lesJson(req, MAKS_PERSONVERNUTVALG))
    if (!utvalg) throw new HttpFeil(400, 'Ugyldig utvalg.', 'ugyldig')
    const navn = arrangementsnavn()
    const resultater = utvalg.resultater.flatMap(({ løpId, id }) => {
      const løp = klokkeløp.finn(løpId)
      const resultat = klokkeløp.resultat(løpId, id)
      if (!løp || !resultat) return []
      const punkter = løpsspor.forResultat(løpId, id)
      return [{
        løp: { tittel: løp.tittel, arrangement: navn(løp.eventId), opprettet: new Date(løp.opprettet).toISOString() },
        resultat,
        ...(punkter ? { gpx: sporSomGpx(resultat.navn, punkter) } : {}),
      }]
    })
    const spor = utvalg.spor.flatMap(({ eventId, id }) => {
      const info = løpsspor.info(eventId, id)
      const pakket = løpsspor.punkter(eventId, id)
      if (!info || !pakket) return []
      return [{
        arrangement: navn(eventId),
        navn: info.navn,
        kilde: info.kilde,
        filnavn: info.filnavn,
        lastetOpp: new Date(info.opprettet).toISOString(),
        gpx: sporSomGpx(info.navn, pakkUt(pakket)),
      }]
    })
    send(res, 200, { laget: new Date().toISOString(), tjeneste: instansnavn, resultater, spor })
  })

  /**
   * Sletter det som er valgt. Et resultat tar sporet sitt med seg. Kroppen er
   * et `Personvernutvalg`; svaret er hvor mange av hvert som ble slettet.
   */
  lukket('POST', '/api/personvern/slett', async ({ req, res }) => {
    const hvem = personvernansvarlig(req)
    const utvalg = lesUtvalg(await lesJson(req, MAKS_PERSONVERNUTVALG))
    if (!utvalg) throw new HttpFeil(400, 'Ugyldig utvalg.', 'ugyldig')
    let resultater = 0
    let spor = 0
    for (const { løpId, id } of utvalg.resultater) {
      if (klokkeløp.slettResultat(løpId, id)) resultater++
      spor += løpsspor.slettForResultat(løpId, id)
    }
    for (const { eventId, id } of utvalg.spor) {
      if (løpsspor.slett(eventId, id)) spor++
    }
    // Hvem som slettet og hvor mye, men ikke hvem det gjaldt.
    console.log(`[server] personvern: ${hvem} slettet ${resultater} resultater og ${spor} spor`)
    send(res, 200, { resultater, spor })
  })

  /**
   * Bruker en invitasjonslenke: lager brukeren, eller setter et nytt passord,
   * og logger inn. Kroppen er `{ navn, brukernavn, passord }`, eller bare
   * `{ passord }` for en passordlenke.
   */
  ruter.legg('POST', '/api/invitasjon/:invitasjon', async ({ req, res, params }) => {
    const brukere = lokale()
    // Bremsen fra innloggingen: koden er lang, men ruta er åpen.
    const avsender = klientadresse(req)
    const venteMs = portvakt.sperretI(avsender)
    if (venteMs > 0) {
      throw new HttpFeil(
        429,
        `For mange forsøk. Prøv igjen om ${Math.ceil(venteMs / 60000)} minutter.`,
        'for-mange-forsøk',
      )
    }
    const kropp = await lesJson<Record<string, unknown>>(req, MAKS_INNLOGGING)
    let bruker
    try {
      bruker = await brukere.taImot(params.invitasjon, kropp ?? {})
    } catch (feil) {
      if (!(feil instanceof Lokalfeil)) throw feil
      if (feil.status === 401) portvakt.registrerFeil(avsender)
      throw new HttpFeil(feil.status, feil.message, feil.kode)
    }
    res.setHeader('set-cookie', adgang.øktFor(bruker, erSikker(req)))
    send(res, 200, { ok: true, bruker })
  })

  lukket('GET', '/api/brukere', ({ req, res }) => {
    const brukere = lokale()
    administrator(req)
    send(res, 200, brukere.liste())
  })

  /**
   * Lager en invitasjonslenke: `{ rolle }` for en ny bruker, `{ brukerId }` for
   * et nytt passord. Svaret har koden, som appen gjør til en lenke — det er
   * eneste gang den vises.
   */
  lukket('POST', '/api/brukere/invitasjoner', async ({ req, res }) => {
    const brukere = lokale()
    const admin = administrator(req)
    const kropp = await lesJson<{ rolle?: unknown; brukerId?: unknown }>(req, MAKS_INNLOGGING)
    const laget = await medLokale(() =>
      brukere.lagInvitasjon({
        rolle: kropp?.rolle === 'admin' ? 'admin' : 'medlem',
        brukerId: typeof kropp?.brukerId === 'string' ? kropp.brukerId : undefined,
        lagetAv: admin.id,
      }),
    )
    send(res, 201, laget)
  })

  lukket('DELETE', '/api/brukere/invitasjoner/:id', ({ req, res, params }) => {
    const brukere = lokale()
    administrator(req)
    if (!brukere.trekkInvitasjon(params.id)) {
      throw new HttpFeil(404, 'Fant ikke invitasjonen.', 'ukjent-invitasjon')
    }
    send(res, 200, brukere.liste())
  })

  lukket('PUT', '/api/brukere/:id', async ({ req, res, params }) => {
    const brukere = lokale()
    administrator(req)
    const kropp = await lesJson<{ rolle?: unknown }>(req, MAKS_INNLOGGING)
    if (kropp?.rolle !== 'admin' && kropp?.rolle !== 'medlem') {
      throw new HttpFeil(400, 'Rollen må være «admin» eller «medlem».', 'ugyldig-rolle')
    }
    const rolle = kropp.rolle
    await medLokale(() => brukere.settRolle(params.id, rolle))
    send(res, 200, brukere.liste())
  })

  lukket('DELETE', '/api/brukere/:id', async ({ req, res, params }) => {
    const brukere = lokale()
    administrator(req)
    await medLokale(() => brukere.fjern(params.id))
    send(res, 200, brukere.liste())
  })

  // --- Kartarkivet ----------------------------------------------------------
  //
  // Bakgrunnskart verten har lagt ut, se `src/lib/kartarkiv.ts`. En
  // administrator styrer arkivet (rollen, som brukerne) og ser alle kartene;
  // andre innloggede ser bare dem som er satt til `alle` og er georeferert.
  // Gjester slipper ikke til: rutene står ikke i `GJEST_UTENFOR`.

  /** Om den som spør, er administrator på tjenesten. */
  const erAdministrator = (req: import('node:http').IncomingMessage) => {
    const { hvem } = spørrer(req)
    return hvem.slag === 'bruker' && hvem.bruker.rolle === 'admin'
  }

  const kartadministrator = (req: import('node:http').IncomingMessage) => {
    const { hvem } = spørrer(req)
    if (hvem.slag !== 'bruker' || hvem.bruker.rolle !== 'admin') {
      throw new HttpFeil(403, 'Bare en administrator kan styre kartarkivet.', 'ikke-admin')
    }
    return hvem.bruker
  }

  const ukjentKart = () => new HttpFeil(404, 'Fant ikke kartet.', 'ukjent-kart')

  /** Om kartet vises for den som spør. Et kart uten omriss er bare for administratorene. */
  const serKart = (kart: Arkivkart, admin: boolean) =>
    admin || (kanSeKart(kart.synlig, false) && kart.omriss !== null)

  const kartliste = (req: import('node:http').IncomingMessage): Kartarkivliste => {
    const admin = erAdministrator(req)
    const farger = klubbfarger.liste()
    return {
      kart: kartarkiv
        .liste()
        .filter((k) => serKart(k, admin))
        .map((k) => ({ ...k, fargeoppsett: anbefaltFor(farger, k.id) })),
      kanStyre: admin,
    }
  }

  /**
   * Omrisset appen har regnet av georefereringen i fila. Kartene i arkivet
   * skal være georeferert, så uten et omriss som kan stemme, avvises det.
   */
  const krevOmriss = (verdi: unknown) => {
    let tolket = verdi
    if (typeof verdi === 'string') {
      try {
        tolket = JSON.parse(verdi)
      } catch {
        tolket = null
      }
    }
    const omriss = lesOmriss(tolket)
    if (!omriss) {
      throw new HttpFeil(
        400,
        'Kartet må være georeferert før det kan legges i kartarkivet.',
        'ikke-georeferert',
      )
    }
    const tvil = omrissTvil(omriss)
    if (tvil) throw new HttpFeil(400, tvil, 'ikke-georeferert')
    return omriss
  }

  /** Strømmer en kartfil til disk, og avviser den om den er tom eller for stor. */
  const skrivKartfil = async (id: string, req: import('node:http').IncomingMessage) => {
    const oppgitt = Number(req.headers['content-length'])
    if (Number.isFinite(oppgitt) && oppgitt > MAKS_KROPP) {
      throw new HttpFeil(413, 'Fila er for stor.')
    }
    const skrevet = await store.skrivKartarkivfil(id, req, MAKS_KROPP)
    if (skrevet === 'for-stor') throw new HttpFeil(413, 'Fila er for stor.')
    if (skrevet === 0) throw new HttpFeil(400, 'Tom fil.')
    return skrevet
  }

  // --- Klubbens fargeoppsett --------------------------------------------------
  //
  // Kartfarger klubben har lagret, se `src/lib/klubbfarger.ts`. Alle
  // innloggede ser dem; en administrator (rollen, som kartarkivet) lagrer,
  // endrer og tar bort. Gjester slipper ikke til.

  const fargeadministrator = (req: import('node:http').IncomingMessage) => {
    const { hvem } = spørrer(req)
    if (hvem.slag !== 'bruker' || hvem.bruker.rolle !== 'admin') {
      throw new HttpFeil(403, 'Bare en administrator kan lagre klubbens fargeoppsett.', 'ikke-admin')
    }
    return hvem.bruker
  }

  const fargeliste = (req: import('node:http').IncomingMessage): Klubbfargeliste => ({
    oppsett: klubbfarger.liste(),
    kanStyre: erAdministrator(req),
  })

  const fargefelt = (kropp: unknown) => {
    try {
      return lesKlubbfargefelt(kropp ?? {})
    } catch (feil) {
      throw new HttpFeil(400, feil instanceof Error ? feil.message : String(feil))
    }
  }

  lukket('GET', '/api/klubbfarger', ({ req, res }) => {
    send(res, 200, fargeliste(req))
  })

  /** Lagrer et nytt oppsett: `navn` og `justering` må med. */
  lukket('POST', '/api/klubbfarger', async ({ req, res }) => {
    const admin = fargeadministrator(req)
    const felt = fargefelt(await lesJson<unknown>(req, 4 * MAKS_KROPP_KARTINFO))
    if (!felt.navn) throw new HttpFeil(400, 'Fargeoppsettet må ha et navn.', 'mangler-navn')
    if (!felt.justering) throw new HttpFeil(400, 'Fargeoppsettet endrer ingen farger.')
    const o = klubbfarger.opprett({
      navn: felt.navn,
      beskrivelse: felt.beskrivelse ?? '',
      justering: felt.justering,
      fargenavn: felt.fargenavn ?? {},
      kart: felt.kart ?? [],
    })
    console.info(`[server] ${admin.navn} lagret fargeoppsettet «${o.navn}» for klubben`)
    send(res, 201, { ...fargeliste(req), id: o.id })
  })

  /** Endrer det som står i kroppen: `navn`, `beskrivelse`, `justering`, `fargenavn`, `kart`. */
  lukket('PUT', '/api/klubbfarger/:id', async ({ req, res, params }) => {
    fargeadministrator(req)
    const felt = fargefelt(await lesJson<unknown>(req, 4 * MAKS_KROPP_KARTINFO))
    if (!klubbfarger.endre(params.id, felt)) {
      throw new HttpFeil(404, 'Fant ikke fargeoppsettet.', 'ukjent-fargeoppsett')
    }
    send(res, 200, fargeliste(req))
  })

  lukket('DELETE', '/api/klubbfarger/:id', ({ req, res, params }) => {
    const admin = fargeadministrator(req)
    const før = klubbfarger.finn(params.id)
    if (!før) throw new HttpFeil(404, 'Fant ikke fargeoppsettet.', 'ukjent-fargeoppsett')
    klubbfarger.slett(params.id)
    console.info(`[server] ${admin.navn} tok fargeoppsettet «${før.navn}» bort`)
    send(res, 200, fargeliste(req))
  })

  /**
   * Klubbprofilen: kortnavnet, fargene og bildene arkmalene og logobanken
   * bygges av, eller `null`. Lest fra mappa ved hver henting.
   */
  lukket('GET', '/api/klubbprofil', ({ res }) => {
    send(res, 200, { profil: oppsett.klubbprofil ? lesProfilmappe(oppsett.klubbprofil).profil : null })
  })

  // --- Klubbens logoer -------------------------------------------------------
  //
  // Sponsorene og de andre bildene klubben har lagt i logobanken, se
  // `src/lib/klubblogoer.ts`. Alle innloggede ser dem; en administrator
  // (rollen), eller hvem som helst med det felles passordet, der alle er
  // eiere, legger inn, endrer og tar bort. Gjester slipper ikke til.

  const kanStyreLogoer = (req: import('node:http').IncomingMessage) =>
    spørrer(req).hvem.slag === 'felles' || erAdministrator(req)

  const logoadministrator = (req: import('node:http').IncomingMessage) => {
    if (!kanStyreLogoer(req)) {
      throw new HttpFeil(403, 'Bare en administrator kan endre klubbens logoer.', 'ikke-admin')
    }
    const { hvem } = spørrer(req)
    return hvem.slag === 'bruker' ? hvem.bruker.navn : 'en med det felles passordet'
  }

  const logoliste = (req: import('node:http').IncomingMessage): Klubblogoliste => ({
    logoer: klubblogoer.liste(),
    kanStyre: kanStyreLogoer(req),
  })

  const logofelt = (kropp: unknown) => {
    try {
      return lesKlubblogofelt(kropp ?? {})
    } catch (feil) {
      throw new HttpFeil(400, feil instanceof Error ? feil.message : String(feil))
    }
  }

  lukket('GET', '/api/klubblogoer', ({ req, res }) => {
    send(res, 200, logoliste(req))
  })

  /** Legger inn en logo: `navn`, `format`, `data` og `forhold` må med, `slag` kan. */
  lukket('POST', '/api/klubblogoer', async ({ req, res }) => {
    const hvem = logoadministrator(req)
    const felt = logofelt(await lesJson<unknown>(req, MAKS_LOGODATA + 16 * 1024))
    if (!felt.navn) throw new HttpFeil(400, 'Logoen må ha et navn.', 'mangler-navn')
    if (!felt.format || !felt.data || !felt.forhold) throw new HttpFeil(400, 'Bildet mangler.')
    if (klubblogoer.antall() >= MAKS_KLUBBLOGOER) {
      throw new HttpFeil(409, `Klubben har alt ${MAKS_KLUBBLOGOER} logoer. Ta bort noen først.`, 'fullt')
    }
    const logo = klubblogoer.opprett({
      navn: felt.navn,
      slag: felt.slag ?? 'annet',
      format: felt.format,
      data: felt.data,
      forhold: felt.forhold,
    })
    console.info(`[server] ${hvem} la logoen «${logo.navn}» i klubbens logoer`)
    send(res, 201, { ...logoliste(req), id: logo.id })
  })

  /** Endrer det som står i kroppen: `navn`, `slag`, eller bildet (`format`, `data`, `forhold`). */
  lukket('PUT', '/api/klubblogoer/:id', async ({ req, res, params }) => {
    logoadministrator(req)
    const felt = logofelt(await lesJson<unknown>(req, MAKS_LOGODATA + 16 * 1024))
    if (!klubblogoer.endre(params.id, felt)) throw new HttpFeil(404, 'Fant ikke logoen.', 'ukjent-logo')
    send(res, 200, logoliste(req))
  })

  lukket('DELETE', '/api/klubblogoer/:id', ({ req, res, params }) => {
    const hvem = logoadministrator(req)
    const før = klubblogoer.finn(params.id)
    if (!før) throw new HttpFeil(404, 'Fant ikke logoen.', 'ukjent-logo')
    klubblogoer.slett(params.id)
    console.info(`[server] ${hvem} tok logoen «${før.navn}» ut av klubbens logoer`)
    send(res, 200, logoliste(req))
  })

  /**
   * Sponsorene til arrangementet fra arrangørsystemet, med logoene: `{ sponsorer }`,
   * `{ feil }` når arrangørsystemet sier hva som mangler, eller `null` uten
   * koblingen (`ARRANGORSYSTEM`).
   */
  lukket('GET', '/api/events/:kode/sponsorer', async ({ res, params }) => {
    const eventId = krevId(params.kode)
    send(res, 200, oppsett.arrangørsystem && oppsett.sponsorer ? await oppsett.sponsorer(eventId) : null)
  })

  /** Sponsorene til alle klubbene i arrangørsystemet, uten løp. Som over. */
  lukket('GET', '/api/sponsorer', async ({ res }) => {
    send(res, 200, oppsett.arrangørsystem && oppsett.sponsorer ? await oppsett.sponsorer(null) : null)
  })

  lukket('GET', '/api/kartarkiv', ({ req, res }) => {
    send(res, 200, kartliste(req))
  })

  /**
   * Legger et kart i arkivet. Kroppen er fila selv, strømmet rett til disk som
   * kartfilene i et arrangement; resten står i adressen:
   * `?navn=&filnavn=&beskrivelse=&synlig=&omriss=&kartinfo=&utsnittAv=&bruksavtale=1`
   * (omrisset og kartopplysningene som JSON, se `lib/kartarkivOmriss.ts` og
   * `lib/kartinfo.ts`). Uten `synlig` er kartet bare for administratorene.
   * Merknadene kan være lange, og settes med PUT etterpå.
   */
  lukket('POST', '/api/kartarkiv', async ({ req, res, url }) => {
    const admin = kartadministrator(req)
    const q = url.searchParams
    const filnavn = ryddFilnavn(q.get('filnavn') ?? '')
    const navn = (q.get('navn') || filnavn.replace(/\.[^.]*$/, '')).trim().slice(0, 120)
    if (!navn) throw new HttpFeil(400, 'Kartet må ha et navn.', 'mangler-navn')
    const omriss = krevOmriss(q.get('omriss'))
    let kartinfo: Kartinfo | null = null
    const kartinfotekst = q.get('kartinfo')
    if (kartinfotekst) {
      try {
        kartinfo = lesKartinfo(JSON.parse(kartinfotekst))
      } catch (feil) {
        throw new HttpFeil(400, feil instanceof Error ? feil.message : String(feil))
      }
    }
    const utsnittAv = q.get('utsnittAv') || null
    if (utsnittAv && !kanVæreUtsnittAv(null, utsnittAv, kartarkiv.liste())) {
      throw new HttpFeil(400, 'Det større kartet finnes ikke i arkivet.', 'ukjent-kart')
    }
    const id = kartarkiv.opprett({
      utsnittAv,
      bruksavtale: q.get('bruksavtale') === '1',
      navn,
      filnavn,
      beskrivelse: (q.get('beskrivelse') ?? '').trim().slice(0, 1000),
      synlig: lesKartsynlighet(q.get('synlig')) ?? 'admin',
      lagtTilAv: admin.navn,
      kartinfo,
      omriss,
      norm: lesArkivnorm(q.get('norm')),
      normAnnet: (q.get('normAnnet') ?? '').trim().slice(0, MAKS_NORMANNET),
      målestokk: lesMålestokk(q.get('malestokk')),
    })
    let skrevet: number
    try {
      skrevet = await skrivKartfil(id, req)
    } catch (feil) {
      kartarkiv.slett(id)
      store.slettKartarkivfil(id)
      throw feil
    }
    const kart = kartarkiv.klar(id, skrevet)
    console.info(`[server] ${admin.navn} la «${navn}» i kartarkivet (${skrevet} bytes)`)
    send(res, 201, kart)
  })

  /**
   * Endrer det som står i kroppen: `navn`, `filnavn`, `beskrivelse`,
   * `synlig`, `kartinfo` og `omriss`. Et kart uten omriss kan ikke gis til
   * alle innloggede.
   */
  lukket('PUT', '/api/kartarkiv/:id', async ({ req, res, params }) => {
    kartadministrator(req)
    const før = kartarkiv.finn(params.id)
    if (!før?.klar) throw ukjentKart()
    const kropp = (await lesJson<Record<string, unknown>>(req, MAKS_KROPP_KARTINFO)) ?? {}
    const endring: Parameters<typeof kartarkiv.endre>[1] = {}
    if (typeof kropp.navn === 'string' && kropp.navn.trim()) {
      endring.navn = kropp.navn.trim().slice(0, 120)
    }
    if (typeof kropp.filnavn === 'string' && kropp.filnavn.trim()) {
      endring.filnavn = medEtternavn(kropp.filnavn, før.filnavn)
    }
    if (typeof kropp.beskrivelse === 'string') {
      endring.beskrivelse = kropp.beskrivelse.trim().slice(0, 1000)
    }
    if (typeof kropp.merknader === 'string') {
      endring.merknader = kropp.merknader.trim().slice(0, MAKS_MERKNADER)
    }
    if (typeof kropp.bruksavtale === 'boolean') endring.bruksavtale = kropp.bruksavtale
    if ('norm' in kropp) {
      const norm = lesArkivnorm(kropp.norm)
      if (kropp.norm !== null && !norm) throw new HttpFeil(400, 'Ukjent kartnorm.', 'ukjent-norm')
      endring.norm = norm
    }
    if (typeof kropp.normAnnet === 'string') {
      endring.normAnnet = kropp.normAnnet.trim().slice(0, MAKS_NORMANNET)
    }
    if ('målestokk' in kropp) endring.målestokk = lesMålestokk(kropp.målestokk)
    if ('utsnittAv' in kropp) {
      const forelder = typeof kropp.utsnittAv === 'string' && kropp.utsnittAv ? kropp.utsnittAv : null
      if (forelder && !kanVæreUtsnittAv(før.id, forelder, kartarkiv.liste())) {
        throw new HttpFeil(
          400,
          'Kartet kan ikke være et utsnitt av seg selv, eller av et av sine egne utsnitt.',
          'ugyldig-utsnitt',
        )
      }
      endring.utsnittAv = forelder
    }
    if ('kartinfo' in kropp) {
      try {
        endring.kartinfo = lesKartinfo(kropp.kartinfo)
      } catch (feil) {
        throw new HttpFeil(400, feil instanceof Error ? feil.message : String(feil))
      }
    }
    if ('omriss' in kropp) endring.omriss = krevOmriss(kropp.omriss)
    // De anbefalte fargeoppsettene står på oppsettene, se `klubbfarger.ts`.
    if (Array.isArray(kropp.fargeoppsett)) {
      klubbfarger.anbefalFor(
        før.id,
        kropp.fargeoppsett.filter((v): v is string => typeof v === 'string'),
      )
    }
    const synlig = lesKartsynlighet(kropp.synlig)
    if (synlig) {
      if (synlig === 'alle' && !(endring.omriss ?? før.omriss)) {
        throw new HttpFeil(
          400,
          'Kartet er ikke georeferert, og kan ikke gis til andre før fila er byttet.',
          'ikke-georeferert',
        )
      }
      endring.synlig = synlig
    }
    kartarkiv.endre(params.id, endring)
    send(res, 200, kartliste(req))
  })

  /**
   * Bytter fila til kartet, typisk med en som er georeferert eller revidert.
   * Som ved opplastingen: fila er kroppen, og `?filnavn=&omriss=` i adressen.
   */
  lukket('PUT', '/api/kartarkiv/:id/fil', async ({ req, res, params, url }) => {
    const admin = kartadministrator(req)
    const før = kartarkiv.finn(params.id)
    if (!før?.klar) throw ukjentKart()
    const omriss = krevOmriss(url.searchParams.get('omriss'))
    const filnavn = medEtternavn(url.searchParams.get('filnavn') || før.filnavn, før.filnavn)
    const skrevet = await skrivKartfil(før.id, req)
    kartarkiv.nyFil(før.id, skrevet, filnavn, omriss, {
      målestokk: lesMålestokk(url.searchParams.get('malestokk')),
      norm: lesArkivnorm(url.searchParams.get('norm')),
    })
    console.info(`[server] ${admin.navn} byttet fila til «${før.navn}» i kartarkivet`)
    send(res, 200, kartliste(req))
  })

  lukket('DELETE', '/api/kartarkiv/:id', ({ req, res, params }) => {
    const admin = kartadministrator(req)
    const før = kartarkiv.finn(params.id)
    if (!før) throw ukjentKart()
    kartarkiv.slett(params.id)
    store.slettKartarkivfil(params.id)
    klubbfarger.utenKart(params.id)
    console.info(`[server] ${admin.navn} tok «${før.navn}» ut av kartarkivet`)
    send(res, 200, kartliste(req))
  })

  lukket('GET', '/api/kartarkiv/:id/fil', ({ req, res, params }) => {
    const kart = kartarkiv.finn(params.id)
    // Et kart den som spør ikke skal se, finnes ikke for hen.
    if (!kart?.klar || !serKart(kart, erAdministrator(req))) throw ukjentKart()
    const info = store.kartarkivfilInfo(kart.id)
    if (!info) throw ukjentKart()

    const etag = `"${info.size}-${Math.trunc(info.mtimeMs)}"`
    if (harMerke(req.headers['if-none-match'], etag)) {
      res.writeHead(304, { etag, 'cache-control': 'private, no-cache' }).end()
      return
    }
    res.writeHead(200, {
      'content-type': 'application/octet-stream',
      'content-length': info.size,
      etag,
      'cache-control': 'private, no-cache',
      'content-disposition': vedlegg(kart.filnavn),
    })
    const strøm = createReadStream(info.sti)
    strøm.on('error', (feil) => {
      console.error('[api] kunne ikke lese kart i kartarkivet', kart.id, feil)
      res.destroy()
    })
    res.on('close', () => {
      if (!res.writableEnded) strøm.destroy()
    })
    strøm.pipe(res)
  })

  /** Bytter passordet til den som spør: `{ gammelt, nytt }`. */
  lukket('POST', '/api/passord', async ({ req, res }) => {
    const brukere = lokale()
    const { hvem } = spørrer(req)
    if (hvem.slag !== 'bruker') {
      throw new HttpFeil(403, 'Passordet er for den som er logget inn som seg selv.', 'ingen-bruker')
    }
    const avsender = klientadresse(req)
    if (portvakt.sperretI(avsender) > 0) {
      throw new HttpFeil(429, 'For mange forsøk. Prøv igjen senere.', 'for-mange-forsøk')
    }
    const kropp = await lesJson<{ gammelt?: unknown; nytt?: unknown }>(req, MAKS_INNLOGGING)
    try {
      await brukere.byttPassord(hvem.bruker.id, kropp?.gammelt, kropp?.nytt)
    } catch (feil) {
      if (!(feil instanceof Lokalfeil)) throw feil
      // Et feil gammelt passord er et gjett, også fra en som er inne: en
      // ulåst telefon skal ikke være nok til å prøve seg fram.
      if (feil.status === 401) portvakt.registrerFeil(avsender)
      // 400 framfor 401: appen skal ikke tro at økta er borte.
      throw new HttpFeil(feil.status === 401 ? 400 : feil.status, feil.message, feil.kode)
    }
    send(res, 200, { ok: true })
  })

  // --- Passnøkler ---------------------------------------------------------
  //
  // Se `passkey.ts`. De to første er åpne, for det er innloggingen; resten
  // gjelder nøklene til den som er inne.

  const passkey = () => {
    if (!oppsett.passkey) {
      throw new HttpFeil(404, 'Passnøkler er ikke slått på her.', 'passkey-av')
    }
    return oppsett.passkey
  }

  /** Gjør en avvisning fra `passkey.ts` om til et svar, og slipper resten videre. */
  const medPasskey = async <T>(arbeid: () => Promise<T>): Promise<T> => {
    try {
      return await arbeid()
    } catch (feil) {
      if (feil instanceof PasskeyFeil) throw new HttpFeil(feil.status, feil.message, feil.kode)
      throw feil
    }
  }

  /** Brukeren som spør. En enhet med det felles passordet har ingen å feste en nøkkel til. */
  const innloggetBruker = (req: import('node:http').IncomingMessage) => {
    const { hvem } = spørrer(req)
    if (hvem.slag !== 'bruker') {
      throw new HttpFeil(403, 'Passnøkler er for den som er logget inn som seg selv.', 'ingen-bruker')
    }
    return hvem.bruker
  }

  ruter.legg('POST', '/api/passkey/logg-inn/valg', async ({ res }) => {
    send(res, 200, await passkey().innloggingsvalg())
  })

  ruter.legg('POST', '/api/passkey/logg-inn', async ({ req, res }) => {
    const nøkler = passkey()
    // Samme brems som passordet: en signatur lar seg ikke gjette, men ruta er
    // åpen, og skal ikke være stedet noen kan hamre på i fred.
    const avsender = klientadresse(req)
    const venteMs = portvakt.sperretI(avsender)
    if (venteMs > 0) {
      throw new HttpFeil(
        429,
        `For mange forsøk. Prøv igjen om ${Math.ceil(venteMs / 60000)} minutter.`,
        'for-mange-forsøk',
      )
    }
    const kropp = await lesJson<{ flyt?: unknown; svar?: unknown }>(req, MAKS_PASSKEY)
    let bruker
    try {
      bruker = await nøkler.loggInn(kropp?.flyt, kropp?.svar)
    } catch (feil) {
      if (!(feil instanceof PasskeyFeil)) throw feil
      if (feil.status === 401) portvakt.registrerFeil(avsender)
      throw new HttpFeil(feil.status, feil.message, feil.kode)
    }
    portvakt.glemFeil(avsender)
    res.setHeader('set-cookie', adgang.øktFor(bruker, erSikker(req)))
    send(res, 200, { ok: true, bruker })
  })

  lukket('GET', '/api/passkey', ({ req, res }) => {
    send(res, 200, { nøkler: passkey().liste(innloggetBruker(req)) })
  })

  lukket('POST', '/api/passkey/registrer/valg', async ({ req, res }) => {
    const nøkler = passkey()
    const bruker = innloggetBruker(req)
    send(res, 200, await medPasskey(() => nøkler.registreringsvalg(bruker)))
  })

  lukket('POST', '/api/passkey/registrer', async ({ req, res }) => {
    const nøkler = passkey()
    const bruker = innloggetBruker(req)
    const kropp = await lesJson<{ flyt?: unknown; svar?: unknown; navn?: unknown }>(
      req,
      MAKS_PASSKEY,
    )
    const nøkkel = await medPasskey(() =>
      nøkler.registrer(bruker, kropp?.flyt, kropp?.svar, kropp?.navn),
    )
    send(res, 200, { nøkkel })
  })

  lukket('DELETE', '/api/passkey/:id', ({ req, res, params }) => {
    if (!passkey().fjern(innloggetBruker(req), params.id)) {
      throw new HttpFeil(404, 'Fant ikke passnøkkelen.', 'ukjent-passnøkkel')
    }
    send(res, 200, { ok: true })
  })

  // --- Arrangement ---------------------------------------------------------

  /**
   * Adressen appen skal snakke med, slik verten har satt den opp.
   *
   * Uten dette måtte adressen skrives inn på hver enhet, og den er ikke til å
   * gjette. Verre: appen nås gjerne på flere adresser — `127.0.0.1:8297` fra
   * verten, en maskin-IP fra lokalnettet — og en delelenke laget der peker et
   * sted mottakeren ikke kommer til. `SERVER_URL` er svaret på «hvor bor dette
   * utenfra», og den settes i `.env` (`SERVER_URL`, eller `DOMENE` med Caddy).
   *
   * Kjøretid, ikke byggetid: adressen kunne vært bakt inn i appen under
   * `vite build`, men da måtte bildet bygges på nytt for å flytte tjenesten —
   * og en Raspberry Pi bruker lang tid på det.
   */
  lukket('GET', '/api/konfig', ({ res }) => {
    send(res, 200, { serverUrl: oppsett.serverUrl || null, arrangørsystem: medArrangør })
  })

  lukket('POST', '/api/events', async ({ req, res }) => {
    const kropp = await lesJson<{
      id?: string
      shareCode?: string
      title?: string
      eventDate?: string
      plan?: unknown
      postregister?: unknown
      privat?: unknown
    }>(req)

    if (!kropp.shareCode || !erGyldigNøkkel(kropp.shareCode)) {
      throw new HttpFeil(400, 'Ugyldig delingsnøkkel.')
    }
    if (
      typeof kropp.id !== 'string' ||
      typeof kropp.title !== 'string' ||
      typeof kropp.eventDate !== 'string' ||
      !kropp.id ||
      !kropp.title.trim() ||
      !kropp.eventDate
    ) {
      throw new HttpFeil(400, 'Mangler id, navn eller dato.')
    }
    if (!DATO.test(kropp.eventDate)) {
      // Datoen avgjør når filene ryddes bort, se `ryddGamleFiler`. En verdi som
      // ikke er en dato ville aldri blitt gammel nok — eller vært det med en gang.
      throw new HttpFeil(400, 'Datoen må begynne med ÅÅÅÅ-MM-DD.')
    }
    if (store.finnArrangement(kropp.shareCode)) {
      throw new HttpFeil(409, 'Delingsnøkkelen er i bruk. Prøv en ny.')
    }
    // Samme arrangement delt to ganger ville kollidert på primærnøkkelen og
    // kommet ut som en serverfeil. Appen skal i stedet få vite at det allerede
    // er delt, så den kan bruke nøkkelen den har framfor å lage en ny.
    if (store.finnArrangementPåId(kropp.id)) {
      throw new HttpFeil(
        409,
        'Arrangementet er allerede delt. Bruk nøkkelen det ble delt med.',
      )
    }

    const opprettet = store.opprettArrangement({
      id: kropp.id,
      shareCode: kropp.shareCode,
      title: kropp.title.trim(),
      eventDate: kropp.eventDate,
      // Klasseplanen og postregisteret kommer fra arrangørsystemet, og tas bare imot
      // når koblingen er på.
      plan: !medArrangør || kropp.plan == null ? null : planFra(kropp.plan),
      postregister:
        !medArrangør || kropp.postregister == null ? null : registerFra(kropp.postregister),
    })
    // Den som deler arrangementet, eier det. Uten en eier ville ingen andre enn
    // en administrator i superadmin-modus kunnet slippe noen inn.
    const { hvem } = spørrer(req)
    if (hvem.slag === 'bruker') {
      adgang.brukere.settNivå(opprettet.id, hvem.bruker.id, 'eier', 'opprettet')
      // Lagret på serveren for at eieren skal ha det på alle enhetene sine,
      // ikke delt: nøkkelen slipper ingen inn før eieren åpner den, eller gir
      // noen tilgang i tilgangslista.
      if (kropp.privat === true) adgang.brukere.settLenkenivå(opprettet.id, 'ingen')
    }
    send(res, 201, opprettet)
  })

  /**
   * Sender JSON med ETag og 304 Not Modified når ingenting er endret siden
   * forrige spørring. Sparer både SQLite-lesing og mobildata på 30s-pollingen.
   */
  const sendMedMerke = (
    req: import('node:http').IncomingMessage,
    res: import('node:http').ServerResponse,
    etag: string,
    bygg: () => unknown,
  ) => {
    const hoder = {
      etag,
      'cache-control': 'private, no-cache',
    }
    if (harMerke(req.headers['if-none-match'], etag)) {
      res.writeHead(304, hoder).end()
      return
    }
    send(res, 200, bygg(), hoder, req)
  }

  lukket('GET', '/api/events/:kode', ({ req, res, params }) => {
    const lenke = gjestI(req)
    if (lenke) {
      send(res, 200, forGjest(lenke, krev(params.kode)), undefined, req)
      return
    }
    const id = krevId(params.kode)
    sendMedMerke(req, res, store.merke(id, 'event'), () => krev(params.kode))
  })

  lukket('PUT', '/api/events/:kode', async ({ req, res, params }) => {
    const før = krev(params.kode)
    const sendt = await lesJson<Partial<DelingsArrangement>>(req)

    // En gjest endrer ingenting på arrangementet, men appen synker det som for
    // alle andre. Svaret er fasiten, slik det er for den som bare ser.
    const lenke = gjestI(req)
    if (lenke) {
      send(res, 200, forGjest(lenke, før))
      return
    }

    // Appen sender hele arrangementet ved hver synk, også fra en telefon som
    // bare fører poster. Feltene den som spør ikke har rett til å endre, blir
    // derfor stående som de er, framfor at hele synken avvises: svaret under
    // er fasiten, og den som bare ser, mister ingenting på det. Slik kan heller
    // ikke en telefon med et gammelt bilde av arrangementet flytte peket til
    // løypeversjonen tilbake.
    const { nivå } = spørrer(req)
    const kropp: Partial<DelingsArrangement> = { ...sendt }
    for (const [felt, rett] of Object.entries(FELTRETT)) {
      if (!harRett(nivå, rett)) delete kropp[felt as keyof typeof FELTRETT]
    }

    if (
      kropp.title !== undefined &&
      (typeof kropp.title !== 'string' || !kropp.title.trim())
    ) {
      throw new HttpFeil(400, 'Arrangementet må ha et navn.')
    }
    if (
      kropp.eventDate !== undefined &&
      (typeof kropp.eventDate !== 'string' || !DATO.test(kropp.eventDate))
    ) {
      throw new HttpFeil(400, 'Datoen må begynne med ÅÅÅÅ-MM-DD.')
    }
    if (
      kropp.controlCount !== undefined &&
      !(Number.isInteger(kropp.controlCount) && kropp.controlCount >= 0)
    ) {
      throw new HttpFeil(400, 'Antall poster må være et helt tall.')
    }
    // Peket skal stå på en versjon av riktig art i dette arrangementet. Uten
    // sjekken kunne det vise til en versjon som aldri kom fram — og den som ble
    // med på nøkkelen etterpå, fått «delingen er ufullstendig» uten å kunne
    // gjøre noe med det.
    for (const [felt, art] of [
      ['courseRevId', 'løype'],
      ['mapRevId', 'kart'],
    ] as const) {
      const id = kropp[felt]
      if (id === undefined || id === null) continue
      const revisjon = typeof id === 'string' ? store.finnRevisjon(id) : null
      if (!revisjon || revisjon.eventId !== før.id || revisjon.kind !== art) {
        throw new HttpFeil(400, 'Ukjent versjon.', 'ukjent-versjon')
      }
    }

    const etter = store.oppdaterArrangement(params.kode, {
      ...(kropp.title !== undefined ? { title: kropp.title.trim() } : {}),
      ...(kropp.eventDate !== undefined ? { eventDate: kropp.eventDate } : {}),
      ...(kropp.courseRevId !== undefined
        ? { courseRevId: kropp.courseRevId }
        : {}),
      ...(kropp.mapRevId !== undefined ? { mapRevId: kropp.mapRevId } : {}),
      ...(kropp.controlCount !== undefined
        ? { controlCount: kropp.controlCount }
        : {}),
      // Appen sender aldri planen, så den blir stående ved en vanlig synk.
      // `null` tar den bort: planen er slettet der den ble laget.
      // Begge bare når koblingen til arrangørsystemet er på; ellers blir det som
      // står, stående (og gis ikke ut, se `utenArrangørsystem`).
      ...(medArrangør && kropp.plan !== undefined
        ? { plan: kropp.plan === null ? null : planFra(kropp.plan) }
        : {}),
      // Det samme gjelder postregisteret: det kommer fra utstyrsregisteret i
      // Arrangørsystemet, og appen leser det bare.
      ...(medArrangør && kropp.postregister !== undefined
        ? {
            postregister:
              kropp.postregister === null ? null : registerFra(kropp.postregister),
          }
        : {}),
      // Kartopplysningene kommer fra appen, når noen har endret dem. `null`
      // tar dem bort; uten feltet blir det som står, stående.
      ...(kropp.kartinfo !== undefined ? { kartinfo: kartinfoFra(kropp.kartinfo) } : {}),
      // Fargene i kartet til utskrift går samme vei.
      ...(kropp.kartfarger !== undefined ? { kartfarger: kartfargerFra(kropp.kartfarger) } : {}),
      // Modulene også: `null` er at ingen har valgt, og da gjelder alle.
      ...(kropp.moduler !== undefined ? { moduler: modulerFra(kropp.moduler) } : {}),
      // Trinnoppsettet også: `null` er at ingen har sendt noe.
      ...(kropp.trinnoppsett !== undefined
        ? { trinnoppsett: trinnoppsettFra(kropp.trinnoppsett) }
        : {}),
      // Utgavene og utskriftsinnstillingene også: `null` er at ingen har sendt noe.
      ...(kropp.utskriftsutgaver !== undefined
        ? { utskriftsutgaver: utgaverFra(kropp.utskriftsutgaver) }
        : {}),
      // Arbeidsområdet følger samme regel: `null` er hele kartet, utelatt rører ingenting.
      ...(kropp.kartkropp !== undefined ? { kartkropp: kartkroppFra(kropp.kartkropp) } : {}),
    })
    send(res, 200, utenArrangørsystem(etter))

    // Etter svaret, og bare når peket faktisk er flyttet: appen sender hele
    // arrangementet ved hver synk, og et ping per synk ville lært mottakeren å
    // overse dem.
    if (etter?.courseRevId && etter.courseRevId !== før.courseRevId) {
      oppsett.varsle?.({
        eventId: etter.id,
        revisjonId: etter.courseRevId,
        versjon: store.finnRevisjon(etter.courseRevId)?.n ?? null,
      })
    }
  })

  // --- Tilgang -------------------------------------------------------------

  /**
   * Hvor langt utsettingen er kommet i et arrangement, av statusene på
   * serveren, eller `undefined` når løpet ikke har poster eller ikke bruker
   * Postutsetting. Uten trinnoppsett på serveren gjelder alle trinnene.
   */
  const statusFor = (shareCode: string): Løpsstatus | undefined => {
    const a = store.finnArrangement(shareCode)
    if (!a) return undefined
    if (a.moduler && !a.moduler.includes('poster')) return undefined
    const statuser = store
      .hentStatuser(a.id)
      .map((s) => ({ ...s, state: normaliserState(s.state) }))
    // Statuser for poster som ikke er i løypefila lenger, skal ikke telles.
    const poster = (a.courseRevId && store.postIder(a.courseRevId)) || a.controlCount
    return løpsstatus(statuser, poster, aktiveSteg(a.trinnoppsett?.steg)) ?? undefined
  }

  /**
   * Arrangementene den som spør, har tilgang til. Det er det som lar en bruker
   * finne arrangementene sine igjen på en ny enhet.
   *
   * Med det felles passordet er lista tom og `styrt` usann: serveren vet ikke
   * hvem som holder enheten, og arrangementene følger da bare nøkkelen.
   */
  lukket('GET', '/api/mine-arrangementer', ({ req, res }) => {
    const { hvem } = spørrer(req)
    const arrangementer =
      hvem.slag !== 'bruker'
        ? []
        : hvem.superadmin
          ? // Eier overalt, og ser derfor også det ingen står i lista til.
            adgang.brukere.alleArrangementer(hvem.bruker.id)
          : adgang.brukere.mineArrangementer(hvem.bruker.id)
    send(res, 200, {
      styrt: hvem.slag === 'bruker',
      // Statuslinja på kortene under «På serveren», se lib/lopsstatus.ts.
      arrangementer: arrangementer.map((a) => {
        const status = statusFor(a.shareCode)
        return status ? { ...a, status } : a
      }),
    })
  })

  /**
   * Søker i medlemslista til klubben (`?q=navn`), for å gi noen tilgang.
   *
   * Bare for innloggede brukere: lista er klubbens, og med det felles passordet
   * er det ingen tilgangsliste å føre noen inn i. Gir bare navn og id.
   */
  lukket('GET', '/api/medlemmer', async ({ req, res, url }) => {
    const { hvem } = spørrer(req)
    if (hvem.slag !== 'bruker' || !oppsett.medlemmer) {
      send(res, 200, { tilgjengelig: false, medlemmer: [] })
      return
    }
    const q = (url.searchParams.get('q') ?? '').slice(0, 80)
    try {
      send(res, 200, { tilgjengelig: true, medlemmer: await oppsett.medlemmer.søk(q) })
    } catch (feil) {
      throw new HttpFeil(
        502,
        feil instanceof Error ? feil.message : 'Fikk ikke hentet medlemslista.',
        'medlemsliste-nede',
      )
    }
  })

  /** Nivået den som spør, har her. Appen viser og skjuler verktøy etter det. */
  lukket('GET', '/api/events/:kode/tilgang', ({ req, res }) => {
    const { hvem, nivå } = spørrer(req)
    send(res, 200, adgang.minTilgang(hvem, nivå!))
  })

  const tilgangsliste = (eventId: string): Tilgangsliste => ({
    lenkenivå: adgang.brukere.lenkenivå(eventId),
    folk: adgang.brukere.tilganger(eventId),
  })

  // --- Gjestelenker --------------------------------------------------------
  //
  // Lenker til enkelte løyper, se `src/lib/gjestelenke.ts` og `gjester.ts`.

  /** Leser `{ navn, modus, løyper }`, eller avviser. */
  const lesGjestelenke = async (req: import('node:http').IncomingMessage) => {
    const kropp = await lesJson<{ navn?: unknown; modus?: unknown; løyper?: unknown }>(req, 64 * 1024)
    const navn = typeof kropp?.navn === 'string' ? kropp.navn.trim().slice(0, 100) : ''
    if (!navn) throw new HttpFeil(400, 'Lenka må ha et navn.')
    const modus = lesLenkemodus(kropp?.modus)
    if (!modus) throw new HttpFeil(400, 'Ukjent modus for lenka.')
    const løyper = Array.isArray(kropp?.løyper)
      ? kropp.løyper.slice(0, 500).flatMap((l) => lesLenkeløype(l) ?? [])
      : []
    if (løyper.length === 0) throw new HttpFeil(400, 'Velg minst én løype.')
    return { navn, modus, løyper }
  }

  lukket('GET', '/api/events/:kode/gjestelenker', ({ res, params }) => {
    send(res, 200, gjester.liste(krevId(params.kode)))
  })

  lukket('POST', '/api/events/:kode/gjestelenker', async ({ req, res, params }) => {
    const id = krevId(params.kode)
    send(res, 201, gjester.opprett(id, await lesGjestelenke(req)))
  })

  lukket('PUT', '/api/events/:kode/gjestelenker/:id', async ({ req, res, params }) => {
    const id = krevId(params.kode)
    const lenke = gjester.oppdater(id, params.id, await lesGjestelenke(req))
    if (!lenke) throw new HttpFeil(404, 'Ukjent lenke.')
    send(res, 200, lenke)
  })

  lukket('DELETE', '/api/events/:kode/gjestelenker/:id', ({ res, params }) => {
    if (!gjester.slett(krevId(params.kode), params.id)) throw new HttpFeil(404, 'Ukjent lenke.')
    send(res, 200, { ok: true })
  })

  // --- Rapporter til karttegneren -------------------------------------------

  lukket('GET', '/api/events/:kode/kartrapporter', ({ res, params }) => {
    send(res, 200, kartrapporter.liste(krevId(params.kode)))
  })

  /**
   * Lagrer en rapport, ny eller endret. `forrige` er `endret` på utgaven
   * enheten bygde på; har noen andre lagret siden, svarer serveren 409, og
   * appen henter rapporten på nytt.
   */
  lukket('PUT', '/api/events/:kode/kartrapporter/:id', async ({ req, res, params }) => {
    const id = krevId(params.kode)
    const kropp = await lesJson<{ rapport?: unknown; forrige?: unknown; av?: unknown }>(req)
    let rapport: Kartrapport
    try {
      rapport = lesKartrapport(kropp.rapport)
    } catch (err) {
      throw new HttpFeil(400, err instanceof Error ? err.message : 'Ugyldig rapport.')
    }
    if (rapport.id !== params.id) throw new HttpFeil(400, 'Id-en stemmer ikke med adressen.')
    const forrige = typeof kropp.forrige === 'string' ? kropp.forrige : undefined
    const hvem = adgang.hvem(req)
    const av =
      hvem?.slag === 'bruker'
        ? hvem.bruker.navn
        : typeof kropp.av === 'string' && kropp.av.trim()
          ? kropp.av.trim().slice(0, 200)
          : undefined
    const svar = kartrapporter.lagre(id, rapport, forrige, av)
    if (!svar.ok) {
      if (!svar.rapport && forrige === undefined) throw new HttpFeil(400, 'Ugyldig id.')
      throw new HttpFeil(409, 'Noen andre har lagret rapporten i mellomtiden.', 'endret-av-andre')
    }
    send(res, 200, svar.rapport)
  })

  lukket('DELETE', '/api/events/:kode/kartrapporter/:id', ({ res, params }) => {
    if (!kartrapporter.slett(krevId(params.kode), params.id)) {
      throw new HttpFeil(404, 'Ukjent rapport.')
    }
    send(res, 200, { ok: true })
  })

  lukket('GET', '/api/events/:kode/tilganger', ({ res, params }) => {
    send(res, 200, tilgangsliste(krevId(params.kode)))
  })

  /**
   * Endrer hvem som har tilgang, og hva delelenka gir.
   *
   * Kroppen er `{ lenkenivå?, folk?: [{ brukerId, nivå }] }`. Bare de som er
   * nevnt, endres. Å fjerne noen er å sette nivået «ingen»: raden blir stående,
   * for ellers ville delelenka sluppet dem inn igjen ved neste besøk.
   */
  lukket('PUT', '/api/events/:kode/tilganger', async ({ req, res, params }) => {
    const eventId = krevId(params.kode)
    const kropp = await lesJson<{ lenkenivå?: unknown; folk?: unknown }>(req, 256 * 1024)
    const { hvem } = spørrer(req)

    const lenkenivå = kropp.lenkenivå === undefined ? undefined : lesLenkenivå(kropp.lenkenivå)
    if (lenkenivå === null) throw new HttpFeil(400, 'Ukjent nivå for delelenka.')

    const folk = Array.isArray(kropp.folk) ? (kropp.folk as unknown[]) : []
    const endringer: { brukerId: string; nivå: Tilgangsnivå }[] = []
    for (const rad of folk) {
      const { brukerId, eksternId, nivå } = (rad ?? {}) as {
        brukerId?: unknown
        eksternId?: unknown
        nivå?: unknown
      }
      const lest = lesTilgangsnivå(nivå)
      if (!lest) throw new HttpFeil(400, 'Ukjent bruker eller nivå.')
      if (typeof eksternId === 'string') {
        // Et medlem fra klubbens medlemsliste, som kanskje ikke har vært innom.
        // Navnet tas fra lista, ikke fra appen: tilgangslista skal vise den
        // personen som faktisk får tilgangen.
        const medlem = oppsett.medlemmer
          ? await oppsett.medlemmer.finn(eksternId).catch(() => {
              throw new HttpFeil(502, 'Fikk ikke sjekket medlemslista. Prøv igjen.')
            })
          : null
        if (!medlem || !oppsett.medlemmer) {
          throw new HttpFeil(400, 'Fant ikke personen i medlemslista til klubben.')
        }
        const bruker = adgang.brukere.ventPå(oppsett.medlemmer.kilde, medlem.eksternId, medlem.navn)
        endringer.push({ brukerId: bruker.id, nivå: lest })
        continue
      }
      if (typeof brukerId !== 'string' || !adgang.brukere.finnBruker(brukerId)) {
        throw new HttpFeil(400, 'Ukjent bruker eller nivå.')
      }
      endringer.push({ brukerId, nivå: lest })
    }

    const gittAv = hvem.slag === 'bruker' ? hvem.bruker.id : hvem.slag
    adgang.brukere.samlet(() => {
      if (lenkenivå) adgang.brukere.settLenkenivå(eventId, lenkenivå)
      const hadde = adgang.brukere.antallEiere(eventId)
      for (const endring of endringer) {
        adgang.brukere.settNivå(eventId, endring.brukerId, endring.nivå, gittAv)
      }
      // Et arrangement som har en eier, skal ikke kunne miste den siste: da
      // er det bare en administrator i superadmin-modus som kan slippe noen
      // inn igjen.
      if (hadde > 0 && adgang.brukere.antallEiere(eventId) === 0) {
        throw new HttpFeil(409, 'Arrangementet må ha minst én eier.', 'siste-eier')
      }
    })
    send(res, 200, tilgangsliste(eventId))
  })

  /**
   * Tilgangene slik en annen tjeneste har dem, typisk arrangørsystemet: de som har
   * med løypene å gjøre der, skal slippe inn her uten at noen fører en liste
   * til.
   *
   * Kroppen er `{ kilde, folk: [{ eksternId, navn, nivå }] }`, og er hele lista
   * fra tjenesten: de som stod der sist og ikke gjør det nå, mister tilgangen.
   * `kilde` og `eksternId` er det innloggingen kjenner personen på (`eventor`
   * og person-id-en der), så tilgangen står klar før personen har logget inn.
   *
   * To ting tjenesten ikke rører:
   * - Nivået eieren har satt for hånd. En løypelegger eieren har løftet opp,
   *   skal ikke falle ned igjen ved neste sending.
   * - Hva delelenka gir, når noen har valgt det. Første sending stenger den
   *   (løypene er hemmelige, og tjenesten vet hvem som skal se dem), men eieren
   *   kan åpne den igjen.
   */
  lukket('PUT', '/api/events/:kode/tilganger/tjeneste', async ({ req, res, params }) => {
    const eventId = krevId(params.kode)
    if (spørrer(req).hvem.slag !== 'tjeneste') throw manglerRett()

    const kropp = await lesJson<{ kilde?: unknown; folk?: unknown }>(req, 1024 * 1024)
    const kilde = typeof kropp.kilde === 'string' ? kropp.kilde : ''
    if (!/^[a-zæøå]{1,20}$/.test(kilde) || !Array.isArray(kropp.folk)) {
      throw new HttpFeil(400, 'Mangler kilde eller folk.')
    }
    const folk = (kropp.folk as unknown[]).map((rad) => {
      const { eksternId, navn, nivå } = (rad ?? {}) as Record<string, unknown>
      const lest = lesNivå(nivå)
      if (
        typeof eksternId !== 'string' ||
        !/^[\w-]{1,64}$/.test(eksternId) ||
        typeof navn !== 'string' ||
        !navn.trim() ||
        !lest
      ) {
        throw new HttpFeil(400, 'Ugyldig person i lista.')
      }
      return { eksternId, navn: navn.trim().slice(0, 120), nivå: lest }
    })

    const brukere = adgang.brukere
    brukere.samlet(() => {
      if (!brukere.lenkenivåErValgt(eventId)) brukere.settLenkenivå(eventId, 'ingen')

      const med = new Set<string>()
      for (const person of folk) {
        const bruker = brukere.ventPå(kilde, person.eksternId, person.navn)
        med.add(bruker.id)
        const giver = brukere.gittAv(eventId, bruker.id)
        // Fra lenka eller fra forrige sending: da gjelder det tjenesten sier nå.
        if (giver === null || giver === 'tjeneste' || giver === 'lenke') {
          brukere.settNivå(eventId, bruker.id, person.nivå, 'tjeneste')
        }
      }
      for (const brukerId of brukere.gittAvKilde(eventId, 'tjeneste')) {
        if (!med.has(brukerId)) brukere.fjernTilgang(eventId, brukerId)
      }
    })
    send(res, 200, { folk: folk.length })
  })

  // --- Feltstatus ----------------------------------------------------------

  lukket('GET', '/api/events/:kode/status', ({ req, res, params }) => {
    const lenke = gjestI(req)
    if (lenke) {
      const arrangement = krev(params.kode)
      const poster = lenke.modus === 'kontroll' ? gjesteposter(lenke, arrangement) : new Set()
      send(
        res,
        200,
        store.hentStatuser(arrangement.id).filter((s) => poster.has(s.controlId)),
        undefined,
        req,
      )
      return
    }
    const id = krevId(params.kode)
    sendMedMerke(req, res, store.merke(id, 'status'), () => store.hentStatuser(id))
  })

  lukket('POST', '/api/events/:kode/status', async ({ req, res, params }) => {
    const id = krevId(params.kode)
    const kropp = await lesJson<ControlStatus[]>(req)
    if (!Array.isArray(kropp)) throw new HttpFeil(400, 'Forventet en liste.')

    let gyldige = kropp.filter((s) => s?.controlId && s.state)
    // En kontrollør fører bare på postene i løypene sine.
    const lenke = gjestI(req)
    if (lenke) {
      const poster = gjesteposter(lenke, krev(params.kode))
      gyldige = gyldige.filter((s) => poster.has(s.controlId))
    }
    const skrevet = store.skrivStatuser(id, gyldige)
    if (skrevet > 0) oppsett.varsleStatus?.(id)
    send(res, 200, { written: skrevet })
  })

  // --- Kommentarer ---------------------------------------------------------

  lukket('GET', '/api/events/:kode/annotations', ({ req, res, params }) => {
    const id = krevId(params.kode)
    const lenke = gjestI(req)
    if (lenke) {
      send(res, 200, gjestekommentarer(lenke, id), undefined, req)
      return
    }
    sendMedMerke(req, res, store.merke(id, 'annotations'), () =>
      store.hentAnnotasjoner(id),
    )
  })

  lukket(
    'POST',
    '/api/events/:kode/annotations',
    async ({ req, res, params }) => {
      const id = krevId(params.kode)
      const kropp = await lesJson<Annotation[]>(req)
      if (!Array.isArray(kropp)) throw new HttpFeil(400, 'Forventet en liste.')

      let gyldige = kropp.filter((a) => a?.id && a.geometry && a.at)
      // En kontrollør skriver nye kommentarer og endrer sine egne — svarene
      // laget har gitt, står i dem — men rører ikke lagets.
      const lenke = gjestI(req)
      if (lenke) {
        const egne = gjester.egneKommentarer(lenke.id)
        const finnes = new Set(store.hentAnnotasjoner(id).map((a) => a.id))
        gyldige = gyldige.filter(
          (a) => typeof a.id === 'string' && (egne.has(a.id) || !finnes.has(a.id)),
        )
        for (const a of gyldige) gjester.merkKommentar(lenke.id, a.id)
      }
      send(res, 200, {
        written: store.skrivAnnotasjoner(id, gyldige),
      })
    },
  )

  // --- Vedlegg: bilder og lydklipp på kommentarene -------------------------
  //
  // Fila går for seg, som rå bytes, med medietypen i `Content-Type`, som
  // revisjonsfilene. Kommentaren som viser til den, synkes som før. Se
  // src/lib/vedlegg.ts for telefonens halvdel.

  lukket(
    'PUT',
    '/api/events/:kode/vedlegg/:id',
    async ({ req, res, params }) => {
      const arrangement = krev(params.kode)
      const type = String(req.headers['content-type'] ?? '')
        .split(';')[0]
        .trim()
        .toLowerCase()
      if (!/^(image|audio)\/[\w.+-]{1,40}$/.test(type)) {
        throw new HttpFeil(415, 'Bare bilder og lyd kan legges ved.')
      }
      if (!/^[0-9a-f-]{36}$/i.test(params.id)) {
        throw new HttpFeil(400, 'Ugyldig vedleggs-id.')
      }
      const oppgitt = Number(req.headers['content-length'])
      if (Number.isFinite(oppgitt) && oppgitt > MAKS_VEDLEGG) {
        throw new HttpFeil(413, 'Vedlegget er for stort.')
      }
      const skrevet = await store.skrivVedlegg(arrangement.id, params.id, type, req, MAKS_VEDLEGG)
      if (skrevet === 'for-stor') throw new HttpFeil(413, 'Vedlegget er for stort.')
      if (skrevet === 0) throw new HttpFeil(400, 'Tom fil.')
      send(res, 200, { byteLength: skrevet })
    },
  )

  lukket('GET', '/api/events/:kode/vedlegg/:id', ({ res, params }) => {
    const arrangement = krev(params.kode)
    if (!/^[0-9a-f-]{36}$/i.test(params.id)) {
      throw new HttpFeil(400, 'Ugyldig vedleggs-id.')
    }
    const info = store.vedleggInfo(arrangement.id, params.id)
    if (!info) throw new HttpFeil(404, 'Vedlegget er ikke lastet opp ennå.')
    res.writeHead(200, {
      'content-type': info.type,
      'content-length': info.size,
      // Et vedlegg endres aldri: en ny fil får ny id.
      'cache-control': 'private, max-age=31536000, immutable',
      'x-content-type-options': 'nosniff',
    })
    const strøm = createReadStream(info.sti)
    strøm.on('error', (feil) => {
      console.error('[api] kunne ikke lese vedlegg', params.id, feil)
      res.destroy()
    })
    res.on('close', () => {
      if (!res.writableEnded) strøm.destroy()
    })
    strøm.pipe(res)
  })

  // --- Posisjoner ----------------------------------------------------------
  //
  // Bare i minnet, med vilje: en posisjon er ferskvare, og en omstart som
  // glemmer dem alle koster ingenting — telefonene sender på nytt innen et
  // minutt. Det som aldri ble skrevet til disk, kan heller ikke lekke derfra.
  // Se `src/lib/posisjon.ts`.

  lukket('GET', '/api/events/:kode/posisjoner', ({ req, res, params }) => {
    if (gjestI(req)) return send(res, 200, [], undefined, req)
    send(res, 200, posisjoner.hent(krevId(params.kode), Date.now()), undefined, req)
  })

  /** Loggsporene: punktene hver enhet har delt i dag. Se `Posisjonslager.hentSpor`. */
  lukket('GET', '/api/events/:kode/spor', ({ req, res, params }) => {
    if (gjestI(req)) return send(res, 200, [], undefined, req)
    send(res, 200, posisjoner.hentSpor(krevId(params.kode), Date.now()), undefined, req)
  })

  lukket('DELETE', '/api/events/:kode/spor/:enhet', ({ res, params }) => {
    const arrangement = krev(params.kode)
    if (!erGyldigEnhet(params.enhet)) throw new HttpFeil(400, 'Ugyldig enhet.')
    posisjoner.fjernSpor(arrangement.id, params.enhet)
    send(res, 200, { ok: true })
  })

  // --- Løpssporene -----------------------------------------------------------
  //
  // Spor i full oppløsning til avspilling etter løpet: fila går inn rå, med
  // navnet i adressen, og serveren leser den selv med de samme leserne som
  // appen, så ingenting tynnes på veien. Se src/lib/lopsspor.ts.

  const krevSporId = (id: string) => {
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new HttpFeil(400, 'Ugyldig spor-id.')
    return id
  }

  lukket('GET', '/api/events/:kode/lopsspor', ({ req, res, params }) => {
    const lenke = gjestI(req)
    const liste = løpsspor
      .liste(krevId(params.kode))
      // En gjest får ikke sporene som er skjult for alle.
      .filter((s) => !lenke || (lenke.løpId !== null && s.løp === lenke.løpId && !s.skjult))
      .map((s) => {
        if (!s.løp || !s.resultat) return s
        const passeringer = klokkeløp.passeringer(s.løp, s.resultat)
        // Med brikketider gjelder navnet fra Eventor: klokka heter ofte bare
        // «Løper». Et navn gitt i appen går foran begge.
        const navn = !s.navnSatt && passeringer?.navn ? { navn: passeringer.navn } : {}
        return { ...s, ...navn, passeringer }
      })
    send(res, 200, liste, undefined, req)
  })

  lukket('POST', '/api/events/:kode/lopsspor', async ({ req, res, params }) => {
    const eventId = krevId(params.kode)
    const url = new URL(req.url ?? '/', 'http://x')
    const filnavn = (url.searchParams.get('filnavn') ?? '').trim().slice(0, 200)
    if (!/\.(gpx|fit)$/i.test(filnavn)) {
      throw new HttpFeil(415, 'Bare GPX- og FIT-filer kan lastes opp.')
    }
    const oppgitt = Number(req.headers['content-length'])
    if (Number.isFinite(oppgitt) && oppgitt > MAKS_SPORFIL) {
      throw new HttpFeil(413, 'Fila er for stor.')
    }
    const data = new Uint8Array(await lesKropp(req, MAKS_SPORFIL))
    if (data.length === 0) throw new HttpFeil(400, 'Tom fil.')
    let punkter
    try {
      punkter = lesSporbytes(filnavn, data)
    } catch (feil) {
      throw new HttpFeil(422, feil instanceof Error ? feil.message : 'Fikk ikke lest fila.')
    }
    const navn = (url.searchParams.get('navn') ?? '').trim().slice(0, 80) || navnFraFil(filnavn)
    const info = løpsspor.lagre({ eventId, navn, kilde: 'fil', filnavn, punkter, original: data })
    send(res, 200, info)
  })

  lukket('GET', '/api/events/:kode/lopsspor/:id', ({ req, res, params, url }) => {
    const eventId = krevId(params.kode)
    const id = krevSporId(params.id)
    const lenke = gjestI(req)
    if (lenke) {
      const info = løpsspor.info(eventId, id)
      if (lenke.løpId === null || info?.løp !== lenke.løpId || info.skjult) {
        throw new HttpFeil(404, 'Fant ikke sporet.')
      }
    }
    const data = løpsspor.punkter(eventId, id)
    if (!data) throw new HttpFeil(404, 'Fant ikke sporet.')
    // Valgfri `etter` (ms): returner bare punktene som er kommet til etter
    // dette tidspunktet, så live-oppdatering slipper å hente hele sporet på nytt.
    const etterRå = url.searchParams.get('etter')
    if (etterRå !== null) {
      const etter = Number(etterRå)
      if (Number.isFinite(etter)) {
        const nye = pakkUt(data).filter((p) => p[2] > etter)
        send(res, 200, { punkter: tilBase64(pakk(nye)) }, undefined, req)
        return
      }
    }
    send(res, 200, { punkter: tilBase64(data) }, undefined, req)
  })

  /** Fila slik den ble lastet opp, eller en GPX av punktene, til Livelox. */
  lukket('GET', '/api/events/:kode/lopsspor/:id/fil', ({ res, params }) => {
    const eventId = krevId(params.kode)
    const id = krevSporId(params.id)
    const funnet = løpsspor.original(eventId, id)
    const pakket = løpsspor.punkter(eventId, id)
    if (!funnet || !pakket) throw new HttpFeil(404, 'Fant ikke sporet.')
    let data: Uint8Array
    let filnavn: string
    if (funnet.data && funnet.filnavn) {
      data = funnet.data
      filnavn = funnet.filnavn
    } else {
      data = new TextEncoder().encode(sporSomGpx(funnet.navn, pakkUt(pakket)))
      filnavn = `${funnet.navn}.gpx`
    }
    const gpx = /\.gpx$/i.test(filnavn)
    res.writeHead(200, {
      'content-type': gpx ? 'application/gpx+xml' : 'application/octet-stream',
      'content-length': data.length,
      'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(filnavn)}`,
      'x-content-type-options': 'nosniff',
    })
    res.end(data)
  })

  lukket('DELETE', '/api/events/:kode/lopsspor/:id', ({ res, params }) => {
    const eventId = krevId(params.kode)
    if (!løpsspor.slett(eventId, krevSporId(params.id))) throw new HttpFeil(404, 'Fant ikke sporet.')
    send(res, 200, { ok: true })
  })

  /**
   * Nytt navn på løperen bak et spor, gitt i avspillingen. Hører sporet til
   * et resultat i et klokkeløp, får resultatet det samme navnet.
   */
  lukket('PUT', '/api/events/:kode/lopsspor/:id/navn', async ({ req, res, params }) => {
    const eventId = krevId(params.kode)
    const id = krevSporId(params.id)
    const kropp = await lesJson<{ navn?: unknown }>(req, 1024)
    const navn = typeof kropp.navn === 'string' ? kropp.navn.trim().slice(0, 60) : ''
    if (!navn) throw new HttpFeil(400, 'Navnet mangler.')
    const info = løpsspor.giNavn(eventId, id, navn)
    if (!info) throw new HttpFeil(404, 'Fant ikke sporet.')
    if (info.løp && info.resultat) klokkeløp.giNavn(info.løp, info.resultat, navn)
    send(res, 200, info)
  })

  /** Skjuler et spor for alle, eller tar det fram igjen (`{ skjult: boolean }`). */
  lukket('PUT', '/api/events/:kode/lopsspor/:id/skjult', async ({ req, res, params }) => {
    const eventId = krevId(params.kode)
    const id = krevSporId(params.id)
    const kropp = await lesJson<{ skjult?: unknown }>(req, 1024)
    if (typeof kropp.skjult !== 'boolean') throw new HttpFeil(400, 'Mangler skjult.')
    const info = løpsspor.skjul(eventId, id, kropp.skjult)
    if (!info) throw new HttpFeil(404, 'Fant ikke sporet.')
    send(res, 200, info)
  })

  lukket(
    'PUT',
    '/api/events/:kode/posisjoner/:enhet',
    async ({ req, res, params }) => {
      const arrangement = krev(params.kode)
      if (!erGyldigEnhet(params.enhet)) {
        throw new HttpFeil(400, 'Ugyldig enhet.')
      }
      const melding = lesPosisjon(await lesJson<unknown>(req, 4 * 1024))
      if (!melding) throw new HttpFeil(400, 'Ugyldig posisjon.')
      posisjoner.sett(arrangement.id, params.enhet, melding, Date.now())
      send(res, 200, { ok: true })
    },
  )

  // --- Hvem som er inne ----------------------------------------------------
  //
  // Bare i minnet, som posisjonene. Livstegnet svarer med de andre, så det er
  // ett kall hvert tjuende sekund. Se `src/lib/tilstede.ts`.

  lukket(
    'PUT',
    '/api/events/:kode/tilstede/:enhet',
    async ({ req, res, params }) => {
      const arrangement = krev(params.kode)
      if (!erGyldigEnhet(params.enhet)) throw new HttpFeil(400, 'Ugyldig enhet.')
      const melding = lesTilstede(await lesJson<unknown>(req, 4 * 1024))
      if (!melding) throw new HttpFeil(400, 'Ugyldig melding.')
      // Kjenner serveren brukeren, er det navnet derfra som står.
      const hvem = spørrer(req).hvem
      if (hvem?.slag === 'bruker') melding.navn = hvem.bruker.navn
      const nå = Date.now()
      tilstede.sett(arrangement.id, params.enhet, melding, nå)
      send(res, 200, tilstede.hent(arrangement.id, nå, params.enhet))
    },
  )

  lukket('DELETE', '/api/events/:kode/posisjoner/:enhet', ({ res, params }) => {
    const arrangement = krev(params.kode)
    if (!erGyldigEnhet(params.enhet)) throw new HttpFeil(400, 'Ugyldig enhet.')
    posisjoner.fjern(arrangement.id, params.enhet)
    send(res, 200, { ok: true })
  })

  // --- Klokke --------------------------------------------------------------
  //
  // En Garmin-klokke når serveren gjennom Garmin Connect på telefonen, og ikke
  // appen. Se `klokke.ts` for hvorfor, og for hva som går fram og tilbake.

  /**
   * Engangskoden som kobler en klokke til arrangementet.
   *
   * Bak passordet som alt annet: det er en godkjent telefon som slipper klokka
   * inn, og klokka får aldri mer enn dette ene arrangementet.
   */
  lukket(
    'POST',
    '/api/events/:kode/klokke/koblingskode',
    async ({ req, res, params }) => {
      const arrangement = krev(params.kode)
      const kropp = await lesJson<{ navn?: unknown }>(req, MAKS_INNLOGGING)
      const navn =
        typeof kropp?.navn === 'string' ? kropp.navn.trim().slice(0, 60) : ''
      // Et navn må stå der: det er det som føres på postene klokka krysser av.
      send(
        res,
        201,
        klokkekoder.ny(arrangement.shareCode, navn || 'Klokke', (k) => klokkeløp.harKode(k)),
      )
    },
  )

  /** Posisjonene og trinnene, regnet ut av telefonen. Se src/lib/klokke.ts. */
  lukket(
    'PUT',
    '/api/events/:kode/klokke/oppsett',
    async ({ req, res, params }) => {
      const arrangement = krev(params.kode)
      const lest = lesKlokkeoppsett(await lesJson<unknown>(req))
      if (!lest) throw new HttpFeil(400, 'Ugyldig klokkeoppsett.')
      store.skrivKlokkeoppsett(arrangement.id, lest)
      send(res, 200, { punkter: lest.punkter.length })
    },
  )

  /**
   * Bytter engangskoden mot en klokkenøkkel.
   *
   * Åpen, for klokka har ikke noe å vise fram ennå — koden er adgangen. Seks
   * sifre er lite, så bremsen fra innloggingen står foran: ti forsøk per
   * avsender og hundre i alt i kvarteret, mot en kode som lever i ti minutter.
   */
  ruter.legg('POST', '/api/klokke/koble', async ({ req, res }) => {
    const avsender = klientadresse(req)
    const venteMs = portvakt.sperretI(avsender)
    if (venteMs > 0) {
      throw new HttpFeil(
        429,
        `For mange forsøk. Prøv igjen om ${Math.ceil(venteMs / 60000)} minutter.`,
        'for-mange-forsøk',
      )
    }

    const kropp = await lesJson<{ kode?: unknown; navn?: unknown }>(req, MAKS_INNLOGGING)
    // Klokka sender gjerne koden som et tall, og da er de ledende nullene
    // borte.
    const kode =
      typeof kropp?.kode === 'number'
        ? String(kropp.kode).padStart(6, '0')
        : typeof kropp?.kode === 'string'
          ? kropp.kode.trim()
          : ''

    // Koden til et klokkeløp: mange bruker den samme, og den brukes ikke opp.
    // Klokka får en nøkkel til løpet og en løper-id, og navnet den har fra
    // innstillingene på klokka eller Garmin Connect. Se `klokkelop.ts`.
    const løp = klokkeløp.åpentMedKode(kode)
    if (løp) {
      if (klokkeløp.antallFraKlokka(løp.id) >= MAKS_KLOKKER_PER_LØP) {
        throw new HttpFeil(409, 'Løpet er fullt.', 'fullt')
      }
      const navn =
        typeof kropp?.navn === 'string' && kropp.navn.trim()
          ? kropp.navn.trim().slice(0, 60)
          : 'Løper'
      const løper = randomUUID().replace(/-/g, '').slice(0, 16)
      const dato = new Date(løp.opprettet).toLocaleDateString('nb-NO', {
        timeZone: 'Europe/Oslo',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
      send(res, 200, {
        lop: 1,
        nokkel: portvakt.nyLøpsnøkkel(løp.id, løper, navn),
        tittel: løp.tittel,
        dato,
      })
      return
    }

    const kobling = klokkekoder.løsInn(kode)
    const arrangement = kobling ? store.finnArrangement(kobling.shareCode) : null
    if (!kobling || !arrangement) {
      portvakt.registrerFeil(avsender)
      throw new HttpFeil(
        401,
        'Ukjent kode. Lag en ny i appen.',
        'ukjent-kode',
      )
    }

    // `nokkel` uten «ø»: svaret leses av Monkey C, og et feltnavn i ren ASCII
    // er ett sted mindre der tegnsett kan gå galt. `eid` identifiserer
    // arrangementet entydig, så klokka ikke gjetter ut fra tittelen om den
    // fortsatt er på samme løp.
    send(res, 200, {
      nokkel: portvakt.nyKlokkenøkkel(kobling.shareCode, kobling.navn),
      tittel: arrangement.title,
      eid: arrangement.id,
    })
  })

  /**
   * Kartbildene rundt postene, tegnet av telefonen. Se src/lib/klokkekart.ts.
   *
   * Kroppen er `{ kart, bilder: { [postId]: base64-PNG } }`, og erstatter hele
   * settet: bildene hører til avbildningen de ble tegnet med.
   */
  lukket(
    'PUT',
    '/api/events/:kode/klokke/kart',
    async ({ req, res, params }) => {
      const arrangement = krev(params.kode)
      const kropp = await lesJson<{ kart?: unknown; bilder?: unknown }>(req)
      const kart = lesKlokkekart(kropp.kart)
      if (!kart || !kropp.bilder || typeof kropp.bilder !== 'object') {
        throw new HttpFeil(400, 'Ugyldig klokkekart.')
      }
      const bilder = lesKartbilder(kropp.bilder)
      // Det store settet er lastet opp på forhånd, se under. Mangler det et
      // bilde, får klokkene det vanlige settet framfor et kart med hull.
      if (kart.stor) {
        const harStort = store.storeKlokkebilder(arrangement.id, kart.v)
        if (![...bilder.keys()].every((id) => harStort.has(id))) delete kart.stor
      }
      // Kartflisene likeså: bare et helt sett (se under) kommer med.
      if (kart.fv && !store.harKlokkefliser(arrangement.id, kart.fv)) {
        delete kart.fv
        delete kart.fl
      }
      store.skrivKlokkekart(arrangement.id, kart, bilder)
      send(res, 200, {
        bilder: bilder.size,
        ...(kart.stor ? { stor: true } : {}),
        ...(kart.fv ? { fliser: true } : {}),
      })
    },
  )

  /**
   * Merket til kartet serveren har, og om det store bildesettet er med.
   * Telefonen spør før den tegner, så den ikke tegner og laster opp bildene
   * den selv eller en annen på laget alt har sendt.
   */
  lukket('GET', '/api/events/:kode/klokke/kart', ({ res, params }) => {
    const arrangement = krev(params.kode)
    const kart = store.hentKlokkekart(arrangement.id)
    send(res, 200, { v: kart?.v ?? null, stor: Boolean(kart?.stor), ...(kart?.fv ? { fv: kart.fv } : {}) })
  })

  /**
   * Kartflisene, se `FLIS_PIKSLER` i src/lib/klokkekart.ts. Kroppen er
   * `{ fv, fliser: { "i_j": base64-PNG }, antall? }`, noen fliser om gangen,
   * og sendes før kartet med `fv`. Den siste porsjonen har `antall`, og først
   * da er settet helt og kan tas i bruk.
   */
  lukket(
    'PUT',
    '/api/events/:kode/klokke/kart/fliser',
    async ({ req, res, params }) => {
      const arrangement = krev(params.kode)
      const kropp = await lesJson<{ fv?: unknown; fliser?: unknown; antall?: unknown }>(req)
      if (typeof kropp.fv !== 'string' || !/^[\w-]{1,40}$/.test(kropp.fv)) {
        throw new HttpFeil(400, 'Ugyldige kartfliser.')
      }
      if (!kropp.fliser || typeof kropp.fliser !== 'object') {
        throw new HttpFeil(400, 'Ugyldige kartfliser.')
      }
      const antall = kropp.antall
      if (
        antall !== undefined &&
        (typeof antall !== 'number' || !Number.isInteger(antall) || antall < 0 || antall > MAKS_FLISER)
      ) {
        throw new HttpFeil(400, 'Ugyldig antall kartfliser.')
      }
      const fliser = lesKartbilder(kropp.fliser)
      if (![...fliser.keys()].every((id) => lesFlisId(id))) {
        throw new HttpFeil(400, 'Ugyldig navn på en kartflis.')
      }
      store.skrivKlokkefliser(arrangement.id, kropp.fv, fliser, antall as number | undefined)
      send(res, 200, { fliser: fliser.size })
    },
  )

  /**
   * Det store bildesettet, se `STOR_FAKTOR` i src/lib/klokkekart.ts. Kroppen
   * er `{ v, bilder }`, noen bilder om gangen, og sendes før kartet med merket
   * `v`: bildene venter til kartet kommer og sier at de finnes.
   */
  lukket(
    'PUT',
    '/api/events/:kode/klokke/kart/stor',
    async ({ req, res, params }) => {
      const arrangement = krev(params.kode)
      const kropp = await lesJson<{ v?: unknown; bilder?: unknown }>(req)
      if (typeof kropp.v !== 'string' || !/^[\w-]{1,40}$/.test(kropp.v)) {
        throw new HttpFeil(400, 'Ugyldig klokkekart.')
      }
      if (!kropp.bilder || typeof kropp.bilder !== 'object') {
        throw new HttpFeil(400, 'Ugyldig klokkekart.')
      }
      const bilder = lesKartbilder(kropp.bilder)
      store.skrivStoreKlokkebilder(arrangement.id, kropp.v, bilder)
      send(res, 200, { bilder: bilder.size })
    },
  )

  /**
   * Legger en rute bare en koblet klokke slipper til, og gir handleren
   * arrangementet nøkkelen gjelder.
   */
  const forKlokke = (
    metode: string,
    mønster: string,
    handler: (
      ctx: Parameters<Handler>[0],
      arrangement: DelingsArrangement,
      navn: string,
    ) => Promise<void> | void,
  ) => {
    ruter.legg(metode, mønster, async (ctx) => {
      // Klokka viser ingen feil på skjermen, så loggen er eneste sted å se
      // hvordan det går: bildene alltid, de andre rutene bare når de feiler.
      // Nøkkelen står i en header og kommer aldri hit.
      const bilde = mønster.startsWith('/api/klokke/bilde')
      const sti = (ctx.req.url ?? '').split('?')[0]
      try {
        const klokke = portvakt.klokkeFor(ctx.req)
        if (!klokke) {
          throw new HttpFeil(
            401,
            'Klokka er ikke koblet. Lag en kode i appen.',
            'ikke-koblet',
          )
        }
        await handler(ctx, krev(klokke.shareCode), klokke.navn)
        if (bilde) console.log(`[klokke] ${metode} ${sti} ${ctx.res.statusCode}`)
      } catch (feil) {
        const kode = feil instanceof HttpFeil ? `${feil.status} ${feil.kode ?? ''}`.trim() : 'feil'
        console.log(`[klokke] ${metode} ${sti} ${kode}`)
        throw feil
      }
    })
  }

  /**
   * Postene med posisjon og status, slik de står nå.
   *
   * Klokka spør hvert halve minutt, for ingen kan si fra til den. `?m=` med
   * merket fra forrige svar gjør spørsmålet billig: er ingenting endret,
   * kommer bare merket tilbake. Sender klokka også `?gm=` (geometrimerket) og
   * bare statuser er endret, sendes en kompakt statusstreng framfor hele
   * postlista. Alt går over Bluetooth gjennom telefonen, og der er hver
   * kilobyte tid og batteri.
   *
   * Sender klokka også `lat` og `lon` (når brukeren har slått på posisjonsdeling
   * på klokka), registreres posisjonen i `posisjoner` i samme kall.
   */
  forKlokke('GET', '/api/klokke/pakke', ({ res, url }, arrangement, navn) => {
    const latRå = url.searchParams.get('lat')
    const lonRå = url.searchParams.get('lon')
    if (latRå !== null && lonRå !== null) {
      const lat = Number(latRå)
      const lon = Number(lonRå)
      const acc = Number(url.searchParams.get('acc') ?? '15')
      if (
        Number.isFinite(lat) &&
        Math.abs(lat) <= 90 &&
        Number.isFinite(lon) &&
        Math.abs(lon) <= 180
      ) {
        const enhet = `klokke-${createHash('sha256').update(navn).digest('hex').slice(0, 12)}`
        const sporRå = url.searchParams.get('spor')
        const spor = lesKlokkespor(sporRå, Date.now())
        if (spor.length > 0) posisjoner.leggTilSpor(arrangement.id, enhet, { navn }, spor)
        posisjoner.sett(
          arrangement.id,
          enhet,
          {
            navn,
            lat,
            lon,
            nøyaktighet: Number.isFinite(acc) && acc >= 0 ? Math.round(acc) : 15,
          },
          Date.now(),
          sporRå === null,
        )
      }
    }

    const tilstand = [
      store.merke(arrangement.id, 'event'),
      store.merke(arrangement.id, 'status'),
      store.merke(arrangement.id, 'klokke'),
      store.merke(arrangement.id, 'revisions'),
      store.merke(arrangement.id, 'oppgaver'),
    ].join('|')
    const cacheNøkkel = `${arrangement.id}\n${navn}`
    let post = klokkepakkeCache.get(cacheNøkkel)
    if (!post || post.tilstand !== tilstand) {
      const revisjon = arrangement.courseRevId
        ? store.finnRevisjon(arrangement.courseRevId)
        : null
      if (!revisjon || revisjon.kind !== 'løype') {
        throw new HttpFeil(404, 'Arrangementet har ingen løyper ennå.', 'ingen-løype')
      }
      const klokkeoppsett = store.hentKlokkeoppsett(arrangement.id)
      if (!klokkeoppsett || klokkeoppsett.punkter.length === 0) {
        throw new HttpFeil(
          404,
          'Postene mangler posisjon. Åpne arrangementet i appen på telefonen.',
          'ingen-posisjoner',
        )
      }
      const pakke = byggKlokkepakke(
        arrangement.title,
        revisjon,
        store.hentStatuser(arrangement.id),
        klokkeoppsett,
        navn,
        store.hentKlokkekart(arrangement.id),
        store.hentOppgaver(arrangement.id),
      )
      post = { tilstand, pakke }
      settLru(klokkepakkeCache, cacheNøkkel, post)
    }

    const { pakke } = post
    if (url.searchParams.get('m') === pakke.m) {
      send(res, 200, { m: pakke.m, uendret: true })
      return
    }
    if (url.searchParams.get('gm') === pakke.gm) {
      post.delta ??= byggKlokkedelta(pakke)
      send(res, 200, post.delta)
      return
    }
    send(res, 200, pakke)
  })

  /**
   * Kartbildet rundt én post, som fargeløp klokka tegner selv, i biter på
   * `RADER_PER_DEL` rader: `/api/klokke/bilde/<versjon>/<post-id i heks>/<første rad>`,
   * eller så mange klokka ber om med `/<antall>` til slutt (høyst
   * `MAKS_RADER_PER_DEL`). `?side=<piksler>` gir bare midten av bildet, og
   * `?farger=4` fire farger med paletten i `p` (klokker med lite minne).
   * `?lop=1` sier at klokka tegner etter antall fargeløp, så biten bare
   * begrenses av størrelsen.
   * Se klokkebilde.ts for hvorfor det ikke sendes som PNG. Et helt bilde er
   * over 40 kB, mer enn klokka tar imot i ett svar (-402).
   *
   * Versjonen står i stien, så et svar kan lagres så lenge noen vil: et nytt
   * kart har en ny adresse.
   */
  const klokkebilde = (
    ctx: Parameters<Handler>[0],
    arrangement: DelingsArrangement,
  ) => {
    const { params, url } = ctx
    const kart = store.hentKlokkekart(arrangement.id)
    if (!kart || kart.v !== params.v) {
      throw new HttpFeil(404, 'Kartet er tegnet på nytt.', 'nytt-kart')
    }
    const h = params.h ?? ''
    const id = /^(?:[0-9a-f]{2})+$/i.test(h) ? Buffer.from(h, 'hex').toString('utf8') : ''
    const stor = url.searchParams.get('stor') === '1'
    if (stor && !kart.stor) throw new HttpFeil(404, 'Kartet har ikke store bilder.', 'uten-bilde')
    if (!id) throw new HttpFeil(404, 'Posten har ikke noe kartbilde.', 'uten-bilde')
    sendKlokkebit(ctx, `${arrangement.id}:${store.merke(arrangement.id, 'klokke')}:${kart.v}:${id}:${stor ? 1 : 0}`, () => {
      const png = stor
        ? store.hentStortKlokkebilde(arrangement.id, kart.v, id)
        : store.hentKlokkebilde(arrangement.id, id)
      if (!png) throw new HttpFeil(404, 'Posten har ikke noe kartbilde.', 'uten-bilde')
      return png
    })
  }

  /**
   * Én bit av et bilde til klokka, som fargeløp: raden `params.fra` og så
   * mange som `params.n` sier (se `klokkebilde`). `nøkkel` er bildet i
   * hurtigbufferen, og `hentPng` gir bildet når det ikke ligger der.
   */
  const sendKlokkebit = (
    { res, params, url }: Parameters<Handler>[0],
    nøkkel: string,
    hentPng: () => Buffer,
  ) => {
    const fra = Number(params.fra ?? 0)
    if (!Number.isInteger(fra) || fra < 0) {
      throw new HttpFeil(400, 'Ugyldig rad.')
    }
    const antall = params.n === undefined ? RADER_PER_DEL : Number(params.n)
    if (!Number.isInteger(antall) || antall < 1 || antall > MAKS_RADER_PER_DEL) {
      throw new HttpFeil(400, 'Ugyldig antall rader.')
    }
    const sideRå = url.searchParams.get('side')
    const side = sideRå === null ? undefined : Number(sideRå)
    if (side !== undefined && (!Number.isInteger(side) || side < 1 || side > 1000)) {
      throw new HttpFeil(400, 'Ugyldig side.')
    }
    const fireFarger = url.searchParams.get('farger') === '4'
    const bildeNøkkel = `${nøkkel}:${side ?? ''}:${fireFarger ? 1 : 0}`
    let rader = klokkebildeCache.get(bildeNøkkel)
    if (!rader) {
      const piksler = lesPng(hentPng())
      if (!piksler) throw new HttpFeil(404, 'Bildet kan ikke leses.', 'uten-bilde')
      rader = tilKlokkerader(piksler, { side, fireFarger })
      settLru(klokkebildeCache, bildeNøkkel, rader)
    }
    const { w, r, p } = rader
    if (fra >= r.length) throw new HttpFeil(400, 'Ugyldig rad.')
    const kropp = JSON.stringify({
      w,
      h: r.length,
      f: fra,
      // En eldre klokke tegner et fast antall rader per tikk, så et detaljert
      // kart får færre rader per bit, og vakthunden stopper den ikke (se
      // `raderIDelen`). En nyere fordeler tegningen selv (`?lop=1`).
      r: r.slice(
        fra,
        fra +
          (url.searchParams.get('lop') === '1'
            ? raderEtterStørrelse(r, fra, antall)
            : raderIDelen(r, fra, antall)),
      ),
      ...(p ? { p } : {}),
    })
    res.writeHead(200, {
      'content-type': 'application/json; charset=utf-8',
      'content-length': Buffer.byteLength(kropp),
      'cache-control': 'private, max-age=31536000, immutable',
    })
    res.end(kropp)
  }

  /**
   * Kartflis `i_j` i settet med merket `fv`, i biter som bildene over:
   * `/api/klokke/flis/<fv>/<i_j>/<første rad>/<antall>`. En flis som ikke
   * finnes, er tom (hvit) — eller settet er byttet, og da har pakka et nytt
   * merke.
   */
  const klokkeflis = (ctx: Parameters<Handler>[0], eventId: string) => {
    const { params } = ctx
    const kart = store.hentKlokkekart(eventId)
    const fv = params.fv ?? ''
    const flis = params.flis ?? ''
    if (!kart?.fv || kart.fv !== fv) {
      throw new HttpFeil(404, 'Kartflisene er tegnet på nytt.', 'nytt-kart')
    }
    if (!lesFlisId(flis)) throw new HttpFeil(400, 'Ugyldig kartflis.')
    sendKlokkebit(ctx, `${eventId}:flis:${fv}:${flis}`, () => {
      const png = store.hentKlokkeflis(eventId, fv, flis)
      if (!png) throw new HttpFeil(404, 'Flisa er tom.', 'tom-flis')
      return png
    })
  }
  forKlokke('GET', '/api/klokke/bilde/:v/:h', klokkebilde)
  forKlokke('GET', '/api/klokke/bilde/:v/:h/:fra', klokkebilde)
  forKlokke('GET', '/api/klokke/bilde/:v/:h/:fra/:n', klokkebilde)
  forKlokke('GET', '/api/klokke/flis/:fv/:flis/:fra/:n', (ctx, arrangement) =>
    klokkeflis(ctx, arrangement.id),
  )

  /**
   * Avkryssingene fra klokka, som `{ meldinger: [...] }`.
   *
   * De blir til vanlige statuser og går samme vei som fra en telefon — samme
   * fletting, samme varsel. En klokke som har stått uten dekning i timevis,
   * sender hele køen når den får kontakt, og da er det tidspunktet i hver
   * melding som avgjør, ikke når den kom fram.
   */
  forKlokke('POST', '/api/klokke/status', async ({ req, res }, arrangement, navn) => {
    // Lista ligger i `meldinger`: Connect IQ kan bare sende et oppslag som
    // det ytterste i en JSON-kropp, ikke en liste.
    const kropp = await lesJson<{ meldinger?: unknown }>(req, 64 * 1024)
    const meldinger = lesKlokkemeldinger(kropp?.meldinger)
    if (!meldinger) throw new HttpFeil(400, 'Forventet en liste i «meldinger».')

    const klokkeoppsett = store.hentKlokkeoppsett(arrangement.id)
    const oppgaver = store.hentOppgaver(arrangement.id)
    const steg = klokkeoppsett?.steg ?? aktiveSteg(undefined)
    const statuser = new Map(
      store.hentStatuser(arrangement.id).map((s) => [s.controlId, s]),
    )
    // I rekkefølgen de skjedde: to meldinger om samme post skal bygge på
    // hverandre, og køen på klokka kan ha kommet i ulage.
    const nye: ControlStatus[] = []
    for (const melding of [...meldinger].sort((a, b) => a.t - b.t)) {
      const status = statusFraKlokke(
        statuser.get(melding.id),
        melding,
        navn,
        steg,
        oppgaver,
      )
      statuser.set(melding.id, status)
      nye.push(status)
    }

    const skrevet = store.skrivStatuser(arrangement.id, nye)
    if (skrevet > 0) oppsett.varsleStatus?.(arrangement.id)

    // Punktene markert på klokka ligger i samme kø, og blir kommentarer.
    // Mangler det postposisjoner å stedfeste dem med, kvitteres de likevel:
    // klokka kan ikke gjøre noe bedre med dem ved å sende dem om igjen.
    const merker = lesKlokkemerker(kropp?.meldinger)
    let kommentarer = 0
    if (merker.length > 0) {
      const revisjon = arrangement.courseRevId
        ? store.finnRevisjon(arrangement.courseRevId)
        : null
      const nyeKommentarer =
        revisjon?.kind === 'løype' && klokkeoppsett
          ? kommentarerFraKlokke(
              merker,
              revisjon,
              klokkeoppsett,
              [...statuser.values()],
              navn,
              arrangement.id,
            ).map((k) =>
              arrangement.mapRevId ? { ...k, kartRevisionId: arrangement.mapRevId } : k,
            )
          : []
      if (nyeKommentarer.length < merker.length) {
        console.log(`[klokke] ${merker.length - nyeKommentarer.length} markering(er) uten stedfesting`)
      }
      kommentarer = store.skrivAnnotasjoner(arrangement.id, nyeKommentarer)
    }
    send(res, 200, { written: skrevet, ...(merker.length > 0 ? { kommentarer } : {}) })
  })

  // --- Klokkeløp ----------------------------------------------------------
  //
  // Å løpe en løype med klokka, som stempler postene selv. Se
  // `src/lib/klokkelop.ts` og `klokkelop.ts`.

  lukket('GET', '/api/events/:kode/klokkelop', ({ res, params }) => {
    send(res, 200, klokkeløp.liste(krevId(params.kode)))
  })

  lukket('POST', '/api/events/:kode/klokkelop', async ({ req, res, params }) => {
    const id = krevId(params.kode)
    const nytt = lesNyttløp(await lesJson<unknown>(req))
    if (!nytt) throw new HttpFeil(400, 'Ugyldig løp. Velg minst én løype med poster.')
    send(res, 201, klokkeløp.opprett(id, nytt, (k) => klokkekoder.har(k)))
  })

  lukket('DELETE', '/api/events/:kode/klokkelop/:id', ({ res, params }) => {
    if (!klokkeløp.slett(krevId(params.kode), params.id)) throw new HttpFeil(404, 'Ukjent løp.')
    løpsspor.slettForLøp(params.id)
    gjester.slettForLøp(params.id)
    send(res, 200, { ok: true })
  })

  /** Flytter tidspunktet kartet og sporene kan ses fra: `{ visningFra }`, ms eller `null`. */
  lukket('PATCH', '/api/events/:kode/klokkelop/:id', async ({ req, res, params }) => {
    const kropp = await lesJson<{ visningFra?: unknown; opplasting?: unknown; offentlig?: unknown }>(req, 4 * 1024)
    const eventId = krevId(params.kode)
    if (!kropp || typeof kropp !== 'object') throw new HttpFeil(400, 'Ugyldig endring.')
    // Hvert felt for seg; et kall kan endre ett eller flere.
    const nøkler = ['visningFra', 'opplasting', 'offentlig'].filter((k) => k in kropp)
    if (nøkler.length === 0) throw new HttpFeil(400, 'Ugyldig endring.')
    let løp: ReturnType<Klokkeløplager['settVisningFra']> = null
    if ('opplasting' in kropp) {
      const opplasting = lesOpplasting(kropp.opplasting)
      if (!opplasting) throw new HttpFeil(400, 'Ukjent valg for opplasting.')
      løp = klokkeløp.settOpplasting(eventId, params.id, opplasting)
    }
    if ('offentlig' in kropp) {
      if (typeof kropp.offentlig !== 'boolean') throw new HttpFeil(400, 'Ugyldig valg for offentlig.')
      løp = klokkeløp.settOffentlig(eventId, params.id, kropp.offentlig)
    }
    if ('visningFra' in kropp) {
      const visningFra = lesVisningFra(kropp.visningFra)
      if (visningFra === undefined) throw new HttpFeil(400, 'Ugyldig tidspunkt.')
      løp = klokkeløp.settVisningFra(eventId, params.id, visningFra)
    }
    if (!løp) throw new HttpFeil(404, 'Ukjent løp.')
    send(res, 200, løp)
  })

  /**
   * Løpet i Eventor arrangørsystemet har for arrangementet: `{ eventorId, url,
   * løp, dato }`, `{ feil }` når det mangler noe der, eller `null` når
   * serveren ikke er koblet til arrangørsystemet. Til dialogen, før brikketidene
   * hentes.
   */
  lukket('GET', '/api/events/:kode/klokkelop/arrangor', async ({ res, params }) => {
    const eventId = krevId(params.kode)
    send(res, 200, oppsett.arrangørløp ? await oppsett.arrangørløp(eventId) : null)
  })

  /**
   * Henter brikketidene fra Eventor inn i løpet: `{ eventorId }` (lenka til
   * løpet i Eventor, eller `null` for det som er koblet i arrangørsystemet) setter
   * kilden først, når den er med. Svarer med løpet og resultatene.
   */
  lukket('POST', '/api/events/:kode/klokkelop/:id/brikketider', async ({ req, res, params }) => {
    const eventId = krevId(params.kode)
    const kropp = await lesJson<{ eventorId?: unknown } | null>(req, 4 * 1024)
    let løp = klokkeløp.finn(params.id)
    if (!løp || løp.eventId !== eventId) throw new HttpFeil(404, 'Ukjent løp.')
    if (kropp && typeof kropp === 'object' && 'eventorId' in kropp) {
      const tom = kropp.eventorId === null || (typeof kropp.eventorId === 'string' && !kropp.eventorId.trim())
      const ny = tom ? null : lesEventorId(kropp.eventorId)
      if (!tom && !ny) throw new HttpFeil(400, 'Fant ikke løpet i lenka. Lim inn lenka til løpet i Eventor.')
      klokkeløp.settEventorId(eventId, løp.id, ny)
      løp = klokkeløp.finn(løp.id)!
    }
    if (!oppsett.brikketider) {
      throw new HttpFeil(
        501,
        medArrangør
          ? 'Serveren er ikke koblet til Eventor eller arrangørsystemet (EVENTOR_API_KEY, eller VARSEL_URL med VARSEL_HEMMELIGHET).'
          : 'Serveren er ikke koblet til Eventor (EVENTOR_API_KEY).',
        'ingen-eventor',
      )
    }
    let liste: Awaited<ReturnType<NonNullable<typeof oppsett.brikketider>>>
    try {
      liste = await oppsett.brikketider(eventId, løp.eventorId ?? null)
    } catch (feil) {
      if (feil instanceof IkkeKoblet) throw new HttpFeil(400, feil.message, 'ikke-koblet')
      if (feil instanceof EventorNede) throw new HttpFeil(502, feil.message)
      throw feil
    }
    let løpere: ReturnType<typeof lesResultatliste>
    try {
      løpere = lesResultatliste(liste.xml)
    } catch {
      throw new HttpFeil(502, 'Eventor ga ingen resultatliste for løpet. Er resultatene lagt ut?')
    }
    const nå = Date.now()
    const dato = liste.dato ?? store.finnArrangementPåId(eventId)?.eventDate ?? null
    const { resultater, utenLøype } = brikkeresultater(løp.løyper, løpere, { dato, nå })
    klokkeløp.settBrikketider(løp.id, resultater, {
      hentet: nå,
      kilde: liste.kilde,
      eventorId: liste.eventorId,
      antall: resultater.length,
      utenLøype,
    })
    send(res, 200, klokkeløp.liste(eventId).find((l) => l.id === løp!.id))
  })

  /** Legger en rute bare en klokke med nøkkel til et klokkeløp slipper til. */
  const forLøp = (
    metode: string,
    mønster: string,
    handler: (
      ctx: Parameters<Handler>[0],
      løp: NonNullable<ReturnType<Klokkeløplager['finn']>>,
      løper: { løper: string; navn: string },
    ) => Promise<void> | void,
  ) => {
    ruter.legg(metode, mønster, async (ctx) => {
      const sti = (ctx.req.url ?? '').split('?')[0]
      try {
        const nøkkel = portvakt.løpFor(ctx.req)
        const løp = nøkkel ? klokkeløp.finn(nøkkel.løpId) : null
        if (!nøkkel || !løp) {
          throw new HttpFeil(401, 'Løpet finnes ikke lenger.', 'ukjent-løp')
        }
        await handler(ctx, løp, nøkkel)
      } catch (feil) {
        const kode = feil instanceof HttpFeil ? `${feil.status} ${feil.kode ?? ''}`.trim() : 'feil'
        console.log(`[klokkeløp] ${metode} ${sti} ${kode}`)
        throw feil
      }
    })
  }

  /** Løypene i løpet, uten postene: klokka viser dem som en liste. */
  forLøp('GET', '/api/klokke/lop', ({ res }, løp) => {
    send(res, 200, klokkeløpsoversikt(løp, instansnavn, store.hentKlokkekart(løp.eventId)))
  })

  /** Kartflisene til arrangementet løpet hører til, se `klokkeflis`. */
  forLøp('GET', '/api/klokke/lop/flis/:fv/:flis/:fra/:n', (ctx, løp) => {
    klokkeflis(ctx, løp.eventId)
  })

  /** Postene i én løype, etter plassen i lista. */
  forLøp('GET', '/api/klokke/lop/:n', ({ res, params }, løp) => {
    const løype = klokkeløype(løp, Number(params.n))
    if (!løype) throw new HttpFeil(404, 'Ukjent løype.', 'ukjent-løype')
    send(res, 200, løype)
  })

  /**
   * Løpet slik klokka har det: start og tidene så langt. Sendes ved start,
   * etter hver post og i mål, hver gang med alt, så det siste vinner. Svaret
   * har plassen i løypa når løperen er i mål: `pl`, `av` og `bak` (sekunder).
   */
  forLøp('POST', '/api/klokke/lop', async ({ req, res }, løp, { løper, navn }) => {
    const melding = lesLøpsmelding(await lesJson<unknown>(req, 16 * 1024), (n) => {
      const løype = løp.løyper[n]
      return løype ? stemplingsposter(løype).length : null
    })
    if (!melding) throw new HttpFeil(400, 'Ugyldig resultat.')
    if (
      !klokkeløp.resultat(løp.id, resultatId(løper, melding.n)) &&
      klokkeløp.antallFraKlokka(løp.id) >= MAKS_KLOKKER_PER_LØP
    ) {
      throw new HttpFeil(409, 'Løpet er fullt.', 'fullt')
    }
    // Løperen kan ha satt eller rettet navnet på klokka etter kobling.
    const effektivtNavn = melding.navn ?? navn
    const resultat = klokkeløp.meld(løp, løper, effektivtNavn, melding)
    if (!resultat) throw new HttpFeil(400, 'Ugyldig resultat.')
    const plass = plassering(
      iSammeKlasse(klokkeløp.resultater(løp.id), resultat),
      resultat.id,
      løp.løyper[melding.l],
    )
    // I en poengløype også poengene (`pp`) og hvor mange bak vinneren (`pb`).
    send(
      res,
      200,
      plass
        ? {
            ok: 1,
            pl: plass.plass,
            av: plass.av,
            bak: plass.bak,
            ...(plass.poeng !== undefined ? { pp: plass.poeng, pb: plass.poengbak ?? 0 } : {}),
          }
        : { ok: 1 },
    )
  })

  /**
   * Strekktidene klokka viser etter løpet, for forsøket `n`: tidene flyttet
   * dit sporet var nærmest postene, hvor langt bak den beste og plassen på
   * hvert strekk, og plassen i klassen (`klokkestrekk`). Klokka spør når
   * tidene og sporet er sendt, og når strekktidene åpnes.
   */
  forLøp('GET', '/api/klokke/lop/strekk/:n', ({ res, params }, løp, { løper }) => {
    const n = Number(params.n)
    if (!Number.isInteger(n) || n < 0) throw new HttpFeil(400, 'Ugyldig forsøk.')
    const id = resultatId(løper, n)
    const resultater = klokkeløp.resultater(løp.id)
    const eget = resultater.find((r) => r.id === id)
    const løype = eget ? løp.løyper.find((l) => l.id === eget.løype) : undefined
    if (!eget || !løype) throw new HttpFeil(404, 'Fant ikke resultatet.', 'ukjent-resultat')
    const strekk = klokkestrekk(resultater, id, løype, løp.radius, (r) => løpsspor.forResultat(løp.id, r.id))
    if (!strekk) throw new HttpFeil(404, 'Fant ikke resultatet.', 'ukjent-resultat')
    send(res, 200, strekk)
  })

  /**
   * En bit av sporet klokka har tatt opp i løpet, se klokke/source/Lopsspor.mc.
   * Bitene kan komme lenge etter løpet, i hvilken som helst rekkefølge og
   * kanskje to ganger: de flettes inn på tid i sporet til resultatet.
   */
  forLøp('POST', '/api/klokke/lop/spor', async ({ req, res }, løp, { løper, navn }) => {
    const rå = await lesJson<Record<string, unknown>>(req, MAKS_KLOKKEBIT + 1024)
    const bit = lesKlokkebit(rå)
    if (!bit) throw new HttpFeil(400, 'Ugyldig spor.')
    const resultat = resultatId(løper, bit.n)
    if (!løpsspor.harSpor(løp.id, resultat) && løpsspor.antallILøpet(løp.id) >= MAKS_KLOKKER_PER_LØP + MAKS_FILER_PER_LØP) {
      throw new HttpFeil(409, 'Løpet er fullt.', 'fullt')
    }
    const effektivtNavn =
      typeof rå.navn === 'string' && rå.navn.trim() ? rå.navn.trim().slice(0, 60) : navn
    løpsspor.leggTilFraKlokke({
      eventId: løp.eventId,
      løpId: løp.id,
      resultat,
      navn: effektivtNavn,
      punkter: bit.punkter,
    })
    send(res, 200, { ok: 1 })
  })

  /**
   * Løpet med koden for en åpen rute på resultatsida, med bremsen fra
   * innloggingen foran, som ved koblingen: koden er adgangen.
   */
  const løpForResultatside = (req: import('node:http').IncomingMessage, kode: string) => {
    const avsender = klientadresse(req)
    const venteMs = portvakt.sperretI(avsender)
    if (venteMs > 0) {
      throw new HttpFeil(429, `For mange forsøk. Prøv igjen om ${Math.ceil(venteMs / 60000)} minutter.`, 'for-mange-forsøk')
    }
    const løp = klokkeløp.medKode(kode)
    if (!løp) {
      portvakt.registrerFeil(avsender)
      throw new HttpFeil(404, 'Fant ikke løpet.', 'ukjent-løp')
    }
    return løp
  }

  // --- Hvem som kan laste opp spor på resultatsida ---
  //
  // Verten velger per løp (`Klokkeløp.opplasting`). De som er logget inn i
  // appen, slipper alltid til. Med `eventor` slipper også Eventor-brukere fra
  // andre klubber til: de logges ikke inn i appen, men får en kapsel som bare
  // gjelder opplastingen (`OPPLASTER_COOKIE`), holdt i minnet her.
  const OPPLASTER_COOKIE = 'lopsopplaster'
  const OPPLASTER_LEVETID_MS = 12 * 60 * 60 * 1000
  const eventoropplastere = new Map<string, { navn: string; utløper: number }>()
  const eventoropplaster = (req: import('node:http').IncomingMessage) => {
    const nøkkel = lesCookie(req.headers.cookie, OPPLASTER_COOKIE)
    const funnet = nøkkel ? eventoropplastere.get(nøkkel) : undefined
    return funnet && funnet.utløper > Date.now() ? funnet : null
  }
  const eventorForLøp = (løp: Klokkeløp) => løp.opplasting === 'eventor' && Boolean(oppsett.eventorperson)

  /** Den som kan laste opp i løpet, med navnet som føres på resultatet; `null`: ingen. */
  const opplasterI = (
    req: import('node:http').IncomingMessage,
    løp: Klokkeløp,
  ): { lastetOppAv?: string } | null => {
    const hvem = adgang.hvem(req)
    if (hvem?.slag === 'bruker') return { lastetOppAv: hvem.bruker.navn }
    if (hvem?.slag === 'felles') return {}
    if (løp.opplasting === 'alle') return {}
    if (eventorForLøp(løp)) {
      const person = eventoropplaster(req)
      if (person) return { lastetOppAv: `${person.navn} (Eventor)` }
    }
    return null
  }

  /**
   * Logger en Eventor-bruker fra hvilken som helst klubb inn til
   * opplastingen i et løp som slipper alle med Eventor til. Gir ingen tilgang
   * til appen: kapselen gjelder bare `/api/lop`, og bare så lenge løpet
   * slipper Eventor til.
   */
  ruter.legg('POST', '/api/lop/:kode/eventor', async ({ req, res, params }) => {
    const løp = løpForResultatside(req, params.kode)
    if (!eventorForLøp(løp) || !oppsett.eventorperson) {
      throw new HttpFeil(403, 'Løpet tar ikke imot spor fra Eventor-brukere.', 'ikke-eventor')
    }
    const kropp = await lesJson<{ brukernavn?: unknown; passord?: unknown }>(req, MAKS_INNLOGGING)
    const brukernavn = typeof kropp?.brukernavn === 'string' ? kropp.brukernavn.trim() : ''
    const passord = typeof kropp?.passord === 'string' ? kropp.passord : ''
    if (!brukernavn || !passord) throw new HttpFeil(400, 'Skriv brukernavn og passord.')
    let person
    try {
      person = await oppsett.eventorperson(brukernavn, passord)
    } catch (feil) {
      if (feil instanceof EventorNede) throw new HttpFeil(502, feil.message, 'eventor-nede')
      throw feil
    }
    if (!person) {
      portvakt.registrerFeil(klientadresse(req))
      throw new HttpFeil(401, 'Feil brukernavn eller passord.', 'feil-passord')
    }
    const nå = Date.now()
    for (const [n, o] of eventoropplastere) if (o.utløper <= nå) eventoropplastere.delete(n)
    const nøkkel = randomBytes(24).toString('base64url')
    eventoropplastere.set(nøkkel, { navn: person.navn, utløper: nå + OPPLASTER_LEVETID_MS })
    res.setHeader(
      'set-cookie',
      [
        `${OPPLASTER_COOKIE}=${nøkkel}`,
        'Path=/',
        `Max-Age=${OPPLASTER_LEVETID_MS / 1000}`,
        'HttpOnly',
        'SameSite=Lax',
        ...(erSikker(req) ? ['Secure'] : []),
      ].join('; '),
    )
    send(res, 200, { navn: person.navn })
  })

  /**
   * Et spor lastet opp på resultatsida, av en som løp uten klokkeappen (eller
   * når klokka ikke fikk sendt): `?l=<løype>&k=<klasse>&navn=<navn>&filnavn=<fil>`, med
   * fila rå i kroppen. Tidene regnes av sporet (`lib/stempling.ts`) og står i
   * resultatlista med et merke. Sporet kortes til løpet; fila tas vare på.
   */
  ruter.legg('POST', '/api/lop/:kode/spor', async ({ req, res, params }) => {
    // Den som slipper til (`opplasterI`), kan laste opp for andre løpere
    // også, og når som helst, så lenge løpet finnes.
    const løp = løpForResultatside(req, params.kode)
    const opplaster = opplasterI(req, løp)
    if (!opplaster) {
      throw new HttpFeil(
        401,
        eventorForLøp(løp)
          ? 'Logg inn med Eventor for å laste opp et spor.'
          : 'Logg inn for å laste opp et spor.',
        'ikke-innlogget',
      )
    }
    if (klokkeløp.antallFraFil(løp.id) >= MAKS_FILER_PER_LØP) {
      throw new HttpFeil(429, 'Løpet har fått så mange spor det kan ta imot.', 'fullt')
    }
    const url = new URL(req.url ?? '/', 'http://x')
    const filnavn = (url.searchParams.get('filnavn') ?? '').trim().slice(0, 200)
    if (!/\.(gpx|fit)$/i.test(filnavn)) {
      throw new HttpFeil(415, 'Bare GPX- og FIT-filer kan lastes opp.')
    }
    const navn = (url.searchParams.get('navn') ?? '').trim().slice(0, 60)
    if (!navn) throw new HttpFeil(400, 'Skriv navnet ditt.')
    const indeks = Number(url.searchParams.get('l'))
    const løype = Number.isInteger(indeks) ? løp.løyper[indeks] : undefined
    if (!løype) throw new HttpFeil(400, 'Velg løypa du løp.')
    const oppgitt = Number(req.headers['content-length'])
    if (Number.isFinite(oppgitt) && oppgitt > MAKS_FIL_PÅ_RESULTATSIDA) {
      throw new HttpFeil(413, 'Fila er for stor.')
    }
    const data = new Uint8Array(await lesKropp(req, MAKS_FIL_PÅ_RESULTATSIDA))
    if (data.length === 0) throw new HttpFeil(400, 'Tom fil.')
    let punkter
    try {
      punkter = iTidsrekkefølge(lesSporbytes(filnavn, data))
    } catch (feil) {
      throw new HttpFeil(422, feil instanceof Error ? feil.message : 'Fikk ikke lest fila.')
    }
    const stempling = stemple(løype, løp.radius, punkter)
    if (!stempling) {
      throw new HttpFeil(422, `Sporet går ikke gjennom starten i ${løype.navn}. Er det riktig løype?`, 'ingen-start')
    }
    // Løpet, med et minutt før og etter.
    const løpet = punkter.filter((p) => p[2] >= stempling.fra - 60_000 && p[2] <= stempling.til + 60_000)
    const resultat = klokkeløp.meldFraFil(
      løp,
      indeks,
      navn,
      stempling,
      opplaster.lastetOppAv,
      url.searchParams.get('k') ?? undefined,
    )
    if (!resultat) throw new HttpFeil(400, 'Velg løypa du løp.')
    const info = løpsspor.lagre({
      eventId: løp.eventId,
      navn,
      kilde: 'fil',
      filnavn,
      punkter: løpet.length > 0 ? løpet : punkter,
      original: data,
    })
    løpsspor.knytt(info.id, løp.id, resultat.id)
    send(res, 200, { ok: true, resultat })
  })

  /**
   * «Se sporene» på resultatsida: fra `visesFra(løpet)` gir koden innsyn i
   * løypene og sporene i løpet, gjennom en gjestelenke laget for løpet
   * (`Gjestelager.forLøp`). Svaret setter gjestekapselen og gir nøkkelen,
   * så sida kan åpne appen med den. Også den som har tilgang til
   * arrangementet selv, får publikumsavspillingen herfra, ikke løpet.
   */
  ruter.legg('POST', '/api/lop/:kode/visning', ({ req, res, params }) => {
    const løp = løpForResultatside(req, params.kode)
    if (!klokkeløp.kanSes(løp)) {
      throw new HttpFeil(403, 'Kartet og sporene er ikke åpne ennå.', 'ikke-ennå')
    }
    if (!erOffentlig(løp) && !erInnlogget(req)) {
      throw new HttpFeil(403, 'Sporene i løpet er bare for innloggede.', 'ikke-offentlig')
    }
    const lenke = gjester.forLøp(løp.eventId, løp.id, {
      navn: `Sporene fra ${løp.tittel}`.slice(0, 80),
      løyper: løp.løyper.map((l) => ({ id: l.id, navn: l.navn })),
    })
    res.setHeader('set-cookie', gjestekapsel(lenke.nøkkel, erSikker(req)))
    send(res, 200, { nøkkel: lenke.nøkkel })
  })

  /**
   * Resultatsida, `/lop/<kode>`: åpen, for løperne har ingen bruker. Koden er
   * adgangen, så bremsen fra innloggingen står foran, som ved koblingen.
   */
  const resultatside = ({ req, res, params }: Parameters<Handler>[0]) => {
    const kode = params.kode ?? null
    // `?publikum`: sida slik den som ikke er logget inn, ser den — til «Som
    // publikum» i Spor i appen. Den viser bare mindre, så den er åpen.
    const somPublikum = new URL(req.url ?? '/', 'http://x').searchParams.has('publikum')
    const innlogget = !somPublikum && erInnlogget(req)
    let side: string
    if (kode === null) {
      // Arkivet over alle løpene i klubben, for den som er logget inn.
      side = løpsarkiv(
        klokkeløp
          .alle()
          // Et løp som ikke er offentlig, står bare i arkivet for innloggede.
          .filter((l) => innlogget || erOffentlig(l))
          .map((l) => ({
              kode: l.kode,
              tittel: l.tittel,
              opprettet: l.opprettet,
              løyper: l.løyper.map((løype) => løype.navn),
              antall: l.antall,
            })),
        innlogget,
      )
    } else {
      const avsender = klientadresse(req)
      const løp =
        portvakt.sperretI(avsender) > 0 ? null : klokkeløp.medKode(kode)
      if (!løp) portvakt.registrerFeil(avsender)
      side = løpsside(kode, løp, løp ? klokkeløp.resultater(løp.id) : [], {
        kanSes: løp ? klokkeløp.kanSes(løp) : false,
        innlogget,
        kanLasteOpp: løp
          ? somPublikum
            ? løp.opplasting === 'alle' || eventorForLøp(løp)
            : opplasterI(req, løp) !== null
          : false,
        eventor: løp ? eventorForLøp(løp) : false,
      })
    }
    res.writeHead(200, {
      'content-type': 'text/html; charset=utf-8',
      'content-length': Buffer.byteLength(side),
      'cache-control': 'no-store',
      'referrer-policy': 'no-referrer',
    })
    res.end(req.method === 'HEAD' ? undefined : side)
  }
  ruter.legg('GET', '/lop', resultatside)

  /** Personvernerklæringen, åpen for alle, se `personvern.ts`. */
  ruter.legg('GET', '/personvern', ({ req, res }) => {
    const side = personvernside({
      måter: ['passord'],
      sporLevetidDager: LEVETID_DAGER,
      eventorApi: false,
      ...oppsett.personvern,
      instansnavn,
      arrangørsystem: medArrangør,
    })
    res.writeHead(200, {
      'content-type': 'text/html; charset=utf-8',
      'content-length': Buffer.byteLength(side),
      'cache-control': 'no-cache',
      'referrer-policy': 'no-referrer',
    })
    res.end(req.method === 'HEAD' ? undefined : side)
  })
  ruter.legg('GET', '/lop/:kode', resultatside)

  /**
   * Kildekoden og lisensen (AGPL-3.0-or-later), åpen for alle, se
   * `kildekode.ts`. Fila ses etter ved hver visning, så den kan legges dit
   * uten omstart.
   */
  const kildekodefil = () => {
    const fil = oppsett.kildekode?.fil
    if (!fil) return null
    try {
      const info = statSync(fil)
      return info.isFile() ? { sti: fil, size: info.size } : null
    } catch {
      return null
    }
  }
  ruter.legg('GET', '/kildekode', ({ req, res }) => {
    const side = kildekodeside({
      instansnavn,
      url: oppsett.kildekode?.url,
      harFil: kildekodefil() !== null,
    })
    res.writeHead(200, {
      'content-type': 'text/html; charset=utf-8',
      'content-length': Buffer.byteLength(side),
      'cache-control': 'no-cache',
      'referrer-policy': 'no-referrer',
    })
    res.end(req.method === 'HEAD' ? undefined : side)
  })
  ruter.legg('GET', '/kildekode.tar.gz', ({ req, res }) => {
    const info = kildekodefil()
    if (!info) throw new HttpFeil(404, 'Kildekoden ligger ikke på denne serveren.')
    res.writeHead(200, {
      'content-type': 'application/gzip',
      'content-length': info.size,
      'cache-control': 'no-cache',
      'content-disposition': 'attachment; filename="o-loyper-kildekode.tar.gz"',
    })
    if (req.method === 'HEAD') {
      res.end()
      return
    }
    const strøm = createReadStream(info.sti)
    strøm.on('error', (feil) => {
      console.error('[api] kunne ikke lese kildekoden', feil)
      res.destroy()
    })
    res.on('close', () => {
      if (!res.writableEnded) strøm.destroy()
    })
    strøm.pipe(res)
  })

  /**
   * Egen adresse for avspillingen av sporene i et klokkeløp (`/lop/<kode>/kart`),
   * så nettleser-oppfrisk, deling og bokmerker holder seg i selve avspillingen
   * i stedet for å falle tilbake på hovedsida til instansen.
   */
  ruter.legg('GET', '/lop/:kode/kart', ({ req, res, params }) => {
    const avsender = klientadresse(req)
    const kode = params.kode
    const løp = portvakt.sperretI(avsender) > 0 ? null : klokkeløp.medKode(kode)
    if (!løp) {
      portvakt.registrerFeil(avsender)
      res.writeHead(302, { location: `/lop/${encodeURIComponent(kode)}` }).end()
      return
    }
    if (!erOffentlig(løp) && !erInnlogget(req)) {
      const til = req.url ?? `/lop/${encodeURIComponent(kode)}/kart`
      res.writeHead(302, { location: `/?til=${encodeURIComponent(til)}` }).end()
      return
    }
    if (!klokkeløp.kanSes(løp)) {
      res.writeHead(302, { location: `/lop/${encodeURIComponent(kode)}` }).end()
      return
    }
    const lenke = gjester.forLøp(løp.eventId, løp.id, {
      navn: `Sporene fra ${løp.tittel}`.slice(0, 80),
      løyper: løp.løyper.map((l) => ({ id: l.id, navn: l.navn })),
    })
    res.setHeader('set-cookie', gjestekapsel(lenke.nøkkel, erSikker(req)))
    if (oppsett.serverApp) {
      oppsett.serverApp(req, res)
      return
    }
    // Uten app-skall (f.eks. i enhetstester uten dist/): svar med nøkkelen.
    send(res, 200, { nøkkel: lenke.nøkkel })
  })

  // --- Oppgaver ------------------------------------------------------------

  lukket('GET', '/api/events/:kode/oppgaver', ({ req, res, params }) => {
    if (gjestI(req)) return send(res, 200, [], undefined, req)
    const id = krevId(params.kode)
    sendMedMerke(req, res, store.merke(id, 'oppgaver'), () => store.hentOppgaver(id))
  })

  lukket('POST', '/api/events/:kode/oppgaver', async ({ req, res, params }) => {
    const id = krevId(params.kode)
    const kropp = await lesJson<Oppgave[]>(req)
    if (!Array.isArray(kropp)) throw new HttpFeil(400, 'Forventet en liste.')

    const gyldige = kropp.filter((o) => o?.id && o.trinn && o.at)
    send(res, 200, { written: store.skrivOppgaver(id, gyldige) })
  })

  // --- Georeferering -------------------------------------------------------

  /**
   * Den gjeldende georefereringen, se src/lib/georefsynk.ts. `null` når ingen
   * har lagret noen, og hver enhet bruker kartfilas egen.
   */
  lukket('GET', '/api/events/:kode/georef', ({ req, res, params }) => {
    const id = krevId(params.kode)
    sendMedMerke(req, res, store.merke(id, 'georef'), () => store.hentGeoref(id))
  })

  /** Lagrer georefereringen hvis den er nyest, og svarer med den som gjelder. */
  lukket('PUT', '/api/events/:kode/georef', async ({ req, res, params }) => {
    const id = krevId(params.kode)
    const delt = lesDeltGeoref(await lesJson<unknown>(req))
    if (!delt) throw new HttpFeil(400, 'Ugyldig georeferering.')
    send(res, 200, store.skrivGeoref(id, delt))
  })

  // --- Revisjoner ----------------------------------------------------------

  lukket('GET', '/api/events/:kode/revisions', ({ req, res, params, url }) => {
    const id = krevId(params.kode)
    const slank = url.searchParams.get('slank') === '1'
    const lenke = gjestI(req)
    if (lenke) {
      const liste = slank ? store.hentRevisjonerSlank(id) : store.hentRevisjoner(id)
      send(
        res,
        200,
        liste.map((rev) => ({
          ...silRevisjon(lenke, rev),
          hasFile: store.harFil(rev.id) && (rev.kind === 'kart' || kanSiles(rev as Revision)),
        })),
        undefined,
        req,
      )
      return
    }
    const baseMerke = store.merke(id, 'revisions')
    const etag = slank ? `${baseMerke.slice(0, -1)}-s"` : baseMerke
    sendMedMerke(req, res, etag, () => {
      const liste = slank
        ? store.hentRevisjonerSlank(id)
        : store.hentRevisjoner(id)
      return liste.map((rev) => ({
        ...rev,
        hasFile: store.harFil(rev.id),
      }))
    })
  })

  lukket('GET', '/api/events/:kode/revisions/:id', ({ req, res, params }) => {
    const id = krevId(params.kode)
    const revisjon = store.finnRevisjon(params.id)
    if (!revisjon || revisjon.eventId !== id) {
      throw new HttpFeil(404, 'Ukjent versjon.')
    }
    const lenke = gjestI(req)
    if (lenke) {
      send(
        res,
        200,
        {
          ...silRevisjon(lenke, revisjon),
          hasFile: store.harFil(revisjon.id) && (revisjon.kind === 'kart' || kanSiles(revisjon)),
        },
        undefined,
        req,
      )
      return
    }
    send(res, 200, { ...revisjon, hasFile: store.harFil(revisjon.id) }, undefined, req)
  })

  lukket(
    'POST',
    '/api/events/:kode/revisions',
    async ({ req, res, params }) => {
      const arrangement = krev(params.kode)
      const revisjon = await lesJson<Revision>(req)
      if (!revisjon?.id || !revisjon.kind || !revisjon.n) {
        throw new HttpFeil(400, 'Mangler id, art eller versjonsnummer.')
      }
      if (revisjon.kind !== 'løype' && revisjon.kind !== 'kart') {
        throw new HttpFeil(400, 'Ukjent art. Forventet «løype» eller «kart».')
      }
      krevRett(req, revisjon.kind === 'kart' ? 'kart' : 'løyper')
      // Fila får id-en som navn på disk, se `Store`. Sjekkes her framfor å
      // komme ut som en serverfeil når fila lastes opp etterpå.
      if (typeof revisjon.id !== 'string' || !UUID.test(revisjon.id)) {
        throw new HttpFeil(400, 'Ugyldig versjons-id.')
      }
      const skrevet = store.skrivRevisjon(arrangement.id, revisjon)
      if (!skrevet) {
        throw new HttpFeil(409, 'Versjonen hører til et annet arrangement.')
      }
      send(res, 201, skrevet)
    },
  )

  /**
   * Fila lastes opp for seg, som rå bytes.
   *
   * Alternativet — multipart sammen med metadataene — ville krevd en parser for
   * et format vi ellers ikke trenger. To kall er både enklere og lettere å ta
   * opp igjen: metadataene ligger inne, og opplastingen kan gjentas alene til
   * den går gjennom.
   */
  lukket(
    'PUT',
    '/api/events/:kode/revisions/:id/file',
    async ({ req, res, params }) => {
      const arrangement = krev(params.kode)
      const revisjon = store.finnRevisjon(params.id)
      if (!revisjon || revisjon.eventId !== arrangement.id) {
        throw new HttpFeil(404, 'Ukjent versjon.')
      }
      krevRett(req, revisjon.kind === 'kart' ? 'kart' : 'løyper')

      // Avvis overdimensjonerte opplastinger med en gang før noe skrives til disk.
      const oppgitt = Number(req.headers['content-length'])
      if (Number.isFinite(oppgitt) && oppgitt > MAKS_KROPP) {
        throw new HttpFeil(413, 'Fila er for stor.')
      }

      // Strømmes rett til disk via midlertidig fil: ingen 80–160 MB buffer i RAM
      // og ingen blokkering av event-loopen på Raspberry Pi.
      const skrevet = await store.skrivFilStrøm(revisjon.id, req, MAKS_KROPP)
      if (skrevet === 'for-stor') throw new HttpFeil(413, 'Fila er for stor.')
      if (skrevet === 0) throw new HttpFeil(400, 'Tom fil.')
      send(res, 200, { byteLength: skrevet })
    },
  )

  lukket(
    'GET',
    '/api/events/:kode/revisions/:id/file',
    ({ req, res, params }) => {
      const arrangement = krev(params.kode)
      const revisjon = store.finnRevisjon(params.id)
      if (!revisjon || revisjon.eventId !== arrangement.id) {
        throw new HttpFeil(404, 'Ukjent versjon.')
      }

      const info = store.filInfo(revisjon.id)
      if (!info) throw new HttpFeil(404, 'Versjonen har ingen fil.')

      // En gjest får løypefila silt for løypene sine, bygget for hvert kall
      // som IOF XML-en. Den er liten; kartfila strømmes som for alle andre.
      const lenke = gjestI(req)
      if (lenke && revisjon.kind === 'løype') {
        const fil = kanSiles(revisjon) ? store.lesFil(revisjon.id) : null
        if (!fil) throw new HttpFeil(404, 'Versjonen har ingen fil.')
        const kropp = Buffer.from(
          silPpen(fil.toString('utf8'), løyperFor(lenke, revisjon.event)),
          'utf8',
        )
        res.writeHead(200, {
          'content-type': 'application/octet-stream',
          'content-length': kropp.length,
          'cache-control': 'private, no-store',
          'content-disposition': vedlegg(revisjon.fileName),
        })
        res.end(kropp)
        return
      }

      const etag = `"${info.size}-${Math.trunc(info.mtimeMs)}"`
      if (harMerke(req.headers['if-none-match'], etag)) {
        res.writeHead(304, { etag, 'cache-control': 'private, no-cache' }).end()
        return
      }

      res.writeHead(200, {
        'content-type': 'application/octet-stream',
        'content-length': info.size,
        etag,
        'cache-control': 'private, no-cache',
        // Filnavnet settes av appen ved nedlasting, men det hjelper å ha det
        // med for den som henter direkte med curl.
        'content-disposition': vedlegg(revisjon.fileName),
      })
      // Strømmes fra disk: flere samtidige kartnedlastinger spiser ikke RAM på Pi-en.
      const strøm = createReadStream(info.sti)
      strøm.on('error', (feil) => {
        console.error('[api] kunne ikke lese revisjonsfil', revisjon.id, feil)
        res.destroy()
      })
      res.on('close', () => {
        if (!res.writableEnded) strøm.destroy()
      })
      strøm.pipe(res)
    },
  )

  // --- IOF XML -------------------------------------------------------------

  /**
   * Løypene i versjonen som er i bruk, som IOF XML 3.0 `CourseData`.
   *
   * Til arrangørsystemet og andre systemer som leser løyper: adressen er den samme
   * hele arrangementets levetid, og svaret følger versjonen laget bruker. Fila
   * bygges for hvert kall framfor å lagres ved siden av revisjonen — da finnes
   * det ingen eksport å glemme, og ingen kopi som kan bli hengende etter.
   *
   * `ETag` er det som gjør «hele tiden» billig. Den som spør sender med merket
   * fra forrige gang i `If-None-Match`, og får 304 uten kropp så lenge løypene
   * er de samme. Merket regnes av innholdet, ikke av versjonsnummeret: et nytt
   * navn eller en ny dato på arrangementet står også i fila.
   *
   * `?felt=1` skriver feltrettelsene inn — koder rettet til den som henger på
   * enheten, ringer dratt dit posten står. Uten er svaret versjonen slik den
   * er, altså fila kartene trykkes fra; rettelser løypeleggeren ennå ikke har
   * tatt inn i en versjon, er ikke løypa. Men tidtakeren skal ha koden løperen
   * faktisk stempler, og kan be om den.
   */
  lukket('GET', '/api/events/:kode/iof.xml', ({ req, res, params, url }) => {
    const arrangement = krev(params.kode)
    const revisjon = arrangement.courseRevId
      ? store.finnRevisjon(arrangement.courseRevId)
      : null
    if (
      !revisjon ||
      revisjon.kind !== 'løype' ||
      revisjon.eventId !== arrangement.id
    ) {
      // Arrangementet finnes, men ingen har lastet opp løyper ennå — den
      // vanlige tilstanden for et som nettopp er opprettet i arrangørsystemet.
      throw new HttpFeil(404, 'Arrangementet har ingen løyper ennå.', 'ingen-løype')
    }

    let løyper = revisjon.event
    if (url.searchParams.get('felt') === '1') {
      løyper = medFeltendringer(
        løyper,
        new Map(store.hentStatuser(arrangement.id).map((s) => [s.controlId, s])),
      )
    }

    const kropp = Buffer.from(
      byggIofXml(løyper, {
        navn: arrangement.title,
        dato: arrangement.eventDate,
        // Versjonens tidspunkt også med feltrettelsene i: statusene endres for
        // hver avkryssing, og et tidspunkt hentet derfra ville gitt nytt merke
        // uten at løypene var rørt.
        laget: revisjon.at,
      }),
      'utf8',
    )
    const etag = `"${createHash('sha256').update(kropp).digest('base64url').slice(0, 27)}"`
    const hoder = {
      etag,
      // Alltid spør, aldri gjett: svaret er bak passord og kan være nytt når
      // som helst. 304 gjør spørsmålet billig.
      'cache-control': 'private, no-cache',
      // Versjonsnummeret laget ser i appen, så mottakeren kan vise det samme.
      'x-loypeversjon': String(revisjon.n),
    }

    if (harMerke(req.headers['if-none-match'], etag)) {
      res.writeHead(304, hoder).end()
      return
    }
    res.writeHead(200, {
      ...hoder,
      'content-type': 'application/xml; charset=utf-8',
      'content-length': kropp.length,
      'content-disposition': `inline; filename="loyper-v${String(revisjon.n).padStart(2, '0')}.xml"`,
    })
    res.end(kropp)
  })

  // --- Utkast til løypefil ---------------------------------------------------

  /**
   * Klasseplanen fra arrangørsystemet som en fil løypeleggeren kan begynne i:
   * `utkast.ppen` til Purple Pen, og en liste til OCAD og andre programmer:
   * `utkast.txt` til å lese, `utkast.csv` til et regneark. Se src/lib/utkast.ts.
   *
   * Bygges ved hver henting framfor å lagres. Planen kan endres etter at
   * arrangementet er opprettet, og da skal utkastet følge med uten at noen må
   * huske å lage det på nytt.
   */
  const utkast =
    (bygg: (a: DelingsArrangement, plan: Klasseplan) => string, type: string, endelse: string): Handler =>
    ({ res, params }) => {
      const arrangement = krev(params.kode)
      if (!arrangement.plan || arrangement.plan.courses.length === 0) {
        throw new HttpFeil(404, 'Arrangementet har ingen klasseplan.', 'ingen-plan')
      }
      const kropp = Buffer.from(bygg(arrangement, arrangement.plan), 'utf8')
      res.writeHead(200, {
        'content-type': `${type}; charset=utf-8`,
        'content-length': kropp.length,
        'cache-control': 'private, no-cache',
        'content-disposition': `attachment; filename="utkast.${endelse}"`,
      })
      res.end(kropp)
    }

  lukket(
    'GET',
    '/api/events/:kode/utkast.ppen',
    utkast((a, plan) => byggUtkastPpen(a.title, plan, a.postregister), 'application/xml', 'ppen'),
  )
  lukket(
    'GET',
    '/api/events/:kode/utkast.csv',
    // BOM foran: uten den leser Excel æ, ø og å som noe annet.
    utkast((_, plan) => `\uFEFF${byggUtkastCsv(plan)}`, 'text/csv', 'csv'),
  )
  lukket(
    'GET',
    '/api/events/:kode/utkast.txt',
    utkast((a, plan) => `\uFEFF${byggUtkastTekst(a.title, plan, a.postregister)}`, 'text/plain', 'txt'),
  )

  return ruter
}

/** Planen fra kroppen, eller 400 med en tekst som sier hva som var galt. */
function planFra(verdi: unknown): Klasseplan {
  try {
    return lesPlan(verdi)
  } catch (err) {
    throw new HttpFeil(400, err instanceof Error ? err.message : 'Ugyldig klasseplan.')
  }
}

/** Kartopplysningene fra kroppen, eller 400 med en tekst som sier hva som var galt. */
function kartinfoFra(verdi: unknown): Kartinfo | null {
  try {
    return lesKartinfo(verdi)
  } catch (err) {
    throw new HttpFeil(400, err instanceof Error ? err.message : 'Ugyldige kartopplysninger.')
  }
}

/** Fargejusteringen fra kroppen, eller 400 med en tekst som sier hva som var galt. */
function kartfargerFra(verdi: unknown): Fargejustering | null {
  try {
    return lesFargejustering(verdi)
  } catch (err) {
    throw new HttpFeil(400, err instanceof Error ? err.message : 'Ugyldig fargejustering.')
  }
}

/** Trinnoppsettet fra kroppen, eller 400 med en tekst som sier hva som var galt. */
function trinnoppsettFra(verdi: unknown): Trinnoppsett | null {
  try {
    return lesTrinnoppsett(verdi)
  } catch (err) {
    throw new HttpFeil(400, err instanceof Error ? err.message : 'Ugyldig trinnoppsett.')
  }
}

/** Modulene fra kroppen, eller 400 med en tekst som sier hva som var galt. */
function modulerFra(verdi: unknown): Modul[] | null {
  try {
    return lesModuler(verdi)
  } catch (err) {
    throw new HttpFeil(400, err instanceof Error ? err.message : 'Ugyldige moduler.')
  }
}

/** Utgavene og utskriftsinnstillingene fra kroppen, eller 400 med en tekst som sier hva som var galt. */
function utgaverFra(verdi: unknown): DelteUtgaver | null {
  try {
    return lesDelteUtgaver(verdi)
  } catch (err) {
    throw new HttpFeil(400, err instanceof Error ? err.message : 'Ugyldige utgaver.')
  }
}

/** Arbeidsområdet fra kroppen, eller 400 med en tekst som sier hva som var galt. */
function kartkroppFra(verdi: unknown): Kartkropp | null {
  try {
    return lesKartkropp(verdi)
  } catch (err) {
    throw new HttpFeil(400, err instanceof Error ? err.message : 'Ugyldig arbeidsområde.')
  }
}

/** Postregisteret fra kroppen, eller 400 med en tekst som sier hva som var galt. */
function registerFra(verdi: unknown): Postregister {
  try {
    return lesPostregister(verdi)
  } catch (err) {
    throw new HttpFeil(400, err instanceof Error ? err.message : 'Ugyldig postregister.')
  }
}

/**
 * Står merket i `If-None-Match`?
 *
 * Hodet kan bære flere merker, og en mellomtjener som har komprimert svaret
 * kan ha gjort merket svakt (`W/"…"`). Begge deler er fortsatt samme innhold.
 */
function harMerke(hode: string | undefined, etag: string): boolean {
  if (!hode) return false
  return hode
    .split(',')
    .map((m) => m.trim().replace(/^W\//, ''))
    .some((m) => m === etag || m === '*')
}

/** Om bytene begynner som et PNG. */
function erPng(data: Buffer): boolean {
  return (
    data.length > 8 &&
    data[0] === 0x89 &&
    data[1] === 0x50 &&
    data[2] === 0x4e &&
    data[3] === 0x47
  )
}

/** Kartbildene i en kropp, `{ [postId]: base64-PNG }`, sjekket og pakket ut. */
function lesKartbilder(rå: object): Map<string, Buffer> {
  const bilder = new Map<string, Buffer>()
  for (const [id, data] of Object.entries(rå as Record<string, unknown>)) {
    if (!id || id.length > 100 || typeof data !== 'string') {
      throw new HttpFeil(400, 'Ugyldig kartbilde.')
    }
    const png = Buffer.from(data, 'base64')
    if (png.length > MAKS_BILDE_BYTE || !erPng(png)) {
      throw new HttpFeil(400, `Kartbildet til ${id} er ikke et PNG, eller for stort.`)
    }
    bilder.set(id, png)
  }
  return bilder
}
