import { createHash, randomUUID } from 'node:crypto'
import { DatabaseSync, type StatementSync } from 'node:sqlite'
import {
  copyFileSync,
  createReadStream,
  createWriteStream,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join } from 'node:path'
import type { Readable } from 'node:stream'
import type { Annotation } from '../../src/lib/annotations.ts'
import type { Klokkeoppsett } from '../../src/lib/klokke.ts'
import type { Arkivkartinfo } from '../../src/lib/arkivkart.ts'
import type { Løypebildeinfo } from '../../src/lib/loypebilder.ts'
import type { Klokkekart } from '../../src/lib/klokkekart.ts'
import type { Oppgave } from '../../src/lib/oppgaver.ts'
import { erKlarForOpprydding, filerÅRydde } from '../../src/lib/opprydding.ts'
import type { Revision } from '../../src/lib/revisions.ts'
import type { Papirkurvrad } from '../../src/lib/tilgang.ts'
import type { DeltGeoref } from '../../src/lib/georefsynk.ts'
import type { ControlStatus, Georef } from '../../src/lib/types.ts'
import type { Kartinfo } from '../../src/lib/kartinfo.ts'
import type { Fargejustering } from '../../src/lib/fargejustering.ts'
import type { Løperlister } from '../../src/lib/loperliste.ts'
import type { Modul } from '../../src/lib/moduler.ts'
import type { Postmarkering } from '../../src/lib/postmarkering.ts'
import type { Trinnoppsett } from '../../src/lib/trinnoppsett.ts'
import type { DelteUtgaver } from '../../src/lib/trykk/delteUtgaver.ts'
import type { Kartkropp } from '../../src/lib/kartkropp.ts'
import type { Postregister } from '../../src/lib/postregister.ts'
import type { Klasseplan } from '../../src/lib/utkast.ts'
import type { Sporlagring, Sporpunktrad } from '../../src/lib/posisjon.ts'
import { lesRolle } from '../../src/lib/rolle.ts'
import { flettAnnotasjon, flettOppgave, flettStatus, sammeStatus } from './merge.ts'

/**
 * Lagring for den delte tjenesten: SQLite for metadata, filer på disk.
 *
 * `node:sqlite` er innebygd i Node, så serveren har ingen avhengigheter i det
 * hele tatt. Det er ikke sparsommelighet for sin egen del: uten native moduler
 * bygges bildet like greit for arm64 som for x86, og en Raspberry Pi slipper å
 * kompilere noe som helst.
 *
 * Kartfilene ligger som filer framfor som blober i basen. En OCAD-fil er gjerne
 * åtte megabyte, og en base som vokser med det for hver versjon blir tung å
 * kopiere ut — mens en mappe med filer kan sikkerhetskopieres med rsync.
 */

export interface DelingsArrangement {
  id: string
  shareCode: string
  title: string
  eventDate: string
  courseRevId: string | null
  mapRevId: string | null
  controlCount: number
  updatedAt: string
  /**
   * Klassene og løypene slik arrangøren har bestemt dem, sendt hit fra
   * arrangørsystemet. Utkastet til løypefil bygges av den, se src/lib/utkast.ts.
   */
  plan: Klasseplan | null
  /**
   * Kodene klubben har postenheter til i løpets brikkesystem, med åpne avvik,
   * sendt hit fra utstyrsregisteret i arrangørsystemet. Se src/lib/postregister.ts.
   */
  postregister: Postregister | null
  /**
   * Kartnavn, år, ekvidistanse og karteier, se src/lib/kartinfo.ts. I motsetning
   * til planen og registeret skrives de fra appen, av den som fyller dem inn,
   * og den siste som sender, vinner.
   */
  kartinfo: Kartinfo | null
  /**
   * Endringene i fargene i OCAD-kartet til utskrift, se
   * src/lib/fargejustering.ts. Skrives fra appen som kartopplysningene, og den
   * siste som sender, vinner. `null` er kartfilas egne farger.
   */
  kartfarger: Fargejustering | null
  /**
   * Modulene løpet bruker, se src/lib/moduler.ts. Skrives fra appen som
   * kartfargene, og den siste som sender, vinner. `null` er at ingen har
   * valgt: da gjelder alle.
   */
  moduler: Modul[] | null
  /**
   * Trinnene løpet bruker, kravet om en annen kontrollør og streng modus for
   * alle, se src/lib/trinnoppsett.ts. Skrives fra appen som modulene, og den
   * siste som sender, vinner. `null` er at ingen har sendt noe: da gjelder det
   * hver enhet har.
   */
  trinnoppsett: Trinnoppsett | null
  /**
   * Hva som står ute på postene, se src/lib/postmarkering.ts. Skrives fra
   * appen som modulene, og den siste som sender, vinner. `null` er at ingen
   * har svart.
   */
  postmarkering: Postmarkering | null
  /**
   * Arbeidsområdet kartet er beskåret til, se src/lib/kartkropp.ts. Den siste
   * som sender, vinner — som for kartopplysningene.
   */
  kartkropp: Kartkropp | null
  /**
   * Utgavene av hver løype og de lagrede utskriftsinnstillingene, se
   * src/lib/trykk/delteUtgaver.ts. Skrives fra appen, og den siste som
   * sender, vinner. `null` er at ingen har sendt noe.
   */
  utskriftsutgaver: DelteUtgaver | null
  /**
   * Serien arrangementet hører til, se src/lib/serie.ts. Skrives fra appen
   * som modulene, og den siste som sender, vinner. `null` er ingen serie.
   */
  serie: string | null
  /**
   * Løperlistene til de gaflede løypene, se src/lib/loperliste.ts. Skrives fra
   * appen som modulene. `null` er ingen løpere.
   */
  løperlister: Løperlister | null
  /**
   * Når navnet eller datoen sist ble endret på serveren, eller `null` når de
   * står som da arrangementet ble lagt opp. Appen leser det for å skille et
   * nytt navn fra laget og et navn som ble byttet på enheten før navnet ble
   * synket, se `synkNavn` i src/lib/deltarrangement.ts.
   */
  navnEndret: string | null
}

