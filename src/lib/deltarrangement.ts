import { ingenDelte, sammeDelte } from './trykk/delteUtgaver'
import { delteUtgaver, medDelte } from './trykk/utgaver'
import * as db from './db'
import type { StoredEvent } from './db'
import { lagDelingsnøkkel } from './deling'
import { kobleOm, type CourseRevision, type MapRevision, type Revision } from './revisions'
import * as server from './server'
import type { DeltArrangement, ServerConfig, SlankRevisjon } from './server'
import { sammeKartinfo } from './kartinfo'
import { sammeFargejustering } from './fargejustering'
import { sammeLøperlister } from './loperliste'
import { sammeModuler } from './moduler'
import { vaskSerie } from './serie'
import { aktiveSteg } from './status'
import { sammeTrinnoppsett, type Trinnoppsett } from './trinnoppsett'
import { sammeKartkropp } from './kartkropp'
import type { MittArrangement } from './tilgang'
import type { Postregister } from './postregister'
import type { Klasseplan } from './utkast'

/**
 * Å dele hele arrangementet, ikke bare statusen.
 *
 * Før dette måtte alle i laget ha fått løypefila og kartet på hver sin måte —
 * e-post, minnepinne, «finner du den ikke?» — og delingen tok bare med seg
 * avkryssingene. Det er den tunge delen som mangler: en løypefil er lett å
 * sende, men et orienteringskart på åtte megabyte er det ingen som gidder å
 * lete etter i innboksen mens de står ved bilen og skal ut.
 *
 * Nå ligger begge på serveren, og nøkkelen gir dem. Det som lastes opp er
 * gjeldende versjon av løype og kart; eldre versjoner blir liggende igjen på
 * enheten som lastet dem opp. Den som blir med, får det som gjelder nå — og
 * senere versjoner kommer med som egne opplastinger, se `synkRevisjoner`.
 */

/** Hva som skjer akkurat nå, til framdriftsvisningen. */
export interface DelingsFramdrift {
  /** Kort tekst å vise: «Laster opp kartet …». */
  steg: string
  /** Andel av det pågående steget, eller null når størrelsen er ukjent. */
  andel: number | null
}

export type MeldFramdrift = (framdrift: DelingsFramdrift) => void

/**
 * Deler arrangementet, og gir tilbake nøkkelen det deles med.
 *
 * Kan kjøres om igjen etter en avbrutt deling: har arrangementet alt en nøkkel,
 * brukes den, og hvert steg er skrevet slik at det tåler å gjentas. Det er ikke
 * pynt — et kart på åtte megabyte lastet opp over mobilnett i skogkanten ryker
 * innimellom, og alternativet ville vært å starte forfra med en ny nøkkel de
 * andre måtte få på nytt.
 */
export async function delArrangement(
  config: ServerConfig,
  arg: {
    stored: StoredEvent
    courseRevision: CourseRevision
    mapRevision: MapRevision
    /**
     * Lagres på serveren for eieren, uten å deles: nøkkelen slipper ingen inn
     * før eieren åpner den. Gjelder bare når arrangementet opprettes der, og
     * bare der innloggingen gir brukere.
     */
    privat?: boolean
    /**
     * Kalles så snart nøkkelen er registrert på serveren (før kartet lastes opp),
     * så et avbrudd under opplastingen kan gjenopptas med samme nøkkel.
     */
    onNøkkel?: (nøkkel: string) => Promise<void> | void
  },
  meld?: MeldFramdrift,
): Promise<string> {
  const { stored, courseRevision, mapRevision, privat, onNøkkel } = arg
  const nøkkel = stored.shareCode ?? lagDelingsnøkkel()

  // Kartfila må være med. Uten den har den som blir med ingenting å vise
  // postene på, og en deling som ser ut til å ha gått bra ville endt i en tom
  // skjerm hos noen andre.
  const kartfil = await db.getMap(mapRevision.id)
  if (!kartfil) {
    throw new Error(
      'Fant ikke kartfila på denne enheten. Last opp kartet på nytt under Versjoner før du deler.',
    )
  }
  // Løypefila er derimot valgfri: revisjonen bærer den ferdig tolkede løypa, og
  // arrangementer fra før originalfila ble tatt vare på har ingen å sende.
  const løypefil = await db.getCourseFile(courseRevision.id)

  meld?.({ steg: 'Oppretter delingen …', andel: null })
  await krevServer(config)
  const fjernt = await server.finnArrangement(config, nøkkel)
  if (fjernt && fjernt.id !== stored.id) {
    // Praktisk talt umulig med en nøkkel på 99 bit, men å skrive over et annet
    // lags arrangement er ikke en feil vi vil oppdage i ettertid.
    throw new Error('Nøkkelen er i bruk av et annet arrangement. Prøv igjen.')
  }
  if (!fjernt) {
    await server.opprettArrangement(config, {
      id: stored.id,
      shareCode: nøkkel,
      title: stored.title,
      eventDate: stored.eventDate,
      ...(privat ? { privat: true } : {}),
    })
  }
  if (!stored.shareCode) await onNøkkel?.(nøkkel)

  meld?.({ steg: 'Sender løypene …', andel: null })
  await server.sendRevisjon(config, nøkkel, courseRevision)
  if (løypefil) {
    await server.sendRevisjonsfil(
      config,
      nøkkel,
      courseRevision.id,
      løypefil.buffer,
      (andel) => meld?.({ steg: 'Sender løypefila …', andel }),
    )
  }

  await server.sendRevisjon(config, nøkkel, mapRevision)
  await sendRevisjonsfil(
    config,
    nøkkel,
    mapRevision,
    kartfil.buffer,
    (andel) => meld?.({ steg: 'Laster opp kartet …', andel }),
  )

  // Peker på hva som gjelder til slutt, når filene faktisk ligger der. Blir
  // opplastingen avbrutt før dette, står arrangementet uten gjeldende versjoner
  // framfor å peke på filer som ikke kom fram.
  meld?.({ steg: 'Fullfører …', andel: null })
  await server.oppdaterArrangement(config, nøkkel, {
    title: stored.title,
    eventDate: stored.eventDate,
    courseRevId: courseRevision.id,
    mapRevId: mapRevision.id,
    controlCount: courseRevision.event.controls.length,
    // Bare når noe er fylt inn: et arrangement som deles på nytt med en
    // nøkkel serveren kjenner, skal ikke tømme det de andre har skrevet.
    ...(stored.kartinfo ? { kartinfo: stored.kartinfo } : {}),
    ...(stored.kartfarger ? { kartfarger: stored.kartfarger } : {}),
    ...(stored.moduler ? { moduler: stored.moduler } : {}),
    ...(stored.kartkropp ? { kartkropp: stored.kartkropp } : {}),
    ...(stored.serie ? { serie: stored.serie } : {}),
    ...(stored.løperlister ? { løperlister: stored.løperlister } : {}),
    ...(ingenDelte(delteUtgaver(stored.utskriftsutgaver))
      ? {}
      : { utskriftsutgaver: delteUtgaver(stored.utskriftsutgaver) }),
  })

  return nøkkel
}

/**
 * Et løp hentet til avspillingen fra «Se sporene» (`/lop/<kode>/kart`):
 * arrangementet, løypene og kartfila, bare i minnet. Ingenting av det lagres
 * på enheten — det er ikke et løp man arbeider i, bare ett man ser på, og en
 * ny innlasting henter det igjen (kartfila fra nettleserens hurtigbuffer).
 */
