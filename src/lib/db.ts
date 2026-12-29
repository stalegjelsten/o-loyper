import type { Engangssporpunkt, Stemplinger } from './engangsloype'
import type { Utskriftsprofiler } from './trykk/utskriftsprofil'
import type { Løperlister } from './loperliste'
import type { Modul } from './moduler'
import type { Utskriftsutgaver } from './trykk/utgaver'
import type { Kartendringer } from './kartobjekt'
import type { Postregister } from './postregister'
import type { Postmarkering } from './postmarkering'
import type { Synktilstand } from './kartutkastsynk'
import type { Klasseplan } from './utkast'
import {
  openDB,
  type DBSchema,
  type IDBPDatabase,
} from 'idb'
import { KRAV_VED_DELING } from './annen'
import type { DeltGeoref, Georefsynk } from './georefsynk'
import {
  sammeVedlegg,
  live,
  medEndring,
  sortAnnotations,
  type Annotation,
} from './annotations'
import { flettAnnotasjon, flettOppgave, skalErstatte } from './flett'
import type { Kartinfo } from './kartinfo'
import type { Fargejustering, Fargeoppsett } from './fargejustering'
import type { Kartkropp } from './kartkropp'
import { lesSisteVisning, type SisteVisning } from './sistevisning'
import type { Kartnorm, PaatrykkLøype, PaatrykkModus, Symbolstørrelser } from './kartnorm'
import { erKlarForOpprydding, filerÅRydde } from './opprydding'
import { glemFerdigkart, ryddFerdigkart } from './ferdigkart'
import {
  alleIMinnet,
  erArkivkart,
  erLåst,
  fraMinnet,
  glemIMinnet,
  hentFraServeren,
  iMinnetHar,
  leggIMinnet,
  LÅST_UTEN_NETT,
} from './kartfilrett'
import { kildeformat, medPostId } from './postid'
import { kobleOm, type CourseRevision, type MapRevision, type Revision } from './revisions'
import { live as liveOppgaver, type Oppgave } from './oppgaver'
import { STEG, normaliserState } from './status'
import { flettStatus, sammeStatus, stempleEndring } from './statusflett'
import { STRENG_STANDARD } from './streng'
import type {
  ControlState,
  ControlStatus,
  EventData,
  Georef,
  Rasterplassering,
} from './types'
import type { Person } from './user'
import { lesRolle } from './rolle'

/**
 * Ett arrangement. Selve løypene og kartet ligger i `revisions` — arrangementet
 * peker bare på hvilke versjoner som gjelder nå, slik at eldre versjoner blir
 * stående og kan sammenliknes mot.
 */
