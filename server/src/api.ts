import type { Annotation } from '../../src/lib/annotations.ts'
import { lesFlisId } from '../../src/lib/klokkekart.ts'
import { erOffentlig } from '../../src/lib/klokkelop.ts'
import { erGyldigNøkkel } from '../../src/lib/deling.ts'
import {
  type Lenkemodus,
  løypeIder,
  posterILøypene,
  silArrangement,
} from '../../src/lib/gjestelenke.ts'
import { Posisjonslager } from '../../src/lib/posisjon.ts'
import { Tilstedelager } from '../../src/lib/tilstede.ts'
import type { Revision } from '../../src/lib/revisions.ts'
import type { EventData } from '../../src/lib/types.ts'
import { erAdmin, harRett, type Nivå, type Rett } from '../../src/lib/tilgang.ts'
import { Adgang, kanLasteNedKartfiler, type Hvem } from './adgang.ts'
import { erSikker, klientadresse, lesCookie, Portvakt } from './auth.ts'
import { erUtenforOpprinnelse } from './sikkerhet.ts'
import { Brukerlager } from './brukere.ts'
import { GJEST_COOKIE, Gjestelager, type LagretGjestelenke } from './gjester.ts'
import { Kartrapportlager } from './kartrapporter.ts'
import { Kartutkastlager, Tegnerlager } from './kartutkast.ts'
import { Lokalfeil, type Lokalbrukere } from './lokale.ts'
import type { Medlemsliste } from './medlemmer.ts'
import type { Passnøkler } from './passkey.ts'
import type { Mcplager } from './mcp/lager.ts'
import {
  lesPng,
  MAKS_RADER_PER_DEL,
  RADER_PER_DEL,
  raderEtterStørrelse,
  raderIDelen,
  tilKlokkerader,
} from './klokkebilde.ts'
import { type Handler, HttpFeil, Ruter, send } from './http.ts'
import { Løpssporlager } from './lopsspor.ts'
import type { Personvernoppsett } from './personvern.ts'
import { Kartarkivdata } from './kartarkiv.ts'
import { Engangsløypelager } from './engangsloyper.ts'
import { Klubbfargedata } from './klubbfarger.ts'
import { Klubblogodata } from './klubblogoer.ts'
import { Klubbprofildata } from './klubbprofil.ts'
import type { lagSponsorhenter } from './sponsorer.ts'
import { Klokkekoder } from './klokke.ts'
import { Klokkeløplager } from './klokkelop.ts'
import type { lagBrikkehenter, lagArrangørløpoppslag } from './brikketider.ts'
import type { DelingsArrangement, Store } from './store.ts'
import type { Versjonsvarsel } from './varsel.ts'
import { harMerke } from './ruter/felles.ts'
import { innloggingsruter } from './ruter/innlogging.ts'
import { personvernruter } from './ruter/personvern.ts'
import { brukerruter } from './ruter/brukere.ts'
import { klubbruter } from './ruter/klubb.ts'
import { kartarkivruter, serKart } from './ruter/kartarkiv.ts'
import type { Arkivkart, Kartseer } from '../../src/lib/kartarkiv.ts'
import { Eiendomshenter } from './eiendommer.ts'
import { arrangementsruter } from './ruter/arrangement.ts'
import { tilgangsruter } from './ruter/tilgang.ts'
import { kartrapportruter } from './ruter/kartrapporter.ts'
import { kartutkastruter } from './ruter/kartutkast.ts'
import { feltruter } from './ruter/felt.ts'
import { lopssporruter } from './ruter/lopsspor.ts'
import { klokkeruter } from './ruter/klokke.ts'
import { klokkelopruter } from './ruter/klokkelop.ts'
import { bibliotekruter } from './ruter/bibliotek.ts'
import { sideruter } from './ruter/sider.ts'
import { versjonsruter } from './ruter/versjoner.ts'
import { eksportruter } from './ruter/eksport.ts'
import { arkivkartruter } from './ruter/arkivkart.ts'
import { engangsruter } from './ruter/engangsloyper.ts'

