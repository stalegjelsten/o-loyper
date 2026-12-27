import { createHash, randomBytes, randomUUID } from 'node:crypto'
import type { DatabaseSync, StatementSync } from 'node:sqlite'
import {
  type Arrangementsrad,
  type Bruker,
  type Brukerrad,
  INGEN,
  type Lenkenivå,
  type MittArrangement,
  type Nivå,
  type Passnøkkel,
  lesLenkenivå,
  lesRolle,
  lesTilgangsnivå,
  type Rolle,
  STANDARD_LENKENIVÅ,
  type Tilgangsforespørsel,
  type Tilgangsnivå,
  type Tilgangsrad,
} from '../../src/lib/tilgang.ts'
import { erTreningstrinn } from '../../src/lib/trinnoppsett.ts'
import type { ControlState } from '../../src/lib/types.ts'

/**
 * Brukere, økter og tilganger.
 *
 * Bare i bruk når innloggingen gir brukere (Eventor, og senere lokale brukere
 * og passkey). Med ett felles passord står tabellene tomme: da er enheten det
 * som er godkjent, og `auth.ts` klarer seg uten en eneste rad.
 *
 * En bruker kjennes igjen på hvor den kommer fra (`kilde`) og id-en der
 * (`ekstern_id`), ikke på navn eller e-post. Samme person i Eventor er da samme
 * bruker her og i arrangørsystemet, og det er det som lar arrangørsystemet si hvem som
 * skal ha tilgang til hva.
 */

const SKJEMA = `
create table if not exists brukere (
  id         text primary key,
  kilde      text not null,
  ekstern_id text not null,
  navn       text not null,
  epost      text,
  rolle      text not null default 'medlem',
  opprettet  integer not null,
  sist_inne  integer not null,
  unique (kilde, ekstern_id)
);

-- Økta er en tilfeldig kode i kapselen. Bare hashen står her: en kopi av basen
-- skal ikke være en bunke gyldige innlogginger.
create table if not exists okter (
  kode_hash text primary key,
  bruker_id text not null references brukere (id) on delete cascade,
  opprettet integer not null,
  utloper   integer not null
);

create table if not exists tilganger (
  event_id  text not null references events (id) on delete cascade,
  bruker_id text not null references brukere (id) on delete cascade,
  -- innsyn, felt, løypelegger, eier — eller «ingen» for en som er stengt ute.
  niva      text not null,
  -- Hvem som ga nivået: en bruker-id, «lenke» eller «opprettet».
  gitt_av   text not null,
  gitt      integer not null,
  primary key (event_id, bruker_id)
);

create table if not exists oppsett (
  navn  text primary key,
  verdi text not null
);

-- Passnøklene (passkey) en bruker har lagt til, se passkey.ts. Bare den
-- offentlige halvdelen står her; den hemmelige forlater aldri enheten.
create table if not exists passnokler (
  id           text primary key,
  bruker_id    text not null references brukere (id) on delete cascade,
  offentlig    blob not null,
  teller       integer not null,
  transporter  text,
  navn         text not null,
  opprettet    integer not null,
  sist_brukt   integer
);

-- En administrator som ber om å slippe inn i et arrangement hen ikke er med i.
-- Eierne får spørsmålet neste gang de er inne, se «ruter/tilgang.ts».
create table if not exists tilgangsforesporsler (
  event_id  text not null references events (id) on delete cascade,
  bruker_id text not null references brukere (id) on delete cascade,
  melding   text not null,
  opprettet integer not null,
  primary key (event_id, bruker_id)
);

create index if not exists passnokler_by_bruker on passnokler (bruker_id);
create index if not exists okter_by_bruker on okter (bruker_id);
create index if not exists tilganger_by_bruker on tilganger (bruker_id);
`

/**
 * Hvor lenge en innlogget bruker slipper inn uten å logge inn på nytt.
 *
 * Kortere enn de 400 dagene en enhet med felles passord får: rollen og
 * klubbmedlemskapet leses bare ved innlogging, og et halvår er lenge nok til en
 * sesong i skogen uten å la en som har meldt seg ut bli stående i årevis.
 */
export const BRUKERØKT_LEVETID_MS = 180 * 24 * 60 * 60 * 1000

