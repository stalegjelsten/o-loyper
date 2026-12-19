import { randomUUID } from 'node:crypto'
import type { DatabaseSync, StatementSync } from 'node:sqlite'
import { type Kartinfo, utenArkvalg } from '../../src/lib/kartinfo.ts'
import { type Grunneier, lesGrunneiere } from '../../src/lib/grunneiere.ts'
import {
  type Arkivnorm,
  lesArkivnorm,
  lesMålestokk,
  lesOmriss,
  type Kartsynlighet,
  type Arkivkart,
  type Omriss,
} from '../../src/lib/kartarkiv.ts'

/**
 * Kartarkivet på tjenesten: hva hvert kart heter, og hvem som ser det. Selve
 * filene ligger på disk ved siden av kartfilene i arrangementene, se
 * `skrivKartarkivfil` i `store.ts`. Se også `src/lib/kartarkiv.ts`.
 *
 * Et kart legges inn i to steg: raden først (uten at noen ser den, `klar` er
 * 0), så fila, og først når den er skrevet, blir kartet `klar`. Da blir et
 * brutt opplasting aldri stående i lista som et kart uten fil.
 */

const SKJEMA = `
create table if not exists kartarkiv (
  id          text primary key,
  navn        text not null,
  filnavn     text not null,
  beskrivelse text not null default '',
  storrelse   integer not null default 0,
  synlig      text not null default 'admin',
  lagt_til    integer not null,
  lagt_til_av text,
  klar        integer not null default 0,
  kartinfo    text,
  omriss      text,
  utsnitt_av  text,
  bruksavtale integer not null default 0,
  merknader   text not null default '',
  norm        text,
  norm_annet  text not null default '',
  malestokk   integer,
  grunneiere  text
);
`

export class Kartarkivdata {
  #nå: () => number
  #stmt: Record<
    | 'liste'
    | 'finn'
    | 'opprett'
    | 'klar'
    | 'endre'
    | 'slett'
    | 'løsUtsnitt'
    | 'nyFil'
    | 'uferdige',
    StatementSync
  >

