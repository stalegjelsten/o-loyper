import { createHash, randomBytes, randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import type { McpKobling } from '../../../src/lib/mcp.ts'

/**
 * Klientene, koblingene og nøklene til MCP, se `server.ts`.
 *
 * - En **klient** er en assistent som har registrert seg (OAuth dynamisk
 *   registrering): navnet og adressene den kan sendes tilbake til. Hvem som
 *   helst kan registrere en; det gir ingenting før en bruker har godtatt den.
 * - En **kobling** er at én bruker har godtatt én klient, med eller uten
 *   skriving. Den lever til brukeren kobler fra, eller fornyingsnøkkelen går
 *   ut ubrukt.
 * - En **tilgangsnøkkel** gjelder en time. Bare hashen står her, som for
 *   øktene: en kopi av basen skal ikke være en bunke gyldige nøkler.
 */

const SKJEMA = `
create table if not exists mcp_klienter (
  id        text primary key,
  navn      text not null,
  adresser  text not null,
  opprettet integer not null,
  sist_brukt integer
);

create table if not exists mcp_koblinger (
  id              text primary key,
  bruker_id       text not null references brukere (id) on delete cascade,
  klient_id       text not null,
  klientnavn      text not null,
  skrive          integer not null,
  opprettet       integer not null,
  sist_brukt      integer,
  fornyer_hash    text not null unique,
  fornyer_utloper integer not null
);

create table if not exists mcp_tokener (
  hash       text primary key,
  kobling_id text not null references mcp_koblinger (id) on delete cascade,
  utloper    integer not null
);

create index if not exists mcp_koblinger_by_bruker on mcp_koblinger (bruker_id);
create index if not exists mcp_tokener_by_kobling on mcp_tokener (kobling_id);
`

/** Hvor lenge en tilgangsnøkkel gjelder. Assistenten fornyer den selv. */
export const TOKEN_LEVETID_MS = 60 * 60 * 1000

/**
 * Hvor lenge fornyingsnøkkelen gjelder ubrukt. Hver fornying gir en ny, så en
 * assistent som brukes, holder seg inne; en som er glemt, faller ut av seg selv.
 */
export const FORNYER_LEVETID_MS = 90 * 24 * 60 * 60 * 1000

/** Flest klienter som står registrert. Registreringen er åpen, så den må ha et tak. */
export const MAKS_KLIENTER = 500

/** Hvor ofte `sist_brukt` skrives: hvert kall ville vært en skriving i basen. */
const SIST_BRUKT_HVERT_MS = 5 * 60 * 1000

export interface Mcpklient {
  id: string
  navn: string
  adresser: string[]
}

export interface Nøkler {
  tilgang: string
  fornyer: string
  /** Sekunder til tilgangsnøkkelen går ut. */
  utløperOm: number
  skrive: boolean
}

/** Koblingen bak en gyldig tilgangsnøkkel. */
export interface Koblingsrad {
  id: string
  brukerId: string
  klientnavn: string
  skrive: boolean
}

export class Mcplager {
  #db: DatabaseSync
  #nå: () => number

  constructor(db: DatabaseSync, valg: { nå?: () => number } = {}) {
    this.#db = db
    this.#nå = valg.nå ?? Date.now
    db.exec(SKJEMA)
  }

  // --- Klientene ------------------------------------------------------------

  registrer(navn: string, adresser: string[]): Mcpklient {
    const nå = this.#nå()
    const antall = (this.#db.prepare('select count(*) as n from mcp_klienter').get() as { n: number }).n
    if (antall >= MAKS_KLIENTER) {
      // De som aldri har fått en kobling, og er eldst, går først.
      this.#db
        .prepare(
          `delete from mcp_klienter where id in (
             select id from mcp_klienter k
             where not exists (select 1 from mcp_koblinger where klient_id = k.id)
             order by coalesce(sist_brukt, opprettet) limit ?)`,
        )
        .run(antall - MAKS_KLIENTER + 1)
    }
    const klient = { id: randomUUID(), navn, adresser }
    this.#db
      .prepare('insert into mcp_klienter (id, navn, adresser, opprettet) values (?, ?, ?, ?)')
      .run(klient.id, navn, JSON.stringify(adresser), nå)
    return klient
  }

  klient(id: string): Mcpklient | null {
    const rad = this.#db.prepare('select * from mcp_klienter where id = ?').get(id) as
      | { id: string; navn: string; adresser: string }
      | undefined
    if (!rad) return null
    return { id: rad.id, navn: rad.navn, adresser: JSON.parse(rad.adresser) as string[] }
  }

  // --- Koblingene -----------------------------------------------------------

  /**
   * En ny kobling når brukeren har godtatt klienten, og de første nøklene.
   * En kobling brukeren alt hadde til den samme klienten, byttes ut: å godta
   * på nytt er å velge på nytt om den kan skrive.
   */
  kobl(brukerId: string, klient: Mcpklient, skrive: boolean): Nøkler {
    const nå = this.#nå()
    const fornyer = nøkkel('mcpr_')
    const id = randomUUID()
    this.#db.exec('begin')
    try {
      this.#db
        .prepare('delete from mcp_koblinger where bruker_id = ? and klient_id = ?')
        .run(brukerId, klient.id)
      this.#db
        .prepare(
          `insert into mcp_koblinger
             (id, bruker_id, klient_id, klientnavn, skrive, opprettet, fornyer_hash, fornyer_utloper)
           values (?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(id, brukerId, klient.id, klient.navn, skrive ? 1 : 0, nå, hash(fornyer), nå + FORNYER_LEVETID_MS)
      this.#db.prepare('update mcp_klienter set sist_brukt = ? where id = ?').run(nå, klient.id)
      const tilgang = this.#nyTilgang(id, nå)
      this.#db.exec('commit')
      return { tilgang, fornyer, utløperOm: TOKEN_LEVETID_MS / 1000, skrive }
    } catch (feil) {
      this.#db.exec('rollback')
      throw feil
    }
  }

  /**
   * Nye nøkler for en fornyingsnøkkel. Den gamle gjelder ikke lenger, og
   * heller ikke tilgangsnøklene den ga: hver fornyingsnøkkel brukes én gang.
   */
  forny(fornyer: string, klientId: string): Nøkler | null {
    const nå = this.#nå()
    const rad = this.#db
      .prepare('select id, klient_id, skrive, fornyer_utloper from mcp_koblinger where fornyer_hash = ?')
      .get(hash(fornyer)) as
      | { id: string; klient_id: string; skrive: number; fornyer_utloper: number }
      | undefined
    if (!rad || rad.klient_id !== klientId || rad.fornyer_utloper <= nå) return null
    const ny = nøkkel('mcpr_')
    this.#db.exec('begin')
    try {
      this.#db
        .prepare('update mcp_koblinger set fornyer_hash = ?, fornyer_utloper = ? where id = ?')
        .run(hash(ny), nå + FORNYER_LEVETID_MS, rad.id)
      // De gamle tilgangsnøklene går ut med fornyingen.
      this.#db.prepare('delete from mcp_tokener where kobling_id = ?').run(rad.id)
      const tilgang = this.#nyTilgang(rad.id, nå)
      this.#db.exec('commit')
      return { tilgang, fornyer: ny, utløperOm: TOKEN_LEVETID_MS / 1000, skrive: rad.skrive === 1 }
    } catch (feil) {
      this.#db.exec('rollback')
      throw feil
    }
  }

  /** Koblingen bak tilgangsnøkkelen, når den gjelder. */
  koblingFor(tilgang: string): Koblingsrad | null {
    const nå = this.#nå()
    const rad = this.#db
      .prepare(
        `select k.id, k.bruker_id, k.klientnavn, k.skrive, k.sist_brukt
           from mcp_tokener t join mcp_koblinger k on k.id = t.kobling_id
          where t.hash = ? and t.utloper > ?`,
      )
      .get(hash(tilgang), nå) as
      | { id: string; bruker_id: string; klientnavn: string; skrive: number; sist_brukt: number | null }
      | undefined
    if (!rad) return null
    if (!rad.sist_brukt || nå - rad.sist_brukt > SIST_BRUKT_HVERT_MS) {
      this.#db.prepare('update mcp_koblinger set sist_brukt = ? where id = ?').run(nå, rad.id)
    }
    return { id: rad.id, brukerId: rad.bruker_id, klientnavn: rad.klientnavn, skrive: rad.skrive === 1 }
  }

  /** Koblingene brukeren har gitt, nyeste først. */
  koblinger(brukerId: string): McpKobling[] {
    const rader = this.#db
      .prepare(
        `select id, klientnavn, skrive, opprettet, sist_brukt from mcp_koblinger
          where bruker_id = ? and fornyer_utloper > ? order by opprettet desc`,
      )
      .all(brukerId, this.#nå()) as {
      id: string
      klientnavn: string
      skrive: number
      opprettet: number
      sist_brukt: number | null
    }[]
    return rader.map((r) => ({
      id: r.id,
      klientnavn: r.klientnavn,
      skrive: r.skrive === 1,
      opprettet: r.opprettet,
      sistBrukt: r.sist_brukt,
    }))
  }

  /** Kobler fra: nøklene slutter å gjelde med en gang. Bare brukerens egne. */
  koblFra(brukerId: string, id: string): boolean {
    return (
      Number(
        this.#db.prepare('delete from mcp_koblinger where id = ? and bruker_id = ?').run(id, brukerId)
          .changes,
      ) > 0
    )
  }

  /** Kobler fra alle assistentene til brukeren, som når passordet byttes. */
  koblFraAlle(brukerId: string): void {
    this.#db.prepare('delete from mcp_koblinger where bruker_id = ?').run(brukerId)
  }

  /** Tar bort nøkler og koblinger som er gått ut. */
  rydd(): void {
    const nå = this.#nå()
    this.#db.prepare('delete from mcp_tokener where utloper <= ?').run(nå)
    this.#db.prepare('delete from mcp_koblinger where fornyer_utloper <= ?').run(nå)
  }

  #nyTilgang(koblingId: string, nå: number): string {
    const tilgang = nøkkel('mcp_')
    this.#db
      .prepare('insert into mcp_tokener (hash, kobling_id, utloper) values (?, ?, ?)')
      .run(hash(tilgang), koblingId, nå + TOKEN_LEVETID_MS)
    return tilgang
  }
}

function nøkkel(merke: string): string {
  return merke + randomBytes(32).toString('base64url')
}

function hash(kode: string): string {
  return createHash('sha256').update(kode, 'utf8').digest('hex')
}