/**
 * Hvor lenge superadmin-modusen står på før den slår seg av selv.
 *
 * Modusen gir alt i alle arrangementer, og er til for å rydde og redde, ikke
 * til å arbeide i. En arbeidsøkt er nok; den som glemmer å slå den av, skal
 * ikke være superadmin neste gang appen åpnes en annen dag.
 */
export const SUPERADMIN_LEVETID_MS = 8 * 60 * 60 * 1000

/** Personen en innloggingsmåte har gått god for. */
export interface Innlogget {
  kilde: string
  eksternId: string
  navn: string
  epost: string | null
  /**
   * Rollen kilden gir: `admin` for en med administratorrolle i klubben i
   * Eventor, `superadmin` for dem verten har pekt ut. Det en administrator
   * har gitt i appen (`admin_gitt`, `kartarkiv`), kommer i tillegg og røres
   * ikke av innloggingen.
   */
  rolle: Rolle
}

/** En passnøkkel slik serveren trenger den for å sjekke en signatur. */
export interface LagretPassnøkkel {
  id: string
  brukerId: string
  offentlig: Uint8Array
  teller: number
  transporter: string[]
}

/**
 * `trening` på et arrangement i lista når trinnoppsettet laget deler, er en
 * trenings (`erTreningstrinn`), så startsida kan sile treningene for seg.
 */
function treningsmerke(trinnoppsett: unknown): { trening?: true } {
  if (typeof trinnoppsett !== 'string') return {}
  try {
    const steg = (JSON.parse(trinnoppsett) as { steg?: unknown }).steg
    return Array.isArray(steg) && erTreningstrinn(steg as ControlState[]) ? { trening: true } : {}
  } catch {
    return {}
  }
}