export interface StoredEvent {
  id: string
  title: string
  /**
   * Løpsdatoen som `ÅÅÅÅ-MM-DD`.
   *
   * Hverken Purple Pen eller OCAD lagrer den — Purple Pen har bare en tittel,
   * og OCADs arrangementsnavn er fritekst. Den spørres derfor om ved import, og
   * er det filnavnene bygges rundt når en versjon lastes ned igjen.
   */
  eventDate: string
  /**
   * Sant for et kart uten løp: bare kartet, for å rette det, georeferere det
   * eller sammenligne versjoner. Har ingen dato (`eventDate` er tom), åpnes i
   * Kart og viser bare Kart og Eksport. Det deles ikke — serveren vil ha en
   * dato. Får det en dato (`ArrangementDialog`), blir det et vanlig løp.
   */
  kartprosjekt?: boolean
  /**
   * Sant for løpet i avspillingen fra «Se sporene» på resultatsida, som bare
   * ligger i minnet (`hentAvspilling`, `åpneAvspilling` i App): appen viser
   * bare avspillingen (`avspillingsside`). Lagres aldri; et arrangement på
   * enheten med feltet er en kopi fra før, og slettes ved oppstart.
   */
  avspilling?: boolean
  /**
   * Satt for en engangsløype (`lib/engangsloype.ts`): et arrangement laget av
   * et kart i kartarkivet for å legge løyper til et kartarkiv utenfor appen.
   * Det deles aldri, kartet er låst (`MapRevision.låst`), og det slettes når
   * løypene er sendt, når brukeren avbryter, og ved oppstart når bestillingen
   * er gått ut. `tilbake` er adressen kartarkivet vil ha brukeren tilbake til.
   * På eget kart står sporet og stemplingene fra kartarkivet, og
   * klokkeavviket løperen har valgt (sekunder), se lib/stemplingsmerker.ts.
   */
  engangsløype?: {
    id: string
    tilbake: string
    laget: string
    spor?: Engangssporpunkt[]
    stemplinger?: Stemplinger
    klokkeavvik?: number
    /** Legges og sendes av seg selv, se `Engangsbestilling.auto`. Faller bort når det er prøvd. */
    auto?: boolean
  }
  /**
   * Modulene brukeren valgte for arrangementet, se `lib/moduler.ts`. Uten
   * feltet gjelder alle, slik det var før valget fantes. Ligger bare på
   * enheten.
   */
  moduler?: Modul[]
  /** Gjeldende løyperevisjon. */
  courseRevId: string
  /** Gjeldende kartrevisjon. */
  mapRevId: string
  /** Antall poster i gjeldende løyperevisjon. Bare til visning i lista. */
  controlCount: number
  /**
   * Delingskode, satt når arrangementet deles med andre — eller bare lagres på
   * serveren, så det følger brukeren til andre enheter. Om nøkkelen slipper
   * andre inn, avgjør serveren (lenkenivået).
   */
  shareCode?: string
  /**
   * `'enhet'` når brukeren har svart at arrangementet bare skal ligge på denne
   * enheten. Da spørs det ikke igjen om å lagre det på serveren.
   */
  lagring?: 'enhet'
  /**
   * Kodene klubben har postenheter til, med åpne avvik, fra arrangørsystemet.
   *
   * Ligger på enheten framfor å hentes når det trengs: advarselen om en enhet
   * med avvik skal stå der også i skogkanten uten dekning. Synken holder det
   * ferskt, se `synkRevisjoner`. Mangler på arrangementer som ikke er
   * opprettet i eller koblet til arrangørsystemet. Se lib/postregister.ts.
   */
  postregister?: Postregister | null
  /**
   * Klassene og løypene slik de er bestemt i arrangørsystemet.
   *
   * Tas vare på så en ny løypefil kan holdes opp mot planen der den lastes opp,
   * også uten dekning. Synken holder den fersk, som postregisteret. Se
   * lib/planavvik.ts.
   */
  plan?: Klasseplan | null
  /**
   * Trinnene i framdriften dette arrangementet bruker, se lib/status.ts.
   *
   * Mangler når ingen har vært innom valget, og da gjelder hele stigen. De
   * faste trinnene blir med uansett hva som står her — lista er et valg om de
   * valgfrie, ikke en full oppskrift.
   */
  steg?: ControlState[]
  /**
   * Om koden må tastes før en post krysses av, se lib/streng.ts.
   *
   * Ligger på arrangementet framfor på enheten fordi det er arrangementet som
   * avgjør hvor mye som står på spill: et kretsløp vil ha sikringen, en
   * treningsløype i nabolaget vil helst slippe. Samme telefon kan ha begge.
   *
   * Mangler på arrangementer laget før valget flyttet hit. Da gjelder den
   * gamle innstillingen for hele enheten, se `getStrengModus` — ellers ville de
   * som hadde slått sikringen av, fått den på igjen uten å ha bedt om det.
   */
  strengModus?: boolean
  /**
   * Kontrolltrinnene som skal gjøres av en annen enn den som gjorde arbeidet,
   * se lib/annen.ts.
   *
   * Tomt eller uoppgitt betyr at det ikke er stilt noe krav. Det er standarden
   * fram til arrangementet deles med laget: et arrangement som aldri er delt
   * har én enhet og én person, og den personen skal ikke bli spurt om noe hen
   * umulig kan svare ja på. Ved deling settes kravet én gang, se `delDette` i
   * App.tsx og `importSharedEvent` under.
   *
   * Arrangementer som alt var delt da dette kom, får det ikke satt. En sikring
   * som slår seg på av seg selv midt i et løp, er en app som oppfører seg
   * annerledes enn den gjorde for ti minutter siden — og valget står i Tilpass
   * trinn for den som vil ha det.
   */
  kontrollAvAnnen?: ControlState[]
  /**
   * Dagen denne enheten slo på deling av posisjonen sin i dette arrangementet,
   * som ÅÅÅÅ-MM-DD.
   *
   * Av til noen slår den på, per arrangement, og bare ut dagen: den som delte
   * posisjonen på løpsdagen, skal ikke gjøre det dagen etter uten å ha bedt om
   * det på nytt. Se `delerIDag` i lib/posisjon.ts. Eldre utgaver lagret `true`
   * her, og det regnes som av.
   */
  delerPosisjon?: string | boolean
  /**
   * Om denne enheten forsyner en Garmin-klokke med postenes posisjoner.
   *
   * Settes når en klokke kobles herfra, og gjør at posisjonene lastes opp på
   * nytt når en post flyttes eller løypa byttes. Bare enheten som koblet
   * klokka gjør det: to enheter kan et øyeblikk ha hver sin georeferering —
   * den deles ved neste synk, se lib/georefsynk.ts — og da ville de byttet på
   * å flytte postene for klokka. Se lib/klokke.ts.
   */
  klokke?: boolean
  /**
   * Arrangementet har et klokkeløp der løperne kan se kartet på klokka. Denne
   * enheten tegner da kartflisene, som når en klokke er koblet: ellers har
   * klokkene ikke noe o-kart å hente. Settes av `KlokkelopDialog`.
   */
  klokkeløpskart?: boolean
  /**
   * Overstyrt oppsett for løypepåtrykket. Uten dette leses
   * utskriftsmålestokken fra løypefila, se lib/kartnorm.ts. `norm` og
   * `størrelser` står bare når de er andre enn løypefila sier (eller
   * målestokken gjetter, for normen).
   */
  paatrykk?: {
    utskriftsmålestokk?: number
    modus?: PaatrykkModus
    norm?: Kartnorm
    størrelser?: Symbolstørrelser
    /** Luft mellom forbindelseslinja og ringen, se `Paatrykk.strekluft`. */
    strekluft?: number
    /** Hvitt omriss rundt postnumrene, se `Paatrykk.nummeromriss`. */
    nummeromriss?: number
  }
  /**
   * Påtrykk for enkeltløyper, etter løypas id, lagt over det som gjelder alle
   * (`paatrykk` og løypefila). Står bare på arrangementet: Purple Pen har
   * ingen plass for det i løypefila. Se `forLøype` i lib/kartnorm.ts.
   */
  paatrykkPerLøype?: Record<string, PaatrykkLøype>
  /**
   * Utsnittet av kartet som skal vises (arbeidsområdet), i kartmillimeter, når
   * det er beskåret i Kart. Gjelder overalt — i Kart, Løyper, Layout, Poster og
   * bakgrunnsfliser — mens originalfila (OCAD) forblir urørt.
   */
  kartkropp?: Kartkropp | null
  /** Sann når arbeidsområdet er endret her og ikke sendt til laget ennå. */
  kartkroppUsendt?: boolean
  /**
   * Kartnavn, utgivelsesår, revisjonsår, ekvidistanse og karteier, se
   * lib/kartinfo.ts. Trykkes på arket gjennom plassholdere i kartoppsettet.
   *
   * Står på arrangementet framfor på en kartversjon: et rettet kart er det
   * samme kartet, og opplysningene skal ikke måtte skrives inn på nytt for
   * hver opplasting. Revisjonsåret rettes her når kartet revideres.
   */
  kartinfo?: Kartinfo | null
  /**
   * Endringer i fargene i OCAD-kartet til utskrift: styrke og sammensetning
   * per farge, se lib/fargejustering.ts. Settes i utskriften (fra Layout), og
   * gjelder forhåndsvisningen og PDF-en. Kartfila endres ikke; uten dette
   * brukes kartfilas egne farger. Deles med laget gjennom serveren.
   */
  kartfarger?: Fargejustering
  /**
   * Fargeoppsettene å velge mellom i utskriften: importerte filer og egne
   * justeringer, så man alltid kan gå tilbake til kartfilas farger og videre
   * til et oppsett igjen. Bare på enheten; laget får fargene som gjelder
   * (`kartfarger`). Se `Fargeoppsett` i lib/fargejustering.ts.
   */
  kartfargeoppsett?: Fargeoppsett[]
  /**
   * De gamle utskriftsoppsettene, fra før utgaver og innstillinger. Leses
   * bare for å gjøres om (`fraProfiler`), og tas bort når utgavene lagres.
   */
  utskriftsprofiler?: Utskriftsprofiler
  /**
   * Utgavene av hver løype (flere ark med hver sin målestokk og plassering),
   * de lagrede utskriftsinnstillingene og trykket som gjelder nå. Utgavene
   * og innstillingene deles med laget (`lib/trykk/delteUtgaver.ts`); trykket
   * som står nå, og hvilke innstillinger som sist ble brukt, er enhetens.
   * Se lib/trykk/utgaver.ts.
   */
  utskriftsutgaver?: Utskriftsutgaver
  /**
   * Sann når utgavene eller innstillingene er endret her og ikke sendt til
   * laget ennå. Se `synkUtgaver` i lib/deltarrangement.ts.
   */
  utskriftsutgaverUsendt?: boolean
  /**
   * Sann når kartopplysningene er endret her og ikke sendt til laget ennå.
   *
   * Uten merket kunne ikke synken vite hvem som har rett når enheten og
   * serveren er uenige: en endring gjort uten dekning ville blitt skrevet over
   * av serverens gamle utgave ved første synk. Se `synkKartinfo` i
   * lib/deltarrangement.ts.
   */
  kartinfoUsendt?: boolean
  /**
   * Sann når fargene i kartet er endret her og ikke sendt til laget ennå, som
   * `kartinfoUsendt`. Se `synkKartfarger` i lib/deltarrangement.ts.
   */
  kartfargerUsendt?: boolean
  /**
   * Sann når modulene er endret her og ikke sendt til laget ennå, som
   * `kartfargerUsendt`. Se `synkModuler` i lib/deltarrangement.ts.
   */
  modulerUsendt?: boolean
  /**
   * Løypeleggeren krever at alle taster koden, se lib/trinnoppsett.ts. Deles
   * med laget sammen med `steg` og `kontrollAvAnnen`; `strengModus` er
   * fortsatt enhetens eget valg, og koden kreves når en av dem er på.
   */
  strengForAlle?: boolean
  /**
   * Sann når trinnene, kravet om en annen eller `strengForAlle` er endret her
   * og ikke sendt til laget ennå, som `modulerUsendt`. Se `synkTrinnoppsett`
   * i lib/deltarrangement.ts.
   */
  trinnoppsettUsendt?: boolean
  /**
   * Hva som står ute på postene: Emit (EKT), emiTag, merkebånd eller ingenting,
   * se lib/postmarkering.ts. Uten svar er appen som før spørsmålet kom.
   */
  postmarkering?: Postmarkering
  /**
   * Sann når postmarkeringen er endret her og ikke sendt til laget ennå, som
   * `modulerUsendt`. Se `synkPostmarkering` i lib/deltarrangement.ts.
   */
  postmarkeringUsendt?: boolean
  /**
   * Serien arrangementet hører til («Tirsdagstreninger høst 2026»), se
   * lib/serie.ts. Startsida samler arrangementene i samme serie.
   */
  serie?: string
  /**
   * Sann når serien er endret her og ikke sendt til laget ennå, som
   * `modulerUsendt`. Se `synkSerie` i lib/deltarrangement.ts.
   */
  serieUsendt?: boolean
  /**
   * Hvem som løper hvilken gafling, per gaflet løype, se lib/loperliste.ts.
   * Deles med laget.
   */
  løperlister?: Løperlister
  /**
   * Sann når en løperliste er endret her og ikke sendt til laget ennå, som
   * `modulerUsendt`. Se `synkLøperlister` i lib/deltarrangement.ts.
   */
  løperlisterUsendt?: boolean
  /**
   * Sann når navnet (`title`) er endret her og ikke sendt til laget ennå, som
   * `modulerUsendt`. Se `synkNavn` i lib/deltarrangement.ts.
   */
  tittelUsendt?: boolean
  /** Det samme for datoen (`eventDate`). */
  datoUsendt?: boolean
  createdAt: string
  updatedAt: string
}

/**
 * En endring som ennå ikke er sendt til de andre i laget.
 *
 * Enten `status` eller `annotation` er satt. De deler kø med vilje: rekkefølgen
 * de ble gjort i er den samme rekkefølgen de bør sendes i, og to køer ville
 * kunnet komme ut av takt.
 */
export interface OutboxItem {
  id?: number
  eventId: string
  status?: ControlStatus
  annotation?: Annotation
  /** En oppgave lagt til, endret eller fjernet, se lib/oppgaver.ts. */
  oppgave?: Oppgave
  queuedAt: string
}

interface LoypeleggingDB extends DBSchema {
  events: { key: string; value: StoredEvent }
  /**
   * Rå OCAD-fil, nøklet på kartrevisjonens id. Parses ved oppstart; ferdig
   * GeoJSON ville tatt titalls MB.
   */
  maps: { key: string; value: { id: string; name: string; buffer: ArrayBuffer } }
  /**
   * Løypefila slik den ble lastet opp, nøklet på løyperevisjonens id.
   *
   * Revisjonen bærer den ferdig tolkede løypa; dette er originalen, tatt vare
   * på så versjonen kan lastes ned igjen i det formatet den kom i.
   */
  courseFiles: {
    key: string
    value: { id: string; name: string; buffer: ArrayBuffer }
  }
  /** Alle versjoner av løypefila og kartet, for alle arrangementer. */
  revisions: {
    key: string
    value: Revision
    indexes: { byEvent: string }
  }
  /** Kommentarer tegnet i kartet. */
  annotations: {
    key: string
    value: Annotation
    indexes: { byEvent: string }
  }
  /**
   * Sjekklistene laget har blitt enige om, se lib/oppgaver.ts.
   *
   * Egen tabell framfor et felt på arrangementet: oppgavene deles med laget, og
   * en liste inni arrangementsraden ville måttet flettes som ett hele — to
   * personer som la til hver sin oppgave uten dekning, ville endt med at den
   * ene forsvant. Som egne rader med hver sin id flettes de hver for seg, på
   * samme vis som kommentarene.
   */
  oppgaver: {
    key: string
    value: Oppgave
    indexes: { byEvent: string }
  }
  status: {
    key: [string, string]
    value: ControlStatus & { eventId: string }
    indexes: { byEvent: string }
  }
  georef: { key: string; value: GeorefRad }
  outbox: {
    key: number
    value: OutboxItem
    indexes: { byEvent: string }
  }
  meta: { key: string; value: unknown }
  /**
   * Filene til vedleggene tatt på denne enheten, til de er sendt — og etter,
   * så de kan vises uten nett. Se lib/vedlegg.ts.
   */
  vedleggsfiler: {
    key: string
    value: LokaltVedlegg
    indexes: { byEvent: string }
  }
}