const SKJEMA = `
create table if not exists events (
  id            text primary key,
  share_code    text unique not null,
  title         text not null,
  event_date    text not null,
  course_rev_id text,
  map_rev_id    text,
  control_count integer not null default 0,
  updated_at    text not null
);

create table if not exists control_status (
  event_id     text not null references events (id) on delete cascade,
  control_id   text not null,
  payload      text not null,
  -- Tidspunktet enheten satte. Egen kolonne fordi det avgjør hvem som vinner,
  -- og da skal det ikke måtte grabbes ut av JSON for hver sammenlikning.
  updated_at   text not null,
  primary key (event_id, control_id)
);

create table if not exists annotations (
  id         text primary key,
  event_id   text not null references events (id) on delete cascade,
  payload    text not null,
  at         text not null
);

-- Oppgavene laget gir hverandre på hvert trinn, se src/lib/oppgaver.ts.
-- Egne rader med hver sin id framfor en liste på arrangementet: to personer
-- som legger til hver sin oppgave uten dekning, skal begge få den fram.
create table if not exists oppgaver (
  id         text primary key,
  event_id   text not null references events (id) on delete cascade,
  payload    text not null,
  at         text not null
);

create table if not exists revisions (
  id         text primary key,
  event_id   text not null references events (id) on delete cascade,
  payload    text not null,
  kind       text not null,
  n          integer not null,
  at         text not null
);

-- Kartversjoner som er et kart i kartarkivet uten endringer: fila står én
-- gang, i kartarkivet, og versjonen viser dit framfor å ha en kopi. Se
-- lenkTilKartarkiv og løsArkivlenker i Store.
create table if not exists arkivlenker (
  revisjon_id text primary key references revisions (id) on delete cascade,
  kart_id     text not null
);

-- Postenes posisjoner og arrangementets trinn, slik telefonen som koblet en
-- klokke har regnet dem ut. Se src/lib/klokke.ts for hvorfor de kommer derfra.
create table if not exists klokkeoppsett (
  event_id   text primary key references events (id) on delete cascade,
  payload    text not null,
  at         text not null
);

-- Kartbildene klokka viser rundt postene: avbildningen fra WGS84, og ett PNG
-- per post. Tegnet og lastet opp av telefonen, se src/lib/klokkekart.ts.
create table if not exists klokkekart (
  event_id   text primary key references events (id) on delete cascade,
  payload    text not null,
  at         text not null
);

create table if not exists klokkebilde (
  event_id   text not null references events (id) on delete cascade,
  control_id text not null,
  png        blob not null,
  primary key (event_id, control_id)
);

-- Kartflisene til klokkene som kan dreie et bilde, se FLIS_PIKSLER i
-- src/lib/klokkekart.ts. Under sitt eget merke (fv), og lastes opp i
-- porsjoner før kartet. Et sett står i klokkeflissett når alle er kommet.
create table if not exists klokkeflis (
  event_id   text not null references events (id) on delete cascade,
  fv         text not null,
  flis       text not null,
  png        blob not null,
  primary key (event_id, fv, flis)
);

create table if not exists klokkeflissett (
  event_id   text not null references events (id) on delete cascade,
  fv         text not null,
  antall     integer not null,
  primary key (event_id, fv)
);

-- Det store bildesettet til klokkene med AMOLED-skjerm, se STOR_FAKTOR i
-- src/lib/klokkekart.ts. Lastes opp før kartet det hører til, og ligger
-- derfor under kartets merke: et sett som venter, og det som er i bruk.
create table if not exists klokkebilde_stor (
  event_id   text not null references events (id) on delete cascade,
  v          text not null,
  control_id text not null,
  png        blob not null,
  primary key (event_id, v, control_id)
);

-- Arkivkartet: kartet i arrangementet i ett JPEG, uten løypetrykk, med
-- området i kartmillimeter og hjørnene i WGS84 (JSON, [lat, lon]). Tegnet av
-- appen, og hentet av et kartarkiv med tjenestenøkkelen. Se
-- src/lib/arkivkart.ts.
create table if not exists arkivkartbilde (
  event_id   text primary key references events (id) on delete cascade,
  fv         text not null,
  bredde     integer not null,
  hoyde      integer not null,
  omrade     text not null,
  hjorner    text not null,
  jpeg       blob not null,
  oppdatert  integer not null
);

-- Løypebildene: hver løype tegnet på kartet slik utskriften gjør det, ett
-- JPEG per løype, med hjørnene i WGS84 (JSON, [lat, lon]). Tegnet av appen,
-- og hentet av et kartarkiv med tjenestenøkkelen. Se src/lib/loypebilder.ts.
create table if not exists loypebilde (
  event_id   text not null references events (id) on delete cascade,
  loype_id   text not null,
  fv         text not null,
  bredde     integer not null,
  hoyde      integer not null,
  hjorner    text not null,
  jpeg       blob not null,
  oppdatert  integer not null,
  primary key (event_id, loype_id)
);

-- Den gjeldende georefereringen, delt mellom enhetene. payload er null når
-- den er nullstilt og kartfilas egen gjelder. Se src/lib/georefsynk.ts.
create table if not exists georef (
  event_id   text primary key references events (id) on delete cascade,
  payload    text,
  at         text not null
);

-- Loggsporene: punktene hver enhet har delt. Ett punkt per rad, og ryddes
-- når de er et halvt døgn gamle. Se src/lib/posisjon.ts.
create table if not exists spor_punkt (
  id         integer primary key,
  event_id   text not null references events (id) on delete cascade,
  enhet      text not null,
  navn       text not null,
  rolle      text,
  lat        real not null,
  lon        real not null,
  t          integer not null
);

create index if not exists spor_by_enhet on spor_punkt (event_id, enhet, id);
create index if not exists spor_by_tid on spor_punkt (t);
create index if not exists status_by_event on control_status (event_id);
create index if not exists annotations_by_event on annotations (event_id);
create index if not exists oppgaver_by_event on oppgaver (event_id);
create index if not exists revisions_by_event on revisions (event_id);
`

/** Navnet på basen i datamappa. */
export const DATABASEFIL = 'o-loyper.sqlite'

/**
 * Stien til basen. Den het «loypelegging.sqlite» før appen ble O-løyper:
 * finnes den gamle og ikke den nye, får den (og skriveloggen ved siden av,
 * om serveren sist stoppet uten å rydde) det nye navnet før den åpnes.
 * Basen er lukket her, så det er bare å flytte filene.
 */
export function databasefil(datamappe: string): string {
  const ny = join(datamappe, DATABASEFIL)
  const gammel = join(datamappe, 'loypelegging.sqlite')
  if (existsSync(gammel) && !existsSync(ny)) {
    for (const ending of ['-wal', '-shm']) {
      if (existsSync(gammel + ending)) renameSync(gammel + ending, ny + ending)
    }
    renameSync(gammel, ny)
  }
  return ny
}

/** Hvor lenge et slettet arrangement ligger i papirkurven før det slettes for godt. */
export const PAPIRKURV_DAGER = 30
const DØGN_MS = 24 * 60 * 60 * 1000