export interface Avspillingsløp {
  /** Aldri lagret: `avspilling` er satt, og `shareCode` er gjestenøkkelen. */
  stored: StoredEvent
  courseRev: CourseRevision
  mapRev: MapRevision
  kartfil: ArrayBuffer
}

/** Henter løpet bak en gjestenøkkel fra «Se sporene» til minnet, se `Avspillingsløp`. */
export async function hentAvspilling(
  config: ServerConfig,
  nøkkel: string,
  meld?: MeldFramdrift,
): Promise<Avspillingsløp> {
  meld?.({ steg: 'Henter løpet …', andel: null })
  await krevServer(config)
  const fjernt = await server.finnArrangement(config, nøkkel)
  if (!fjernt) throw new Error('Fant ikke løpet.')
  if (!fjernt.courseRevId || !fjernt.mapRevId) {
    throw new Error('Løpet har ikke fått kart og løyper på serveren ennå.')
  }
  const revisjoner = await server.hentRevisjonsliste(config, nøkkel)
  const løypelinje = finn(revisjoner, fjernt.courseRevId, 'løype')
  const kartrev = finn(revisjoner, fjernt.mapRevId, 'kart')
  const løyperev = await server.hentRevisjon(config, nøkkel, løypelinje.id)
  if (løyperev.kind !== 'løype') throw new Error('Fant ikke løypene på serveren.')
  if (!kartrev.hasFile) throw new Error('Kartfila mangler på serveren.')

  meld?.({ steg: 'Laster ned kartet …', andel: null })
  const kartfil = await server.hentRevisjonsfil(config, nøkkel, kartrev.id, (andel) =>
    meld?.({ steg: 'Laster ned kartet …', andel }),
  )

  const courseRev = db.medAppIder({ ...utenFilmerke(løyperev), eventId: fjernt.id })
  const mapRev: MapRevision = { ...utenFilmerke(kartrev), eventId: fjernt.id }
  const nå = new Date().toISOString()
  return {
    stored: {
      id: fjernt.id,
      title: fjernt.title,
      eventDate: fjernt.eventDate,
      courseRevId: courseRev.id,
      mapRevId: mapRev.id,
      controlCount: courseRev.event.controls.length,
      shareCode: nøkkel,
      avspilling: true,
      ...(fjernt.kartinfo ? { kartinfo: fjernt.kartinfo } : {}),
      ...(fjernt.kartfarger ? { kartfarger: fjernt.kartfarger } : {}),
      ...(fjernt.kartkropp ? { kartkropp: fjernt.kartkropp } : {}),
      createdAt: nå,
      updatedAt: nå,
    },
    courseRev,
    mapRev,
    kartfil,
  }
}

export interface HentetArrangement {
  /** Arrangementets id, å åpne etterpå. */
  id: string
  /** Falsk når enheten alt hadde arrangementet, og bare ble koblet til det. */
  nytt: boolean
  title: string
}

/** Et delt arrangement som ennå ikke har løypefil og kart. */
export interface VentendeArrangement {
  id: string
  title: string
  eventDate: string
  nøkkel: string
  /**
   * Klassene og løypene som er bestemt i arrangørsystemet, når de fulgte med.
   * Utkastet til løypefil bygges av dem, se lib/utkast.ts.
   */
  plan?: Klasseplan | null
  /**
   * Kodene klubben har postenheter til, når de fulgte med. Løypeleggeren ser
   * dem før hen har tegnet noe, se lib/postregister.ts.
   */
  postregister?: Postregister | null
}

/**
 * Arrangementet finnes på serveren, men uten løypefil og kart.
 *
 * Det skjer når arrangementet er opprettet et annet sted enn i appen — i
 * arrangørsystemet, der ledelsen setter opp løpet før løypeleggeren har noe å laste
 * opp. Da er ikke dette en feil for den som kommer hit, men en beskjed om at
 * filene skal lastes opp: appen ber om dem, lager arrangementet på enheten med
 * serverens id og nøkkel, og deler det med én gang (se `bliMed` og
 * `importEvent` i App.tsx). En ny id ville gjort det til et annet arrangement
 * enn det resten av laget og arrangørsystemet er koblet til.
 */
export class TomtDeltArrangement extends Error {
  arrangement: VentendeArrangement
  constructor(arrangement: VentendeArrangement) {
    super(
      `«${arrangement.title}» er opprettet, men har ingen løypefil og kart ennå. Last dem opp for å komme i gang.`,
    )
    this.arrangement = arrangement
  }
}

/**
 * Henter et delt arrangement med kart og løyper, og legger det på enheten.
 *
 * Hadde enheten det fra før — typisk den som delte det, eller noen som åpner
 * lenka igjen — lastes ingenting ned på nytt. Da er dette bare en kobling, og
 * det som måtte være endret kommer med ved neste synkronisering.
 */
export async function hentDeltArrangement(
  config: ServerConfig,
  nøkkel: string,
  meld?: MeldFramdrift,
): Promise<HentetArrangement> {
  meld?.({ steg: 'Slår opp nøkkelen …', andel: null })
  await krevServer(config)
  const fjernt = await server.finnArrangement(config, nøkkel)
  if (!fjernt) throw new Error('Fant ingen arrangement med den nøkkelen.')

  const fraFør = await db.getEvent(fjernt.id)
  if (fraFør) {
    if (fraFør.shareCode !== nøkkel) {
      await db.saveEvent({
        ...fraFør,
        shareCode: nøkkel,
        updatedAt: new Date().toISOString(),
      })
    }
    return { id: fraFør.id, nytt: false, title: fraFør.title }
  }

  if (!fjernt.courseRevId || !fjernt.mapRevId) {
    throw new TomtDeltArrangement({
      id: fjernt.id,
      title: fjernt.title,
      eventDate: fjernt.eventDate,
      nøkkel,
      plan: fjernt.plan ?? null,
      postregister: fjernt.postregister ?? null,
    })
  }

  meld?.({ steg: 'Henter versjonene …', andel: null })
  const revisjoner = await server.hentRevisjonsliste(config, nøkkel)
  const løypelinje = finn(revisjoner, fjernt.courseRevId, 'løype')
  const kartrev = finn(revisjoner, fjernt.mapRevId, 'kart')

  // Lista bærer ikke løypene; den som gjelder hentes i sin helhet.
  const løyperev = await server.hentRevisjon(config, nøkkel, løypelinje.id)
  if (løyperev.kind !== 'løype') {
    throw new Error('Fant ikke løypene på serveren. Delingen er ufullstendig.')
  }

  if (!kartrev.hasFile) {
    throw new Error(
      'Kartfila mangler på serveren. Be den som delte arrangementet om å laste opp kartet på nytt.',
    )
  }

  // Løypefila trenger vi ikke lese for å vise løypene — revisjonen bærer dem
  // ferdig tolket. Vi henter den likevel når den finnes, så versjonen kan lastes
  // ned igjen i originalformatet også fra denne enheten.
  let løypefil: ArrayBuffer | null = null
  if (løypelinje.hasFile) {
    meld?.({ steg: 'Henter løypefila …', andel: null })
    løypefil = await server.hentRevisjonsfil(
      config,
      nøkkel,
      løyperev.id,
      (andel) => meld?.({ steg: 'Henter løypefila …', andel }),
    )
  }

  meld?.({ steg: 'Laster ned kartet …', andel: null })
  const kartfil = await server.hentRevisjonsfil(
    config,
    nøkkel,
    kartrev.id,
    (andel) => meld?.({ steg: 'Laster ned kartet …', andel }),
  )

  const stored = await db.importSharedEvent({
    id: fjernt.id,
    title: fjernt.title,
    eventDate: fjernt.eventDate,
    shareCode: nøkkel,
    courseRevision: utenFilmerke(løyperev),
    courseFile: løypefil
      ? { name: løyperev.fileName, buffer: løypefil }
      : undefined,
    mapRevision: utenFilmerke(kartrev),
    mapFile: { name: kartrev.fileName, buffer: kartfil },
  })

  // Registeret er ikke en del av det som deles mellom enhetene; det hentes fra
  // serveren, og følger med fra første stund så advarslene står der med en gang.
  if (
    fjernt.postregister ||
    fjernt.plan ||
    fjernt.kartinfo ||
    fjernt.kartfarger ||
    fjernt.moduler ||
    fjernt.trinnoppsett ||
    fjernt.postmarkering ||
    fjernt.kartkropp ||
    fjernt.utskriftsutgaver ||
    fjernt.serie ||
    fjernt.løperlister
  ) {
    await db.saveEvent({
      ...stored,
      ...(fjernt.postregister ? { postregister: fjernt.postregister } : {}),
      ...(fjernt.plan ? { plan: fjernt.plan } : {}),
      ...(fjernt.kartinfo ? { kartinfo: fjernt.kartinfo } : {}),
      ...(fjernt.kartfarger ? { kartfarger: fjernt.kartfarger } : {}),
      // Den som blir med, får modulene laget bruker.
      ...(fjernt.moduler ? { moduler: fjernt.moduler } : {}),
      // Og trinnene laget bruker, med kravene som hører til.
      ...(fjernt.trinnoppsett ? medTrinnoppsett({}, fjernt.trinnoppsett) : {}),
      ...(fjernt.postmarkering ? { postmarkering: fjernt.postmarkering } : {}),
      ...(fjernt.kartkropp ? { kartkropp: fjernt.kartkropp } : {}),
      ...(fjernt.serie ? { serie: fjernt.serie } : {}),
      ...(fjernt.løperlister ? { løperlister: fjernt.løperlister } : {}),
      ...(fjernt.utskriftsutgaver
        ? { utskriftsutgaver: medDelte(undefined, fjernt.utskriftsutgaver) }
        : {}),
    })
  }

  return { id: stored.id, nytt: true, title: stored.title }
}