/** Et vedlegg slik det ligger på enheten. */
export interface LokaltVedlegg {
  id: string
  eventId: string
  blob: Blob
  /** Om fila har kommet fram til serveren. */
  sendt: boolean
}

let dbPromise: Promise<IDBPDatabase<LoypeleggingDB>> | null = null

const DB_VERSJON = 10

function db() {
  // Basen heter fortsatt det appen het før. Navnet er nøkkelen til dataene som
  // alt ligger på enhetene: et nytt navn ville gitt en tom base, og
  // arrangementer, status og kartfiler ville sett ut som borte.
  if (!dbPromise) {
    const åpning = openDB<LoypeleggingDB>('controlcheck', DB_VERSJON, {
      upgrade(database) {
        if (!database.objectStoreNames.contains('events')) {
          database.createObjectStore('events', { keyPath: 'id' })
        }
        if (!database.objectStoreNames.contains('maps')) {
          database.createObjectStore('maps', { keyPath: 'id' })
        }
        if (!database.objectStoreNames.contains('status')) {
          const status = database.createObjectStore('status', {
            keyPath: ['eventId', 'controlId'],
          })
          status.createIndex('byEvent', 'eventId')
        }
        if (!database.objectStoreNames.contains('georef')) {
          database.createObjectStore('georef', { keyPath: 'eventId' })
        }
        if (!database.objectStoreNames.contains('outbox')) {
          const outbox = database.createObjectStore('outbox', {
            keyPath: 'id',
            autoIncrement: true,
          })
          outbox.createIndex('byEvent', 'eventId')
        }
        if (!database.objectStoreNames.contains('meta')) {
          database.createObjectStore('meta')
        }
        if (!database.objectStoreNames.contains('revisions')) {
          const revisions = database.createObjectStore('revisions', {
            keyPath: 'id',
          })
          revisions.createIndex('byEvent', 'eventId')
        }
        if (!database.objectStoreNames.contains('annotations')) {
          const annotations = database.createObjectStore('annotations', {
            keyPath: 'id',
          })
          annotations.createIndex('byEvent', 'eventId')
        }
        if (!database.objectStoreNames.contains('courseFiles')) {
          database.createObjectStore('courseFiles', { keyPath: 'id' })
        }
        if (!database.objectStoreNames.contains('oppgaver')) {
          const oppgaver = database.createObjectStore('oppgaver', {
            keyPath: 'id',
          })
          oppgaver.createIndex('byEvent', 'eventId')
        }
        if (!database.objectStoreNames.contains('vedleggsfiler')) {
          const filer = database.createObjectStore('vedleggsfiler', {
            keyPath: 'id',
          })
          filer.createIndex('byEvent', 'eventId')
        }
      },
      blocking(_cur, _next, ev) {
        ;(ev.target as IDBDatabase | null)?.close()
        if (dbPromise === åpning) dbPromise = null
      },
      terminated() {
        if (dbPromise === åpning) dbPromise = null
      },
    })
    dbPromise = åpning.catch((err) => {
      if (dbPromise === åpning) dbPromise = null
      throw err
    })
  }
  return dbPromise
}

// --- Arrangementer ---------------------------------------------------------

export async function saveEvent(stored: StoredEvent) {
  await (await db()).put('events', stored)
}