export class Store implements Sporlagring {
  #db: DatabaseSync
  #filmappe: string
  /** Monotonisk versjon per (eventId, område) for billige ETag-svar uten lesing. */
  #instans = randomUUID().slice(0, 8)
  #versjoner = new Map<string, number>()
  #idPerKode = new Map<string, string>()
  #stmt: {
    finnArrangement: StatementSync
    finnArrangementId: StatementSync
    finnArrangementPåId: StatementSync
    hentStatuser: StatementSync
    statusLes: StatementSync
    statusSkriv: StatementSync
    hentGeoref: StatementSync
    skrivGeoref: StatementSync
    leggTilSporpunkt: StatementSync
    flyttSistePunkt: StatementSync
    slettSpor: StatementSync
    ryddSpor: StatementSync
    hentKlokkeoppsett: StatementSync
    skrivKlokkeoppsett: StatementSync
    hentKlokkekart: StatementSync
    hentKlokkebilde: StatementSync
    hentStortKlokkebilde: StatementSync
    hentKlokkeflis: StatementSync
    hentAnnotasjoner: StatementSync
    annLes: StatementSync
    annSkriv: StatementSync
    hentOppgaver: StatementSync
    oppLes: StatementSync
    oppSkriv: StatementSync
    hentRevisjoner: StatementSync
    hentRevisjonerSlank: StatementSync
    hentRevisjonerMeta: StatementSync
    finnRevisjon: StatementSync
    postIder: StatementSync
    revisjonEier: StatementSync
  }

  constructor(datamappe: string) {
    mkdirSync(datamappe, { recursive: true })
    this.#filmappe = join(datamappe, 'files')
    mkdirSync(this.#filmappe, { recursive: true })
    // Kartarkivet het «kartlager» i den første utgaven: mappa får det nye navnet.
    const gammeltArkiv = join(this.#filmappe, 'kartlager')
    const nyttArkiv = join(this.#filmappe, 'kartarkiv')
    if (existsSync(gammeltArkiv) && !existsSync(nyttArkiv)) renameSync(gammeltArkiv, nyttArkiv)

    this.#db = new DatabaseSync(databasefil(datamappe))
    // Skrivelogg framfor journal: en leser blokkerer ikke en skriver, og en
    // telefon som synker skal ikke måtte vente på en annen.
    this.#db.exec('pragma journal_mode = wal')
    // NORMAL sammen med WAL sparer mange fsync-kall på SD-kortet på Raspberry Pi
    // uten å risikere korrupt database ved prosesskrasj.
    this.#db.exec('pragma synchronous = normal')
    this.#db.exec('pragma busy_timeout = 5000')
    this.#db.exec('pragma temp_store = memory')
    // Begrenser SQLite-sidecachen til ~8 MB så minnebruken holder seg lav på Pi-en.
    this.#db.exec('pragma cache_size = -8000')
    this.#db.exec('pragma foreign_keys = on')
    this.#db.exec(SKJEMA)
    this.#leggTilKolonner()

    this.#stmt = {
      finnArrangement: this.#db.prepare(
        'select * from events where share_code = ? and slettet is null',
      ),
      finnArrangementId: this.#db.prepare(
        'select id from events where share_code = ? and slettet is null',
      ),
      finnArrangementPåId: this.#db.prepare(
        'select * from events where id = ? and slettet is null',
      ),
      hentStatuser: this.#db.prepare('select payload from control_status where event_id = ?'),
      statusLes: this.#db.prepare(
        'select payload, updated_at from control_status where event_id = ? and control_id = ?',
      ),
      statusSkriv: this.#db.prepare(
        `insert into control_status (event_id, control_id, payload, updated_at)
         values (?, ?, ?, ?)
         on conflict (event_id, control_id) do update
           set payload = excluded.payload, updated_at = excluded.updated_at`,
      ),
      hentGeoref: this.#db.prepare('select payload, at from georef where event_id = ?'),
      skrivGeoref: this.#db.prepare(
        `insert into georef (event_id, payload, at) values (?, ?, ?)
         on conflict (event_id) do update
           set payload = excluded.payload, at = excluded.at`,
      ),
      leggTilSporpunkt: this.#db.prepare(
        `insert into spor_punkt (event_id, enhet, navn, rolle, lat, lon, t)
         values (?, ?, ?, ?, ?, ?, ?)`,
      ),
      flyttSistePunkt: this.#db.prepare(
        `update spor_punkt set t = ? where id = (
           select max(id) from spor_punkt where event_id = ? and enhet = ?
         )`,
      ),
      slettSpor: this.#db.prepare('delete from spor_punkt where event_id = ? and enhet = ?'),
      ryddSpor: this.#db.prepare('delete from spor_punkt where t < ?'),
      hentKlokkeoppsett: this.#db.prepare(
        'select payload from klokkeoppsett where event_id = ?',
      ),
      skrivKlokkeoppsett: this.#db.prepare(
        `insert into klokkeoppsett (event_id, payload, at) values (?, ?, ?)
         on conflict (event_id) do update
           set payload = excluded.payload, at = excluded.at`,
      ),
      hentKlokkekart: this.#db.prepare('select payload from klokkekart where event_id = ?'),
      hentKlokkebilde: this.#db.prepare(
        'select png from klokkebilde where event_id = ? and control_id = ?',
      ),
      hentStortKlokkebilde: this.#db.prepare(
        'select png from klokkebilde_stor where event_id = ? and v = ? and control_id = ?',
      ),
      hentKlokkeflis: this.#db.prepare(
        'select png from klokkeflis where event_id = ? and fv = ? and flis = ?',
      ),
      hentAnnotasjoner: this.#db.prepare('select payload from annotations where event_id = ?'),
      annLes: this.#db.prepare('select payload, event_id from annotations where id = ?'),
      annSkriv: this.#db.prepare(
        `insert into annotations (id, event_id, payload, at)
         values (?, ?, ?, ?)
         on conflict (id) do update
           set payload = excluded.payload, at = excluded.at`,
      ),
      hentOppgaver: this.#db.prepare('select payload from oppgaver where event_id = ?'),
      oppLes: this.#db.prepare('select payload, event_id from oppgaver where id = ?'),
      oppSkriv: this.#db.prepare(
        `insert into oppgaver (id, event_id, payload, at)
         values (?, ?, ?, ?)
         on conflict (id) do update
           set payload = excluded.payload, at = excluded.at`,
      ),
      hentRevisjoner: this.#db.prepare(
        'select payload from revisions where event_id = ? order by kind, n',
      ),
      // SQLite fjerner den store løypa i C før strengen sendes til JS, så
      // 30-sekunderspollingen slipper å parse hundrevis av kilobyte på Pi-en.
      hentRevisjonerSlank: this.#db.prepare(
        `select case when kind = 'løype' then json_remove(payload, '$.event') else payload end as payload
         from revisions where event_id = ? order by kind, n`,
      ),
      hentRevisjonerMeta: this.#db.prepare(
        'select id, kind, n, at from revisions where event_id = ? order by kind, n',
      ),
      finnRevisjon: this.#db.prepare('select payload from revisions where id = ?'),
      // Bare id-ene, så hele løypa ikke må parses for å telle statusene.
      postIder: this.#db.prepare(
        `select json_extract(p.value, '$.id') as id
         from revisions r, json_each(r.payload, '$.event.controls') p
         where r.id = ? and r.kind = 'løype'`,
      ),
      revisjonEier: this.#db.prepare('select event_id from revisions where id = ?'),
    }
  }

  /**
   * Enkel ETag for et område av et arrangement (status, kommentarer, oppgaver,
   * revisjoner eller selve arrangementet). Oppdateres ved hver skriving i denne
   * instansen, slik at uendrede 30s-pollinger kan få 304 uten å lese basen.
   */
  merke(
    eventId: string,
    område: 'event' | 'status' | 'annotations' | 'oppgaver' | 'revisions' | 'georef' | 'klokke',
  ): string {
    const v = this.#versjoner.get(`${eventId}:${område}`) ?? 0
    return `"${this.#instans}-${v}"`
  }

  #bump(
    eventId: string,
    område: 'event' | 'status' | 'annotations' | 'oppgaver' | 'revisions' | 'georef' | 'klokke',
  ) {
    const nøkkel = `${eventId}:${område}`
    this.#versjoner.set(nøkkel, (this.#versjoner.get(nøkkel) ?? 0) + 1)
  }

  /**
   * Kolonner som er kommet til etter at basen først ble laget.
   *
   * `create table if not exists` rører ikke en tabell som finnes, så en base
   * fra før får kolonnen her. Sjekket mot tabellen framfor å prøve og feile:
   * en `alter table` som ryker av en annen grunn skal ikke gå stille forbi.
   */
  #leggTilKolonner() {
    const kolonner = this.#db.prepare('pragma table_info(events)').all() as { name: string }[]
    // Papirkurven: når arrangementet ble slettet, og av hvem. Et slettet
    // arrangement ligger i basen til fristen er ute (`PAPIRKURV_DAGER`), men
    // finnes ikke for noen: se `finnArrangement` og `leggIPapirkurven`.
    if (!kolonner.some((k) => k.name === 'slettet')) {
      this.#db.exec('alter table events add column slettet integer')
      this.#db.exec('alter table events add column slettet_av text')
    }
    if (!kolonner.some((k) => k.name === 'plan')) {
      this.#db.exec('alter table events add column plan text')
    }
    if (!kolonner.some((k) => k.name === 'postregister')) {
      this.#db.exec('alter table events add column postregister text')
    }
    if (!kolonner.some((k) => k.name === 'kartinfo')) {
      this.#db.exec('alter table events add column kartinfo text')
    }
    if (!kolonner.some((k) => k.name === 'kartfarger')) {
      this.#db.exec('alter table events add column kartfarger text')
    }
    if (!kolonner.some((k) => k.name === 'kartkropp')) {
      this.#db.exec('alter table events add column kartkropp text')
    }
    if (!kolonner.some((k) => k.name === 'utskriftsutgaver')) {
      this.#db.exec('alter table events add column utskriftsutgaver text')
    }
    if (!kolonner.some((k) => k.name === 'moduler')) {
      this.#db.exec('alter table events add column moduler text')
    }
    if (!kolonner.some((k) => k.name === 'trinnoppsett')) {
      this.#db.exec('alter table events add column trinnoppsett text')
    }
    if (!kolonner.some((k) => k.name === 'postmarkering')) {
      this.#db.exec('alter table events add column postmarkering text')
    }
    if (!kolonner.some((k) => k.name === 'serie')) {
      this.#db.exec('alter table events add column serie text')
    }
    if (!kolonner.some((k) => k.name === 'loperlister')) {
      this.#db.exec('alter table events add column loperlister text')
    }
    if (!kolonner.some((k) => k.name === 'navn_endret')) {
      this.#db.exec('alter table events add column navn_endret text')
    }
  }

  close() {
    this.#db.close()
  }

  /**
   * Basen selv, for lagre som bor i sin egen fil (se `brukere.ts`).
   *
   * Én base framfor to: tilgangene viser til arrangementene med fremmednøkler,
   * og en sikkerhetskopi skal være én fil.
   */
  get db(): DatabaseSync {
    return this.#db
  }

  // --- Arrangementer -------------------------------------------------------

  opprettArrangement(felt: {
    id: string
    shareCode: string
    title: string
    eventDate: string
    plan?: Klasseplan | null
    postregister?: Postregister | null
  }): DelingsArrangement {
    const nå = new Date().toISOString()
    this.#db
      .prepare(
        `insert into events (id, share_code, title, event_date, updated_at, plan, postregister)
         values (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        felt.id,
        felt.shareCode,
        felt.title,
        felt.eventDate,
        nå,
        felt.plan ? JSON.stringify(felt.plan) : null,
        felt.postregister ? JSON.stringify(felt.postregister) : null,
      )
    return this.finnArrangement(felt.shareCode)!
  }

  finnArrangementId(shareCode: string): string | null {
    const bufret = this.#idPerKode.get(shareCode)
    if (bufret !== undefined) return bufret
    const rad = this.#stmt.finnArrangementId.get(shareCode) as { id: string } | undefined
    if (!rad) return null
    this.#idPerKode.set(shareCode, rad.id)
    return rad.id
  }

  finnArrangement(shareCode: string): DelingsArrangement | null {
    const rad = this.#stmt.finnArrangement.get(shareCode) as
      | Record<string, unknown>
      | undefined
    if (!rad) return null
    this.#idPerKode.set(shareCode, rad.id as string)
    return tilArrangement(rad)
  }

  /**
   * Slår opp på arrangementets egen id framfor på nøkkelen.
   *
   * Brukes bare for å oppdage at det samme arrangementet deles på nytt. Id-en
   * er ingen hemmelighet på samme måte som nøkkelen, så oppslaget finnes ikke
   * som endepunkt — det ville gitt en vei inn uten nøkkel.
   */
  finnArrangementPåId(id: string): DelingsArrangement | null {
    const rad = this.#stmt.finnArrangementPåId.get(id) as
      | Record<string, unknown>
      | undefined
    return rad ? tilArrangement(rad) : null
  }

  oppdaterArrangement(
    shareCode: string,
    felt: Partial<
      Pick<
        DelingsArrangement,
        | 'title'
        | 'eventDate'
        | 'courseRevId'
        | 'mapRevId'
        | 'controlCount'
        | 'plan'
        | 'postregister'
        | 'kartinfo'
        | 'kartfarger'
        | 'moduler'
        | 'trinnoppsett'
        | 'postmarkering'
        | 'kartkropp'
        | 'utskriftsutgaver'
        | 'serie'
        | 'løperlister'
      >
    >,
  ): DelingsArrangement | null {
    const nåværende = this.finnArrangement(shareCode)
    if (!nåværende) return null

    const neste = { ...nåværende, ...felt }
    const nå = new Date().toISOString()
    const nyttNavn =
      neste.title !== nåværende.title || neste.eventDate !== nåværende.eventDate
    this.#db
      .prepare(
        `update events set title = ?, event_date = ?, course_rev_id = ?,
                           map_rev_id = ?, control_count = ?, updated_at = ?,
                           plan = ?, postregister = ?, kartinfo = ?,
                           kartfarger = ?, kartkropp = ?, utskriftsutgaver = ?,
                           moduler = ?, trinnoppsett = ?, serie = ?, loperlister = ?,
                           postmarkering = ?, navn_endret = ?
         where share_code = ?`,
      )
      .run(
        neste.title,
        neste.eventDate,
        neste.courseRevId,
        neste.mapRevId,
        neste.controlCount,
        nå,
        neste.plan ? JSON.stringify(neste.plan) : null,
        neste.postregister ? JSON.stringify(neste.postregister) : null,
        neste.kartinfo ? JSON.stringify(neste.kartinfo) : null,
        neste.kartfarger ? JSON.stringify(neste.kartfarger) : null,
        neste.kartkropp ? JSON.stringify(neste.kartkropp) : null,
        neste.utskriftsutgaver ? JSON.stringify(neste.utskriftsutgaver) : null,
        neste.moduler ? JSON.stringify(neste.moduler) : null,
        neste.trinnoppsett ? JSON.stringify(neste.trinnoppsett) : null,
        neste.serie ?? null,
        neste.løperlister ? JSON.stringify(neste.løperlister) : null,
        neste.postmarkering ?? null,
        nyttNavn ? nå : nåværende.navnEndret,
        shareCode,
      )
    this.#bump(nåværende.id, 'event')
    return this.finnArrangement(shareCode)
  }

  /**
   * Arrangementene med løperlister, til innsyn og sletting per løper
   * (`/api/personvern`).
   */
  medLøperlister(): DelingsArrangement[] {
    const rader = this.#db
      .prepare('select * from events where loperlister is not null and slettet is null')
      .all() as Record<string, unknown>[]
    return rader.map(tilArrangement)
  }

  // --- Feltstatus ----------------------------------------------------------

  hentStatuser(eventId: string): ControlStatus[] {
    const rader = this.#stmt.hentStatuser.all(eventId) as { payload: string }[]
    return rader.map((r) => JSON.parse(r.payload) as ControlStatus)
  }

  /**
   * Skriver inn statuser og gir tilbake hvor mange som faktisk endret noe.
   *
   * Hele bunken går i én transaksjon. Faller nettet mellom to poster, skal ikke
   * halve køen ligge inne — enheten sender på nytt uansett, og da er det bedre
   * at forsøket enten gjelder eller ikke.
   */
  skrivStatuser(eventId: string, statuser: ControlStatus[]): number {
    const les = this.#stmt.statusLes
    const skriv = this.#stmt.statusSkriv

    let endret = 0
    this.#db.exec('begin')
    try {
      for (const status of statuser) {
        const rad = les.get(eventId, status.controlId) as
          | { payload: string }
          | undefined
        const sto = rad ? (JSON.parse(rad.payload) as ControlStatus) : undefined
        // Felt for felt: det enheten har endret sist, går inn, og det andre
        // har endret siden den sist hørte fra oss, blir stående.
        const flettet = flettStatus(sto, status)
        if (sto && sammeStatus(sto, flettet)) continue
        skriv.run(
          eventId,
          status.controlId,
          JSON.stringify(flettet),
          flettet.at ?? new Date().toISOString(),
        )
        endret++
      }
      this.#db.exec('commit')
    } catch (feil) {
      this.#db.exec('rollback')
      throw feil
    }
    if (endret > 0) this.#bump(eventId, 'status')
    return endret
  }

  // --- Klokke --------------------------------------------------------------

  hentKlokkeoppsett(eventId: string): Klokkeoppsett | null {
    const rad = this.#stmt.hentKlokkeoppsett.get(eventId) as
      | { payload: string }
      | undefined
    return rad ? (JSON.parse(rad.payload) as Klokkeoppsett) : null
  }

  // --- Georeferering --------------------------------------------------------

  /** Den delte georefereringen, eller `null` når ingen har lagret noen. */
  hentGeoref(eventId: string): DeltGeoref | null {
    const rad = this.#stmt.hentGeoref.get(eventId) as { payload: string | null; at: string } | undefined
    if (!rad) return null
    return { georef: rad.payload ? (JSON.parse(rad.payload) as Georef) : null, at: rad.at }
  }

  /**
   * Lagrer georefereringen når den er minst like ny som den som står der, og
   * gir tilbake den som gjelder etterpå. Den sist lagrede vinner: en enhet som
   * har ligget uten dekning, skal ikke overkjøre en nyere fra en annen.
   */
  skrivGeoref(eventId: string, delt: DeltGeoref): DeltGeoref {
    const før = this.hentGeoref(eventId)
    if (før && før.at > delt.at) return før
    this.#stmt.skrivGeoref.run(eventId, delt.georef ? JSON.stringify(delt.georef) : null, delt.at)
    this.#bump(eventId, 'georef')
    return delt
  }

  // --- Loggspor --------------------------------------------------------------
  //
  // Posisjonslageret holder sporene i minnet og skriver hit, så de overlever en
  // omstart. Se `Sporlagring` i src/lib/posisjon.ts.

  hentSporpunkter(etter: number): Sporpunktrad[] {
    const rader = this.#db
      .prepare(
        `select event_id, enhet, navn, rolle, lat, lon, t from spor_punkt
         where t > ? order by id`,
      )
      .all(etter) as {
      event_id: string
      enhet: string
      navn: string
      rolle: string | null
      lat: number
      lon: number
      t: number
    }[]
    return rader.map((r) => {
      const rolle = lesRolle(r.rolle)
      return {
        arrangement: r.event_id,
        enhet: r.enhet,
        navn: r.navn,
        ...(rolle ? { rolle } : {}),
        lat: r.lat,
        lon: r.lon,
        tid: r.t,
      }
    })
  }

  iTransaksjon<T>(fn: () => T): T {
    this.#db.exec('begin')
    try {
      const svar = fn()
      this.#db.exec('commit')
      return svar
    } catch (feil) {
      this.#db.exec('rollback')
      throw feil
    }
  }

  leggTilSporpunkt(rad: Sporpunktrad) {
    this.#stmt.leggTilSporpunkt.run(
      rad.arrangement,
      rad.enhet,
      rad.navn,
      rad.rolle ?? null,
      rad.lat,
      rad.lon,
      rad.tid,
    )
  }

  flyttSistePunkt(arrangement: string, enhet: string, tid: number) {
    this.#stmt.flyttSistePunkt.run(tid, arrangement, enhet)
  }

  slettSpor(arrangement: string, enhet: string) {
    this.#stmt.slettSpor.run(arrangement, enhet)
  }

  ryddSpor(før: number) {
    this.#stmt.ryddSpor.run(før)
  }

  /**
   * Siste opplasting gjelder, uten fletting: oppsettet er regnet ut av én
   * telefon, av løypa og georefereringen den har, og to halve oppsett satt
   * sammen ville vært poster ingen av dem har regnet ut slik.
   */
  skrivKlokkeoppsett(eventId: string, oppsett: Klokkeoppsett) {
    this.#stmt.skrivKlokkeoppsett.run(eventId, JSON.stringify(oppsett), new Date().toISOString())
    this.#bump(eventId, 'klokke')
  }

  /** Kartet klokka viser, uten bildene. */
  hentKlokkekart(eventId: string): Klokkekart | null {
    const rad = this.#stmt.hentKlokkekart.get(eventId) as { payload: string } | undefined
    return rad ? (JSON.parse(rad.payload) as Klokkekart) : null
  }

  /** Kartbildet rundt én post, som PNG. */
  hentKlokkebilde(eventId: string, controlId: string): Buffer | null {
    const rad = this.#stmt.hentKlokkebilde.get(eventId, controlId) as { png: Uint8Array } | undefined
    return rad ? Buffer.from(rad.png) : null
  }

  /** Det store kartbildet rundt én post, for kartet med merket `v`. */
  hentStortKlokkebilde(eventId: string, v: string, controlId: string): Buffer | null {
    const rad = this.#stmt.hentStortKlokkebilde.get(eventId, v, controlId) as
      | { png: Uint8Array }
      | undefined
    return rad ? Buffer.from(rad.png) : null
  }

  /** Store kartbilder som venter på kartet med merket `v`. */
  skrivStoreKlokkebilder(eventId: string, v: string, bilder: Map<string, Buffer>) {
    const skriv = this.#db.prepare(
      `insert into klokkebilde_stor (event_id, v, control_id, png) values (?, ?, ?, ?)
       on conflict (event_id, v, control_id) do update set png = excluded.png`,
    )
    this.#db.exec('begin')
    try {
      for (const [id, png] of bilder) skriv.run(eventId, v, id, png)
      this.#db.exec('commit')
      this.#bump(eventId, 'klokke')
    } catch (feil) {
      this.#db.exec('rollback')
      throw feil
    }
  }

  /** Kartflis `flis` (`i_j`) i settet med merket `fv`, som PNG. */
  hentKlokkeflis(eventId: string, fv: string, flis: string): Buffer | null {
    const rad = this.#stmt.hentKlokkeflis.get(eventId, fv, flis) as { png: Uint8Array } | undefined
    return rad ? Buffer.from(rad.png) : null
  }

  /**
   * Kartfliser til settet med merket `fv`. Med `antall` er dette den siste
   * porsjonen, og settet er helt når så mange fliser er kommet.
   */
  skrivKlokkefliser(eventId: string, fv: string, fliser: Map<string, Buffer>, antall?: number) {
    const skriv = this.#db.prepare(
      `insert into klokkeflis (event_id, fv, flis, png) values (?, ?, ?, ?)
       on conflict (event_id, fv, flis) do update set png = excluded.png`,
    )
    this.#db.exec('begin')
    try {
      for (const [id, png] of fliser) skriv.run(eventId, fv, id, png)
      if (antall !== undefined) {
        const { n } = this.#db
          .prepare('select count(*) as n from klokkeflis where event_id = ? and fv = ?')
          .get(eventId, fv) as { n: number }
        if (n === antall) {
          this.#db
            .prepare(
              `insert into klokkeflissett (event_id, fv, antall) values (?, ?, ?)
               on conflict (event_id, fv) do update set antall = excluded.antall`,
            )
            .run(eventId, fv, antall)
        }
      }
      this.#db.exec('commit')
    } catch (feil) {
      this.#db.exec('rollback')
      throw feil
    }
  }

  /** Om hele flissettet med merket `fv` er lastet opp. */
  harKlokkefliser(eventId: string, fv: string): boolean {
    return Boolean(
      this.#db
        .prepare('select 1 from klokkeflissett where event_id = ? and fv = ?')
        .get(eventId, fv),
    )
  }

  /** Postene som har et stort kartbilde for kartet med merket `v`. */
  storeKlokkebilder(eventId: string, v: string): Set<string> {
    const rader = this.#db
      .prepare('select control_id from klokkebilde_stor where event_id = ? and v = ?')
      .all(eventId, v) as { control_id: string }[]
    return new Set(rader.map((r) => r.control_id))
  }

  /**
   * Bytter ut hele kartet: bildene hører til avbildningen de ble tegnet med,
   * og et bilde fra et gammelt sett ville ligget skjevt i det nye. Store
   * bilder til andre kart enn dette ryddes bort.
   */
  skrivKlokkekart(eventId: string, kart: Klokkekart, bilder: Map<string, Buffer>) {
    this.#db.exec('begin')
    try {
      this.#db
        .prepare('delete from klokkebilde_stor where event_id = ? and v <> ?')
        .run(eventId, kart.v)
      // Fliser til andre sett enn det kartet viser til, ryddes bort; også
      // et halvt sett som ble avbrutt.
      const fv = kart.fv ?? ''
      this.#db.prepare('delete from klokkeflis where event_id = ? and fv <> ?').run(eventId, fv)
      this.#db.prepare('delete from klokkeflissett where event_id = ? and fv <> ?').run(eventId, fv)
      this.#db.prepare('delete from klokkebilde where event_id = ?').run(eventId)
      const skriv = this.#db.prepare(
        'insert into klokkebilde (event_id, control_id, png) values (?, ?, ?)',
      )
      for (const [id, png] of bilder) skriv.run(eventId, id, png)
      this.#db
        .prepare(
          `insert into klokkekart (event_id, payload, at) values (?, ?, ?)
           on conflict (event_id) do update
             set payload = excluded.payload, at = excluded.at`,
        )
        .run(eventId, JSON.stringify(kart), new Date().toISOString())
      this.#db.exec('commit')
      this.#bump(eventId, 'klokke')
    } catch (feil) {
      this.#db.exec('rollback')
      throw feil
    }
  }

  /** Arkivkartet til arrangementet, uten bildet, eller `null`. Se src/lib/arkivkart.ts. */
  hentArkivkartinfo(eventId: string): Arkivkartinfo | null {
    const rad = this.#db
      .prepare('select fv, bredde, hoyde, omrade, hjorner from arkivkartbilde where event_id = ?')
      .get(eventId) as { fv: string; bredde: number; hoyde: number; omrade: string; hjorner: string } | undefined
    if (!rad) return null
    return {
      fv: rad.fv,
      bredde: Number(rad.bredde),
      høyde: Number(rad.hoyde),
      område: JSON.parse(rad.omrade) as Arkivkartinfo['område'],
      hjørner: JSON.parse(rad.hjorner) as Arkivkartinfo['hjørner'],
    }
  }

  /** Bildet i arkivkartet, som JPEG, eller `null`. */
  hentArkivkartbilde(eventId: string): Buffer | null {
    const rad = this.#db.prepare('select jpeg from arkivkartbilde where event_id = ?').get(eventId) as
      | { jpeg: Uint8Array }
      | undefined
    return rad ? Buffer.from(rad.jpeg) : null
  }

  /** Løypebildene til arrangementet, uten bildene, etter løype. Se src/lib/loypebilder.ts. */
  hentLøypebilder(eventId: string): Map<string, Løypebildeinfo> {
    const rader = this.#db
      .prepare('select loype_id, fv, bredde, hoyde, hjorner from loypebilde where event_id = ?')
      .all(eventId) as { loype_id: string; fv: string; bredde: number; hoyde: number; hjorner: string }[]
    return new Map(
      rader.map((r) => [
        r.loype_id,
        {
          fv: r.fv,
          bredde: Number(r.bredde),
          høyde: Number(r.hoyde),
          hjørner: JSON.parse(r.hjorner) as Løypebildeinfo['hjørner'],
        },
      ]),
    )
  }

  /** Bildet av én løype, som JPEG, eller `null`. */
  hentLøypebilde(eventId: string, løypeId: string): Buffer | null {
    const rad = this.#db
      .prepare('select jpeg from loypebilde where event_id = ? and loype_id = ?')
      .get(eventId, løypeId) as { jpeg: Uint8Array } | undefined
    return rad ? Buffer.from(rad.jpeg) : null
  }

  /**
   * Bytter ut bildet av en løype: det siste som ble tegnet, gjelder. Gir
   * `false` uten å skrive når arrangementet alt har `maks` bilder av andre løyper.
   */
  skrivLøypebilde(eventId: string, løypeId: string, info: Løypebildeinfo, jpeg: Buffer, maks: number): boolean {
    const andre = this.#db
      .prepare('select count(*) as n from loypebilde where event_id = ? and loype_id <> ?')
      .get(eventId, løypeId) as { n: number }
    if (Number(andre.n) >= maks) return false
    this.#db
      .prepare(
        `insert into loypebilde (event_id, loype_id, fv, bredde, hoyde, hjorner, jpeg, oppdatert)
         values (?, ?, ?, ?, ?, ?, ?, ?)
         on conflict (event_id, loype_id) do update set fv = excluded.fv, bredde = excluded.bredde,
           hoyde = excluded.hoyde, hjorner = excluded.hjorner, jpeg = excluded.jpeg,
           oppdatert = excluded.oppdatert`,
      )
      .run(eventId, løypeId, info.fv, info.bredde, info.høyde, JSON.stringify(info.hjørner), jpeg, Date.now())
    return true
  }

  /** Sletter bildet av en løype som ikke finnes lenger. */
  slettLøypebilde(eventId: string, løypeId: string) {
    this.#db.prepare('delete from loypebilde where event_id = ? and loype_id = ?').run(eventId, løypeId)
  }

  /** Bytter ut arkivkartet: det siste som ble tegnet, gjelder. */
  skrivArkivkart(eventId: string, kart: Arkivkartinfo, jpeg: Buffer) {
    this.#db
      .prepare(
        `insert into arkivkartbilde (event_id, fv, bredde, hoyde, omrade, hjorner, jpeg, oppdatert)
         values (?, ?, ?, ?, ?, ?, ?, ?)
         on conflict (event_id) do update set fv = excluded.fv, bredde = excluded.bredde,
           hoyde = excluded.hoyde, omrade = excluded.omrade, hjorner = excluded.hjorner,
           jpeg = excluded.jpeg, oppdatert = excluded.oppdatert`,
      )
      .run(
        eventId,
        kart.fv,
        kart.bredde,
        kart.høyde,
        JSON.stringify(kart.område),
        JSON.stringify(kart.hjørner),
        jpeg,
        Date.now(),
      )
  }

  // --- Kommentarer ---------------------------------------------------------

  hentAnnotasjoner(eventId: string): Annotation[] {
    const rader = this.#stmt.hentAnnotasjoner.all(eventId) as { payload: string }[]
    return rader.map((r) => JSON.parse(r.payload) as Annotation)
  }

  skrivAnnotasjoner(eventId: string, annotasjoner: Annotation[]): number {
    const les = this.#stmt.annLes
    const skriv = this.#stmt.annSkriv

    let endret = 0
    this.#db.exec('begin')
    try {
      for (const innkommende of annotasjoner) {
        const rad = les.get(innkommende.id) as
          | { payload: string; event_id: string }
          | undefined
        // Id-en er nøkkelen i tabellen, på tvers av arrangementer. En rad som
        // hører til et annet arrangement skal ikke kunne skrives over av en som
        // bare har nøkkelen til dette.
        if (rad && rad.event_id !== eventId) continue
        const eksisterende = rad
          ? (JSON.parse(rad.payload) as Annotation)
          : undefined
        const flettet = flettAnnotasjon(eksisterende, {
          ...innkommende,
          eventId,
        })
        // Uendret etter fletting: ikke rør raden, og ikke tell den som endret.
        const nyPayload = JSON.stringify(flettet)
        if (rad && nyPayload === rad.payload) continue

        skriv.run(flettet.id, eventId, nyPayload, flettet.at)
        endret++
      }
      this.#db.exec('commit')
    } catch (feil) {
      this.#db.exec('rollback')
      throw feil
    }
    if (endret > 0) this.#bump(eventId, 'annotations')
    return endret
  }

  // --- Oppgaver ------------------------------------------------------------

  hentOppgaver(eventId: string): Oppgave[] {
    const rader = this.#stmt.hentOppgaver.all(eventId) as { payload: string }[]
    return rader.map((r) => JSON.parse(r.payload) as Oppgave)
  }

  skrivOppgaver(eventId: string, oppgaver: Oppgave[]): number {
    const les = this.#stmt.oppLes
    const skriv = this.#stmt.oppSkriv

    let endret = 0
    this.#db.exec('begin')
    try {
      for (const innkommende of oppgaver) {
        const rad = les.get(innkommende.id) as
          | { payload: string; event_id: string }
          | undefined
        // Samme regel som for kommentarer: bare arrangementets egne rader.
        if (rad && rad.event_id !== eventId) continue
        const eksisterende = rad
          ? (JSON.parse(rad.payload) as Oppgave)
          : undefined
        const flettet = flettOppgave(eksisterende, { ...innkommende, eventId })
        // Uendret etter fletting: ikke rør raden, og ikke tell den som endret.
        const nyPayload = JSON.stringify(flettet)
        if (rad && nyPayload === rad.payload) continue

        skriv.run(flettet.id, eventId, nyPayload, flettet.at)
        endret++
      }
      this.#db.exec('commit')
    } catch (feil) {
      this.#db.exec('rollback')
      throw feil
    }
    if (endret > 0) this.#bump(eventId, 'oppgaver')
    return endret
  }

  // --- Revisjoner ----------------------------------------------------------

  hentRevisjoner(eventId: string): Revision[] {
    const rader = this.#stmt.hentRevisjoner.all(eventId) as { payload: string }[]
    return rader.map((r) => JSON.parse(r.payload) as Revision)
  }

  /**
   * Som `hentRevisjoner`, men uten `event`-feltet på løyperevisjoner.
   * Strippes i SQLite før JSON-parsing i JS.
   */
  hentRevisjonerSlank(
    eventId: string,
  ): (Omit<Extract<Revision, { kind: 'løype' }>, 'event'> | Extract<Revision, { kind: 'kart' }>)[] {
    const rader = this.#stmt.hentRevisjonerSlank.all(eventId) as { payload: string }[]
    return rader.map((r) => JSON.parse(r.payload))
  }

  /**
   * Id-ene til postene i en løypeversjon, eller `null` når versjonen ikke
   * finnes her. Til opptellingen av statusene, se src/lib/lopsstatus.ts.
   */
  postIder(revisjonId: string): string[] | null {
    if (!this.#stmt.finnRevisjon.get(revisjonId)) return null
    return (this.#stmt.postIder.all(revisjonId) as { id: unknown }[])
      .map((r) => r.id)
      .filter((id): id is string => typeof id === 'string')
  }

  finnRevisjon(id: string): Revision | null {
    const rad = this.#stmt.finnRevisjon.get(id) as { payload: string } | undefined
    return rad ? (JSON.parse(rad.payload) as Revision) : null
  }

  /**
   * Legger inn en revisjon. Samme id to ganger er en ny sending, ikke en feil.
   *
   * Gir `null` når id-en alt hører til et annet arrangement. Uten den sjekken
   * ville en ny sending skrevet arrangementet sitt inn i den andres rad, og
   * dermed gitt seg selv adgang til fila — revisjons-id-en alene skal ikke være
   * nok til det, se `GET .../revisions/:id/file` i ruter/versjoner.ts.
   */
  skrivRevisjon(eventId: string, revisjon: Revision): Revision | null {
    const eier = this.#stmt.revisjonEier.get(revisjon.id) as
      | { event_id: string }
      | undefined
    if (eier && eier.event_id !== eventId) return null

    const med = { ...revisjon, eventId }
    this.#db
      .prepare(
        `insert into revisions (id, event_id, payload, kind, n, at)
         values (?, ?, ?, ?, ?, ?)
         on conflict (id) do update set payload = excluded.payload`,
      )
      .run(med.id, eventId, JSON.stringify(med), med.kind, med.n, med.at)
    this.#bump(eventId, 'revisions')
    return med
  }

  // --- Filer ---------------------------------------------------------------

  #filsti(revisjonId: string): string {
    // Id-ene er uuid-er fra klienten, men de kommer utenfra og skal ikke få
    // bestemme hvor på disken vi skriver. Bare uuid-formen slipper gjennom.
    if (!/^[0-9a-f-]{36}$/i.test(revisjonId)) {
      throw new Error('Ugyldig revisjons-id.')
    }
    return join(this.#filmappe, revisjonId)
  }

  skrivFil(revisjonId: string, innhold: Buffer) {
    writeFileSync(this.#filsti(revisjonId), innhold)
    this.#utenArkivlenke(revisjonId)
    this.#bumpForRevisjon(revisjonId)
  }

  /**
   * Strømmer en opplastet fil rett til disk via en midlertidig fil og bytter
   * atomisk på plass. Holder minnebruken på noen titalls KB i stedet for opptil
   * 160 MB når store kart lastes opp på Raspberry Pi.
   *
   * Returnerer antall skrevne bytes, `'for-stor'` hvis grensa overskrides, eller
   * `0` hvis strømmen var tom.
   */
  async skrivFilStrøm(
    revisjonId: string,
    strøm: Readable,
    maksBytes: number,
  ): Promise<number | 'for-stor'> {
    const skrevet = await this.#strømTilFil(this.#filsti(revisjonId), strøm, maksBytes)
    if (typeof skrevet === 'number' && skrevet > 0) {
      this.#utenArkivlenke(revisjonId)
      this.#bumpForRevisjon(revisjonId)
    }
    return skrevet
  }

  // --- Kartversjoner som viser til kartarkivet -------------------------------
  //
  // Et løp laget av et kart i kartarkivet, uten endringer i kartet, trenger
  // ikke en kopi av fila: versjonen viser til arkivfila (`arkivlenker`), og
  // `filInfo`, `harFil` og `lesFil` gir den som om den var versjonens egen.
  // Fila i arkivet er ikke fast — en administrator kan bytte den eller ta
  // kartet ut — så før det skjer, får hver versjon som viser dit, sin egen
  // kopi (`løsArkivlenker`). Løpet står da på det samme kartet som før.

  /** Kartet i kartarkivet versjonen viser til, eller null. */
  #arkivlenke(revisjonId: string): string | null {
    const rad = this.#db
      .prepare('select kart_id from arkivlenker where revisjon_id = ?')
      .get(revisjonId) as { kart_id: string } | undefined
    return rad?.kart_id ?? null
  }

  #utenArkivlenke(revisjonId: string) {
    this.#db.prepare('delete from arkivlenker where revisjon_id = ?').run(revisjonId)
  }

  /**
   * Lar versjonen vise til fila til kartet i kartarkivet framfor å ha sin egen.
   * Den som kaller, har sjekket at fila er den samme (`kartarkivfilSha256`).
   */
  lenkTilKartarkiv(revisjonId: string, kartId: string) {
    this.#kartarkivsti(kartId)
    rmSync(this.#filsti(revisjonId), { force: true })
    this.#db
      .prepare(
        `insert into arkivlenker (revisjon_id, kart_id) values (?, ?)
         on conflict (revisjon_id) do update set kart_id = excluded.kart_id`,
      )
      .run(revisjonId, kartId)
    this.#bumpForRevisjon(revisjonId)
  }

  /** Om versjonen viser til kartarkivet framfor å ha en egen fil. */
  erArkivlenket(revisjonId: string): boolean {
    return this.#arkivlenke(revisjonId) !== null
  }

  /**
   * Gir hver versjon som viser til kartet, sin egen kopi av fila, før fila
   * byttes eller kartet tas ut av arkivet.
   */
  løsArkivlenker(kartId: string): number {
    const rader = this.#db
      .prepare('select revisjon_id from arkivlenker where kart_id = ?')
      .all(kartId) as { revisjon_id: string }[]
    if (rader.length === 0) return 0
    const kilde = this.#kartarkivsti(kartId)
    const finnes = existsSync(kilde)
    for (const { revisjon_id } of rader) {
      if (finnes) copyFileSync(kilde, this.#filsti(revisjon_id))
      this.#utenArkivlenke(revisjon_id)
      this.#bumpForRevisjon(revisjon_id)
    }
    return rader.length
  }

  #sjekksummer = new Map<string, { size: number; mtimeMs: number; sha256: string }>()

  /** SHA-256 av fila til kartet i kartarkivet, som heks, eller null. */
  async kartarkivfilSha256(id: string): Promise<string | null> {
    const info = this.kartarkivfilInfo(id)
    if (!info) return null
    const kjent = this.#sjekksummer.get(id)
    if (kjent && kjent.size === info.size && kjent.mtimeMs === info.mtimeMs) return kjent.sha256
    const hash = createHash('sha256')
    await new Promise<void>((løs, avvis) => {
      createReadStream(info.sti)
        .on('data', (bit) => hash.update(bit))
        .on('end', () => løs())
        .on('error', avvis)
    })
    const sha256 = hash.digest('hex')
    this.#sjekksummer.set(id, { size: info.size, mtimeMs: info.mtimeMs, sha256 })
    return sha256
  }

  // --- Vedlegg: bilder og lydklipp på kommentarene ---------------------------
  //
  // Én fil per vedlegg i `files/vedlegg/<arrangement>/<id>`, med medietypen i
  // en fil ved siden av. Kommentaren selv sier hva vedlegget er, se
  // `Vedlegg` i src/lib/annotations.ts; fila har bare bytene.

  #vedleggssti(eventId: string, id: string): string {
    // Begge kommer utenfra og skal ikke få bestemme hvor på disken vi skriver.
    if (!/^[\w-]{1,80}$/.test(eventId) || !/^[0-9a-f-]{36}$/i.test(id)) {
      throw new Error('Ugyldig vedleggs-id.')
    }
    return join(this.#filmappe, 'vedlegg', eventId, id)
  }

  /**
   * Skriver et vedlegg. Er det der fra før, blir det stående: id-en er
   * tilfeldig, og en ny opplasting av samme id er samme fil sendt på nytt.
   */
  async skrivVedlegg(
    eventId: string,
    id: string,
    type: string,
    strøm: Readable,
    maksBytes: number,
  ): Promise<number | 'for-stor'> {
    const sti = this.#vedleggssti(eventId, id)
    try {
      const s = statSync(sti)
      if (s.isFile()) {
        strøm.resume()
        return s.size
      }
    } catch {
      // Finnes ikke ennå.
    }
    mkdirSync(dirname(sti), { recursive: true })
    const skrevet = await this.#strømTilFil(sti, strøm, maksBytes)
    if (typeof skrevet === 'number' && skrevet > 0) writeFileSync(`${sti}.type`, type)
    return skrevet
  }

  // --- Kartarkivet: bakgrunnskart verten har lagt ut ------------------------
  //
  // Én fil per kart i `files/kartarkiv/<id>`. Hva kartet heter og hvem som ser
  // det, står i basen, se `kartarkiv.ts`.

  #kartarkivsti(id: string): string {
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error('Ugyldig kart-id.')
    return join(this.#filmappe, 'kartarkiv', id)
  }

  async skrivKartarkivfil(
    id: string,
    strøm: Readable,
    maksBytes: number,
  ): Promise<number | 'for-stor'> {
    const sti = this.#kartarkivsti(id)
    mkdirSync(dirname(sti), { recursive: true })
    // Løpene som viser til fila, skal stå på kartet de ble laget med.
    this.løsArkivlenker(id)
    return this.#strømTilFil(sti, strøm, maksBytes)
  }

  kartarkivfilInfo(id: string): { sti: string; size: number; mtimeMs: number } | null {
    const sti = this.#kartarkivsti(id)
    try {
      const s = statSync(sti)
      return s.isFile() ? { sti, size: s.size, mtimeMs: s.mtimeMs } : null
    } catch {
      return null
    }
  }

  slettKartarkivfil(id: string) {
    this.løsArkivlenker(id)
    rmSync(this.#kartarkivsti(id), { force: true })
  }

  vedleggInfo(
    eventId: string,
    id: string,
  ): { sti: string; size: number; type: string } | null {
    const sti = this.#vedleggssti(eventId, id)
    try {
      const s = statSync(sti)
      if (!s.isFile()) return null
      let type = 'application/octet-stream'
      try {
        type = readFileSync(`${sti}.type`, 'utf8').trim() || type
      } catch {
        // Uten typefil går den som rå bytes.
      }
      return { sti, size: s.size, type }
    } catch {
      return null
    }
  }

  /**
   * Strømmer en opplastet fil rett til disk via en midlertidig fil og bytter
   * atomisk på plass. Se `skrivFilStrøm`.
   */
  async #strømTilFil(
    mål: string,
    strøm: Readable,
    maksBytes: number,
  ): Promise<number | 'for-stor'> {
    const tmp = `${mål}.tmp.${randomUUID()}`
    const ut = createWriteStream(tmp)
    let størrelse = 0
    let forStor = false

    const rydd = () => {
      rmSync(tmp, { force: true })
    }

    try {
      await new Promise<void>((løs, avvis) => {
        let ferdig = false
        const feil = (err: unknown) => {
          if (ferdig) return
          ferdig = true
          ut.destroy()
          rydd()
          avvis(err)
        }
        ut.on('error', feil)
        ut.on('finish', () => {
          if (ferdig) return
          ferdig = true
          løs()
        })
        strøm.on('error', feil)
        strøm.on('data', (bit: Buffer | Uint8Array) => {
          if (ferdig || forStor) return
          størrelse += bit.byteLength
          if (størrelse > maksBytes) {
            forStor = true
            strøm.pause()
            ut.destroy()
            rydd()
            ferdig = true
            løs()
            return
          }
          if (!ut.write(bit)) {
            strøm.pause()
            ut.once('drain', () => {
              if (!ferdig && !forStor) strøm.resume()
            })
          }
        })
        strøm.on('end', () => {
          if (ferdig || forStor) return
          ut.end()
        })
        strøm.on('aborted', () => {
          feil(new Error('Opplastingen ble avbrutt.'))
        })
        strøm.on('close', () => {
          if (!ferdig && !forStor && !strøm.readableEnded) {
            feil(new Error('Opplastingen ble avbrutt.'))
          }
        })
      })
    } catch (err) {
      rydd()
      throw err
    }

    if (forStor) return 'for-stor'
    if (størrelse === 0) {
      rydd()
      return 0
    }
    renameSync(tmp, mål)
    return størrelse
  }

  /**
   * Sti, størrelse og endringstid for en fil, for strømming og ETag.
   * Returnerer null når fila ikke finnes.
   */
  filInfo(revisjonId: string): { sti: string; size: number; mtimeMs: number } | null {
    const sti = this.#filsti(revisjonId)
    try {
      const s = statSync(sti)
      if (s.isFile()) return { sti, size: s.size, mtimeMs: s.mtimeMs }
    } catch {
      // Ingen egen fil: kanskje den viser til kartarkivet.
    }
    const kart = this.#arkivlenke(revisjonId)
    return kart ? this.kartarkivfilInfo(kart) : null
  }

  #bumpForRevisjon(revisjonId: string) {
    const rad = this.#stmt.revisjonEier.get(revisjonId) as
      | { event_id: string }
      | undefined
    if (rad) this.#bump(rad.event_id, 'revisions')
  }

  /**
   * Leser fila, eller null om den ikke finnes.
   *
   * Stien regnes ut utenfor try-blokka med vilje: en ugyldig id skal komme fram
   * som en feil, ikke gå i samme sluk som en fil som bare mangler. Det første
   * er en programfeil eller et forsøk, det andre en normal utgang.
   */
  lesFil(revisjonId: string): Buffer | null {
    const sti = this.#filsti(revisjonId)
    try {
      return readFileSync(sti)
    } catch {
      const info = this.filInfo(revisjonId)
      return info ? readFileSync(info.sti) : null
    }
  }

  harFil(revisjonId: string): boolean {
    return this.filInfo(revisjonId) !== null
  }

  // --- Papirkurven ---------------------------------------------------------
  //
  // Å slette et arrangement er å legge det i papirkurven: raden får et
  // tidspunkt i `slettet`, og fra da finner ingen av oppslagene det — verken
  // på nøkkelen, på id-en, i listene eller fra en klokke eller en gjestelenke.
  // Alt det eier, står urørt, så det kan gjenopprettes helt. Først når
  // fristen er ute, slettes det for godt (`tømPapirkurven`).

  /** Om id-en eller nøkkelen hører til et arrangement i papirkurven. */
  iPapirkurven(id: string, shareCode: string): boolean {
    return (
      this.#db
        .prepare(
          'select 1 from events where (id = ? or share_code = ?) and slettet is not null',
        )
        .get(id, shareCode) !== undefined
    )
  }

  /** Legger arrangementet i papirkurven. Sier om det fantes og ikke alt lå der. */
  leggIPapirkurven(eventId: string, av: string, nå = Date.now()): boolean {
    const koder = this.#db
      .prepare('select share_code from events where id = ?')
      .all(eventId) as { share_code: string }[]
    const lagt =
      this.#db
        .prepare('update events set slettet = ?, slettet_av = ? where id = ? and slettet is null')
        .run(nå, av, eventId).changes > 0
    for (const { share_code } of koder) this.#idPerKode.delete(share_code)
    return lagt
  }

  /** Tar arrangementet ut av papirkurven. Sier om det lå der. */
  gjenopprett(eventId: string): boolean {
    return (
      this.#db
        .prepare(
          'update events set slettet = null, slettet_av = null where id = ? and slettet is not null',
        )
        .run(eventId).changes > 0
    )
  }

  /** Det som ligger i papirkurven, det sist slettede først. */
  papirkurv(): Papirkurvrad[] {
    return (
      this.#db
        .prepare(
          `select id, title, event_date, slettet, slettet_av from events
           where slettet is not null order by slettet desc`,
        )
        .all() as Record<string, unknown>[]
    ).map((rad) => ({
      id: rad.id as string,
      title: rad.title as string,
      eventDate: rad.event_date as string,
      slettet: rad.slettet as number,
      slettetAv: (rad.slettet_av as string | null) ?? '',
      slettes: (rad.slettet as number) + PAPIRKURV_DAGER * DØGN_MS,
    }))
  }

  /**
   * Sletter for godt det som har ligget i papirkurven lenger enn fristen.
   * Gir hvor mange.
   */
  tømPapirkurven(nå = Date.now()): number {
    const gamle = this.#db
      .prepare('select id from events where slettet is not null and slettet <= ?')
      .all(nå - PAPIRKURV_DAGER * DØGN_MS) as { id: string }[]
    let antall = 0
    for (const { id } of gamle) if (this.slettArrangement(id)) antall++
    return antall
  }

  /**
   * Sletter arrangementet for godt, med alt som hører til: versjonene og filene deres,
   * vedleggene, statusene, sporene, klokkeløpene og tilgangene (radene følger
   * arrangementet, `on delete cascade`). Kan ikke angres. Sier om det fantes.
   * Rutene sletter aldri rett hit: de legger i papirkurven, og denne tømmer den.
   */
  slettArrangement(eventId: string): boolean {
    const versjoner = this.#db
      .prepare('select id from revisions where event_id = ?')
      .all(eventId) as { id: string }[]
    const koder = this.#db
      .prepare('select share_code from events where id = ?')
      .all(eventId) as { share_code: string }[]
    const slettet = this.#db.prepare('delete from events where id = ?').run(eventId).changes > 0
    if (!slettet) return false
    for (const { share_code } of koder) this.#idPerKode.delete(share_code)
    for (const { id } of versjoner) {
      try {
        rmSync(this.#filsti(id), { force: true })
      } catch {
        // En id som ikke er en uuid, har aldri hatt en fil.
      }
    }
    if (/^[\w-]{1,80}$/.test(eventId)) {
      rmSync(join(this.#filmappe, 'vedlegg', eventId), { recursive: true, force: true })
    }
    return true
  }

  slettFil(revisjonId: string) {
    rmSync(this.#filsti(revisjonId), { force: true })
    this.#utenArkivlenke(revisjonId)
    this.#bumpForRevisjon(revisjonId)
  }

  #filstørrelse(revisjonId: string): number {
    try {
      return statSync(this.#filsti(revisjonId)).size
    } catch {
      return 0
    }
  }

  // --- Automatisk opprydding -----------------------------------------------

  /**
   * Sletter løypefiler og bakgrunnskart i arrangementer som er over et år.
   *
   * Nyeste versjon av hver art beholdes, sammen med de som er i bruk — det er
   * dem en ny enhet får når den blir med på nøkkelen. Radene i basen blir
   * liggende: de er historikken, og en revisjon uten fil er en form serveren
   * allerede kjenner, se `hasFile` i ruter/versjoner.ts. Regelen selv står i
   * `src/lib/opprydding.ts`, delt med appen.
   *
   * Filene ligger på disk framfor som blober i basen, og det er nettopp derfor
   * dette holder: ingen `vacuum` etterpå, og basen står urørt.
   */
  ryddGamleFiler(nå = new Date()): {
    arrangementer: number
    filer: number
    bytes: number
  } {
    const rader = this.#db
      .prepare('select id, event_date, course_rev_id, map_rev_id from events')
      .all() as {
      id: string
      event_date: string
      course_rev_id: string | null
      map_rev_id: string | null
    }[]

    let arrangementer = 0
    let filer = 0
    let bytes = 0

    for (const rad of rader) {
      if (!erKlarForOpprydding(rad.event_date, nå)) continue
      const revisjoner = this.#stmt.hentRevisjonerMeta.all(rad.id) as {
        id: string
        kind: 'løype' | 'kart'
        n: number
        at: string
      }[]
      const medFil = revisjoner.filter((r) => this.harFil(r.id))
      const åSlette = filerÅRydde(
        {
          eventDate: rad.event_date,
          courseRevId: rad.course_rev_id ?? '',
          mapRevId: rad.map_rev_id ?? '',
        },
        medFil,
        nå,
      )
      if (åSlette.length === 0) continue

      arrangementer++
      for (const id of åSlette) {
        bytes += this.#filstørrelse(id)
        this.slettFil(id)
        filer++
      }
    }

    return { arrangementer, filer, bytes }
  }

  /**
   * Sletter midlertidige filer (`<fil>.tmp.<uuid>`) etter opplastinger som
   * aldri ble ferdige — serveren ble stoppet midt i en, eller disken var full.
   * En opplasting som går nå, har en fersk fil, så bare de som er eldre enn
   * `eldreEnnMs`, tas.
   */
  ryddMidlertidigeFiler(nå = Date.now(), eldreEnnMs = 24 * 60 * 60 * 1000): number {
    let slettet = 0
    const gå = (mappe: string) => {
      let innhold: import('node:fs').Dirent[]
      try {
        innhold = readdirSync(mappe, { withFileTypes: true })
      } catch {
        return
      }
      for (const post of innhold) {
        const sti = join(mappe, post.name)
        if (post.isDirectory()) gå(sti)
        else if (post.isFile() && MIDLERTIDIG.test(post.name)) {
          try {
            if (nå - statSync(sti).mtimeMs < eldreEnnMs) continue
            rmSync(sti, { force: true })
            slettet++
          } catch {
            // Borte alt, eller ikke vår å slette: neste runde prøver igjen.
          }
        }
      }
    }
    gå(this.#filmappe)
    return slettet
  }
}

/** Navnet `#strømTilFil` gir fila mens den skrives. */
const MIDLERTIDIG = /\.tmp\.[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function tilArrangement(rad: Record<string, unknown>): DelingsArrangement {
  return {
    id: rad.id as string,
    shareCode: rad.share_code as string,
    title: rad.title as string,
    eventDate: rad.event_date as string,
    courseRevId: (rad.course_rev_id as string | null) ?? null,
    mapRevId: (rad.map_rev_id as string | null) ?? null,
    controlCount: rad.control_count as number,
    updatedAt: rad.updated_at as string,
    plan: rad.plan ? (JSON.parse(rad.plan as string) as Klasseplan) : null,
    postregister: rad.postregister
      ? (JSON.parse(rad.postregister as string) as Postregister)
      : null,
    kartinfo: rad.kartinfo ? (JSON.parse(rad.kartinfo as string) as Kartinfo) : null,
    kartfarger: rad.kartfarger
      ? (JSON.parse(rad.kartfarger as string) as Fargejustering)
      : null,
    kartkropp: rad.kartkropp ? (JSON.parse(rad.kartkropp as string) as Kartkropp) : null,
    moduler: rad.moduler ? (JSON.parse(rad.moduler as string) as Modul[]) : null,
    trinnoppsett: rad.trinnoppsett
      ? (JSON.parse(rad.trinnoppsett as string) as Trinnoppsett)
      : null,
    utskriftsutgaver: rad.utskriftsutgaver
      ? (JSON.parse(rad.utskriftsutgaver as string) as DelteUtgaver)
      : null,
    postmarkering: (rad.postmarkering as Postmarkering | null | undefined) ?? null,
    serie: (rad.serie as string | null | undefined) ?? null,
    løperlister: rad.loperlister ? (JSON.parse(rad.loperlister as string) as Løperlister) : null,
    navnEndret: (rad.navn_endret as string | null | undefined) ?? null,
  }
}