// --- Versjoner etter den første delingen -----------------------------------

export interface RevisjonsSynk {
  /** Versjoner sendt herfra, som de andre i laget ikke hadde. */
  sendte: Revision[]
  /** Versjoner som kom inn fra andre. */
  nye: Revision[]
  /**
   * Versjonene enheten byttet til. Arrangementet er alt oppdatert i basen, så
   * appen trenger bare å lese det inn på nytt.
   */
  ibruk: Revision[]
  /**
   * Versjonene som fikk originalfila si etterpå, uten å være nye.
   *
   * Fila kan ha kommet på serveren først etter at versjonen ble tatt i bruk. Da
   * er det ingenting nytt å vise, men det er nettopp denne fila som gjør at
   * feltrettelser kan skrives tilbake herfra — se `hentManglendeFiler`.
   */
  filer: Revision[]
  /**
   * Sann når postregisteret eller klasseplanen fra arrangørsystemet, eller
   * navnet, datoen, kartopplysningene, kartets farger eller arbeidsområdet fra
   * en annen i laget, er endret siden sist. De er alt lagret på arrangementet i basen;
   * appen leser det inn på nytt.
   */
  register: boolean
}

/**
 * Synkroniserer versjonene av løype og kart med resten av laget.
 *
 * Uten dette stanset delingen ved den første opplastingen: løypeleggeren kunne
 * skrive feltrettelsene inn i løypa som versjon 2, men de andre satt igjen med
 * versjon 1 og fikk aldri vite at det var kommet en ny. Statusen spredte seg,
 * løypa gjorde det ikke.
 *
 * Tre regler holder dette forutsigbart:
 *
 * **Bare det som er nyere sendes opp.** Versjoner som er eldre enn det serveren
 * alt har, blir liggende på enheten som laget dem. Ellers ville en telefon som
 * ble med i delingen begynt å laste opp hele sin egen forhistorie — og gamle
 * kartfiler er åtte megabyte stykket.
 *
 * **Peket flyttes bare av den som lager noe nytt.** Serverens `courseRevId` er
 * lagets gjeldende versjon, og den settes når en enhet nettopp har sendt opp
 * den versjonen den selv bruker. Å ta i bruk en gammel versjon lokalt — for å
 * se på noe — er derfor en lokal handling, og river ingen andre med seg.
 *
 * **Enheten bytter når laget bytter, og bare da.** Den husker hvilke versjoner
 * laget brukte sist den rettet seg etter dem (`Lagetspek`). Har laget ikke byttet
 * siden, har brukeren selv valgt det som står, og skal ikke dras tilbake hvert
 * halve minutt. At versjonen nettopp kom inn, er ikke nok å gå etter: den som
 * laster opp, sender opplysningene først, så fila, og bytter til slutt, og en
 * enhet som synker imens, har alt versjonen når laget går over til den.
 */
export async function synkRevisjoner(
  config: ServerConfig,
  nøkkel: string,
  eventId: string,
  meld?: MeldFramdrift,
): Promise<RevisjonsSynk> {
  const fjernt = await server.finnArrangement(config, nøkkel)
  if (!fjernt) throw new Error('Fant ingen arrangement med den nøkkelen.')

  const stored = await db.getEvent(eventId)
  if (!stored) throw new Error('Fant ikke arrangementet på enheten.')

  const fraArrangør = await lagreFraArrangør(stored, fjernt)
  const kartinfo = await synkKartinfo(config, nøkkel, eventId, fjernt)
  const kartfarger = await synkKartfarger(config, nøkkel, eventId, fjernt)
  // Leser arrangementet på nytt: feltene over kan ha lagret det.
  const moduler = await synkModuler(config, nøkkel, eventId, fjernt)
  const trinn = await synkTrinnoppsett(config, nøkkel, eventId, fjernt)
  const postmarkering = await synkPostmarkering(config, nøkkel, eventId, fjernt)
  const kartkropp = await synkKartkropp(config, nøkkel, eventId, fjernt)
  const utgaver = await synkUtgaver(config, nøkkel, eventId, fjernt)
  const serie = await synkSerie(config, nøkkel, eventId, fjernt)
  const løperlister = await synkLøperlister(config, nøkkel, eventId, fjernt)
  const navn = await synkNavn(config, nøkkel, eventId, fjernt)
  const register =
    fraArrangør ||
    kartinfo ||
    kartfarger ||
    moduler ||
    trinn ||
    postmarkering ||
    kartkropp ||
    utgaver ||
    serie ||
    løperlister ||
    navn

  // Lista er slank: den bærer ikke løypene, bare hvem og hvilket nummer. Det er
  // den som spørres hvert halve minutt, se `hentRevisjonsliste`.
  const fjerne = await server.hentRevisjonsliste(config, nøkkel)
  const lokale = await db.listRevisions(eventId)

  // Filene som mangler på hver sin side fylles ut i samme slengen, og de nye
  // opplastingene regnes med som sendt: en commit som strandet fordi fila røk,
  // skal få peket flyttet etter seg når fila endelig kom fram.
  const sendte = [
    ...(await sendNyereRevisjoner(config, nøkkel, lokale, fjerne, meld)),
    ...(await fyllManglendeFiler(
      config,
      nøkkel,
      stored,
      lokale,
      fjerne,
      fjernt,
      meld,
    )),
  ]
  await flyttPek(config, nøkkel, stored, sendte, fjerne, fjernt)

  // Peket leses om igjen når vi selv har sendt noe opp: rakk en annen i laget å
  // flytte det i mellomtiden, er den vi har blitt gammel. Uten dette ville
  // versjonen deres blitt liggende her uten fil og uten å bli tatt i bruk — og
  // ved neste synk er den ikke ny lenger, så sjansen kommer ikke igjen.
  const gjeldende =
    sendte.length > 0
      ? ((await server.finnArrangement(config, nøkkel)) ?? fjernt)
      : fjernt

  const nye = await hentNyeRevisjoner(
    config,
    nøkkel,
    eventId,
    lokale,
    fjerne,
    gjeldende,
    meld,
  )
  const ibruk = await taIBruk(config, nøkkel, eventId, stored, nye, fjerne, gjeldende, meld)
  let filer: Revision[] = []
  try {
    filer = await hentManglendeFiler(config, nøkkel, eventId, fjerne, meld)
  } catch (err) {
    // Byttet er alt skrevet, og må fram til appen: ellers viste den den gamle
    // versjonen til arrangementet ble åpnet på nytt. Fila prøves igjen ved neste
    // synk.
    if (ibruk.length === 0) throw err
  }

  return { sendte, nye, ibruk, filer, register }
}