export class Brukerlager {
  #db: DatabaseSync
  #nå: () => number
  #stmt: {
    finn: StatementSync
    finnPåId: StatementSync
    opprett: StatementSync
    oppdater: StatementSync
    nyØkt: StatementSync
    finnØkt: StatementSync
    settSuperadmin: StatementSync
    slettØkt: StatementSync
    slettØkter: StatementSync
    slettAndreØkter: StatementSync
    ryddØkter: StatementSync
    nivå: StatementSync
    settNivå: StatementSync
    tilganger: StatementSync
    eiere: StatementSync
    lenkenivå: StatementSync
    rad: StatementSync
    fraKilde: StatementSync
    slettTilgang: StatementSync
    settLenkenivå: StatementSync
    oppsett: StatementSync
    settOppsett: StatementSync
    sistInne: StatementSync
    nyNøkkel: StatementSync
    nøkkel: StatementSync
    nøkler: StatementSync
    nøkkelBrukt: StatementSync
    slettNøkkel: StatementSync
    mine: StatementSync
    alle: StatementSync
    alleBrukere: StatementSync
    settAdminGitt: StatementSync
    settKartarkiv: StatementSync
    settKartfiler: StatementSync
    adminer: StatementSync
  }

  constructor(db: DatabaseSync, oppsett: { nå?: () => number } = {}) {
    this.#db = db
    this.#nå = oppsett.nå ?? Date.now
    db.exec(SKJEMA)
    const kolonner = db.prepare('pragma table_info(events)').all() as { name: string }[]
    if (!kolonner.some((k) => k.name === 'lenkeniva')) {
      db.exec('alter table events add column lenkeniva text')
    }
    // Når superadmin-modusen i økta går ut, eller `null` når den er av. På
    // økta, ikke brukeren: modusen gjelder nettleseren den ble slått på i.
    const øktkolonner = db.prepare('pragma table_info(okter)').all() as { name: string }[]
    if (!øktkolonner.some((k) => k.name === 'superadmin_til')) {
      db.exec('alter table okter add column superadmin_til integer')
    }

    // Papirkurven (`Store.leggIPapirkurven`). Lageret lager kolonnene selv, men
    // testene bygger av og til brukerlageret på en base uten dem.
    if (!kolonner.some((k) => k.name === 'slettet')) {
      db.exec('alter table events add column slettet integer')
      db.exec('alter table events add column slettet_av text')
    }
    // Det en administrator har gitt brukeren i appen. `rolle` er det kilden
    // sier og skrives over ved hver innlogging; disse to står.
    const brukerkolonner = db.prepare('pragma table_info(brukere)').all() as { name: string }[]
    if (!brukerkolonner.some((k) => k.name === 'admin_gitt')) {
      db.exec('alter table brukere add column admin_gitt integer not null default 0')
    }
    if (!brukerkolonner.some((k) => k.name === 'kartarkiv')) {
      db.exec('alter table brukere add column kartarkiv integer not null default 0')
    }
    // Om kartfilene i kartarkivet kan lastes ned (`Bruker.kartfiler`). Står
    // på for alle fra før, så de som alt hadde kartarkivet, beholder det de
    // kunne.
    if (!brukerkolonner.some((k) => k.name === 'kartfiler')) {
      db.exec('alter table brukere add column kartfiler integer not null default 1')
    }

    this.#stmt = {
      alleBrukere: db.prepare('select * from brukere order by navn collate nocase'),
      settAdminGitt: db.prepare('update brukere set admin_gitt = ? where id = ?'),
      settKartarkiv: db.prepare('update brukere set kartarkiv = ? where id = ?'),
      settKartfiler: db.prepare('update brukere set kartfiler = ? where id = ?'),
      adminer: db.prepare(
        "select count(*) as n from brukere where rolle in ('admin', 'superadmin') or admin_gitt = 1",
      ),
      finn: db.prepare('select * from brukere where kilde = ? and ekstern_id = ?'),
      finnPåId: db.prepare('select * from brukere where id = ?'),
      opprett: db.prepare(
        `insert into brukere (id, kilde, ekstern_id, navn, epost, rolle, opprettet, sist_inne)
         values (?, ?, ?, ?, ?, ?, ?, ?)`,
      ),
      oppdater: db.prepare(
        'update brukere set navn = ?, epost = ?, rolle = ?, sist_inne = ? where id = ?',
      ),
      nyØkt: db.prepare(
        'insert into okter (kode_hash, bruker_id, opprettet, utloper) values (?, ?, ?, ?)',
      ),
      finnØkt: db.prepare(
        `select b.*, o.superadmin_til from okter o join brukere b on b.id = o.bruker_id
         where o.kode_hash = ? and o.utloper > ?`,
      ),
      settSuperadmin: db.prepare('update okter set superadmin_til = ? where kode_hash = ?'),
      slettØkt: db.prepare('delete from okter where kode_hash = ?'),
      slettØkter: db.prepare('delete from okter where bruker_id = ?'),
      slettAndreØkter: db.prepare('delete from okter where bruker_id = ? and kode_hash != ?'),
      ryddØkter: db.prepare('delete from okter where utloper <= ?'),
      nivå: db.prepare('select niva from tilganger where event_id = ? and bruker_id = ?'),
      settNivå: db.prepare(
        `insert into tilganger (event_id, bruker_id, niva, gitt_av, gitt)
         values (?, ?, ?, ?, ?)
         on conflict (event_id, bruker_id)
         do update set niva = excluded.niva, gitt_av = excluded.gitt_av, gitt = excluded.gitt`,
      ),
      tilganger: db.prepare(
        `select t.bruker_id, t.niva, b.navn from tilganger t
         join brukere b on b.id = t.bruker_id
         where t.event_id = ? order by b.navn collate nocase`,
      ),
      eiere: db.prepare(
        "select count(*) as n from tilganger where event_id = ? and niva = 'eier'",
      ),
      lenkenivå: db.prepare('select lenkeniva from events where id = ?'),
      rad: db.prepare('select niva, gitt_av from tilganger where event_id = ? and bruker_id = ?'),
      fraKilde: db.prepare('select bruker_id from tilganger where event_id = ? and gitt_av = ?'),
      slettTilgang: db.prepare('delete from tilganger where event_id = ? and bruker_id = ?'),
      settLenkenivå: db.prepare('update events set lenkeniva = ? where id = ?'),
      oppsett: db.prepare('select verdi from oppsett where navn = ?'),
      settOppsett: db.prepare(
        `insert into oppsett (navn, verdi) values (?, ?)
         on conflict (navn) do update set verdi = excluded.verdi`,
      ),
      sistInne: db.prepare('select sist_inne from brukere where id = ?'),
      nyNøkkel: db.prepare(
        `insert into passnokler (id, bruker_id, offentlig, teller, transporter, navn, opprettet)
         values (?, ?, ?, ?, ?, ?, ?)`,
      ),
      nøkkel: db.prepare('select * from passnokler where id = ?'),
      nøkler: db.prepare('select * from passnokler where bruker_id = ? order by opprettet'),
      nøkkelBrukt: db.prepare('update passnokler set teller = ?, sist_brukt = ? where id = ?'),
      slettNøkkel: db.prepare('delete from passnokler where id = ? and bruker_id = ?'),
      mine: db.prepare(
        `select e.id, e.share_code, e.title, e.event_date, e.updated_at, t.niva, e.lenkeniva,
                e.trinnoppsett, e.serie, e.navn_endret
         from tilganger t join events e on e.id = t.event_id
         where t.bruker_id = ? and t.niva != 'ingen' and e.slettet is null
         order by e.event_date desc, e.title collate nocase`,
      ),
      alle: db.prepare(
        `select e.id, e.share_code, e.title, e.event_date, e.updated_at, t.niva, e.lenkeniva,
                e.trinnoppsett, e.serie, e.navn_endret
         from events e left join tilganger t on t.event_id = e.id and t.bruker_id = ?
         where e.slettet is null
         order by e.event_date desc, e.title collate nocase`,
      ),
    }
  }

  // --- Brukere ---------------------------------------------------------------

  /**
   * Brukeren for en person som nettopp har logget inn, laget første gang.
   *
   * Navnet og rollen fra kilden skrives over hver gang: kilden er fasiten for
   * dem, og en som har fått eller mistet en rolle i klubben, skal ha den her
   * fra neste innlogging. Det en administrator har gitt i appen —
   * administratorrollen og kartarkivet — står urørt, også for en som ble lagt
   * inn før første innlogging (`ventPå`).
   */
  taImot(person: Innlogget): Bruker {
    const nå = this.#nå()
    const rad = this.#stmt.finn.get(person.kilde, person.eksternId) as
      | Record<string, unknown>
      | undefined
    if (rad) {
      this.#stmt.oppdater.run(person.navn, person.epost, person.rolle, nå, rad.id as string)
      // En som har byttet rolle, logges ut der hen ellers er inne: en gammel
      // økt skal ikke bære med seg en rolle som er tatt bort.
      if (rad.rolle !== person.rolle) this.#stmt.slettØkter.run(rad.id as string)
      return tilBruker({ ...rad, navn: person.navn, rolle: person.rolle })
    }
    const id = randomUUID()
    this.#stmt.opprett.run(
      id,
      person.kilde,
      person.eksternId,
      person.navn,
      person.epost,
      person.rolle,
      nå,
      nå,
    )
    return tilBruker({ id, navn: person.navn, rolle: person.rolle })
  }

  /**
   * Brukeren for en person som ennå ikke har logget inn her, laget om hen ikke
   * finnes.
   *
   * Slik kan en annen tjeneste gi tilgang til noen før de har vært innom:
   * første innlogging finner den samme raden igjen på kilden og id-en der (se
   * `taImot`), og tilgangen står klar. Navnet og rollen til en som finnes fra
   * før, røres ikke — de kommer fra innloggingen.
   */
  ventPå(kilde: string, eksternId: string, navn: string): Bruker {
    const rad = this.#stmt.finn.get(kilde, eksternId) as Record<string, unknown> | undefined
    if (rad) return tilBruker(rad)
    const id = randomUUID()
    this.#stmt.opprett.run(id, kilde, eksternId, navn, null, 'medlem', this.#nå(), 0)
    return { id, navn, rolle: 'medlem', kartarkiv: false, kartfiler: false }
  }

  // --- Styre brukerne --------------------------------------------------------

  /** Alle brukerne serveren kjenner, også dem som ikke har logget inn ennå. */
  alleBrukere(): Brukerrad[] {
    return (this.#stmt.alleBrukere.all() as Record<string, unknown>[]).map((rad) => ({
      id: rad.id as string,
      navn: rad.navn as string,
      kilde: rad.kilde as string,
      brukernavn: null,
      rolle: tilBruker(rad).rolle,
      fraKilde: lesRolle(rad.rolle),
      kartarkiv: rad.kartarkiv === 1,
      kartfiler: rad.kartfiler !== 0,
      sistInne: (rad.sist_inne as number) || null,
    }))
  }

  /**
   * Gir eller tar administratorrollen en administrator har gitt i appen.
   * Rollen kilden gir, røres ikke: den som er administrator i Eventor, er det
   * her også.
   */
  settAdminGitt(brukerId: string, på: boolean) {
    this.#stmt.settAdminGitt.run(på ? 1 : 0, brukerId)
  }

  /** Gir eller tar tilgangen til kartarkivet. */
  settKartarkiv(brukerId: string, på: boolean) {
    this.#stmt.settKartarkiv.run(på ? 1 : 0, brukerId)
  }

  /**
   * Gir eller tar retten til å laste ned kartfilene i kartarkivet. Uten den
   * kan brukeren legge løyper på kartene og skrive dem ut, men får ikke
   * OCAD-fila, se `Bruker.kartfiler`.
   */
  settKartfiler(brukerId: string, på: boolean) {
    this.#stmt.settKartfiler.run(på ? 1 : 0, brukerId)
  }

  /** Hvor mange som er administratorer eller superadministratorer, uansett kilde. */
  antallAdminer(): number {
    return (this.#stmt.adminer.get() as { n: number }).n
  }

  /** Id-en til brukeren med `eksternId` hos innloggingsmåten `kilde`, eller `null`. */
  brukerIdFor(kilde: string, eksternId: string): string | null {
    const rad = this.#stmt.finn.get(kilde, eksternId) as { id: string } | undefined
    return rad?.id ?? null
  }

  finnBruker(id: string): Bruker | null {
    const rad = this.#stmt.finnPåId.get(id) as Record<string, unknown> | undefined
    return rad ? tilBruker(rad) : null
  }

  /**
   * Når brukeren sist logget inn hos kilden (Eventor), ikke med en passnøkkel.
   * 0 for en som bare er ventet (se `ventPå`), `null` når brukeren ikke finnes.
   */
  /** Hvor brukeren kommer fra: `eventor`, `lokal` … eller `null` når hen ikke finnes. */
  kilde(id: string): string | null {
    const rad = this.#stmt.finnPåId.get(id) as { kilde: string } | undefined
    return rad ? rad.kilde : null
  }

  /** Personen i Eventor bak brukeren, eller `null` for en som ikke kommer derfra. */
  eventorPerson(id: string): string | null {
    const rad = this.#stmt.finnPåId.get(id) as { kilde: string; ekstern_id: string } | undefined
    return rad?.kilde === 'eventor' ? rad.ekstern_id : null
  }

  sistInne(id: string): number | null {
    const rad = this.#stmt.sistInne.get(id) as { sist_inne: number } | undefined
    return rad ? rad.sist_inne : null
  }

  // --- Økter -----------------------------------------------------------------

  /** Sletter øktene som er gått ut. Gir hvor mange. */
  ryddØkter(): number {
    return Number(this.#stmt.ryddØkter.run(this.#nå()).changes)
  }

  /** Lager en økt, og gir koden som skal i kapselen. Den finnes bare der. */
  nyØkt(brukerId: string): string {
    const kode = randomBytes(32).toString('base64url')
    const nå = this.#nå()
    this.#stmt.ryddØkter.run(nå)
    this.#stmt.nyØkt.run(hash(kode), brukerId, nå, nå + BRUKERØKT_LEVETID_MS)
    return kode
  }

  brukerForØkt(kode: string): Bruker | null {
    const rad = this.#stmt.finnØkt.get(hash(kode), this.#nå()) as
      | Record<string, unknown>
      | undefined
    return rad ? tilBruker(rad) : null
  }

  /**
   * Når superadmin-modusen i økta går ut, eller `null` når den er av eller
   * alt er gått ut. Se `SUPERADMIN_LEVETID_MS`.
   */
  superadminTil(kode: string): number | null {
    const rad = this.#stmt.finnØkt.get(hash(kode), this.#nå()) as
      | { superadmin_til: number | null }
      | undefined
    const til = rad?.superadmin_til ?? null
    return til !== null && til > this.#nå() ? til : null
  }

  /** Slår superadmin-modusen på i økta, eller av. Gir når den går ut. */
  settSuperadmin(kode: string, på: boolean): number | null {
    const til = på ? this.#nå() + SUPERADMIN_LEVETID_MS : null
    this.#stmt.settSuperadmin.run(til, hash(kode))
    return til
  }

  slettØkt(kode: string) {
    this.#stmt.slettØkt.run(hash(kode))
  }

  /** Sletter alle økter for brukeren utenom den oppgitte (eller alle når `beholdKode` utelates). */
  slettAndreØkter(brukerId: string, beholdKode?: string) {
    if (beholdKode) this.#stmt.slettAndreØkter.run(brukerId, hash(beholdKode))
    else this.#stmt.slettØkter.run(brukerId)
  }

  // --- Passnøkler -----------------------------------------------------------

  nyPassnøkkel(nøkkel: LagretPassnøkkel, navn: string) {
    this.#stmt.nyNøkkel.run(
      nøkkel.id,
      nøkkel.brukerId,
      nøkkel.offentlig,
      nøkkel.teller,
      nøkkel.transporter.join(','),
      navn,
      this.#nå(),
    )
  }

  passnøkkel(id: string): LagretPassnøkkel | null {
    const rad = this.#stmt.nøkkel.get(id) as Record<string, unknown> | undefined
    if (!rad) return null
    return {
      id: rad.id as string,
      brukerId: rad.bruker_id as string,
      offentlig: new Uint8Array(rad.offentlig as Uint8Array),
      teller: rad.teller as number,
      transporter: ((rad.transporter as string | null) ?? '').split(',').filter(Boolean),
    }
  }

  /** Nøklene brukeren har, eldst først — det appen viser i lista. */
  passnøkler(brukerId: string): Passnøkkel[] {
    return (this.#stmt.nøkler.all(brukerId) as Record<string, unknown>[]).map((rad) => ({
      id: rad.id as string,
      navn: rad.navn as string,
      opprettet: rad.opprettet as number,
      sistBrukt: (rad.sist_brukt as number | null) ?? null,
    }))
  }

  passnøkkelBrukt(id: string, teller: number) {
    this.#stmt.nøkkelBrukt.run(teller, this.#nå(), id)
  }

  /** Sletter nøkkelen om den er brukerens. Sier om noe ble slettet. */
  slettPassnøkkel(brukerId: string, id: string): boolean {
    return this.#stmt.slettNøkkel.run(id, brukerId).changes > 0
  }

  // --- Tilganger -------------------------------------------------------------

  /** Nivået som står på brukeren, eller `null` når hen ikke står i lista. */
  nivå(eventId: string, brukerId: string): Tilgangsnivå | null {
    const rad = this.#stmt.nivå.get(eventId, brukerId) as { niva: string } | undefined
    return rad ? lesTilgangsnivå(rad.niva) ?? INGEN : null
  }

  settNivå(eventId: string, brukerId: string, nivå: Tilgangsnivå, gittAv: string) {
    this.#stmt.settNivå.run(eventId, brukerId, nivå, gittAv, this.#nå())
  }

  tilganger(eventId: string): Tilgangsrad[] {
    return (this.#stmt.tilganger.all(eventId) as Record<string, unknown>[]).map((rad) => ({
      brukerId: rad.bruker_id as string,
      navn: rad.navn as string,
      nivå: lesTilgangsnivå(rad.niva) ?? INGEN,
    }))
  }

  /** Hvem som ga nivået som står på brukeren, eller `null` når hen ikke står i lista. */
  gittAv(eventId: string, brukerId: string): string | null {
    const rad = this.#stmt.rad.get(eventId, brukerId) as { gitt_av: string } | undefined
    return rad?.gitt_av ?? null
  }

  /** Brukerne som har nivået sitt fra denne giveren. */
  gittAvKilde(eventId: string, gittAv: string): string[] {
    return (this.#stmt.fraKilde.all(eventId, gittAv) as { bruker_id: string }[]).map(
      (rad) => rad.bruker_id,
    )
  }

  /** Tar brukeren ut av lista. Delelenka kan da slippe hen inn igjen, om den er åpen. */
  fjernTilgang(eventId: string, brukerId: string) {
    this.#stmt.slettTilgang.run(eventId, brukerId)
  }

  /**
   * Arrangementene brukeren står i lista til, med et nivå som slipper hen inn.
   * Det er det som gjør at arrangementene følger brukeren til en ny enhet.
   */
  mineArrangementer(brukerId: string): MittArrangement[] {
    return (this.#stmt.mine.all(brukerId) as Record<string, unknown>[]).flatMap((rad) => {
      const nivå = lesTilgangsnivå(rad.niva)
      if (!nivå || nivå === INGEN) return []
      return [
        {
          id: rad.id as string,
          shareCode: rad.share_code as string,
          title: rad.title as string,
          eventDate: rad.event_date as string,
          updatedAt: rad.updated_at as string,
          nivå,
          delt: (lesLenkenivå(rad.lenkeniva) ?? STANDARD_LENKENIVÅ) !== INGEN,
          ...treningsmerke(rad.trinnoppsett),
          ...(typeof rad.serie === 'string' && rad.serie ? { serie: rad.serie } : {}),
          ...(typeof rad.navn_endret === 'string' ? { navnEndret: rad.navn_endret } : {}),
        },
      ]
    })
  }

  /**
   * Alle arrangementene på serveren, for en administrator i superadmin-modus.
   *
   * Der er hen eier overalt (se `Adgang.nivå`), også i arrangementer ingen
   * står i lista til — som dem som ble laget mens tjenesten hadde ett felles
   * passord — og i dem andre har lagret uten å dele. Det er hele poenget med
   * modusen: noen må kunne finne og rydde i det ingen andre kommer til.
   */
  alleArrangementer(brukerId: string): MittArrangement[] {
    return (this.#stmt.alle.all(brukerId) as Record<string, unknown>[]).flatMap((rad) => {
      const delt = (lesLenkenivå(rad.lenkeniva) ?? STANDARD_LENKENIVÅ) !== INGEN
      return [
        {
          id: rad.id as string,
          shareCode: rad.share_code as string,
          title: rad.title as string,
          eventDate: rad.event_date as string,
          updatedAt: rad.updated_at as string,
          nivå: 'eier' as const,
          delt,
          ...treningsmerke(rad.trinnoppsett),
          ...(typeof rad.serie === 'string' && rad.serie ? { serie: rad.serie } : {}),
          ...(typeof rad.navn_endret === 'string' ? { navnEndret: rad.navn_endret } : {}),
        },
      ]
    })
  }

  antallEiere(eventId: string): number {
    return (this.#stmt.eiere.get(eventId) as { n: number }).n
  }

  /** Nivået den som åpner delelenka, får. */
  lenkenivå(eventId: string): Lenkenivå {
    const rad = this.#stmt.lenkenivå.get(eventId) as { lenkeniva: string | null } | undefined
    return lesLenkenivå(rad?.lenkeniva) ?? STANDARD_LENKENIVÅ
  }

  /** Har noen valgt hva delelenka gir, eller gjelder bare standarden? */
  lenkenivåErValgt(eventId: string): boolean {
    const rad = this.#stmt.lenkenivå.get(eventId) as { lenkeniva: string | null } | undefined
    return lesLenkenivå(rad?.lenkeniva) !== null
  }

  settLenkenivå(eventId: string, nivå: Lenkenivå) {
    this.#stmt.settLenkenivå.run(nivå, eventId)
  }

  // --- Oversikten og forespørslene til administratorene ------------------------

  /** Tittelen på arrangementet, eller `null` når det ikke finnes eller er slettet. */
  arrangementstittel(eventId: string): string | null {
    const rad = this.#db
      .prepare('select title from events where id = ? and slettet is null')
      .get(eventId) as
      | { title: string }
      | undefined
    return rad ? rad.title : null
  }

  /**
   * Alle arrangementene på serveren, slik en administrator ser dem: at de
   * finnes, og hvem som har tilgang. Ingenting av innholdet — og ikke
   * delingsnøkkelen, som kunne sluppet hen inn gjennom delelenka.
   */
  arrangementsoversikt(brukerId: string): Arrangementsrad[] {
    const bedt = new Set(
      (
        this.#db
          .prepare('select event_id from tilgangsforesporsler where bruker_id = ?')
          .all(brukerId) as { event_id: string }[]
      ).map((rad) => rad.event_id),
    )
    const folk = new Map<string, Arrangementsrad['folk']>()
    for (const rad of this.#db
      .prepare(
        `select t.event_id, t.bruker_id, t.niva, b.navn from tilganger t
         join brukere b on b.id = t.bruker_id
         where t.niva != 'ingen' order by b.navn collate nocase`,
      )
      .all() as { event_id: string; bruker_id: string; niva: string; navn: string }[]) {
      const nivå = lesTilgangsnivå(rad.niva)
      if (!nivå || nivå === INGEN) continue
      const liste = folk.get(rad.event_id) ?? []
      liste.push({ brukerId: rad.bruker_id, navn: rad.navn, nivå })
      folk.set(rad.event_id, liste)
    }
    return (
      this.#db
        .prepare(
          `select id, title, event_date, updated_at from events
           where slettet is null
           order by event_date desc, title collate nocase`,
        )
        .all() as { id: string; title: string; event_date: string; updated_at: string }[]
    ).map((rad) => {
      const med = folk.get(rad.id) ?? []
      return {
        id: rad.id,
        title: rad.title,
        eventDate: rad.event_date,
        updatedAt: rad.updated_at,
        folk: med,
        nivå: (med.find((person) => person.brukerId === brukerId)?.nivå as Nivå | undefined) ?? null,
        bedt: bedt.has(rad.id),
      }
    })
  }

  /** Legger inn, eller fornyer, en forespørsel om tilgang. */
  beOmTilgang(eventId: string, brukerId: string, melding: string) {
    this.#db
      .prepare(
        `insert into tilgangsforesporsler (event_id, bruker_id, melding, opprettet)
         values (?, ?, ?, ?)
         on conflict (event_id, bruker_id)
         do update set melding = excluded.melding, opprettet = excluded.opprettet`,
      )
      .run(eventId, brukerId, melding, this.#nå())
  }

  /** Forespørslene i arrangementene brukeren eier — det hen skal svare på. */
  forespørslerTil(brukerId: string): Tilgangsforespørsel[] {
    return (
      this.#db
        .prepare(
          `select f.event_id, f.bruker_id, f.melding, f.opprettet,
                  e.share_code, e.title, e.event_date, b.navn
           from tilgangsforesporsler f
           join tilganger t on t.event_id = f.event_id and t.bruker_id = ? and t.niva = 'eier'
           join events e on e.id = f.event_id and e.slettet is null
           join brukere b on b.id = f.bruker_id
           order by f.opprettet`,
        )
        .all(brukerId) as Record<string, unknown>[]
    ).map((rad) => ({
      shareCode: rad.share_code as string,
      title: rad.title as string,
      eventDate: rad.event_date as string,
      brukerId: rad.bruker_id as string,
      navn: rad.navn as string,
      melding: rad.melding as string,
      opprettet: rad.opprettet as number,
    }))
  }

  /** Tar forespørselen bort. Sier om den fantes. */
  fjernForespørsel(eventId: string, brukerId: string): boolean {
    return (
      this.#db
        .prepare('delete from tilgangsforesporsler where event_id = ? and bruker_id = ?')
        .run(eventId, brukerId).changes > 0
    )
  }

  /** Flere endringer som én: enten står hele lista, eller ingenting av den. */
  samlet<T>(arbeid: () => T): T {
    this.#db.exec('begin immediate')
    try {
      const svar = arbeid()
      this.#db.exec('commit')
      return svar
    } catch (feil) {
      this.#db.exec('rollback')
      throw feil
    }
  }

  // --- Oppsett ---------------------------------------------------------------

  /**
   * Hemmeligheten nøkler signeres med når det ikke finnes noe passord å avlede
   * den av. Lages første gang, og følger basen: klokkene som er koblet, skal
   * ikke falle ut av en omstart.
   */
  hemmelighet(): string {
    const rad = this.#stmt.oppsett.get('hemmelighet') as { verdi: string } | undefined
    if (rad) return rad.verdi
    const ny = randomBytes(32).toString('base64url')
    this.#stmt.settOppsett.run('hemmelighet', ny)
    return ny
  }
}

/**
 * Brukeren slik resten av serveren og appen ser hen: rollen er den høyeste av
 * det kilden gir og det en administrator har gitt, og en administrator ser
 * alltid kartarkivet og kan laste ned kartfilene. Andre kan laste dem ned bare
 * når de har kartarkivet og ikke er satt til bare å bruke kartene.
 */
function tilBruker(rad: Record<string, unknown>): Bruker {
  const fraKilde = lesRolle(rad.rolle)
  const rolle: Rolle = fraKilde === 'medlem' && rad.admin_gitt === 1 ? 'admin' : fraKilde
  return {
    id: rad.id as string,
    navn: rad.navn as string,
    rolle,
    kartarkiv: rolle !== 'medlem' || rad.kartarkiv === 1,
    kartfiler: rolle !== 'medlem' || (rad.kartarkiv === 1 && rad.kartfiler !== 0),
  }
}

function hash(kode: string): string {
  return createHash('sha256').update(kode, 'utf8').digest('hex')
}
