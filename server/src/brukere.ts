import { createHash, randomBytes, randomUUID } from 'node:crypto'
import type { DatabaseSync, StatementSync } from 'node:sqlite'
import {
  type Bruker,
  INGEN,
  type Lenkenivå,
  type MittArrangement,
  type Passnøkkel,
  lesLenkenivå,
  lesTilgangsnivå,
  STANDARD_LENKENIVÅ,
  type Tilgangsnivå,
  type Tilgangsrad,
} from '../../src/lib/tilgang.ts'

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
  rolle: Bruker['rolle']
}

/** En passnøkkel slik serveren trenger den for å sjekke en signatur. */
export interface LagretPassnøkkel {
  id: string
  brukerId: string
  offentlig: Uint8Array
  teller: number
  transporter: string[]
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

    this.#stmt = {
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
        `select e.id, e.share_code, e.title, e.event_date, e.updated_at, t.niva, e.lenkeniva
         from tilganger t join events e on e.id = t.event_id
         where t.bruker_id = ? and t.niva != 'ingen'
         order by e.event_date desc, e.title collate nocase`,
      ),
      alle: db.prepare(
        `select e.id, e.share_code, e.title, e.event_date, e.updated_at, t.niva, e.lenkeniva
         from events e left join tilganger t on t.event_id = e.id and t.bruker_id = ?
         order by e.event_date desc, e.title collate nocase`,
      ),
    }
  }

  // --- Brukere ---------------------------------------------------------------

  /**
   * Brukeren for en person som nettopp har logget inn, laget første gang.
   *
   * Navnet og rollen skrives over hver gang: kilden er fasiten, og en som har
   * fått eller mistet en rolle i klubben, skal ha den her fra neste innlogging.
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
      return { id: rad.id as string, navn: person.navn, rolle: person.rolle }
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
    return { id, navn: person.navn, rolle: person.rolle }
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
    return { id, navn, rolle: 'medlem' }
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

  sistInne(id: string): number | null {
    const rad = this.#stmt.sistInne.get(id) as { sist_inne: number } | undefined
    return rad ? rad.sist_inne : null
  }

  // --- Økter -----------------------------------------------------------------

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

function tilBruker(rad: Record<string, unknown>): Bruker {
  return {
    id: rad.id as string,
    navn: rad.navn as string,
    rolle: rad.rolle === 'admin' ? 'admin' : 'medlem',
  }
}

function hash(kode: string): string {
  return createHash('sha256').update(kode, 'utf8').digest('hex')
}