/**
 * Tar vare på postregisteret og klasseplanen serveren har, når de er andre enn
 * enhetens.
 *
 * Begge eies av arrangørsystemet og går bare denne veien. `updatedAt` røres ikke:
 * dette er ikke en endring noen på enheten har gjort. En server fra før feltene
 * fantes sender dem ikke, og da blir det som står, stående.
 */
async function lagreFraArrangør(
  stored: StoredEvent,
  fjernt: DeltArrangement,
): Promise<boolean> {
  const endring: Partial<Pick<StoredEvent, 'postregister' | 'plan'>> = {}
  for (const felt of ['postregister', 'plan'] as const) {
    if (fjernt[felt] === undefined) continue
    const nytt = fjernt[felt] ?? null
    if (JSON.stringify(nytt) === JSON.stringify(stored[felt] ?? null)) continue
    // Tildelingen er trygg: feltet og verdien kommer fra samme nøkkel.
    Object.assign(endring, { [felt]: nytt })
  }
  if (Object.keys(endring).length === 0) return false
  // Leses på nytt rett før skrivingen, så en innstilling som ble endret mens
  // svaret var underveis, ikke skrives over med den gamle.
  const fersk = (await db.getEvent(stored.id)) ?? stored
  await db.saveEvent({ ...fersk, ...endring })
  return true
}

/**
 * Sender kartopplysningene som er endret her, eller tar imot lagets.
 *
 * Den siste som sender, vinner — som for et navn på et arrangement. Det som er
 * endret her og ikke sendt (`kartinfoUsendt`), går foran det serveren har; ellers
 * er serverens utgave lagets, og den tas inn. En server fra før feltet fantes,
 * sender det ikke, og da blir det som står, stående.
 *
 * Returnerer sann når enhetens utgave ble byttet ut.
 */
async function synkKartinfo(
  config: ServerConfig,
  nøkkel: string,
  eventId: string,
  fjernt: DeltArrangement,
  kjent?: StoredEvent,
): Promise<boolean> {
  return synkFelt(config, nøkkel, eventId, fjernt, kjent, {
    felt: 'kartinfo',
    usendt: 'kartinfoUsendt',
    lokal: (e) => e.kartinfo ?? null,
    like: sammeKartinfo,
    sett: (e, v) => ({ ...e, kartinfo: v }),
  })
}

/**
 * Sender fargene i kartet som er endret her, eller tar imot lagets — på samme
 * måte som `synkKartinfo`, med `kartfargerUsendt` som merket.
 */
async function synkKartfarger(
  config: ServerConfig,
  nøkkel: string,
  eventId: string,
  fjernt: DeltArrangement,
  kjent?: StoredEvent,
): Promise<boolean> {
  return synkFelt(config, nøkkel, eventId, fjernt, kjent, {
    felt: 'kartfarger',
    usendt: 'kartfargerUsendt',
    lokal: (e) => e.kartfarger ?? null,
    like: sammeFargejustering,
    // Kartfilas farger er fraværet av en justering på enheten.
    sett: (e, v) => {
      const ut: StoredEvent = { ...e, kartfarger: v ?? undefined }
      if (!v) delete ut.kartfarger
      return ut
    },
  })
}

/**
 * Sender modulene som er endret her, eller tar imot lagets — som
 * `synkKartfarger`, med `modulerUsendt` som merket. Uten valg (`null` på
 * serveren, ingen `moduler` på enheten) gjelder alle.
 */
async function synkModuler(
  config: ServerConfig,
  nøkkel: string,
  eventId: string,
  fjernt: DeltArrangement,
): Promise<boolean> {
  return synkFelt(config, nøkkel, eventId, fjernt, undefined, {
    felt: 'moduler',
    usendt: 'modulerUsendt',
    lokal: (e) => e.moduler ?? null,
    like: sammeModuler,
    sett: (e, v) => {
      const ut: StoredEvent = { ...e, moduler: v ?? undefined }
      if (!v) delete ut.moduler
      return ut
    },
  })
}

/**
 * Sender postmarkeringen som er endret her, eller tar imot lagets — som
 * `synkModuler`, med `postmarkeringUsendt` som merket. `null` er at ingen har
 * svart.
 */
async function synkPostmarkering(
  config: ServerConfig,
  nøkkel: string,
  eventId: string,
  fjernt: DeltArrangement,
): Promise<boolean> {
  return synkFelt(config, nøkkel, eventId, fjernt, undefined, {
    felt: 'postmarkering',
    usendt: 'postmarkeringUsendt',
    lokal: (e) => e.postmarkering ?? null,
    like: (a, b) => (a ?? null) === (b ?? null),
    sett: (e, v) => {
      const ut: StoredEvent = { ...e, postmarkering: v ?? undefined }
      if (!v) delete ut.postmarkering
      return ut
    },
  })
}

/**
 * Sender serien som er endret her, eller tar imot lagets — som `synkModuler`,
 * med `serieUsendt` som merket. `null` er ingen serie.
 */
async function synkSerie(
  config: ServerConfig,
  nøkkel: string,
  eventId: string,
  fjernt: DeltArrangement,
): Promise<boolean> {
  return synkFelt(config, nøkkel, eventId, fjernt, undefined, {
    felt: 'serie',
    usendt: 'serieUsendt',
    lokal: (e) => vaskSerie(e.serie),
    like: (a, b) => vaskSerie(a) === vaskSerie(b),
    sett: (e, v) => {
      const ut: StoredEvent = { ...e, serie: v ?? undefined }
      if (!v) delete ut.serie
      return ut
    },
  })
}

/**
 * Sender løperlistene som er endret her, eller tar imot lagets — som
 * `synkModuler`, med `løperlisterUsendt` som merket. `null` er ingen løpere.
 */
async function synkLøperlister(
  config: ServerConfig,
  nøkkel: string,
  eventId: string,
  fjernt: DeltArrangement,
): Promise<boolean> {
  return synkFelt(config, nøkkel, eventId, fjernt, undefined, {
    felt: 'løperlister',
    usendt: 'løperlisterUsendt',
    lokal: (e) => e.løperlister ?? null,
    like: sammeLøperlister,
    sett: (e, v) => {
      const ut: StoredEvent = { ...e, løperlister: v ?? undefined }
      if (!v) delete ut.løperlister
      return ut
    },
  })
}