export { MAKS_KLOKKER_PER_LØP, vedlegg } from './ruter/felles.ts'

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
 *
 * Rutene selv står i `ruter/`, én fil per ansvarsområde. Her står det de har
 * felles: oppsettet, tabellene over hvem som får gjøre hva (`KREVER`, `GJEST`),
 * og konteksten `byggRuter` lager og gir hver av dem.
 */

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
   * Sier fra utad at et arrangement er slettet (lagt i papirkurven) eller
   * gjenopprettet, så et arrangørsystem kan rydde bort koblingen sin. Se
   * `lagArrangementsvarsler` i `varsel.ts`.
   */
  varsleArrangement?: (hendelse: 'slettet' | 'gjenopprettet', eventId: string) => void
  /**
   * Hvem som slipper inn, og med hvilket nivå. Se `adgang.ts`.
   *
   * Uten: det felles passordet alene, slik tjenesten virket før
   * innloggingsmåtene. Da er alle som er inne, eiere i alle arrangementene.
   */
  adgang?: Adgang
  /**
   * Koblingene til KI-assistenter, når verten har slått på MCP (`MCP=på`).
   * Uten: rutene for koblingene svarer 404. Se `mcp/server.ts`.
   */
  mcp?: Mcplager
  /** Passnøklene, når verten har slått dem på. Uten: rutene svarer 404. */
  passkey?: Passnøkler
  /** Gjestelenkene. Uten: et eget lager i samme base, se `gjester.ts`. */
  gjester?: Gjestelager
  /** Klokkeløpene. Uten: et eget lager i samme base, se `klokkelop.ts`. */
  klokkeløp?: Klokkeløplager
  /** Løpssporene. Uten: et eget lager i samme base, se `lopsspor.ts`. */
  løpsspor?: Løpssporlager
  /** Engangsløypene. Uten: et eget lager i samme base, se `engangsloyper.ts`. */
  engangsløyper?: Engangsløypelager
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
  /** Eiendommene i et kart, fra Matrikkelen hos Kartverket, se `eiendommer.ts`. */
  eiendommer?: Eiendomshenter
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
   * Antall betrodde proxier foran serveren (`ANTALL_PROXIER`, standard 1).
   * Se `klientadresse` i `auth.ts`.
   */
  antallProxier?: number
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
  'PUT /api/events/:kode/arkivkart': 'felt',
  // Løypebildene, se src/lib/loypebilder.ts: tegnet som arkivkartet.
  'PUT /api/events/:kode/loypebilder/:loype': 'felt',
  'DELETE /api/events/:kode/loypebilder/:loype': 'felt',
  'POST /api/events/:kode/oppgaver': 'felt',
  'PUT /api/events/:kode/georef': 'kart',
  'POST /api/events/:kode/revisions': 'se',
  'PUT /api/events/:kode/revisions/:id/file': 'se',
  'PUT /api/events/:kode/revisions/:id/arkivkart': 'se',
  // Eieren legger arrangementet i papirkurven, se ruter/tilgang.ts.
  'DELETE /api/events/:kode': 'styre',
  'GET /api/events/:kode/tilganger': 'styre',
  'PUT /api/events/:kode/tilganger': 'styre',
  'PUT /api/events/:kode/tilganger/tjeneste': 'styre',
  'POST /api/events/:kode/tilgangsforesporsler/:brukerId': 'styre',
  // Rapportene til karttegneren, se src/lib/kartrapport.ts. Å lese dem
  // krever bare å se arrangementet (standarden for GET).
  'PUT /api/events/:kode/kartrapporter/:id': 'kart',
  'DELETE /api/events/:kode/kartrapporter/:id': 'kart',
  // Det felles kartutkastet, se src/lib/kartutkastdeling.ts. Å hente det er det
  // samme kallet som å sende, så også det er for dem som kan tegne.
  'POST /api/events/:kode/kartutkast/:rev': 'kart',
  'POST /api/events/:kode/kartutkast/:rev/lukk': 'kart',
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
  'PATCH /api/events/:kode/klokkelop/:id/resultater/:resultat': 'styre',
  'DELETE /api/events/:kode/klokkelop/:id/resultater/:resultat': 'styre',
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

/**
 * Det rutemodulene i `ruter/` har felles: lagrene, hvem som spør, og
 * hjelperne flere av dem bruker. Lages én gang av `byggRuter`.
 */