export async function listEvents(): Promise<StoredEvent[]> {
  const all = await (await db()).getAll('events')
  return all.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

export async function getEvent(id: string) {
  return (await db()).get('events', id)
}

/** Oppretter et arrangement med versjon 1 av både løypefil og kart. */
export async function createEvent(fields: {
  /** Navnet brukeren bekreftet. Filene foreslår det, men de bestemmer ikke. */
  title: string
  eventDate: string
  event: EventData
  courseFileName: string
  courseBuffer: ArrayBuffer
  mapFileName: string
  mapBuffer: ArrayBuffer
  /** Georefereringen av kartet, når det er et bilde. */
  raster?: Rasterplassering
  by?: string
  /**
   * Id og nøkkel når arrangementet alt finnes på serveren uten filer, se
   * `TomtDeltArrangement`. Ellers får det en ny id, og deles senere.
   */
  id?: string
  shareCode?: string
  /** Et kart uten løp, se `StoredEvent.kartprosjekt`. */
  kartprosjekt?: boolean
  /** Modulene som er valgt, se `StoredEvent.moduler`. */
  moduler?: Modul[]
  /** Kartet i kartarkivet kartfila kom fra, se `MapRevision.arkivkart`. */
  arkivkart?: string
  /** En engangsløype, se `StoredEvent.engangsløype`. Kartet blir låst. */
  engangsløype?: StoredEvent['engangsløype']
}): Promise<StoredEvent> {
  const id = fields.id ?? crypto.randomUUID()
  const [løype, kart] = [
    await addCourseRevision(id, {
      fileName: fields.courseFileName,
      event: fields.event,
      buffer: fields.courseBuffer,
      by: fields.by,
    }),
    await addMapRevision(id, {
      fileName: fields.mapFileName,
      buffer: fields.mapBuffer,
      raster: fields.raster,
      by: fields.by,
      arkivkart: fields.arkivkart,
      ...(fields.engangsløype ? { låst: true as const } : {}),
    }),
  ]

  const nå = new Date().toISOString()
  const stored: StoredEvent = {
    id,
    title: fields.title,
    eventDate: fields.eventDate,
    courseRevId: løype.id,
    mapRevId: kart.id,
    controlCount: fields.event.controls.length,
    ...(fields.shareCode ? { shareCode: fields.shareCode } : {}),
    ...(fields.kartprosjekt ? { kartprosjekt: true, lagring: 'enhet' as const } : {}),
    ...(fields.moduler ? { moduler: fields.moduler } : {}),
    ...(fields.engangsløype ? { engangsløype: fields.engangsløype, lagring: 'enhet' as const } : {}),
    strengModus: STRENG_STANDARD,
    steg: STEG,
    createdAt: nå,
    updatedAt: nå,
  }
  await saveEvent(stored)
  return stored
}

/**
 * Løyperevisjonen med post-id-ene på appens form.
 *
 * Kjøres på alt som kommer inn fra en annen i laget. Enheten som delte kan
 * kjøre en eldre utgave av appen, der id-en var postkoden eller Purple Pens
 * interne nummer uten noe som skilte dem — se lib/postid.ts. Da er dette stedet
 * det rettes opp, framfor at resten av appen må tåle to id-rom.
 */
export function medAppIder(revision: CourseRevision): CourseRevision {
  const event = medPostId(
    revision.event,
    kildeformat(revision.event, revision.fileName),
  )
  return event === revision.event ? revision : { ...revision, event }
}

/**
 * Legger inn et arrangement hentet fra en delingsnøkkel.
 *
 * Id-ene kommer utenfra og beholdes som de er — både arrangementets og
 * revisjonenes. Det er hele poenget: status og kommentarer er nøklet på
 * arrangement-id og post-id, og en enhet som ga dem nye id-er ville sett ut som
 * et helt nytt arrangement for de andre i laget. «Versjon 3» ville dessuten
 * betydd noe forskjellig fra telefon til telefon.
 *
 * Finnes arrangementet allerede, skrives det ikke over. Da har enheten sitt eget
 * arbeid liggende, og det som mangler kommer inn ved neste synkronisering.
 */
export async function importSharedEvent(fields: {
  id: string
  title: string
  eventDate: string
  shareCode: string
  courseRevision: CourseRevision
  /**
   * Løypefila i original form. Kan mangle: revisjonen bærer den ferdig tolkede
   * løypa, og et arrangement delt fra før originalfilene ble tatt vare på har
   * ingen å sende. Da vises løypene som vanlig, men versjonen kan ikke lastes
   * ned igjen herfra.
   */
  courseFile?: { name: string; buffer: ArrayBuffer }
  mapRevision: MapRevision
  mapFile: { name: string; buffer: ArrayBuffer }
}): Promise<StoredEvent> {
  const database = await db()
  const fraFør = await database.get('events', fields.id)
  if (fraFør) return fraFør

  const nå = new Date().toISOString()
  const stored: StoredEvent = {
    id: fields.id,
    title: fields.title,
    eventDate: fields.eventDate,
    courseRevId: fields.courseRevision.id,
    mapRevId: fields.mapRevision.id,
    controlCount: fields.courseRevision.event.controls.length,
    shareCode: fields.shareCode,
    strengModus: STRENG_STANDARD,
    // Den som blir med på en delingsnøkkel, er per definisjon i et lag, og da
    // er kontrollen noe en annen kan ta. Se lib/annen.ts.
    kontrollAvAnnen: KRAV_VED_DELING,
    createdAt: nå,
    updatedAt: nå,
  }

  const tx = database.transaction(
    ['events', 'revisions', 'courseFiles', 'maps'],
    'readwrite',
  )
  await tx.objectStore('events').put(stored)
  const revisjoner = tx.objectStore('revisions')
  await revisjoner.put({ ...medAppIder(fields.courseRevision), eventId: fields.id })
  await revisjoner.put({ ...fields.mapRevision, eventId: fields.id })
  if (fields.courseFile) {
    await tx.objectStore('courseFiles').put({
      id: fields.courseRevision.id,
      name: fields.courseFile.name,
      buffer: fields.courseFile.buffer,
    })
  }
  // Et kart fra kartarkivet hos en som bare kan bruke det, ligger bare i
  // minnet, se `lib/kartfilrett.ts`.
  const kartfil = { id: fields.mapRevision.id, name: fields.mapFile.name, buffer: fields.mapFile.buffer }
  if (erLåst(fields.mapRevision)) leggIMinnet(kartfil)
  else await tx.objectStore('maps').put(kartfil)
  await tx.done

  return stored
}

export async function deleteEvent(id: string) {
  const database = await db()
  const tx = database.transaction(
    [
      'events',
      'maps',
      'courseFiles',
      'revisions',
      'annotations',
      'oppgaver',
      'status',
      'georef',
      'outbox',
      'meta',
      'vedleggsfiler',
    ],
    'readwrite',
  )
  await tx.objectStore('events').delete(id)
  await tx.objectStore('georef').delete(id)
  await tx.objectStore('meta').delete(filsporNøkkel(id))
  await tx.objectStore('meta').delete(visningsnøkkel(id))
  await tx.objectStore('meta').delete(lagetspeknøkkel(id))
  for (const slag of ['kartutkast', 'løypeutkast'] as const) {
    await tx.objectStore('meta').delete(utkastnøkkel(slag, id))
    await tx.objectStore('meta').delete(andreUtkastnøkkel(slag, id))
  }

  // Filene henger på revisjonene, ikke på arrangementet — uten dette ville de
  // blitt liggende igjen og spist lagringsplass i det stille.
  const revisjoner = tx.objectStore('revisions')
  const kart: string[] = []
  for await (const cursor of revisjoner.index('byEvent').iterate(id)) {
    const lager = cursor.value.kind === 'kart' ? 'maps' : 'courseFiles'
    if (cursor.value.kind === 'kart') kart.push(cursor.value.id)
    await tx.objectStore(lager).delete(cursor.value.id)
    await cursor.delete()
  }

  for (const store of [
    'status',
    'outbox',
    'annotations',
    'oppgaver',
    'vedleggsfiler',
  ] as const) {
    const lager = tx.objectStore(store)
    const nøkler = await lager.index('byEvent').getAllKeys(id)
    for (const nøkkel of nøkler) await lager.delete(nøkkel)
  }
  await tx.done
  glemFerdige(kart)
}

// --- Kommentarer i kartet --------------------------------------------------

/** Kommentarene som skal vises: uløste først, slettede utelatt. */
export async function listAnnotations(eventId: string): Promise<Annotation[]> {
  const alle = await (
    await db()
  ).getAllFromIndex('annotations', 'byEvent', eventId)
  return sortAnnotations(live(alle))
}

/** Lagrer en kommentar og legger den i kø for de andre i laget. */
export async function putAnnotation(annotation: Annotation) {
  const database = await db()
  const tx = database.transaction(['annotations', 'outbox'], 'readwrite')
  await tx.objectStore('annotations').put(annotation)
  await tx.objectStore('outbox').add({
    eventId: annotation.eventId,
    annotation,
    queuedAt: new Date().toISOString(),
  })
  await tx.done
}

/**
 * Sletter en kommentar ved å sette en gravstein, ikke ved å fjerne raden.
 *
 * En hard sletting ville ikke overlevd synkronisering: den andre enheten vet
 * ingenting om at raden er borte, og ville sendt kommentaren tilbake ved neste
 * pull. Gravsteinen er det som gjør at slettingen sprer seg.
 */
export async function deleteAnnotation(id: string) {
  const database = await db()
  const tx = database.transaction(['annotations', 'outbox'], 'readwrite')
  const eksisterende = await tx.objectStore('annotations').get(id)
  if (!eksisterende) {
    await tx.done
    return
  }
  const nå = new Date().toISOString()
  const slettet = medEndring(eksisterende, { deletedAt: nå }, nå)
  await tx.objectStore('annotations').put(slettet)
  await tx.objectStore('outbox').add({
    eventId: slettet.eventId,
    annotation: slettet,
    queuedAt: nå,
  })
  await tx.done
}

/**
 * Flytter feltarbeidet over på post-id-ene den nye løypa bruker.
 *
 * Kjøres når en annen løyperevisjon tas i bruk. Postene står der de sto i
 * skogen, men fila kan ha begynt å kalle dem noe annet — alltid når
 * løypeleggeren bytter mellom Purple Pen og OCAD, og ellers når en post får ny
 * kode i OCAD. Uten dette ville avkryssinger, tildelinger, justerte posisjoner
 * og kommentarer blitt liggende igjen på navn ingen løype lenger bruker: de er
 * ikke slettet, men ingenting viser dem, og laget måtte gått runden på nytt.
 *
 * Køen ut til laget røres ikke med vilje. Det som ligger der, er endringer gjort
 * mens de andre fortsatt har den gamle løypa, og de skal nå fram med id-ene de
 * gjelder for. Enheten som tar imot oversetter selv når den bytter, se
 * `oversettUkjenteIder`.
 */
export async function flyttFeltdata(
  eventId: string,
  flyttet: Map<string, string>,
): Promise<{ statuser: number; kommentarer: number }> {
  if (flyttet.size === 0) return { statuser: 0, kommentarer: 0 }

  const database = await db()
  const tx = database.transaction(['status', 'annotations'], 'readwrite')
  const status = tx.objectStore('status')
  const annotasjoner = tx.objectStore('annotations')
  let statuser = 0
  let kommentarer = 0

  for (const rad of await status.index('byEvent').getAll(eventId)) {
    const ny = flyttet.get(rad.controlId)
    if (!ny) continue
    await status.delete([eventId, rad.controlId])

    // Ligger det alt noe på den nye id-en, er det fra en enhet som har byttet
    // før oss. Da gjelder den nyeste, som ellers i synkroniseringen.
    const iVeien = await status.get([eventId, ny])
    const flyttes = { ...utenArrangement(rad), controlId: ny }
    const flettet = flettStatus(iVeien && utenArrangement(iVeien), flyttes)
    if (iVeien && sammeStatus(utenArrangement(iVeien), flettet)) continue
    await status.put({ ...flettet, eventId })
    statuser++
  }

  for (const rad of await annotasjoner.index('byEvent').getAll(eventId)) {
    const ny = rad.controlId && flyttet.get(rad.controlId)
    if (!ny) continue
    await annotasjoner.put({ ...rad, controlId: ny })
    kommentarer++
  }

  await tx.done
  return { statuser, kommentarer }
}

/**
 * Oversetter post-id-er fra en annen løyperevisjon til den som er i bruk her.
 *
 * En i laget som fortsatt går med forrige versjon av løypa, krysser av på
 * id-ene den versjonen bruker. Kommer det inn hit etter at vi har byttet, ville
 * det landet på poster ingen kjenner — arbeidet var gjort, men ingen ville sett
 * det. Så vi finner revisjonen som kjenner id-en, og parer postene derfra mot
 * løypa vi bruker, med samme regel som ellers.
 *
 * Bare kalt når det faktisk kom inn id-er vi ikke kjenner. Er alt kjent, koster
 * dette ingenting.
 */
async function oversettUkjenteIder(
  eventId: string,
  ukjente: string[],
): Promise<Map<string, string>> {
  const ut = new Map<string, string>()
  if (ukjente.length === 0) return ut

  const database = await db()
  const arrangement = await database.get('events', eventId)
  const aktiv = arrangement?.courseRevId
    ? await database.get('revisions', arrangement.courseRevId)
    : undefined
  if (aktiv?.kind !== 'løype') return ut

  const mangler = new Set(ukjente)
  const andre = (await database.getAllFromIndex('revisions', 'byEvent', eventId))
    .filter((r): r is CourseRevision => r.kind === 'løype' && r.id !== aktiv.id)
    // Nyeste først: den som ligner mest på løypa vi bruker, er den som er mest
    // å stole på når to gamle versjoner kjenner den samme id-en.
    .sort((a, b) => b.n - a.n)

  for (const rev of andre) {
    if (mangler.size === 0) break
    if (!rev.event.controls.some((c) => mangler.has(c.id))) continue

    for (const [gammel, ny] of kobleOm(rev.event, aktiv.event).flyttet) {
      if (!mangler.delete(gammel)) continue
      ut.set(gammel, ny)
    }
  }

  return ut
}

/** Post-id-ene løypa som er i bruk kjenner. */
async function iderILøypaIBruk(eventId: string): Promise<Set<string>> {
  const database = await db()
  const arrangement = await database.get('events', eventId)
  const rev = arrangement?.courseRevId
    ? await database.get('revisions', arrangement.courseRevId)
    : undefined
  if (rev?.kind !== 'løype') return new Set()
  return new Set(rev.event.controls.map((c) => c.id))
}

/** Skriver kommentarer fra andre inn, uten å legge dem i utgående kø. */
export async function mergeRemoteAnnotations(
  eventId: string,
  annotasjoner: Annotation[],
): Promise<number> {
  const database = await db()
  const kjente = await iderILøypaIBruk(eventId)
  const oversatt = await oversettUkjenteIder(
    eventId,
    annotasjoner
      .map((a) => a.controlId)
      .filter((id): id is string => Boolean(id) && !kjente.has(id!)),
  )

  const tx = database.transaction('annotations', 'readwrite')
  const eksisterendePerId = new Map(
    (await tx.store.index('byEvent').getAll(eventId)).map((a) => [a.id, a]),
  )
  let endret = 0

  for (const innkommende of annotasjoner) {
    const eksisterende =
      eksisterendePerId.get(innkommende.id) ?? (await tx.store.get(innkommende.id))
    const controlId = innkommende.controlId
      ? (oversatt.get(innkommende.controlId) ?? innkommende.controlId)
      : undefined
    const flettet = flettAnnotasjon(eksisterende, {
      ...innkommende,
      controlId,
      eventId,
    })

    if (
      eksisterende &&
      !skalErstatte(eksisterende, innkommende) &&
      flettet.replies.length === (eksisterende.replies?.length ?? 0) &&
      flettet.deletedAt === eksisterende.deletedAt &&
      sammeVedlegg(eksisterende.vedlegg, flettet.vedlegg)
    ) {
      continue
    }

    await tx.store.put(flettet)
    eksisterendePerId.set(flettet.id, flettet)
    endret++
  }

  await tx.done
  return endret
}

// --- Vedleggsfiler ---------------------------------------------------------

export async function lagreVedleggsfil(fil: LokaltVedlegg): Promise<void> {
  await (await db()).put('vedleggsfiler', fil)
}

export async function hentVedleggsfil(id: string): Promise<LokaltVedlegg | undefined> {
  return (await db()).get('vedleggsfiler', id)
}

/** Filene som venter på å bli sendt for arrangementet. */
export async function usendteVedleggsfiler(eventId: string): Promise<LokaltVedlegg[]> {
  const alle = await (await db()).getAllFromIndex('vedleggsfiler', 'byEvent', eventId)
  return alle.filter((f) => !f.sendt)
}

export async function merkVedleggsfilSendt(id: string): Promise<void> {
  const database = await db()
  const tx = database.transaction('vedleggsfiler', 'readwrite')
  const fil = await tx.store.get(id)
  if (fil && !fil.sendt) await tx.store.put({ ...fil, sendt: true })
  await tx.done
}

// --- Oppgaver --------------------------------------------------------------

/**
 * Oppgavene som gjelder for arrangementet, de fjernede utelatt.
 *
 * Usortert her: rekkefølgen avhenger av trinnet man spør om, og den regnes ut
 * i `forTrinn` i lib/oppgaver.ts, som er stedet den formen bor.
 */
export async function listOppgaver(eventId: string): Promise<Oppgave[]> {
  const alle = await (await db()).getAllFromIndex('oppgaver', 'byEvent', eventId)
  return liveOppgaver(alle)
}

/** Lagrer en oppgave og legger den i kø for de andre i laget. */
export async function putOppgave(oppgave: Oppgave) {
  const database = await db()
  const tx = database.transaction(['oppgaver', 'outbox'], 'readwrite')
  await tx.objectStore('oppgaver').put(oppgave)
  await tx.objectStore('outbox').add({
    eventId: oppgave.eventId,
    oppgave,
    queuedAt: new Date().toISOString(),
  })
  await tx.done
}

/**
 * Fjerner en oppgave ved å sette en gravstein, ikke ved å slette raden.
 *
 * Samme grunn som for kommentarer: en hard sletting overlever ikke
 * synkronisering — de andre enhetene vet ingenting om at raden er borte, og
 * sender oppgaven tilbake ved neste pull. Her ville det vært spesielt ille:
 * en oppgave som dukker opp igjen etter at laget ble enige om å droppe den,
 * betyr at alle må huke den av på hver post igjen.
 */
export async function deleteOppgave(id: string) {
  const database = await db()
  const tx = database.transaction(['oppgaver', 'outbox'], 'readwrite')
  const eksisterende = await tx.objectStore('oppgaver').get(id)
  if (!eksisterende) {
    await tx.done
    return
  }
  const nå = new Date().toISOString()
  const slettet: Oppgave = { ...eksisterende, deletedAt: nå, at: nå }
  await tx.objectStore('oppgaver').put(slettet)
  await tx.objectStore('outbox').add({
    eventId: slettet.eventId,
    oppgave: slettet,
    queuedAt: nå,
  })
  await tx.done
}

/** Skriver oppgaver fra andre inn, uten å legge dem i utgående kø. */
export async function mergeRemoteOppgaver(
  eventId: string,
  oppgaver: Oppgave[],
): Promise<number> {
  const database = await db()
  const tx = database.transaction('oppgaver', 'readwrite')
  const eksisterendePerId = new Map(
    (await tx.store.index('byEvent').getAll(eventId)).map((o) => [o.id, o]),
  )
  let endret = 0

  for (const innkommende of oppgaver) {
    const eksisterende =
      eksisterendePerId.get(innkommende.id) ?? (await tx.store.get(innkommende.id))
    const flettet = flettOppgave(eksisterende, { ...innkommende, eventId })
    if (
      eksisterende &&
      !skalErstatte(eksisterende, innkommende) &&
      flettet.deletedAt === eksisterende.deletedAt
    ) {
      continue
    }
    await tx.store.put(flettet)
    eksisterendePerId.set(flettet.id, flettet)
    endret++
  }

  await tx.done
  return endret
}

// --- Revisjoner ------------------------------------------------------------

/** Alle versjoner av løype og kart for et arrangement, nyeste først. */
export async function listRevisions(eventId: string): Promise<Revision[]> {
  const alle = await (await db()).getAllFromIndex('revisions', 'byEvent', eventId)
  return alle.sort((a, b) => b.n - a.n || b.at.localeCompare(a.at))
}

export async function getRevision(id: string): Promise<Revision | undefined> {
  return (await db()).get('revisions', id)
}

export async function getCourseRevision(
  id: string,
): Promise<CourseRevision | undefined> {
  const rev = await getRevision(id)
  return rev?.kind === 'løype' ? rev : undefined
}

/**
 * Legger til en ny versjon av løypefila og gir revisjonen tilbake.
 *
 * Nummereringen telles fram fra det som allerede ligger der, slik at «versjon
 * 3» betyr det samme for alle i laget uansett hvilken rekkefølge de lastet
 * ned versjonene i.
 */
export async function addCourseRevision(
  eventId: string,
  fields: {
    fileName: string
    event: EventData
    /**
     * Løypefila versjonen er, så den kan lastes ned igjen og åpnes i Purple Pen
     * eller OCAD. Både opplastinger og versjoner laget av feltrettelser har en:
     * rettelsene skrives inn i fila, se lib/tilbakeskriving.ts.
     *
     * Kan mangle for arrangementer som er hentet fra et delt arrangement uten
     * løypefil, og for gamle versjoner der fila er ryddet bort. Da blir
     * nedlastingsknappen borte framfor å gi en feil når den trykkes, se
     * `listDownloadable`.
     */
    buffer?: ArrayBuffer
    by?: string
    note?: string
    source?: 'app'
  },
): Promise<CourseRevision> {
  const revisjon: CourseRevision = {
    id: crypto.randomUUID(),
    eventId,
    kind: 'løype',
    n: (await nesteNummer(eventId, 'løype')),
    fileName: fields.fileName,
    by: fields.by,
    note: fields.note,
    source: fields.source,
    at: new Date().toISOString(),
    event: fields.event,
  }

  const database = await db()
  const tx = database.transaction(['revisions', 'courseFiles'], 'readwrite')
  await tx.objectStore('revisions').put(revisjon)
  if (fields.buffer) {
    await tx.objectStore('courseFiles').put({
      id: revisjon.id,
      name: fields.fileName,
      buffer: fields.buffer,
    })
  }
  await tx.done
  return revisjon
}

/** Legger til en ny versjon av bakgrunnskartet, med selve fila. */
export async function addMapRevision(
  eventId: string,
  fields: {
    fileName: string
    buffer: ArrayBuffer
    raster?: Rasterplassering
    by?: string
    note?: string
    endringer?: Kartendringer
    arkivkart?: string
    låst?: true
  },
): Promise<MapRevision> {
  const revisjon: MapRevision = {
    id: crypto.randomUUID(),
    eventId,
    kind: 'kart',
    n: (await nesteNummer(eventId, 'kart')),
    fileName: fields.fileName,
    by: fields.by,
    note: fields.note,
    at: new Date().toISOString(),
    byteLength: fields.buffer.byteLength,
    ...(fields.raster ? { raster: fields.raster } : {}),
    ...(fields.endringer ? { endringer: fields.endringer } : {}),
    ...(fields.arkivkart ? { arkivkart: fields.arkivkart } : {}),
    ...(fields.låst ? { låst: fields.låst } : {}),
  }

  const database = await db()
  // Et kart fra kartarkivet hos en som bare kan bruke det, lagres ikke på
  // enheten, se `lib/kartfilrett.ts`.
  if (erLåst(revisjon)) {
    leggIMinnet({ id: revisjon.id, name: fields.fileName, buffer: fields.buffer })
    await database.put('revisions', revisjon)
    return revisjon
  }
  const tx = database.transaction(['revisions', 'maps'], 'readwrite')
  await tx.objectStore('revisions').put(revisjon)
  await tx.objectStore('maps').put({
    id: revisjon.id,
    name: fields.fileName,
    buffer: fields.buffer,
  })
  await tx.done
  return revisjon
}

/**
 * Skriver en versjon som kom fra en annen i laget inn på enheten.
 *
 * Skiller seg fra `addCourseRevision` og `addMapRevision` på to punkter: id-en og
 * versjonsnummeret følger med framfor å bli laget her — «versjon 3» må bety det
 * samme fra telefon til telefon — og fila er valgfri. Vi henter bare filene vi
 * faktisk trenger, se `synkRevisjoner` i deltarrangement.ts.
 */
export async function putRemoteRevision(
  eventId: string,
  revision: Revision,
  file?: { name: string; buffer: ArrayBuffer },
): Promise<void> {
  const database = await db()
  const normalisert =
    revision.kind === 'løype' ? medAppIder(revision) : revision

  if (file && erLåst(revision)) {
    leggIMinnet({ id: revision.id, name: file.name, buffer: file.buffer })
    file = undefined
  }
  const tx = database.transaction(['revisions', 'maps', 'courseFiles'], 'readwrite')
  await tx.objectStore('revisions').put({ ...normalisert, eventId })
  if (file) {
    await tx
      .objectStore(revision.kind === 'kart' ? 'maps' : 'courseFiles')
      .put({ id: revision.id, name: file.name, buffer: file.buffer })
  }
  await tx.done
}

/** Legger fila til en revisjon som alt ligger på enheten, uten fil fra før. */
export async function putRevisionFile(
  revision: Revision,
  file: { name: string; buffer: ArrayBuffer },
): Promise<void> {
  if (erLåst(revision)) {
    leggIMinnet({ id: revision.id, name: file.name, buffer: file.buffer })
    return
  }
  const database = await db()
  await database.put(revision.kind === 'kart' ? 'maps' : 'courseFiles', {
    id: revision.id,
    name: file.name,
    buffer: file.buffer,
  })
}

async function nesteNummer(
  eventId: string,
  kind: Revision['kind'],
): Promise<number> {
  const alle = await (await db()).getAllFromIndex('revisions', 'byEvent', eventId)
  const høyeste = alle
    .filter((r) => r.kind === kind)
    .reduce((maks, r) => Math.max(maks, r.n), 0)
  return høyeste + 1
}

/**
 * Sletter en revisjon. Den som er i bruk kan ikke slettes — da ville
 * arrangementet stått igjen uten løype eller kart å vise.
 */
export async function deleteRevision(id: string) {
  const database = await db()
  const revisjon = await database.get('revisions', id)
  if (!revisjon) return

  const arrangement = await database.get('events', revisjon.eventId)
  if (arrangement?.courseRevId === id || arrangement?.mapRevId === id) {
    throw new Error('Versjonen er i bruk. Ta i bruk en annen først.')
  }

  const tx = database.transaction(
    ['revisions', 'maps', 'courseFiles'],
    'readwrite',
  )
  await tx.objectStore('revisions').delete(id)
  await tx
    .objectStore(revisjon.kind === 'kart' ? 'maps' : 'courseFiles')
    .delete(id)
  await tx.done
  glemIMinnet(id)
  if (revisjon.kind === 'kart') glemFerdige([id])
}

// --- Opplastede filer ------------------------------------------------------

/**
 * Henter kartfila for en kartrevisjon.
 *
 * En låst kartfil (`lib/kartfilrett.ts`) ligger bare i minnet, og hentes fra
 * serveren når den ikke er der: fra løpet når det er delt, ellers fra
 * kartarkivet. Uten dekning gir det en feil som sier hvorfor.
 */
export async function getMap(
  mapRevId: string,
): Promise<{ id: string; name: string; buffer: ArrayBuffer } | undefined> {
  const minne = fraMinnet(mapRevId)
  if (minne) return minne
  const database = await db()
  const lagret = await database.get('maps', mapRevId)
  if (lagret) return lagret
  const revisjon = await database.get('revisions', mapRevId)
  if (!revisjon || !erArkivkart(revisjon)) return undefined
  const arrangement = await database.get('events', revisjon.eventId)
  let buffer: ArrayBuffer | undefined
  try {
    buffer = await hentFraServeren(revisjon, arrangement?.shareCode)
  } catch (feil) {
    console.warn('[kart] fikk ikke hentet kartfila fra tjenesten:', feil)
    throw new Error(LÅST_UTEN_NETT)
  }
  if (!buffer) return undefined
  const fil = { id: revisjon.id, name: revisjon.fileName, buffer }
  if (erLåst(revisjon)) {
    leggIMinnet(fil)
    return fraMinnet(revisjon.id)
  }
  await database.put('maps', fil)
  return database.get('maps', mapRevId)
}

/**
 * Gjør lagringen av kartfilene til kart fra kartarkivet lik retten
 * (`lib/kartfilrett.ts`), når den er kjent fra serveren.
 *
 * Uten retten tas filene som kan hentes igjen — fra løpet når det er delt,
 * eller kartet slik det ligger i arkivet — bort fra enheten, så de bare
 * ligger i minnet. Med retten lagres filene som bare lå i minnet. Et kart
 * som er endret på enheten i et løp som ikke er delt, står: det finnes ikke
 * noe annet sted.
 */
export async function ryddKartfilerEtterRett(medRett: boolean): Promise<void> {
  const database = await db()
  if (medRett) {
    for (const fil of alleIMinnet()) {
      const revisjon = await database.get('revisions', fil.id)
      if (revisjon && !erLåst(revisjon, true)) await database.put('maps', fil)
    }
    return
  }
  const [revisjoner, arrangementer, kartnøkler] = await Promise.all([
    database.getAll('revisions'),
    database.getAll('events'),
    database.getAllKeys('maps'),
  ])
  // Trekantene av kartet er kartet i ny form, og skal bort med retten — også
  // for et kart som er endret på enheten: fila står, men er låst.
  await glemFerdigkart(revisjoner.filter(erArkivkart).map((r) => r.id)).catch((feil: unknown) =>
    console.warn('[ferdigkart] slettet ikke:', feil),
  )
  const delt = new Set(arrangementer.filter((a) => a.shareCode).map((a) => a.id))
  const lagret = new Set(kartnøkler)
  const åSlette = revisjoner.filter(
    (r) =>
      r.kind === 'kart' &&
      erArkivkart(r) &&
      lagret.has(r.id) &&
      (delt.has(r.eventId) || !r.endringer),
  )
  if (åSlette.length === 0) return
  const tx = database.transaction('maps', 'readwrite')
  for (const r of åSlette) {
    // Den som er åpen nå, slipper å hentes igjen med en gang.
    const fil = await tx.store.get(r.id)
    if (fil) leggIMinnet(fil)
    await tx.store.delete(r.id)
  }
  await tx.done
}

/** Henter løypefila slik den ble lastet opp, for en løyperevisjon. */
export async function getCourseFile(courseRevId: string) {
  return (await db()).get('courseFiles', courseRevId)
}

/** Fila for en revisjon, uansett om det er løype eller kart. */
export async function getRevisionFile(revision: Revision) {
  return revision.kind === 'kart'
    ? getMap(revision.id)
    : getCourseFile(revision.id)
}

/**
 * Om det finnes en fil for revisjonen, uten å lese den inn.
 *
 * Et bakgrunnskart er gjerne åtte megabyte, og spørsmålet «finnes den?» skal
 * ikke koste like mye som å hente den. Brukes før et versjonsbytte, der svaret
 * avgjør om byttet i det hele tatt kan gjøres.
 */
export async function hasRevisionFile(
  revision: Pick<Revision, 'id' | 'kind'>,
): Promise<boolean> {
  if (revision.kind === 'kart' && iMinnetHar(revision.id)) return true
  const database = await db()
  const nøkkel = await database.getKey(
    revision.kind === 'kart' ? 'maps' : 'courseFiles',
    revision.id,
  )
  return nøkkel !== undefined
}

/**
 * Revisjonene det finnes en fil å laste ned for.
 *
 * Arrangementer som ble laget før originalfilene ble tatt vare på, har ingen
 * løypefil å gi tilbake — og i gamle arrangementer er filene ryddet bort, se
 * `pruneOldEventFiles`. Da skal knappen være borte framfor å gi en feil når den
 * trykkes.
 */
export async function listDownloadable(eventId: string): Promise<Set<string>> {
  const database = await db()
  const [revisjonsnøkler, kartnøkler, løypenøkler] = await Promise.all([
    database.getAllKeysFromIndex('revisions', 'byEvent', eventId),
    database.getAllKeys('maps'),
    database.getAllKeys('courseFiles'),
  ])
  // Låste kartfiler i minnet teller: de finnes for appen, men lastes ikke ned
  // (`låsteVersjoner` i `lib/kartfilrett.ts`).
  const finnes = new Set([...kartnøkler, ...løypenøkler])
  return new Set(revisjonsnøkler.filter((id) => finnes.has(id) || iMinnetHar(String(id))))
}

// --- Automatisk opprydding -------------------------------------------------

/** Hva en opprydding fikk gjort. */
export interface PruneResult {
  /** Arrangementer som fikk filer ryddet bort. */
  events: number
  /** Filer som ble slettet. */
  files: number
}

/**
 * Rydder bort løypefiler og bakgrunnskart i arrangementer som er over et år.
 *
 * Nyeste versjon av hver art beholdes, sammen med de som er i bruk. Revisjonene
 * selv blir liggende — versjonsnummer, dato, hvem som lastet opp og forklaringen
 * på hva som var endret er historikken, og den er verdt å ha lenge etter at
 * filene er uinteressante. Se `lib/opprydding.ts` for regelen selv.
 *
 * Kjøres ved oppstart. En telefon som har vært med på tre sesonger har ellers
 * flere hundre megabyte gamle kart liggende i nettleserens base, og nettleseren
 * kan finne på å tømme hele basen når den går tom for plass — også det som
 * fortsatt er i bruk.
 */
export async function pruneOldEventFiles(
  nå = new Date(),
): Promise<PruneResult> {
  const database = await db()
  const arrangementer = await database.getAll('events')
  const [kartnøkler, løypenøkler] = await Promise.all([
    database.getAllKeys('maps'),
    database.getAllKeys('courseFiles'),
  ])
  const finnes = new Set<string>([...kartnøkler, ...løypenøkler])

  // Alt regnes ut før noe slettes. En IndexedDB-transaksjon lukker seg av seg
  // selv når den venter på noe som ikke hører til den, så lesing og skriving kan
  // ikke flettes sammen her uansett.
  const åSlette: Revision[] = []
  let berørte = 0
  for (const arrangement of arrangementer) {
    if (!erKlarForOpprydding(arrangement.eventDate, nå)) continue
    const revisjoner = await database.getAllFromIndex(
      'revisions',
      'byEvent',
      arrangement.id,
    )
    const medFil = revisjoner.filter((r) => finnes.has(r.id))
    const ider = new Set(filerÅRydde(arrangement, medFil, nå))
    if (ider.size === 0) continue

    berørte++
    åSlette.push(...medFil.filter((r) => ider.has(r.id)))
  }
  if (åSlette.length === 0) return { events: 0, files: 0 }

  const tx = database.transaction(['maps', 'courseFiles'], 'readwrite')
  for (const revisjon of åSlette) {
    await tx
      .objectStore(revisjon.kind === 'kart' ? 'maps' : 'courseFiles')
      .delete(revisjon.id)
  }
  await tx.done

  return { events: berørte, files: åSlette.length }
}

/** Sletter de ferdige kartene (lib/ferdigkart.ts) til kartversjoner som er borte. En feil der stopper ingenting. */
function glemFerdige(kart: string[]): void {
  void glemFerdigkart(kart).catch((feil: unknown) => console.warn('[ferdigkart] slettet ikke:', feil))
}

/** Tar bort de ferdige kartene enheten ikke lenger har fila til, eller som en eldre app laget. */
export async function ryddFerdigkartene(): Promise<void> {
  const nøkler = await (await db()).getAllKeys('maps')
  await ryddFerdigkart(new Set(nøkler))
}

// --- Feltstatus ------------------------------------------------------------

/** Statusen slik den synkes: uten arrangementet raden i basen er nøklet på. */
function utenArrangement(rad: ControlStatus & { eventId: string }): ControlStatus {
  const { eventId: _eventId, ...status } = rad
  return status
}

export async function getStatuses(eventId: string): Promise<ControlStatus[]> {
  const rows = await (await db()).getAllFromIndex('status', 'byEvent', eventId)
  // Statusen normaliseres på vei ut, ikke bare i oppgraderingen: en telefon i
  // laget som ikke har oppdatert appen, sender fortsatt «verifisert», og den
  // raden kan ha kommet inn etter at basen ble oppgradert.
  return rows.map((r) => ({ ...r, state: normaliserState(r.state) }))
}

export async function putStatus(eventId: string, status: ControlStatus) {
  const database = await db()
  const tx = database.transaction(['status', 'outbox'], 'readwrite')
  // Appen skriver hele statusen hver gang. Her merkes den med hvilke felter
  // som faktisk er endret fra det som sto, så synken kan flette felt for felt
  // framfor å la hele statusen vinne eller tape. Se lib/statusflett.ts.
  const sto = await tx.objectStore('status').get([eventId, status.controlId])
  const stemplet = stempleEndring(sto && utenArrangement(sto), status)
  await tx.objectStore('status').put({ ...stemplet, eventId })
  // Køen tømmes når det finnes en delt backend å sende til.
  await tx.objectStore('outbox').add({
    eventId,
    status: stemplet,
    queuedAt: new Date().toISOString(),
  })
  await tx.done
}

/**
 * Skriver status fra andre i laget uten å legge dem i utgående kø.
 *
 * Flettes felt for felt med det vi har, med samme regler som serveren bruker
 * (lib/statusflett.ts). Det som er eldre enn vårt eget, forkastes — uten det
 * ville en enhet som endelig fikk dekning kunne trekke tilbake noe en annen
 * har gjort i mellomtiden — men bare for feltene det gjelder: en tildeling fra
 * laget tar ikke med seg utsettingen vi selv har ført.
 */
export async function mergeRemoteStatuses(
  eventId: string,
  statuses: ControlStatus[],
): Promise<number> {
  const database = await db()
  // Kommer det inn poster løypa vi bruker ikke kjenner, er det som regel en i
  // laget som fortsatt går med forrige versjon. Da oversettes id-ene framfor at
  // arbeidet blir liggende usynlig, se `oversettUkjenteIder`.
  const kjente = await iderILøypaIBruk(eventId)
  const oversatt = await oversettUkjenteIder(
    eventId,
    statuses.map((s) => s.controlId).filter((id) => !kjente.has(id)),
  )

  const tx = database.transaction('status', 'readwrite')
  const raderPerPost = new Map(
    (await tx.store.index('byEvent').getAll(eventId)).map((r) => [r.controlId, r]),
  )
  let endret = 0

  for (const s of statuses) {
    const controlId = oversatt.get(s.controlId) ?? s.controlId
    const rad = raderPerPost.get(controlId)
    const sto = rad && utenArrangement(rad)
    const flettet = flettStatus(sto, { ...s, controlId, state: normaliserState(s.state) })
    if (sto && sammeStatus(sto, flettet)) continue
    const ny = { ...flettet, eventId }
    await tx.store.put(ny)
    raderPerPost.set(controlId, ny)
    endret++
  }

  await tx.done
  return endret
}

export async function getOutbox(eventId: string): Promise<OutboxItem[]> {
  return (await db()).getAllFromIndex('outbox', 'byEvent', eventId)
}

export async function countOutbox(eventId: string): Promise<number> {
  return (await db()).countFromIndex('outbox', 'byEvent', eventId)
}

export async function clearOutbox(ids: number[]) {
  const database = await db()
  const tx = database.transaction('outbox', 'readwrite')
  for (const id of ids) await tx.store.delete(id)
  await tx.done
}

// --- Georeferering ---------------------------------------------------------

/**
 * Georefereringen slik den ligger i basen: selve georefereringen, flatt som
 * før, og hvor den står i synken mot de andre enhetene (se lib/georefsynk.ts).
 *
 * En nullstilt georeferering er en rad av arten `ingen`, ikke en slettet rad:
 * nullstillingen skal deles som alt annet, og da må den huske når den skjedde.
 * Rader fra før georefereringen ble delt, mangler `endret`.
 */
type GeorefRad =
  | (Georef & { eventId: string; endret?: string; usendt?: boolean })
  | { eventId: string; kind: 'ingen'; endret: string; usendt: boolean }

/** Lagrer en georeferering laget her, og merker den for sending. */
export async function saveGeoref(eventId: string, georef: Georef) {
  await (await db()).put('georef', {
    ...georef,
    eventId,
    endret: new Date().toISOString(),
    usendt: true,
  })
}

/** Den lagrede georefereringen, eller `undefined` når kartfilas egen gjelder. */
export async function getGeoref(eventId: string): Promise<Georef | undefined> {
  const rad = await (await db()).get('georef', eventId)
  if (!rad || rad.kind === 'ingen') return undefined
  // Feltene som hører til lagringen, skal ikke følge med georefereringen
  // rundt i appen — og ikke tilbake til serveren.
  const { eventId: _id, endret: _endret, usendt: _usendt, ...georef } = rad
  return georef as Georef
}

/**
 * Nullstiller georefereringen her, så kartfilas egen gjelder, og merker
 * nullstillingen for sending.
 */
export async function deleteGeoref(eventId: string) {
  await (await db()).put('georef', {
    eventId,
    kind: 'ingen',
    endret: new Date().toISOString(),
    usendt: true,
  })
}

/** Hvor georefereringen står i synken, eller `undefined` for en rad fra før delingen. */
export async function getGeorefsynk(eventId: string): Promise<Georefsynk | undefined> {
  const rad = await (await db()).get('georef', eventId)
  if (!rad?.endret) return undefined
  return { endret: rad.endret, usendt: rad.usendt ?? false }
}

/** Leser både georefereringen og synk-tilstanden i ett enkelt databaseoppslag. */
export async function getGeorefMedSynk(
  eventId: string,
): Promise<{ georef: Georef | undefined; synk: Georefsynk | undefined }> {
  const rad = await (await db()).get('georef', eventId)
  if (!rad) return { georef: undefined, synk: undefined }
  const synk = rad.endret ? { endret: rad.endret, usendt: rad.usendt ?? false } : undefined
  if (rad.kind === 'ingen') return { georef: undefined, synk }
  const { eventId: _id, endret: _endret, usendt: _usendt, ...georef } = rad
  return { georef: georef as Georef, synk }
}

/** Tar i bruk georefereringen en annen enhet har delt, med mindre en nyere lokal venter. */
export async function settDeltGeoref(eventId: string, delt: DeltGeoref) {
  const tx = (await db()).transaction('georef', 'readwrite')
  const eksisterende = await tx.store.get(eventId)
  if (eksisterende?.usendt && eksisterende.endret && eksisterende.endret > delt.at) {
    await tx.done
    return
  }
  await tx.store.put(
    delt.georef
      ? { ...delt.georef, eventId, endret: delt.at, usendt: false }
      : { eventId, kind: 'ingen', endret: delt.at, usendt: false },
  )
  await tx.done
}

/**
 * Merker georefereringen som sendt — men bare om den ikke er endret igjen
 * mens den var underveis.
 */
export async function merkGeorefSendt(eventId: string, endret: string) {
  const tx = (await db()).transaction('georef', 'readwrite')
  const rad = await tx.store.get(eventId)
  if (rad && rad.endret === endret && rad.usendt) {
    await tx.store.put({ ...rad, usendt: false })
  }
  await tx.done
}

// --- Hvem du er ------------------------------------------------------------

/** Navnet ditt, delt i fornavn og etternavn. */
export async function getPerson(): Promise<Person | null> {
  const lagret = await getMeta<Person>('bruker')
  if (!lagret?.firstName) return null
  // En rolle som ikke finnes lenger, skal ikke filtrere lista på noe ingen
  // kan se. Da er det bedre å ikke ha noen.
  const rolle = lesRolle(lagret.rolle)
  const { rolle: _gammel, ...navn } = lagret
  return rolle ? { ...navn, rolle } : navn
}

export async function savePerson(person: Person) {
  await setMeta('bruker', person)
}

// --- Småting ---------------------------------------------------------------

// --- Opplastede spor --------------------------------------------------------
//
// GPX- og FIT-spor lastet opp på denne enheten, per arrangement. De bor bare
// her: det er ditt spor, til å se over kartet og sjekke postene mot, og ingen
// andre trenger det. Se lib/sporfil.ts.

/** Et spor fra en opplastet fil. */
export interface Filspor {
  id: string
  /** Filnavnet, uten endelse. */
  navn: string
  /** `[lat, lon, tid]`, tid i ms. */
  punkter: [number, number, number][]
  /** Pulsen, `[ms, slag i minuttet]`, når fila hadde den. */
  puls?: [number, number][]
  lastetOpp: string
}

function filsporNøkkel(eventId: string) {
  return `filspor:${eventId}`
}

export async function hentFilspor(eventId: string): Promise<Filspor[]> {
  return (await getMeta<Filspor[]>(filsporNøkkel(eventId))) ?? []
}

export async function lagreFilspor(eventId: string, spor: Filspor[]) {
  await setMeta(filsporNøkkel(eventId), spor)
}

const visningsnøkkel = (eventId: string) => `visning:${eventId}`

/** Der brukeren var i arrangementet da hen sist gikk ut til lista, se lib/sistevisning.ts. */
export async function hentVisning(eventId: string): Promise<SisteVisning | null> {
  return lesSisteVisning(await getMeta<unknown>(visningsnøkkel(eventId)))
}

export async function lagreVisning(visning: SisteVisning) {
  await setMeta(visningsnøkkel(visning.eventId), visning)
}

export async function getMeta<T>(key: string): Promise<T | undefined> {
  return (await db()).get('meta', key) as Promise<T | undefined>
}

export async function setMeta(key: string, value: unknown) {
  await (await db()).put('meta', value, key)
}

/**
 * Versjonene laget brukte da enheten sist rettet seg etter dem, så synken ser
 * om laget har byttet siden. Se `taIBruk` i deltarrangement.ts.
 *
 * Står for seg og ikke på arrangementet: det er noe enheten vet om laget, og
 * skal ikke skrives over av en innstilling som lagres imens.
 */
export interface Lagetspek {
  courseRevId: string | null
  mapRevId: string | null
}

const lagetspeknøkkel = (eventId: string) => `lagetspek:${eventId}`

export async function lesLagetspek(eventId: string): Promise<Lagetspek | undefined> {
  return getMeta<Lagetspek>(lagetspeknøkkel(eventId))
}

export async function skrivLagetspek(eventId: string, pek: Lagetspek): Promise<void> {
  await setMeta(lagetspeknøkkel(eventId), pek)
}

/**
 * Utkastene i redigererne, som ikke er lagret som versjon.
 *
 * Et utkast hører til versjonen det ble laget på (`rev`). Kommer det en ny
 * versjon fra laget, er utkastet på den gamle fortsatt brukerens arbeid, så
 * det finnes ett per versjon: det som sist ble skrevet, på hovednøkkelen, og
 * resten i en liste ved siden av. Et nytt utkast skriver aldri over et som
 * hører til en annen versjon.
 */
export type Utkastslag = 'kartutkast' | 'løypeutkast'

export interface LagretUtkast<T> {
  /** Versjonen utkastet bygger på. */
  rev: string
  utkast: T
  /** Hvor langt det felles kartutkastet er synket, se kartutkastsynk.ts. */
  synk?: Synktilstand
}

const utkastnøkkel = (slag: Utkastslag, eventId: string) => `${slag}:${eventId}`
const andreUtkastnøkkel = (slag: Utkastslag, eventId: string) => `${slag}-andre:${eventId}`

/** Alle utkastene til arrangementet, det som sist ble skrevet, først. */
export async function lesAlleUtkast<T>(
  slag: Utkastslag,
  eventId: string,
): Promise<LagretUtkast<T>[]> {
  const lager = (await db()).transaction('meta').objectStore('meta')
  const [sist, andre] = (await Promise.all([
    lager.get(utkastnøkkel(slag, eventId)),
    lager.get(andreUtkastnøkkel(slag, eventId)),
  ])) as [LagretUtkast<T> | null | undefined, LagretUtkast<T>[] | undefined]
  return [...(sist?.utkast ? [sist] : []), ...(andre ?? [])]
}

/** Utkastet til én versjon, eller `null`. */
export async function lesUtkast<T>(
  slag: Utkastslag,
  eventId: string,
  rev: string,
): Promise<T | null> {
  return (await lesAlleUtkast<T>(slag, eventId)).find((u) => u.rev === rev)?.utkast ?? null
}

/**
 * Skriver utkastet til en versjon; `null` tar det bort. `flyttetFra` er versjoner
 * som mister utkastet sitt i samme slengen, når det er flyttet hit fra dem.
 *
 * Én transaksjon, så et avbrudd aldri etterlater arbeidet på ingen av stedene.
 */
export async function skrivUtkast<T>(
  slag: Utkastslag,
  eventId: string,
  rev: string,
  utkast: T | null,
  { flyttetFra = [], synk }: { flyttetFra?: string[]; synk?: Synktilstand } = {},
): Promise<void> {
  const tx = (await db()).transaction('meta', 'readwrite')
  const lager = tx.objectStore('meta')
  const [sist, andre] = (await Promise.all([
    lager.get(utkastnøkkel(slag, eventId)),
    lager.get(andreUtkastnøkkel(slag, eventId)),
  ])) as [LagretUtkast<T> | null | undefined, LagretUtkast<T>[] | undefined]
  const resten = [...(sist?.utkast ? [sist] : []), ...(andre ?? [])].filter(
    (u) => u.rev !== rev && !flyttetFra.includes(u.rev),
  )
  await Promise.all([
    lager.put(utkast ? { rev, utkast, ...(synk ? { synk } : {}) } : null, utkastnøkkel(slag, eventId)),
    resten.length > 0
      ? lager.put(resten, andreUtkastnøkkel(slag, eventId))
      : lager.delete(andreUtkastnøkkel(slag, eventId)),
  ])
  await tx.done
}

/**
 * Ber nettleseren om å la det som er lagret, ligge — også når enheten får
 * dårlig plass. Kartfiler og utkast som ikke er synket, finnes bare her.
 * Nettleseren avgjør selv (Safari ser på om appen ligger på Hjem-skjermen),
 * og et nei endrer ingenting. Svaret er om lagringen er varig.
 */
export async function beOmVarigLagring(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) return false
  try {
    if (await navigator.storage.persisted?.()) return true
    return await navigator.storage.persist()
  } catch {
    return false
  }
}