/** Navnet og datoen på arrangementet, med merket for at hver er endret her. */
const NAVNEFELT = [
  { felt: 'title', usendt: 'tittelUsendt' },
  { felt: 'eventDate', usendt: 'datoUsendt' },
] as const

/** Om serveren tar imot verdien. En den avviser, ville stanset hele synken. */
function kanSendes(felt: 'title' | 'eventDate', verdi: string): boolean {
  return felt === 'title' ? verdi.trim() !== '' : /^\d{4}-\d{2}-\d{2}/.test(verdi)
}

/**
 * Sender navnet og datoen som er endret her, eller tar imot lagets. Den siste
 * som sender, vinner, som for serien.
 *
 * Før navnet ble synket, ble et bytte stående på enheten uten noe merke.
 * Serveren sier derfor når navnet sist ble endret der (`navnEndret`): er det
 * aldri skjedd, er et annet navn på enheten et bytte som aldri ble sendt, og
 * det sendes nå. Ellers er serverens det nyeste, og det tas inn — også på en
 * enhet som fortsatt har det gamle navnet.
 *
 * Svaret fra serveren er fasiten: den som ikke har rett til å endre navnet,
 * får lagets tilbake, og enheten spør ikke på nytt ved hver synk.
 */
async function synkNavn(
  config: ServerConfig,
  nøkkel: string,
  eventId: string,
  fjernt: DeltArrangement,
): Promise<boolean> {
  const lagret = await db.getEvent(eventId)
  if (!lagret) return false

  const sendt: Partial<Pick<StoredEvent, 'title' | 'eventDate'>> = {}
  for (const { felt, usendt } of NAVNEFELT) {
    const aldriSendt = fjernt.navnEndret === null && lagret[felt].trim() !== fjernt[felt]
    if ((lagret[usendt] || aldriSendt) && kanSendes(felt, lagret[felt])) {
      sendt[felt] = lagret[felt]
    }
  }
  if (Object.keys(sendt).length === 0) return taInnNavn(eventId, fjernt)

  const svar = await server.oppdaterArrangement(config, nøkkel, sendt)
  // Ble navnet byttet igjen mens svaret var underveis, står det nye med merket
  // sitt, og sendes ved neste runde.
  const fersk = await db.getEvent(eventId)
  if (!fersk) return false
  const neste: StoredEvent = { ...fersk }
  for (const { felt, usendt } of NAVNEFELT) {
    if (sendt[felt] === undefined || fersk[felt] !== sendt[felt]) continue
    neste[felt] = svar[felt]
    delete neste[usendt]
  }
  await db.saveEvent(neste)
  return NAVNEFELT.some(({ felt }) => neste[felt] !== fersk[felt])
}

/**
 * Tar inn navnet og datoen fra serveren, når de er endret der og ikke venter
 * på å bli sendt herfra. `updatedAt` røres ikke: dette er ikke en endring noen
 * på enheten har gjort.
 */
async function taInnNavn(
  eventId: string,
  fjernt: Pick<DeltArrangement, 'title' | 'eventDate' | 'navnEndret'>,
): Promise<boolean> {
  if (!fjernt.navnEndret) return false
  const lagret = await db.getEvent(eventId)
  if (!lagret) return false
  const neste: StoredEvent = { ...lagret }
  for (const { felt, usendt } of NAVNEFELT) {
    if (!lagret[usendt]) neste[felt] = fjernt[felt]
  }
  if (NAVNEFELT.every(({ felt }) => neste[felt] === lagret[felt])) return false
  await db.saveEvent(neste)
  return true
}

/**
 * Tar inn nye navn og datoer fra lista over arrangementene på serveren, så
 * startsida viser dem uten at hvert arrangement må åpnes først. Gir sann når
 * noe ble endret på enheten.
 */
export async function taImotNavn(
  mine: readonly Pick<MittArrangement, 'id' | 'title' | 'eventDate' | 'navnEndret'>[],
): Promise<boolean> {
  let endret = false
  for (const fjernt of mine) {
    if (await taInnNavn(fjernt.id, fjernt)) endret = true
  }
  return endret
}

/** Trinnoppsettet slik det står på enheten, i formen laget deler. */
export function trinnoppsettFra(e: StoredEvent): Trinnoppsett {
  const steg = aktiveSteg(e.steg)
  return {
    steg,
    kontrollAvAnnen: (e.kontrollAvAnnen ?? []).filter((s) => steg.includes(s)),
    streng: e.strengForAlle === true,
  }
}

/** Feltene på arrangementet som lagets trinnoppsett setter. */
function medTrinnoppsett<T extends Partial<StoredEvent>>(e: T, v: Trinnoppsett): T {
  return {
    ...e,
    steg: v.steg,
    kontrollAvAnnen: v.kontrollAvAnnen,
    strengForAlle: v.streng,
  }
}

/**
 * Sender trinnoppsettet som er endret her, eller tar imot lagets — som
 * `synkModuler`, med `trinnoppsettUsendt` som merket.
 *
 * Har serveren aldri fått noe (`null`), blir det enheten har, stående: før
 * dette ble delt, satte hver sitt, og ingen av dem er mer riktig enn de
 * andre. Første gang noen med retten endrer oppsettet, sendes det, og fra da
 * av har hele laget det samme.
 */
async function synkTrinnoppsett(
  config: ServerConfig,
  nøkkel: string,
  eventId: string,
  fjernt: DeltArrangement,
): Promise<boolean> {
  const lagret = await db.getEvent(eventId)
  if (!lagret) return false
  if (!lagret.trinnoppsettUsendt && !fjernt.trinnoppsett) return false
  return synkFelt(config, nøkkel, eventId, fjernt, lagret, {
    felt: 'trinnoppsett',
    usendt: 'trinnoppsettUsendt',
    lokal: trinnoppsettFra,
    like: sammeTrinnoppsett,
    sett: (e, v) => (v ? medTrinnoppsett(e, v) : e),
  })
}

/**
 * Sender utgavene og utskriftsinnstillingene som er endret her, eller tar
 * imot lagets — som `synkKartinfo`, med `utskriftsutgaverUsendt` som merket.
 * Trykket som står nå, og hvilke innstillinger som sist ble brukt, er
 * enhetens og blir stående (`medDelte`).
 *
 * Har serveren aldri fått noe (`null`), mens enheten har utgaver fra før de
 * ble delt, sendes enhetens framfor at de blir borte.
 */
async function synkUtgaver(
  config: ServerConfig,
  nøkkel: string,
  eventId: string,
  fjernt: DeltArrangement,
): Promise<boolean> {
  if (fjernt.utskriftsutgaver === undefined) return false
  let lagret = await db.getEvent(eventId)
  if (!lagret) return false
  if (
    fjernt.utskriftsutgaver === null &&
    !lagret.utskriftsutgaverUsendt &&
    !ingenDelte(delteUtgaver(lagret.utskriftsutgaver))
  ) {
    lagret = { ...lagret, utskriftsutgaverUsendt: true }
    await db.saveEvent(lagret)
  }
  return synkFelt(config, nøkkel, eventId, fjernt, lagret, {
    felt: 'utskriftsutgaver',
    usendt: 'utskriftsutgaverUsendt',
    lokal: (e) => delteUtgaver(e.utskriftsutgaver),
    like: sammeDelte,
    sett: (e, v) => ({ ...e, utskriftsutgaver: medDelte(e.utskriftsutgaver, v) }),
  })
}

