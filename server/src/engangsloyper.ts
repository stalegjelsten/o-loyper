import { randomBytes } from 'node:crypto'
import type { DatabaseSync, StatementSync } from 'node:sqlite'
import {
  type EgetKart,
  type Engangsløype,
  type Engangssporpunkt,
  ENGANGSLØYPE_LEVETID_MS,
  erEngangsId,
  MAKS_ENGANGSLØYPER,
  type Stemplinger,
} from '../../src/lib/engangsloype.ts'

/**
 * Engangsløypene et kartarkiv utenfor appen har bestilt, se
 * `src/lib/engangsloype.ts`. Hver står til kartarkivet har hentet og slettet
 * den, og høyst `ENGANGSLØYPE_LEVETID_MS`: det som er eldre, slettes når
 * noen spør, og av oppryddingen. Bildene av løypene følger bestillingen, og
 * slettes med den.
 */

const SKJEMA = `
create table if not exists engangsloyper (
  id        text primary key,
  person_id text not null,
  kart_id   text not null,
  tittel    text not null,
  tilbake   text not null,
  laget     integer not null,
  -- [{ id, navn, lengde, poengloep, poster }], se Engangsløype. Null til de er sendt.
  loyper    text,
  sendt     integer
);

-- Bildene appen har tegnet av hver løype (JPEG), med størrelsen lest av fila.
-- Slettes med engangsløypa; en løype som ikke er med når løypene sendes på
-- nytt, mister bildet sitt.
create table if not exists engangsbilder (
  engangs_id text not null,
  loype      text not null,
  bredde     integer not null,
  hoyde      integer not null,
  jpeg       blob not null,
  laget      integer not null,
  primary key (engangs_id, loype)
);

-- Kartfila til en engangsløype på eget kart (bildet eller OCAD-fila), lastet
-- opp av kartarkivet etter bestillingen. Slettes med engangsløypa.
create table if not exists engangskart (
  engangs_id text primary key,
  fil        blob not null,
  laget      integer not null
);
`

/**
 * Kolonnene en engangsløype på eget kart trenger, lagt til tabellen fra før.
 * `eget_kart` er `EgetKart` (kart_id er da tom), `spor` punktene og
 * `stemplinger` stemplingene, som JSON; `klokkeavvik` det løperen endte på.
 * `loypenavn` er navnet kartarkivet vil ha på løypa appen lager (løypa eller
 * klassen fra Eventor), eller null. `auto` er 1 når appen skal legge postene
 * på merkene og sende løypa selv (kartarkivets MCP-verktøy `legg_loype`).
 */
const NYE_KOLONNER = [
  ['eget_kart', 'text'],
  ['spor', 'text'],
  ['stemplinger', 'text'],
  ['klokkeavvik', 'integer'],
  ['loypenavn', 'text'],
  ['auto', 'integer'],
] as const

export interface LagretEngangsløype {
  id: string
  personId: string
  kartId: string
  tittel: string
  tilbake: string
  /** Navnet på løypa appen lager i arrangementet, fra kartarkivet. */
  løypenavn: string | null
  laget: number
  løyper: Engangsløype[] | null
  sendt: number | null
  /** Kartet, når det ikke er fra kartarkivet i appen. */
  egetKart: EgetKart | null
  spor: Engangssporpunkt[] | null
  stemplinger: Stemplinger | null
  /** Klokkeavviket løperen sendte med løypene, i sekunder. */
  klokkeavvik: number | null
  /** Appen legger postene på merkene og sender løypa selv, se `Engangsbestilling.auto`. */
  auto: boolean
}

const json = <T>(v: unknown): T | null => {
  if (typeof v !== 'string') return null
  try {
    return JSON.parse(v) as T
  } catch {
    return null
  }
}

export class Engangsløypelager {
  #nå: () => number
  #db: DatabaseSync
  #stmt: Record<
    | 'opprett'
    | 'finn'
    | 'løyper'
    | 'slett'
    | 'rydd'
    | 'forPerson'
    | 'skrivBilde'
    | 'bilde'
    | 'bildemål'
    | 'bildeider'
    | 'slettBilde'
    | 'slettBildene'
    | 'ryddBilder'
    | 'opprettEget'
    | 'klokkeavvik'
    | 'skrivKart'
    | 'kart'
    | 'harKart'
    | 'slettKart'
    | 'ryddKart',
    StatementSync
  >