function byggKontekst(
  store: Store,
  portvakt: Portvakt,
  oppsett: Oppsett,
) {
  const antallProxier = oppsett.antallProxier ?? 1
  const avsenderFor = (req: import('node:http').IncomingMessage) =>
    klientadresse(req, antallProxier)
  const sikkerFor = (req: import('node:http').IncomingMessage) => erSikker(req, antallProxier)

  const ruter = new Ruter({
    før: (req, res) => {
      if (erUtenforOpprinnelse(req, oppsett.serverUrl)) {
        send(res, 403, { error: 'Forespørselen kommer fra et annet nettsted.', code: 'feil-opprinnelse' }, undefined, req)
        return true
      }
      return false
    },
  })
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
  const engangsløyper = oppsett.engangsløyper ?? new Engangsløypelager(store.db)
  const kartrapporter = new Kartrapportlager(store.db)
  const kartutkast = new Kartutkastlager(store.db)
  const tegnere = new Tegnerlager()
  const klubbfarger = new Klubbfargedata(store.db)
  const klubblogoer = new Klubblogodata(store.db)
  const klubbprofiler = new Klubbprofildata(store.db)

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
    let id = store.finnArrangementId(kode)
    if (!id) {
      // En gjestelenke: arrangementet den hører til, kan ligge i papirkurven.
      const lenke = gjester.finn(kode)
      id = lenke && store.finnArrangementPåId(lenke.eventId) ? lenke.eventId : null
    }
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
    // Navnene på løperne er bare for laget.
    løperlister: null,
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
  const settLru = <V>(cache: Map<string, V>, nøkkel: string, verdi: V) => {
    if (cache.has(nøkkel)) cache.delete(nøkkel)
    else if (cache.size >= MAKS_KLOKKE_CACHE) {
      const eldste = cache.keys().next().value
      if (eldste !== undefined) cache.delete(eldste)
    }
    cache.set(nøkkel, verdi)
  }

  /** De lokale brukerne, eller 404 når verten ikke har dem. Se `lokale.ts`. */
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
    if (hvem.slag !== 'bruker' || !erAdmin(hvem.bruker)) {
      throw new HttpFeil(403, 'Bare en administrator kan styre brukerne.', 'ikke-admin')
    }
    return hvem.bruker
  }

  /** Om den som spør, er administrator på tjenesten. */
  const erAdministrator = (req: import('node:http').IncomingMessage) => {
    const { hvem } = spørrer(req)
    return hvem.slag === 'bruker' && erAdmin(hvem.bruker)
  }

  /**
   * Om den som spør, ser kartene i kartarkivet som er lagt ut. En bruker må
   * ha fått det av en administrator (`Bruker.kartarkiv`; administratorene har
   * det alltid). Med det felles passordet finnes ingen brukere å gi det til,
   * så der ser alle dem.
   */
  const harKartarkiv = (req: import('node:http').IncomingMessage) => {
    const { hvem } = spørrer(req)
    if (hvem.slag === 'bruker') return hvem.bruker.kartarkiv
    return hvem.slag === 'felles' || hvem.slag === 'tjeneste'
  }

  /** Den som spør, slik kartarkivet ser hen (`kanSeKart`, `serKart`). */
  const kartseer = (req: import('node:http').IncomingMessage): Kartseer => {
    const { hvem } = spørrer(req)
    return {
      administrator: erAdministrator(req),
      tilgang: harKartarkiv(req),
      brukerId: hvem.slag === 'bruker' ? hvem.bruker.id : null,
      superadmin: hvem.slag === 'bruker' && hvem.superadmin,
    }
  }

  /**
   * Om den som spør, kan laste ned kartfilene til kart fra kartarkivet, se
   * `Bruker.kartfiler`. Fila må likevel sendes til appen, som trenger den for
   * å tegne kartet; uten retten sendes den så nettleseren ikke tar vare på
   * den (`no-store`) og uten filnavn å lagre den under.
   */
  const harKartfiler = (req: import('node:http').IncomingMessage) =>
    kanLasteNedKartfiler(spørrer(req).hvem)

  /** Avviser alle andre enn tjenesten (tjenestenøkkelen, se `adgang.ts`). */
  const krevTjenesten = (req: import('node:http').IncomingMessage) => {
    if (spørrer(req).hvem.slag !== 'tjeneste') throw manglerRett()
  }

  /**
   * Om Eventor-personen er medlem i klubben: står i medlemslista fra Eventor,
   * eller, uten den (eller når Eventor ikke svarer), har vært innom som
   * bruker med Eventor. Til det et kartarkiv utenfor appen henter for en
   * person, se `ruter/arkivkart.ts` og `ruter/engangsloyper.ts`.
   */
  const erKlubbmedlem = async (personId: string | undefined): Promise<boolean> => {
    if (!personId || !/^\d{1,20}$/.test(personId)) return false
    const liste = oppsett.medlemmer?.kilde === 'eventor' ? oppsett.medlemmer : null
    if (liste) {
      try {
        return (await liste.finn(personId)) !== null
      } catch (feil) {
        console.warn('[api] medlemslista svarte ikke, ser etter brukeren i stedet', feil)
      }
    }
    return adgang.brukere.brukerIdFor('eventor', personId) !== null
  }

  /**
   * Hvilke kart i kartarkivet et kartarkiv utenfor appen får for en
   * Eventor-person: de samme som personen ser i kartarkivet her (`serKart`),
   * ut fra rollen og retten til kartarkivet brukeren har. En administrator
   * får alle; et medlem med kartarkivet de som er lagt ut til alle; andre
   * bare dem de har fått hver for seg (`Arkivkart.deltMed`). Den som ikke (lenger) er medlem i klubben, eller aldri har vært
   * innom som bruker, får heller ingen.
   */
  const kartarkivFor = async (personId: string | undefined): Promise<(kart: Arkivkart) => boolean> => {
    if (!personId || !(await erKlubbmedlem(personId))) return () => false
    const id = adgang.brukere.brukerIdFor('eventor', personId)
    const bruker = id ? adgang.brukere.finnBruker(id) : null
    if (!bruker) return () => false
    const seer = { administrator: erAdmin(bruker), tilgang: bruker.kartarkiv, brukerId: bruker.id }
    return (kart) => serKart(kart, seer)
  }

  /**
   * Om Eventor-personen er medlem i klubben og har vært innom som bruker.
   * Den som skal legge en engangsløype på eget kart, må kunne logge inn her.
   */
  const erBrukerIKlubben = async (personId: string | undefined): Promise<boolean> =>
    Boolean(personId && (await erKlubbmedlem(personId)) && adgang.brukere.brukerIdFor('eventor', personId))

  /** Eventor-personen bak den som spør, eller `null`. */
  const eventorpersonen = (req: import('node:http').IncomingMessage): string | null => {
    const { hvem } = spørrer(req)
    return hvem.slag === 'bruker' ? adgang.brukere.eventorPerson(hvem.bruker.id) : null
  }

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

  /**
   * Kapselen en Eventor-bruker fra en annen klubb får for å laste opp spor på
   * resultatsida, og de som har en, holdt i minnet. Se `ruter/klokkelop.ts`;
   * utloggingen tar kapselen bort.
   */
  const OPPLASTER_COOKIE = 'lopsopplaster'
  const eventoropplastere = new Map<string, { navn: string; utløper: number }>()

  return {
    ruter,
    adgang,
    oppsett,
    avsenderFor,
    sikkerFor,
    portvakt,
    OPPLASTER_COOKIE,
    eventoropplastere,
    gjester,
    store,
    lukket,
    spørrer,
    klokkeløp,
    løpsspor,
    instansnavn,
    lokale,
    administrator,
    medLokale,
    erAdministrator,
    harKartarkiv,
    kartseer,
    harKartfiler,
    klubbfarger,
    kartarkiv,
    engangsløyper,
    krevTjenesten,
    erKlubbmedlem,
    kartarkivFor,
    erBrukerIKlubben,
    eventorpersonen,
    eiendommer: oppsett.eiendommer ?? new Eiendomshenter(),
    klubblogoer,
    klubbprofiler,
    krevId,
    medArrangør,
    gjestI,
    forGjest,
    krev,
    sendMedMerke,
    utenArrangørsystem,
    kartrapporter,
    kartutkast,
    tegnere,
    manglerRett,
    gjesteposter,
    gjestekommentarer,
    posisjoner,
    tilstede,
    klokkekoder,
    settLru,
    sendKlokkebit,
    klokkeflis,
    erInnlogget,
    silRevisjon,
    kanSiles,
    krevRett,
    løyperFor,
  }
}

/** Konteksten hver rutemodul får, se `byggKontekst`. */
export type Rutekontekst = ReturnType<typeof byggKontekst>

export function byggRuter(
  store: Store,
  portvakt: Portvakt,
  oppsett: Oppsett = {},
): Ruter {
  const k = byggKontekst(store, portvakt, oppsett)
  innloggingsruter(k)
  personvernruter(k)
  brukerruter(k)
  klubbruter(k)
  kartarkivruter(k)
  arrangementsruter(k)
  tilgangsruter(k)
  kartrapportruter(k)
  kartutkastruter(k)
  feltruter(k)
  lopssporruter(k)
  klokkeruter(k)
  klokkelopruter(k)
  bibliotekruter(k)
  sideruter(k)
  versjonsruter(k)
  eksportruter(k)
  arkivkartruter(k)
  engangsruter(k)
  return k.ruter
}