type Deltfelt =
  | 'kartinfo'
  | 'kartfarger'
  | 'moduler'
  | 'trinnoppsett'
  | 'postmarkering'
  | 'utskriftsutgaver'
  | 'serie'
  | 'løperlister'

/** Et felt på arrangementet som skrives fra appen, og der den siste som sender, vinner. */
interface DeltFelt<K extends Deltfelt> {
  felt: K
  usendt:
    | 'kartinfoUsendt'
    | 'kartfargerUsendt'
    | 'modulerUsendt'
    | 'trinnoppsettUsendt'
    | 'postmarkeringUsendt'
    | 'utskriftsutgaverUsendt'
    | 'serieUsendt'
    | 'løperlisterUsendt'
  lokal: (e: StoredEvent) => NonNullable<DeltArrangement[K]> | null
  like: (a: DeltArrangement[K], b: DeltArrangement[K]) => boolean
  sett: (e: StoredEvent, v: NonNullable<DeltArrangement[K]> | null) => StoredEvent
}

async function synkFelt<K extends Deltfelt>(
  config: ServerConfig,
  nøkkel: string,
  eventId: string,
  fjernt: DeltArrangement,
  kjent: StoredEvent | undefined,
  d: DeltFelt<K>,
): Promise<boolean> {
  const lagret = kjent ?? (await db.getEvent(eventId))
  if (!lagret) return false

  if (lagret[d.usendt]) {
    const sendt = d.lokal(lagret)
    await server.oppdaterArrangement(config, nøkkel, { [d.felt]: sendt })
    // Merket tas bort bare om det som står nå, er det som ble sendt. Ble
    // verdien endret igjen mens svaret var underveis, skal den sendes ved
    // neste runde.
    const fersk = await db.getEvent(eventId)
    if (fersk?.[d.usendt] && d.like(d.lokal(fersk), sendt)) {
      const uten: StoredEvent = { ...fersk }
      delete uten[d.usendt]
      await db.saveEvent(uten)
    }
    return false
  }

  const fjern = fjernt[d.felt]
  if (fjern === undefined) return false
  if (d.like(fjern, d.lokal(lagret))) return false
  // `updatedAt` røres ikke: dette er ikke en endring noen på enheten har gjort.
  await db.saveEvent(d.sett(lagret, (fjern ?? null) as NonNullable<DeltArrangement[K]> | null))
  return true
}

/**
 * Sender arbeidsområdet (`kartkropp`) som er endret her, eller tar imot lagets.
 * Samme prinsipp som `synkKartinfo`: den siste som sender, vinner.
 */
async function synkKartkropp(
  config: ServerConfig,
  nøkkel: string,
  eventId: string,
  fjernt: DeltArrangement,
): Promise<boolean> {
  const lagret = await db.getEvent(eventId)
  if (!lagret) return false

  if (lagret.kartkroppUsendt) {
    const sendt = lagret.kartkropp ?? null
    await server.oppdaterArrangement(config, nøkkel, { kartkropp: sendt })
    const fersk = await db.getEvent(eventId)
    if (fersk?.kartkroppUsendt && sammeKartkropp(fersk.kartkropp, sendt)) {
      const uten: StoredEvent = { ...fersk }
      delete uten.kartkroppUsendt
      await db.saveEvent(uten)
    }
    return false
  }

  if (fjernt.kartkropp === undefined) return false
  if (sammeKartkropp(fjernt.kartkropp, lagret.kartkropp)) return false
  await db.saveEvent({ ...lagret, kartkropp: fjernt.kartkropp ?? null })
  return true
}

/**
 * Laster opp filer til versjoner serveren kjenner, men mangler fila til.
 *
 * `sendNyereRevisjoner` hopper over alt serveren alt har en rad for, og det er
 * riktig for metadataene. Men en opplasting går i to steg — først revisjonen, så
 * fila — og ryker dekningen mellom dem, blir raden stående uten fil. Da ville
 * ingen senere synk noensinne tatt den igjen: revisjonen er ikke ny lenger, og
 * en commit som strandet slik var permanent strandet.
 *
 * Bare versjonene som er i bruk fylles ut, enhetens egne og lagets. Det er dem
 * noen faktisk trenger fila til — for å skrive rettelser tilbake, eller for å
 * laste ned versjonen i sitt eget format. Å fylle ut alle ville dessuten kjempet
 * mot oppryddingen på serveren, som med vilje sletter filene til gamle versjoner
 * og beholder nettopp dem som er i bruk.
 */
async function fyllManglendeFiler(
  config: ServerConfig,
  nøkkel: string,
  stored: StoredEvent,
  lokale: Revision[],
  fjerne: SlankRevisjon[],
  fjernt: DeltArrangement,
  meld?: MeldFramdrift,
): Promise<Revision[]> {
  const ibruk = iBrukIder(stored, fjernt)
  const fylte: Revision[] = []

  for (const revisjon of lokale.filter((r) => ibruk.has(r.id))) {
    // Serveren må kjenne revisjonen, men mangle fila. Har den ingen rad, er det
    // `sendNyereRevisjoner` sin oppgave, og den har alt hatt sjansen.
    const linje = fjerne.find((r) => r.id === revisjon.id)
    if (!linje || linje.hasFile) continue

    const fil = await db.getRevisionFile(revisjon)
    if (!fil) continue

    const hva = revisjon.kind === 'løype' ? 'løypefila' : 'kartet'
    const steg = `Sender ${hva} v${revisjon.n} …`
    meld?.({ steg, andel: null })
    await sendRevisjonsfil(config, nøkkel, revisjon, fil.buffer, (andel) =>
      meld?.({ steg, andel }),
    )
    fylte.push(revisjon)
  }

  return fylte
}

/**
 * Henter fila til versjonene som er i bruk her, men som ligger uten fil.
 *
 * En løyperevisjon tas i bruk selv om originalfila ikke fulgte med: løypa ligger
 * ferdig tolket i revisjonen, så postene vises uansett, og det er riktig — å
 * vente på en fil ville holdt laget tilbake fra en løype de skal ut på.
 *
 * Men uten originalfila kan feltrettelsene ikke skrives tilbake i den herfra, og
 * `hentNyeRevisjoner` henter fila bare i det ene øyeblikket revisjonen er ny. Var
 * fila ikke kommet opp da — en opplasting som røk i skogkanten og gikk gjennom i
 * andre forsøk — kom sjansen aldri igjen, og enheten sto for godt på en versjon
 * den ikke kunne skrive i. Derfor spørres det på nytt ved hver synk: det koster
 * ingenting når fila alt ligger her, som er det vanlige.
 */
async function hentManglendeFiler(
  config: ServerConfig,
  nøkkel: string,
  eventId: string,
  fjerne: SlankRevisjon[],
  meld?: MeldFramdrift,
): Promise<Revision[]> {
  // Leses på nytt: `taIBruk` kan nettopp ha flyttet peket, og det er den
  // versjonen som gjelder nå vi trenger fila til.
  const stored = await db.getEvent(eventId)
  if (!stored) return []

  const hentede: Revision[] = []
  for (const id of [stored.courseRevId, stored.mapRevId]) {
    if (!id) continue
    const linje = fjerne.find((r) => r.id === id)
    if (!linje?.hasFile) continue

    if (await db.hasRevisionFile(linje)) continue
    const lokal = await db.getRevision(id)
    if (!lokal) continue

    await hentFilTilRevisjon(config, nøkkel, lokal, meld)
    hentede.push(lokal)
  }

  return hentede
}