  constructor(db: DatabaseSync, oppsett: { nå?: () => number } = {}) {
    this.#nå = oppsett.nå ?? Date.now
    this.#db = db
    db.exec(SKJEMA)
    const kolonner = new Set((db.prepare('pragma table_info(engangsloyper)').all() as { name: string }[]).map((k) => k.name))
    for (const [navn, type] of NYE_KOLONNER) {
      if (!kolonner.has(navn)) db.exec(`alter table engangsloyper add column ${navn} ${type}`)
    }
    this.#stmt = {
      opprett: db.prepare(
        `insert into engangsloyper (id, person_id, kart_id, tittel, tilbake, laget, loypenavn, spor, stemplinger, auto)
         values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ),
      finn: db.prepare('select * from engangsloyper where id = ? and laget >= ?'),
      løyper: db.prepare('update engangsloyper set loyper = ?, sendt = ? where id = ?'),
      slett: db.prepare('delete from engangsloyper where id = ?'),
      rydd: db.prepare('delete from engangsloyper where laget < ?'),
      forPerson: db.prepare('select 1 from engangsloyper where person_id = ? and kart_id = ? and laget >= ? limit 1'),
      skrivBilde: db.prepare(
        `insert into engangsbilder (engangs_id, loype, bredde, hoyde, jpeg, laget) values (?, ?, ?, ?, ?, ?)
         on conflict (engangs_id, loype) do update set bredde = excluded.bredde, hoyde = excluded.hoyde,
           jpeg = excluded.jpeg, laget = excluded.laget`,
      ),
      bilde: db.prepare('select jpeg from engangsbilder where engangs_id = ? and loype = ?'),
      bildemål: db.prepare('select bredde, hoyde from engangsbilder where engangs_id = ? and loype = ?'),
      bildeider: db.prepare('select loype from engangsbilder where engangs_id = ?'),
      slettBilde: db.prepare('delete from engangsbilder where engangs_id = ? and loype = ?'),
      slettBildene: db.prepare('delete from engangsbilder where engangs_id = ?'),
      ryddBilder: db.prepare('delete from engangsbilder where engangs_id not in (select id from engangsloyper)'),
      opprettEget: db.prepare(
        `insert into engangsloyper (id, person_id, kart_id, tittel, tilbake, laget, eget_kart, spor, stemplinger, loypenavn, auto)
         values (?, ?, '', ?, ?, ?, ?, ?, ?, ?, ?)`,
      ),
      klokkeavvik: db.prepare('update engangsloyper set klokkeavvik = ? where id = ?'),
      skrivKart: db.prepare(
        `insert into engangskart (engangs_id, fil, laget) values (?, ?, ?)
         on conflict (engangs_id) do update set fil = excluded.fil, laget = excluded.laget`,
      ),
      kart: db.prepare('select fil from engangskart where engangs_id = ?'),
      harKart: db.prepare('select 1 from engangskart where engangs_id = ?'),
      slettKart: db.prepare('delete from engangskart where engangs_id = ?'),
      ryddKart: db.prepare('delete from engangskart where engangs_id not in (select id from engangsloyper)'),
    }
  }

  #grense() {
    return this.#nå() - ENGANGSLØYPE_LEVETID_MS
  }

  /** Bestiller en engangsløype på et arkivkart, med sporet og stemplingene når de finnes. */
  opprett(felt: {
    personId: string
    kartId: string
    tittel: string
    tilbake: string
    løypenavn?: string | null
    spor?: Engangssporpunkt[] | null
    stemplinger?: Stemplinger | null
    auto?: boolean
  }): string {
    this.rydd()
    const id = randomBytes(16).toString('base64url')
    this.#stmt.opprett.run(
      id,
      felt.personId,
      felt.kartId,
      felt.tittel,
      felt.tilbake,
      this.#nå(),
      felt.løypenavn ?? null,
      felt.spor ? JSON.stringify(felt.spor) : null,
      felt.stemplinger ? JSON.stringify(felt.stemplinger) : null,
      felt.auto ? 1 : 0,
    )
    return id
  }

  /** Engangsløypa, eller `null` når den ikke finnes eller er gått ut. */
  finn(id: string | undefined): LagretEngangsløype | null {
    if (!erEngangsId(id)) return null
    this.rydd()
    const rad = this.#stmt.finn.get(id, this.#grense()) as Record<string, unknown> | undefined
    if (!rad) return null
    let løyper: Engangsløype[] | null = null
    if (typeof rad.loyper === 'string') {
      try {
        løyper = JSON.parse(rad.loyper) as Engangsløype[]
      } catch {
        løyper = null
      }
    }
    return {
      id: String(rad.id),
      personId: String(rad.person_id),
      kartId: String(rad.kart_id),
      tittel: String(rad.tittel),
      tilbake: String(rad.tilbake),
      løypenavn: typeof rad.loypenavn === 'string' ? rad.loypenavn : null,
      laget: Number(rad.laget),
      løyper,
      sendt: typeof rad.sendt === 'number' ? rad.sendt : null,
      egetKart: json<EgetKart>(rad.eget_kart),
      spor: json<Engangssporpunkt[]>(rad.spor),
      stemplinger: json<Stemplinger>(rad.stemplinger),
      klokkeavvik: typeof rad.klokkeavvik === 'number' || typeof rad.klokkeavvik === 'bigint' ? Number(rad.klokkeavvik) : null,
      auto: Number(rad.auto ?? 0) === 1,
    }
  }

  /**
   * Bestiller en engangsløype på eget kart: kartet (fila lastes opp etterpå,
   * `skrivKart`), sporet og stemplingene, når de finnes.
   */
  opprettEget(felt: {
    personId: string
    tittel: string
    tilbake: string
    egetKart: EgetKart
    spor: Engangssporpunkt[] | null
    stemplinger: Stemplinger | null
    løypenavn?: string | null
    auto?: boolean
  }): string {
    this.rydd()
    const id = randomBytes(16).toString('base64url')
    this.#stmt.opprettEget.run(
      id,
      felt.personId,
      felt.tittel,
      felt.tilbake,
      this.#nå(),
      JSON.stringify(felt.egetKart),
      felt.spor ? JSON.stringify(felt.spor) : null,
      felt.stemplinger ? JSON.stringify(felt.stemplinger) : null,
      felt.løypenavn ?? null,
      felt.auto ? 1 : 0,
    )
    return id
  }

  /** Kartfila til en engangsløype på eget kart. Erstatter den som var. */
  skrivKart(id: string, fil: Buffer) {
    this.#stmt.skrivKart.run(id, fil, this.#nå())
  }

  /** Kartfila, eller `null` når den ikke er lastet opp. */
  kart(id: string): Buffer | null {
    const rad = this.#stmt.kart.get(id) as { fil: Uint8Array } | undefined
    return rad ? Buffer.from(rad.fil) : null
  }

  harKart(id: string): boolean {
    return this.#stmt.harKart.get(id) !== undefined
  }

  /**
   * Løypene fra appen. Et nytt sending erstatter det forrige, og bildene av
   * løyper som ikke er med lenger, slettes.
   */
  settLøyper(id: string, løyper: Engangsløype[], klokkeavvik: number | null = null) {
    const med = new Set(løyper.map((l) => l.id))
    this.#db.exec('begin')
    try {
      this.#stmt.løyper.run(JSON.stringify(løyper), this.#nå(), id)
      this.#stmt.klokkeavvik.run(klokkeavvik, id)
      for (const loype of this.bildeider(id)) {
        if (!med.has(loype)) this.#stmt.slettBilde.run(id, loype)
      }
      this.#db.exec('commit')
    } catch (feil) {
      this.#db.exec('rollback')
      throw feil
    }
  }

  /** Løypene som har et bilde. */
  bildeider(id: string): string[] {
    return (this.#stmt.bildeider.all(id) as { loype: string }[]).map((r) => r.loype)
  }

  /**
   * Bildet av en løype, med størrelsen lest av fila. Erstatter et bilde av
   * den samme løypa. `false` når engangsløypa alt har `MAKS_ENGANGSLØYPER`
   * bilder av andre løyper.
   */
  skrivBilde(id: string, loype: string, mål: { bredde: number; høyde: number }, jpeg: Buffer): boolean {
    const ider = this.bildeider(id)
    if (!ider.includes(loype) && ider.length >= MAKS_ENGANGSLØYPER) return false
    this.#stmt.skrivBilde.run(id, loype, mål.bredde, mål.høyde, jpeg, this.#nå())
    return true
  }

  /** Størrelsen på bildet av løypa, eller `null` uten bilde. */
  bildemål(id: string, loype: string): { bredde: number; høyde: number } | null {
    const rad = this.#stmt.bildemål.get(id, loype) as { bredde: number; hoyde: number } | undefined
    return rad ? { bredde: Number(rad.bredde), høyde: Number(rad.hoyde) } : null
  }

  /** Bildet av løypa som JPEG, eller `null`. */
  bilde(id: string, loype: string): Buffer | null {
    const rad = this.#stmt.bilde.get(id, loype) as { jpeg: Uint8Array } | undefined
    return rad ? Buffer.from(rad.jpeg) : null
  }

  /** Sletter engangsløypa og bildene. */
  slett(id: string) {
    this.#stmt.slett.run(id)
    this.#stmt.slettBildene.run(id)
    this.#stmt.slettKart.run(id)
  }

  /** Om personen har en engangsløype på kartet som ikke er gått ut. */
  harPåKart(personId: string, kartId: string): boolean {
    return this.#stmt.forPerson.get(personId, kartId, this.#grense()) !== undefined
  }

  /** Sletter dem som er gått ut, med bildene, og gir hvor mange. */
  rydd(): number {
    const antall = Number(this.#stmt.rydd.run(this.#grense()).changes)
    // Også bilder som er blitt stående uten bestilling (en avbrutt sletting).
    this.#stmt.ryddBilder.run()
    this.#stmt.ryddKart.run()
    return antall
  }
}