  constructor(db: DatabaseSync, oppsett: { nå?: () => number } = {}) {
    this.#nå = oppsett.nå ?? Date.now
    // Arkivet het «kartlager» i den første utgaven: tabellen får det nye navnet.
    const tabeller = db
      .prepare("select name from sqlite_master where type = 'table' and name in ('kartlager', 'kartarkiv')")
      .all() as { name: string }[]
    if (tabeller.some((t) => t.name === 'kartlager') && !tabeller.some((t) => t.name === 'kartarkiv')) {
      db.exec('alter table kartlager rename to kartarkiv')
    }
    db.exec(SKJEMA)
    // Bakgrunnsbildene til et kartarkiv utenfor appen, som en administrator
    // tegnet, er erstattet av bildene av engangsløypene (engangsloyper.ts).
    db.exec('drop table if exists kartarkivbilde')
    // Kolonnene kom etter den første utgaven av arkivet.
    const kolonner = db.prepare('pragma table_info(kartarkiv)').all() as { name: string }[]
    const nye: [string, string][] = [
      ['kartinfo', 'text'],
      ['omriss', 'text'],
      ['utsnitt_av', 'text'],
      ['bruksavtale', 'integer not null default 0'],
      ['merknader', "text not null default ''"],
      ['norm', 'text'],
      ['norm_annet', "text not null default ''"],
      ['malestokk', 'integer'],
      ['grunneiere', 'text'],
    ]
    for (const [kolonne, type] of nye) {
      if (!kolonner.some((k) => k.name === kolonne)) {
        db.exec(`alter table kartarkiv add column ${kolonne} ${type}`)
      }
    }
    this.#stmt = {
      liste: db.prepare('select * from kartarkiv where klar = 1 order by navn collate nocase'),
      finn: db.prepare('select * from kartarkiv where id = ?'),
      opprett: db.prepare(
        `insert into kartarkiv (id, navn, filnavn, beskrivelse, synlig, lagt_til, lagt_til_av, kartinfo, omriss,
           utsnitt_av, bruksavtale, merknader, norm, norm_annet, malestokk)
         values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ),
      klar: db.prepare('update kartarkiv set klar = 1, storrelse = ? where id = ?'),
      endre: db.prepare(
        `update kartarkiv set navn = ?, filnavn = ?, beskrivelse = ?, synlig = ?, kartinfo = ?, omriss = ?,
           utsnitt_av = ?, bruksavtale = ?, merknader = ?, norm = ?, norm_annet = ?, malestokk = ?,
           grunneiere = ?
         where id = ?`,
      ),
      nyFil: db.prepare(
        `update kartarkiv set storrelse = ?, filnavn = ?, omriss = ?, malestokk = ?,
           norm = coalesce(norm, ?)
         where id = ?`,
      ),
      slett: db.prepare('delete from kartarkiv where id = ?'),
      uferdige: db.prepare('select id from kartarkiv where klar = 0 and lagt_til < ?'),
      løsUtsnitt: db.prepare('update kartarkiv set utsnitt_av = null where utsnitt_av = ?'),
    }
  }

  /** Kartene som er ferdig lastet opp, etter navnet. */
  liste(): Arkivkart[] {
    return (this.#stmt.liste.all() as Record<string, unknown>[]).map(tilKart)
  }

  /** Kartet, også et som ikke er ferdig lastet opp. */
  finn(id: string): (Arkivkart & { klar: boolean }) | null {
    const rad = this.#stmt.finn.get(id) as Record<string, unknown> | undefined
    return rad ? { ...tilKart(rad), klar: rad.klar === 1 } : null
  }

  /** Lager raden. Kartet vises ikke før `klar` er kalt. */
  opprett(felt: {
    navn: string
    filnavn: string
    beskrivelse: string
    synlig: Kartsynlighet
    lagtTilAv: string | null
    kartinfo: Kartinfo | null
    omriss: Omriss | null
    utsnittAv?: string | null
    bruksavtale?: boolean
    merknader?: string
    norm?: Arkivnorm | null
    normAnnet?: string
    målestokk?: number | null
  }): string {
    const id = randomUUID()
    this.#stmt.opprett.run(
      id,
      felt.navn,
      felt.filnavn,
      felt.beskrivelse,
      felt.synlig,
      this.#nå(),
      felt.lagtTilAv,
      felt.kartinfo ? JSON.stringify(felt.kartinfo) : null,
      felt.omriss ? JSON.stringify(felt.omriss) : null,
      felt.utsnittAv ?? null,
      felt.bruksavtale ? 1 : 0,
      felt.merknader ?? '',
      felt.norm ?? null,
      felt.normAnnet ?? '',
      felt.målestokk ?? null,
    )
    return id
  }

  klar(id: string, størrelse: number): Arkivkart | null {
    this.#stmt.klar.run(størrelse, id)
    const kart = this.finn(id)
    if (!kart) return null
    const { klar: _klar, ...ut } = kart
    return ut
  }

  /** Endrer det som står i `felt`; resten blir som det var. */
  endre(
    id: string,
    felt: Partial<
      Pick<
        Arkivkart,
        | 'navn'
        | 'filnavn'
        | 'beskrivelse'
        | 'synlig'
        | 'kartinfo'
        | 'omriss'
        | 'utsnittAv'
        | 'bruksavtale'
        | 'merknader'
        | 'norm'
        | 'normAnnet'
        | 'målestokk'
        | 'grunneiere'
      >
    >,
  ): Arkivkart | null {
    const før = this.finn(id)
    if (!før) return null
    const ny = { ...før, ...felt }
    this.#stmt.endre.run(
      ny.navn,
      ny.filnavn,
      ny.beskrivelse,
      ny.synlig,
      ny.kartinfo ? JSON.stringify(ny.kartinfo) : null,
      ny.omriss ? JSON.stringify(ny.omriss) : null,
      ny.utsnittAv,
      ny.bruksavtale ? 1 : 0,
      ny.merknader,
      ny.norm,
      ny.normAnnet,
      ny.målestokk,
      ny.grunneiere.length ? JSON.stringify(ny.grunneiere) : null,
      id,
    )
    return this.finn(id)
  }

  /**
   * En ny fil til kartet er skrevet: størrelsen, filnavnet, omrisset og
   * målestokken følger den. Normen fra fila settes bare når kartet ikke har
   * noen fra før — en norm som er valgt, står.
   */
  nyFil(
    id: string,
    størrelse: number,
    filnavn: string,
    omriss: Omriss,
    fraFila: { målestokk?: number | null; norm?: Arkivnorm | null } = {},
  ) {
    this.#stmt.nyFil.run(
      størrelse,
      filnavn,
      JSON.stringify(omriss),
      fraFila.målestokk ?? null,
      fraFila.norm ?? null,
      id,
    )
  }

  /** Tar kartet ut. Utsnittene av det står videre, uten å peke på det. */
  slett(id: string): boolean {
    this.#stmt.løsUtsnitt.run(id)
    return Number(this.#stmt.slett.run(id).changes) > 0
  }

  /**
   * Tar bort radene til kart som aldri fikk fila si (`klar` er 0): en
   * opplasting som ble avbrutt. Bare de som er eldre enn `eldreEnnMs`, så en
   * opplasting som går nå, står. Gir id-ene, så filrestene kan slettes.
   */
  ryddUferdige(eldreEnnMs = 24 * 60 * 60 * 1000): string[] {
    const rader = this.#stmt.uferdige.all(this.#nå() - eldreEnnMs) as { id: string }[]
    for (const { id } of rader) this.slett(id)
    return rader.map((r) => r.id)
  }
}

function tilKart(rad: Record<string, unknown>): Arkivkart {
  return {
    id: String(rad.id),
    navn: String(rad.navn),
    filnavn: String(rad.filnavn),
    beskrivelse: String(rad.beskrivelse ?? ''),
    størrelse: Number(rad.storrelse ?? 0),
    synlig: rad.synlig === 'alle' ? 'alle' : 'admin',
    lagtTil: Number(rad.lagt_til),
    lagtTilAv: typeof rad.lagt_til_av === 'string' ? rad.lagt_til_av : null,
    // Om arbeidet trykkes på arket, velger hvert løp selv, se `utenArkvalg`.
    kartinfo: utenArkvalg(lesJsonfelt(rad.kartinfo) as Kartinfo | null),
    omriss: lesOmriss(lesJsonfelt(rad.omriss)),
    utsnittAv: typeof rad.utsnitt_av === 'string' && rad.utsnitt_av ? rad.utsnitt_av : null,
    bruksavtale: rad.bruksavtale === 1,
    merknader: String(rad.merknader ?? ''),
    norm: lesArkivnorm(rad.norm),
    normAnnet: String(rad.norm_annet ?? ''),
    målestokk: lesMålestokk(rad.malestokk),
    grunneiere: lesGrunneiere(lesJsonfelt(rad.grunneiere)) satisfies Grunneier[],
  }
}

function lesJsonfelt(verdi: unknown): unknown {
  if (typeof verdi !== 'string' || !verdi) return null
  try {
    return JSON.parse(verdi)
  } catch {
    return null
  }
}