/**
 * Sender fila til en versjon. Er det et kart fra kartarkivet uten endringer,
 * spørres serveren først om den kan vise til fila der (`lenkTilKartarkiv`):
 * da ligger kartet én gang på serveren, ikke én gang til for hvert løp, og
 * ingenting lastes opp. Ellers, eller om det går galt, lastes fila opp.
 */
async function sendRevisjonsfil(
  config: ServerConfig,
  nøkkel: string,
  revisjon: Revision,
  buffer: ArrayBuffer,
  framdrift?: server.Framdrift,
): Promise<void> {
  if (revisjon.kind === 'kart' && revisjon.arkivkart && !revisjon.endringer) {
    try {
      const sha256 = await sha256Heks(buffer)
      if (await server.lenkTilKartarkiv(config, nøkkel, revisjon.id, revisjon.arkivkart, sha256)) {
        framdrift?.(1, buffer.byteLength)
        return
      }
    } catch {
      // En server uten ruta, eller ingen `crypto.subtle`: fila lastes opp.
    }
  }
  await server.sendRevisjonsfil(config, nøkkel, revisjon.id, buffer, framdrift)
}

async function sha256Heks(buffer: ArrayBuffer): Promise<string> {
  const sum = new Uint8Array(await crypto.subtle.digest('SHA-256', buffer))
  return Array.from(sum, (b) => b.toString(16).padStart(2, '0')).join('')
}

/** Versjonene som er i bruk — her og hos laget. */
function iBrukIder(
  stored: StoredEvent,
  fjernt: DeltArrangement,
): Set<string> {
  return new Set(
    [
      stored.courseRevId,
      stored.mapRevId,
      fjernt.courseRevId,
      fjernt.mapRevId,
    ].filter((id): id is string => Boolean(id)),
  )
}

/**
 * Sender opp versjoner serveren ikke har, nyeste sist.
 *
 * Grensen er det høyeste versjonsnummeret serveren alt har av samme art:
 * forhistorien til en enhet som ble med underveis er ikke lagets sak, og skal
 * ikke koste et par megabyte per synkronisering å slippe å sende.
 */
async function sendNyereRevisjoner(
  config: ServerConfig,
  nøkkel: string,
  lokale: Revision[],
  fjerne: SlankRevisjon[],
  meld?: MeldFramdrift,
): Promise<Revision[]> {
  const fjerneIder = new Set(fjerne.map((r) => r.id))
  const nyesteFjerne = new Map<Revision['kind'], number>()
  for (const r of fjerne) {
    nyesteFjerne.set(r.kind, Math.max(nyesteFjerne.get(r.kind) ?? 0, r.n))
  }

  const åSende = lokale
    // Likt nummer sendes også: to som lagde hver sin versjon 2 offline skal
    // begge komme fram, framfor at den ene forsvinner i det stille.
    .filter((r) => !fjerneIder.has(r.id) && r.n >= (nyesteFjerne.get(r.kind) ?? 0))
    .sort((a, b) => a.n - b.n)

  const sendte: Revision[] = []
  for (const revisjon of åSende) {
    const hva = revisjon.kind === 'løype' ? 'løypene' : 'kartet'
    meld?.({ steg: `Sender ${hva} v${revisjon.n} …`, andel: null })
    await server.sendRevisjon(config, nøkkel, revisjon)

    // Gamle versjoner kan ha fått fila ryddet bort, og arrangementer hentet fra
    // en deling kan ha kommet uten løypefil. Da er metadataene alt som skal opp.
    const fil = await db.getRevisionFile(revisjon)
    if (fil) {
      await sendRevisjonsfil(
        config,
        nøkkel,
        revisjon,
        fil.buffer,
        (andel) => meld?.({ steg: `Sender ${hva} v${revisjon.n} …`, andel }),
      )
    }
    sendte.push(revisjon)
  }
  return sendte
}

/**
 * Peker lagets gjeldende versjon på det enheten nettopp sendte opp.
 *
 * Bare da: hadde serveren versjonen fra før, er dette et lokalt bytte og ikke en
 * beskjed til laget. Nummeret sjekkes i tillegg, slik at en versjon 2 som lå i kø
 * mens noen andre rakk å sende opp versjon 3, ikke setter laget tilbake.
 */
async function flyttPek(
  config: ServerConfig,
  nøkkel: string,
  stored: StoredEvent,
  sendte: Revision[],
  fjerne: SlankRevisjon[],
  fjernt: DeltArrangement,
): Promise<void> {
  const felt: Parameters<typeof server.oppdaterArrangement>[2] = {}

  const løype = sendte.find((r) => r.id === stored.courseRevId)
  if (løype?.kind === 'løype' && ikkeEldre(løype, fjernt.courseRevId, fjerne)) {
    felt.courseRevId = løype.id
    felt.controlCount = løype.event.controls.length
  }

  const kart = sendte.find((r) => r.id === stored.mapRevId)
  if (kart?.kind === 'kart' && ikkeEldre(kart, fjernt.mapRevId, fjerne)) {
    felt.mapRevId = kart.id
  }

  if (Object.keys(felt).length > 0) {
    await server.oppdaterArrangement(config, nøkkel, felt)
  }
}

function ikkeEldre(
  revisjon: Revision,
  gjeldendeId: string | null,
  fjerne: SlankRevisjon[],
): boolean {
  const gjeldende = fjerne.find((r) => r.id === gjeldendeId)
  return !gjeldende || revisjon.n >= gjeldende.n
}

/**
 * Henter inn versjoner enheten ikke har, og fila til dem som skal vises nå.
 *
 * Metadataene tas alltid med, så hele lagets versjonshistorikk kan sammenliknes.
 * For en løyperevisjon hører løypa til metadataene — uten den er det ingenting å
 * sammenlikne — og den ligger ikke i lista, så den hentes for seg. Det er én
 * spørring per ny versjon, ikke per synk, og det er hele poenget med at lista er
 * slank.
 *
 * Filene er en annen sak: en OCAD-fil er åtte megabyte, og å hente hver gamle
 * utgave av kartet ned på en telefon i skogkanten ville kostet mer enn det ga.
 * De hentes når versjonen skal brukes, se `hentFilTilRevisjon`.
 */
async function hentNyeRevisjoner(
  config: ServerConfig,
  nøkkel: string,
  eventId: string,
  lokale: Revision[],
  fjerne: SlankRevisjon[],
  fjernt: DeltArrangement,
  meld?: MeldFramdrift,
): Promise<Revision[]> {
  const lokaleIder = new Set(lokale.map((r) => r.id))
  const nye: Revision[] = []

  for (const linje of fjerne
    .filter((r) => !lokaleIder.has(r.id))
    .sort((a, b) => a.n - b.n)) {
    const hva = linje.kind === 'løype' ? 'løypene' : 'kartet'
    meld?.({ steg: `Henter ${hva} v${linje.n} …`, andel: null })

    // En kartrevisjon står ferdig i lista; en løyperevisjon mangler løypa.
    const revisjon =
      linje.kind === 'løype'
        ? utenFilmerke(await server.hentRevisjon(config, nøkkel, linje.id))
        : utenFilmerke(linje)

    const gjeldende = linje.id === fjernt.courseRevId || linje.id === fjernt.mapRevId
    let fil: { name: string; buffer: ArrayBuffer } | undefined
    if (gjeldende && linje.hasFile) {
      const steg = `Henter ${linje.kind === 'løype' ? 'løypefila' : 'kartet'} v${linje.n} …`
      meld?.({ steg, andel: null })
      fil = {
        name: linje.fileName,
        buffer: await server.hentRevisjonsfil(config, nøkkel, linje.id, (andel) =>
          meld?.({ steg, andel }),
        ),
      }
    }

    await db.putRemoteRevision(eventId, revisjon, fil)
    nye.push(revisjon)
  }

  return nye
}

