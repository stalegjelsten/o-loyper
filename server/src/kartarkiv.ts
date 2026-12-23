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
  annen_eier  integer not null default 0,
  bruksavtale integer not null default 0,
  merknader   text not null default '',
  norm        text,
  norm_annet  text not null default '',
  malestokk   integer,
  grunneiere  text,
  privat_for  text
);
-- Brukerne som har fått akkurat dette kartet, se Arkivkart.deltMed. Ingen
-- fremmednøkkel til brukere: den tabellen lages for seg, og kan mangle her.
-- Når en bruker fjernes, ryddes radene med taAlleFra.
create table if not exists kartarkivdeling (
  kart_id   text not null references kartarkiv (id) on delete cascade,
  bruker_id text not null,
  gitt      integer not null,
  primary key (kart_id, bruker_id)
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
    | 'uferdige'
    | 'delinger'
    | 'delingerFor'
    | 'del'
    | 'taDeling'
    | 'taDelinger'
    | 'taAlleFra',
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
      ['privat_for', 'text'],
    ]
    for (const [kolonne, type] of nye) {
      if (!kolonner.some((k) => k.name === kolonne)) {
        db.exec(`alter table kartarkiv add column ${kolonne} ${type}`)
      }
    }
    // «Annen klubb» kom etter bruksavtalen, som før betydde begge deler: et
    // kart med bruksavtale fra før eies av en annen klubb.
    if (!kolonner.some((k) => k.name === 'annen_eier')) {
      db.exec('alter table kartarkiv add column annen_eier integer not null default 0')
      db.exec('update kartarkiv set annen_eier = bruksavtale')
    }
    this.#stmt = {
      liste: db.prepare('select * from kartarkiv where klar = 1 order by navn collate nocase'),
      finn: db.prepare('select * from kartarkiv where id = ?'),
      opprett: db.prepare(
        `insert into kartarkiv (id, navn, filnavn, beskrivelse, synlig, lagt_til, lagt_til_av, kartinfo, omriss,
           utsnitt_av, annen_eier, bruksavtale, merknader, norm, norm_annet, malestokk, privat_for)
         values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ),
      klar: db.prepare('update kartarkiv set klar = 1, storrelse = ? where id = ?'),
      endre: db.prepare(
        `update kartarkiv set navn = ?, filnavn = ?, beskrivelse = ?, synlig = ?, kartinfo = ?, omriss = ?,
           utsnitt_av = ?, annen_eier = ?, bruksavtale = ?, merknader = ?, norm = ?, norm_annet = ?, malestokk = ?,
           grunneiere = ?, privat_for = ?
         where id = ?`,
      ),
      nyFil: db.prepare(
        `update kartarkiv set storrelse = ?, filnavn = ?, omriss = ?, malestokk = ?,
           norm = coalesce(norm, ?)
         where id = ?`,
      ),
      slett: db.prepare('delete from kartarkiv where id = ?'),
      uferdige: db.prepare('select id from kartarkiv where klar = 0 and lagt_til < ?'),
      delinger: db.prepare('select kart_id, bruker_id from kartarkivdeling order by gitt, rowid'),
      delingerFor: db.prepare(
        'select bruker_id from kartarkivdeling where kart_id = ? order by gitt, rowid',
      ),
      del: db.prepare(
        'insert into kartarkivdeling (kart_id, bruker_id, gitt) values (?, ?, ?) on conflict do nothing',
      ),
      taDeling: db.prepare('delete from kartarkivdeling where kart_id = ? and bruker_id = ?'),
      taAlleFra: db.prepare('delete from kartarkivdeling where bruker_id = ?'),
      taDelinger: db.prepare('delete from kartarkivdeling where kart_id = ?'),
      løsUtsnitt: db.prepare('update kartarkiv set utsnitt_av = null where utsnitt_av = ?'),
    }
  }

  /** Kartene som er ferdig lastet opp, etter navnet. */
  liste(): Arkivkart[] {
    const delt = new Map<string, string[]>()
    for (const rad of this.#stmt.delinger.all() as { kart_id: string; bruker_id: string }[]) {
      delt.set(rad.kart_id, [...(delt.get(rad.kart_id) ?? []), rad.bruker_id])
    }
    return (this.#stmt.liste.all() as Record<string, unknown>[]).map((rad) =>
      medDeling(tilKart(rad), delt.get(String(rad.id)) ?? []),
    )
  }

  /** Kartet, også et som ikke er ferdig lastet opp. */
  finn(id: string): (Arkivkart & { klar: boolean }) | null {
    const rad = this.#stmt.finn.get(id) as Record<string, unknown> | undefined
    if (!rad) return null
    const delt = (this.#stmt.delingerFor.all(id) as { bruker_id: string }[]).map((r) => r.bruker_id)
    return { ...medDeling(tilKart(rad), delt), klar: rad.klar === 1 }
  }

  /** Gir en bruker akkurat dette kartet, uavhengig av hvem det ellers er synlig for. */
  del(id: string, brukerId: string) {
    this.#stmt.del.run(id, brukerId, this.#nå())
  }

  /** Tar kartet fra en bruker som har fått det med `del`. */
  taDeling(id: string, brukerId: string) {
    this.#stmt.taDeling.run(id, brukerId)
  }

  /** Tar alle kartene fra en bruker som fjernes. */
  taAlleFra(brukerId: string) {
    this.#stmt.taAlleFra.run(brukerId)
  }

  /** Lager raden. Kartet vises ikke før `klar` er kalt. */
  opprett(felt: {
    navn: string
    filnavn: string
    beskrivelse: string
    synlig: Kartsynlighet
    /** Bruker-id-en, når `synlig` er `privat`. */
    privatFor?: string | null
    lagtTilAv: string | null
    kartinfo: Kartinfo | null
    omriss: Omriss | null
    utsnittAv?: string | null
    annenEier?: boolean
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
      felt.annenEier || felt.bruksavtale ? 1 : 0,
      felt.bruksavtale ? 1 : 0,
      felt.merknader ?? '',
      felt.norm ?? null,
      felt.normAnnet ?? '',
      felt.målestokk ?? null,
      felt.synlig === 'privat' ? (felt.privatFor ?? null) : null,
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
        | 'privatFor'
        | 'kartinfo'
        | 'omriss'
        | 'utsnittAv'
        | 'annenEier'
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
    // Uten en annen eier er det ingen avtale å ha.
    if (felt.annenEier === false) ny.bruksavtale = false
    this.#stmt.endre.run(
      ny.navn,
      ny.filnavn,
      ny.beskrivelse,
      ny.synlig,
      ny.kartinfo ? JSON.stringify(ny.kartinfo) : null,
      ny.omriss ? JSON.stringify(ny.omriss) : null,
      ny.utsnittAv,
      ny.annenEier || ny.bruksavtale ? 1 : 0,
      ny.bruksavtale ? 1 : 0,
      ny.merknader,
      ny.norm,
      ny.normAnnet,
      ny.målestokk,
      ny.grunneiere.length ? JSON.stringify(ny.grunneiere) : null,
      ny.synlig === 'privat' ? ny.privatFor : null,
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
    omriss: Omriss | null,
    fraFila: { målestokk?: number | null; norm?: Arkivnorm | null } = {},
  ) {
    this.#stmt.nyFil.run(
      størrelse,
      filnavn,
      omriss ? JSON.stringify(omriss) : null,
      fraFila.målestokk ?? null,
      fraFila.norm ?? null,
      id,
    )
  }

  /** Tar kartet ut. Utsnittene av det står videre, uten å peke på det. */
  slett(id: string): boolean {
    this.#stmt.løsUtsnitt.run(id)
    this.#stmt.taDelinger.run(id)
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

function medDeling(kart: Arkivkart, delt: string[]): Arkivkart {
  return delt.length > 0 ? { ...kart, deltMed: delt } : kart
}

function tilKart(rad: Record<string, unknown>): Arkivkart {
  return {
    id: String(rad.id),
    navn: String(rad.navn),
    filnavn: String(rad.filnavn),
    beskrivelse: String(rad.beskrivelse ?? ''),
    størrelse: Number(rad.storrelse ?? 0),
    // Et privat kart uten eier (skal ikke skje) er for administratorene.
    synlig:
      rad.synlig === 'alle'
        ? 'alle'
        : rad.synlig === 'privat' && typeof rad.privat_for === 'string' && rad.privat_for
          ? 'privat'
          : 'admin',
    privatFor:
      rad.synlig === 'privat' && typeof rad.privat_for === 'string' && rad.privat_for
        ? rad.privat_for
        : null,
    lagtTil: Number(rad.lagt_til),
    lagtTilAv: typeof rad.lagt_til_av === 'string' ? rad.lagt_til_av : null,
    // Om arbeidet trykkes på arket, velger hvert løp selv, se `utenArkvalg`.
    kartinfo: utenArkvalg(lesJsonfelt(rad.kartinfo) as Kartinfo | null),
    omriss: lesOmriss(lesJsonfelt(rad.omriss)),
    utsnittAv: typeof rad.utsnitt_av === 'string' && rad.utsnitt_av ? rad.utsnitt_av : null,
    annenEier: rad.annen_eier === 1 || rad.bruksavtale === 1,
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