/**
 * Tar i bruk versjonene laget har gått over til siden sist.
 *
 * Peket skrives til basen her framfor i appen, slik at byttet er gjort selv om
 * appen skulle bli lukket i samme øyeblikk. Ellers kunne versjonen ligget nede
 * på enheten uten at noen fikk vite at den fantes.
 *
 * Hva laget brukte sist (`Lagetspek`), skrives først når enheten har rettet seg
 * etter det. Et kart som mangler fila, er derfor fortsatt et bytte som venter,
 * og prøves igjen ved neste synk.
 */
async function taIBruk(
  config: ServerConfig,
  nøkkel: string,
  eventId: string,
  før: StoredEvent,
  nye: Revision[],
  fjerne: SlankRevisjon[],
  fjernt: DeltArrangement,
  meld?: MeldFramdrift,
): Promise<Revision[]> {
  const sist = await db.lesLagetspek(eventId)
  // Nedlastingene kan ha tatt et minutt, og i mellomtiden kan noen ha byttet
  // versjon for hånd. Da er det den ferske utgaven som gjelder, ikke den synken
  // begynte med.
  const start = (await db.getEvent(eventId)) ?? før
  const nyeIder = new Set(nye.map((r) => r.id))
  /**
   * Versjonen laget har byttet til, når enheten ikke har rettet seg etter den.
   * En enhet som ikke har noe å sammenlikne med ennå, bytter bare til det som
   * nettopp kom inn.
   */
  const byttetTil = async (felt: keyof db.Lagetspek): Promise<Revision | undefined> => {
    const id = fjernt[felt]
    if (!id || id === start[felt]) return undefined
    if (sist ? sist[felt] === id : !nyeIder.has(id)) return undefined
    return db.getRevision(id)
  }

  const løype = await byttetTil('courseRevId')
  const nyLøype = løype?.kind === 'løype' ? løype : undefined

  const kart = await byttetTil('mapRevId')
  let nyttKart = kart?.kind === 'kart' ? kart : undefined
  if (nyttKart && !(await db.hasRevisionFile(nyttKart))) {
    // Uten kartfila er det ingenting å vise postene på, og byttet må vente til
    // den er hentet. Var versjonen ny, er fila hentet med den når den fantes.
    const påServeren = fjerne.some((r) => r.id === nyttKart!.id && r.hasFile)
    try {
      if (påServeren) await hentFilTilRevisjon(config, nøkkel, nyttKart, meld)
      else nyttKart = undefined
    } catch (err) {
      // Løypene skal ikke vente på kartet.
      if (!nyLøype) throw err
      nyttKart = undefined
    }
  }
  const kartetVenter = kart !== undefined && nyttKart === undefined

  // Kartfila kan nettopp ha blitt hentet her, så arrangementet leses igjen.
  const stored = (await db.getEvent(eventId)) ?? start
  if (nyLøype && stored.courseRevId) {
    const gammel = await db.getRevision(stored.courseRevId)
    if (gammel?.kind === 'løype') {
      const { flyttet } = kobleOm(gammel.event, nyLøype.event)
      if (flyttet.size > 0) await db.flyttFeltdata(eventId, flyttet)
    }
  }

  if (nyLøype || nyttKart) {
    await db.saveEvent({
      ...stored,
      courseRevId: nyLøype?.id ?? stored.courseRevId,
      mapRevId: nyttKart?.id ?? stored.mapRevId,
      controlCount: nyLøype?.event.controls.length ?? stored.controlCount,
      updatedAt: new Date().toISOString(),
    })
  }

  const nå: db.Lagetspek = {
    courseRevId: fjernt.courseRevId,
    mapRevId: kartetVenter ? (sist?.mapRevId ?? stored.mapRevId) : fjernt.mapRevId,
  }
  if (sist?.courseRevId !== nå.courseRevId || sist?.mapRevId !== nå.mapRevId) {
    await db.skrivLagetspek(eventId, nå)
  }

  return [nyLøype, nyttKart].filter((r): r is Revision => r !== undefined)
}

/**
 * Henter fila til en versjon som ligger på enheten uten fil.
 *
 * Det er tilfellet for versjoner som er kommet inn fra andre uten å være den
 * som gjelder: metadataene er hentet, fila ikke. Uten dette ville et bytte til
 * en av lagets tidligere kartversjoner endt i «last opp kartet på nytt» — selv
 * om fila lå på serveren hele tiden.
 */
export async function hentFilTilRevisjon(
  config: ServerConfig,
  nøkkel: string,
  revisjon: Revision,
  meld?: MeldFramdrift,
): Promise<void> {
  const hva = revisjon.kind === 'løype' ? 'løypefila' : 'kartet'
  const steg = `Henter ${hva} v${revisjon.n} …`
  meld?.({ steg, andel: null })

  const buffer = await server.hentRevisjonsfil(
    config,
    nøkkel,
    revisjon.id,
    (andel) => meld?.({ steg, andel }),
  )
  await db.putRevisionFile(revisjon, {
    name: revisjon.fileName,
    buffer,
  })
}

/**
 * Sier fra med en gang hvis det ikke er en løypeleggingsserver på adressen.
 *
 * Verdt et kall før en opplasting på åtte megabyte, men mest fordi feilen
 * ellers ikke ser ut som det den er: en ren statisk vert svarer på `/api/helse`
 * med app-skallet sitt — altså 200 og HTML — og delingen ville strandet et
 * vilkårlig sted etterpå med en melding om ugyldig JSON.
 */
async function krevServer(config: ServerConfig): Promise<void> {
  if (await server.serverSvarer(config)) return
  throw new Error(
    `Fant ingen løypeleggingsserver på ${config.url}. ` +
      'Sjekk serveradressen under Tilkobling, og at serveren kjører.',
  )
}

function finn<K extends 'løype' | 'kart'>(
  revisjoner: SlankRevisjon[],
  id: string,
  kind: K,
): Extract<SlankRevisjon, { kind: K }> {
  const funnet = revisjoner.find((r) => r.id === id && r.kind === kind)
  if (!funnet) {
    throw new Error(
      kind === 'løype'
        ? 'Fant ikke løypene på serveren. Delingen er ufullstendig.'
        : 'Fant ikke kartet på serveren. Delingen er ufullstendig.',
    )
  }
  // Arten er sjekket over; det er bare typen som ikke ser det gjennom `find`.
  return funnet as Extract<SlankRevisjon, { kind: K }>
}

/**
 * `hasFile` er serverens svar på et spørsmål, ikke en del av revisjonen.
 *
 * Typen fordeles over løype og kart framfor å slås sammen: en `Omit` rett på
 * unionen ville laget én type der hverken løypa eller byteLength var med, og da
 * er det ikke en revisjon lenger.
 */
type UtenFilmerke<T> = T extends { hasFile: boolean } ? Omit<T, 'hasFile'> : never

function utenFilmerke<T extends { hasFile: boolean }>(revisjon: T): UtenFilmerke<T> {
  const { hasFile: _, ...resten } = revisjon
  return resten as UtenFilmerke<T>
}
