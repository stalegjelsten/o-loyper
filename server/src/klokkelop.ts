import { randomInt, randomUUID } from 'node:crypto'
import type { DatabaseSync, StatementSync } from 'node:sqlite'
import {
  brikkeradFor,
  type Brikkehenting,
  dragpasseringer,
  erOffentlig,
  grunnløype,
  klasseI,
  type Klokkeløp,
  lesLøpsløype,
  type Løpsendring,
  type Løpsløype,
  type Løpsmelding,
  type Løpsresultat,
  løypefelt,
  medFunnet,
  type Sporfunn,
  lesTildeling,
  type Tildelt,
  lesOpplasting,
  type Nyttløp,
  type Opplasting,
  stemplingsposter,
  visesFra,
} from '../../src/lib/klokkelop.ts'
import type { Klokkekart } from '../../src/lib/klokkekart.ts'
import {
  type Bibliotekinfo,
  type Bibliotekvalg,
  erÅpent,
  iBiblioteket,
  lesBibliotekinfo,
} from '../../src/lib/bibliotek.ts'
import type { Passeringer } from '../../src/lib/lopsspor.ts'
import { iLøype, medRettelse, posterettelse, type Resultatendring, type Rettelse } from '../../src/lib/resultatretting.ts'
import { lesSporet, stemple, stempleGafling, type Stempling } from '../../src/lib/stempling.ts'
import type { Sporpunkt } from '../../src/lib/sporfil.ts'

/**
 * Klokkeløpene, se `src/lib/klokkelop.ts`.
 *
 * Koden står i klartekst, som gjestelenkene: verten skal kunne lese den av i
 * dialogen igjen. Den slipper ikke inn i arrangementet, bare til løypene i
 * løpet og til å melde resultater i det. Løpet slettes med arrangementet.
 */

const SKJEMA = `
create table if not exists klokkelop (
  id         text primary key,
  event_id   text not null references events (id) on delete cascade,
  kode       text unique not null,
  tittel     text not null,
  radius     integer not null,
  -- [Løpsløype], se src/lib/klokkelop.ts.
  loyper     text not null,
  opprettet  integer not null,
  utloper    integer not null,
  -- 1: «Vis vei» og kartet på klokka, med strekkene merket.
  hjelp      integer not null default 1
);

create index if not exists klokkelop_by_event on klokkelop (event_id);

create table if not exists klokkelop_resultat (
  id        text not null,
  lop_id    text not null references klokkelop (id) on delete cascade,
  payload   text not null,
  oppdatert integer not null,
  -- Det som er funnet i sporet, et Sporfunn, se finnISporet. payload er det
  -- klokka sendte, urørt. null: sporet er ikke sjekket.
  funnet    text,
  -- Måten sporet er lest på (LESEMÅTE). null: før den ble talt.
  lest      integer,
  primary key (lop_id, id)
);

create index if not exists klokkelop_resultat_by_lop on klokkelop_resultat (lop_id);

-- Rekkefølgen løypene står i på klokka til en løper som er tildelt en gafling:
-- { mine, liste }, der liste er plassene i loyper. Satt når klokka kobler seg til, og står så lenge nøkkelen
-- den fikk da, brukes: klokka kjenner løypa på plassen i lista.
create table if not exists klokkelop_rekkefolge (
  lop_id text not null references klokkelop (id) on delete cascade,
  loper  text not null,
  liste  text not null,
  primary key (lop_id, loper)
);

-- Det verten har rettet i et resultat, en Rettelse, se rett. For seg, så det står
-- når klokka sender mer eller brikketidene hentes på nytt.
create table if not exists klokkelop_rettelse (
  lop_id   text not null references klokkelop (id) on delete cascade,
  id       text not null,
  rettelse text not null,
  primary key (lop_id, id)
);

-- Resultatene fra klokker som er slettet, bare id-en: klokka kan ha mer å sende.
create table if not exists klokkelop_slettet (
  lop_id text not null references klokkelop (id) on delete cascade,
  id     text not null,
  primary key (lop_id, id)
);
`

/** Resultatene med det som hører til hvert av dem (`Resultatrad`). */
const LES_RESULTAT = `select r.lop_id, r.id, r.payload, r.funnet, k.rettelse from klokkelop_resultat r
  left join klokkelop_rettelse k on k.lop_id = r.lop_id and k.id = r.id`

/**
 * Måten resultatene leses av sporet på (`lib/stempling.ts`, `lib/dragpause.ts`).
 * Høynes når den endres, så leser serveren sporene igjen når den starter.
 */
const LESEMÅTE = 2

/** Et løp med arrangementet det hører til. */
export interface LagretKlokkeløp extends Klokkeløp {
  eventId: string
}

export class Klokkeløplager {
  #nå: () => number
  #stmt: Record<
    | 'påKode'
    | 'påId'
    | 'liste'
    | 'opprett'
    | 'slett'
    | 'resultater'
    | 'resultat'
    | 'skrivResultat'
    | 'skrivPayload'
    | 'skrivFunnet'
    | 'merkLest'
    | 'ikkeSjekket'
    | 'tildeling'
    | 'løyper'
    | 'rettelse'
    | 'skrivRettelse'
    | 'slettRettelse'
    | 'merkSlettet'
    | 'erSlettet'
    | 'rekkefølge'
    | 'skrivRekkefølge'
    | 'felt'
    | 'visning'
    | 'opplasting'
    | 'offentlig'
    | 'filer'
    | 'alle'
    | 'eventorId'
    | 'brikketider'
    | 'bibliotek'
    | 'slettBrikke'
    | 'fraKlokka'
    | 'alleResultater'
    | 'slettResultat',
    StatementSync
  >

  #db: DatabaseSync

  constructor(db: DatabaseSync, oppsett: { nå?: () => number } = {}) {
    this.#db = db
    this.#nå = oppsett.nå ?? Date.now
    db.exec(SKJEMA)
    // Løp fra før hjelpen fantes.
    const kolonner = db.prepare('pragma table_info(klokkelop)').all() as { name: string }[]
    if (!kolonner.some((k) => k.name === 'hjelp')) {
      db.exec('alter table klokkelop add column hjelp integer not null default 1')
    }
    if (!kolonner.some((k) => k.name === 'visning_fra')) {
      db.exec('alter table klokkelop add column visning_fra integer')
    }
    if (!kolonner.some((k) => k.name === 'opplasting')) {
      db.exec('alter table klokkelop add column opplasting text')
    }
    if (!kolonner.some((k) => k.name === 'offentlig')) {
      db.exec('alter table klokkelop add column offentlig integer')
    }
    // Brikketidene fra Eventor: løpet der, og sist de ble hentet.
    if (!kolonner.some((k) => k.name === 'eventor_id')) {
      db.exec('alter table klokkelop add column eventor_id text')
    }
    if (!kolonner.some((k) => k.name === 'brikketider')) {
      db.exec('alter table klokkelop add column brikketider text')
    }
    // Treningsbiblioteket, se src/lib/bibliotek.ts: Bibliotekinfo som JSON.
    if (!kolonner.some((k) => k.name === 'bibliotek')) {
      db.exec('alter table klokkelop add column bibliotek text')
    }
    // Gaflingene tildelt på forhånd, [Tildelt] som JSON.
    if (!kolonner.some((k) => k.name === 'tildeling')) {
      db.exec('alter table klokkelop add column tildeling text')
    }
    // Tidligere hadde klokkelop_resultat primærnøkkel bare på `id`, som fikk
    // brikketider fra Eventor (eventor-<personId>) til å kollidere på tvers av løp.
    const resKol = db.prepare('pragma table_info(klokkelop_resultat)').all() as {
      name: string
      pk: number
    }[]
    const harSammensattPk =
      resKol.some((k) => k.name === 'lop_id' && k.pk > 0) &&
      resKol.some((k) => k.name === 'id' && k.pk > 0)
    if (!harSammensattPk) {
      db.exec(`
        begin;
        create table klokkelop_resultat_ny (
          id        text not null,
          lop_id    text not null references klokkelop (id) on delete cascade,
          payload   text not null,
          oppdatert integer not null,
          primary key (lop_id, id)
        );
        insert into klokkelop_resultat_ny (id, lop_id, payload, oppdatert)
          select id, lop_id, payload, oppdatert from klokkelop_resultat;
        drop table klokkelop_resultat;
        alter table klokkelop_resultat_ny rename to klokkelop_resultat;
        create index if not exists klokkelop_resultat_by_lop on klokkelop_resultat (lop_id);
        commit;
      `)
    }
    const nåKol = db.prepare('pragma table_info(klokkelop_resultat)').all() as { name: string }[]
    if (!nåKol.some((k) => k.name === 'funnet')) {
      db.exec('alter table klokkelop_resultat add column funnet text')
    }
    if (!nåKol.some((k) => k.name === 'lest')) {
      db.exec('alter table klokkelop_resultat add column lest integer')
    }
    this.#stmt = {
      // Et løp i et arrangement som ligger i papirkurven, finnes ikke.
      påKode: db.prepare(
        'select * from klokkelop where kode = ? and event_id in (select id from events where slettet is null)',
      ),
      påId: db.prepare(
        'select * from klokkelop where id = ? and event_id in (select id from events where slettet is null)',
      ),
      liste: db.prepare('select * from klokkelop where event_id = ? order by opprettet desc'),
      opprett: db.prepare(
        `insert into klokkelop (id, event_id, kode, tittel, radius, loyper, opprettet, utloper, hjelp, visning_fra, opplasting, offentlig)
         values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ),
      slett: db.prepare('delete from klokkelop where id = ? and event_id = ?'),
      resultater: db.prepare(`${LES_RESULTAT} where r.lop_id = ? order by r.oppdatert`),
      resultat: db.prepare(`${LES_RESULTAT} where r.lop_id = ? and r.id = ?`),
      rettelse: db.prepare('select rettelse from klokkelop_rettelse where lop_id = ? and id = ?'),
      skrivRettelse: db.prepare(
        'insert or replace into klokkelop_rettelse (lop_id, id, rettelse) values (?, ?, ?)',
      ),
      slettRettelse: db.prepare('delete from klokkelop_rettelse where lop_id = ? and id = ?'),
      merkSlettet: db.prepare('insert or ignore into klokkelop_slettet (lop_id, id) values (?, ?)'),
      erSlettet: db.prepare('select 1 from klokkelop_slettet where lop_id = ? and id = ?'),
      skrivResultat: db.prepare(
        `insert into klokkelop_resultat (id, lop_id, payload, oppdatert) values (?, ?, ?, ?)
         on conflict (lop_id, id) do update set payload = excluded.payload, oppdatert = excluded.oppdatert, funnet = null`,
      ),
      skrivPayload: db.prepare('update klokkelop_resultat set payload = ? where lop_id = ? and id = ?'),
      skrivFunnet: db.prepare('update klokkelop_resultat set funnet = ? where lop_id = ? and id = ?'),
      merkLest: db.prepare('update klokkelop_resultat set lest = ? where lop_id = ? and id = ?'),
      ikkeSjekket: db.prepare(
        `select lop_id, id from klokkelop_resultat
         where id not like 'eventor-%' and ((funnet is null and id not like 'fil-%') or coalesce(lest, 0) < ?)`,
      ),
      tildeling: db.prepare('update klokkelop set tildeling = ? where id = ? and event_id = ?'),
      løyper: db.prepare('update klokkelop set loyper = ? where id = ? and event_id = ?'),
      rekkefølge: db.prepare('select liste from klokkelop_rekkefolge where lop_id = ? and loper = ?'),
      skrivRekkefølge: db.prepare(
        'insert or replace into klokkelop_rekkefolge (lop_id, loper, liste) values (?, ?, ?)',
      ),
      felt: db.prepare(
        `update klokkelop set tittel = coalesce(?, tittel), radius = coalesce(?, radius),
           utloper = coalesce(?, utloper), hjelp = coalesce(?, hjelp)
         where id = ? and event_id = ?`,
      ),
      visning: db.prepare('update klokkelop set visning_fra = ? where id = ? and event_id = ?'),
      opplasting: db.prepare('update klokkelop set opplasting = ? where id = ? and event_id = ?'),
      offentlig: db.prepare('update klokkelop set offentlig = ? where id = ? and event_id = ?'),
      eventorId: db.prepare('update klokkelop set eventor_id = ? where id = ? and event_id = ?'),
      brikketider: db.prepare('update klokkelop set brikketider = ? where id = ?'),
      // Et løp i biblioteket er bare for innloggede; tas det ut, står valget.
      bibliotek: db.prepare(
        'update klokkelop set bibliotek = ?, offentlig = case when ? is null then offentlig else 0 end where id = ? and event_id = ?',
      ),
      slettBrikke: db.prepare(`delete from klokkelop_resultat where lop_id = ? and id like 'eventor-%'`),
      alle: db.prepare(
        `select k.*, (select count(*) from klokkelop_resultat r where r.lop_id = k.id) as antall,
           (select min(json_extract(r.payload, '$.start')) from klokkelop_resultat r
             where r.lop_id = k.id and json_extract(r.payload, '$.start') * 1000 >= k.opprettet) as forste
         from klokkelop k where k.event_id in (select id from events where slettet is null)
         order by k.opprettet desc`,
      ),
      filer: db.prepare(
        `select count(*) as n from klokkelop_resultat where lop_id = ? and id like 'fil-%'`,
      ),
      alleResultater: db.prepare(LES_RESULTAT),
      slettResultat: db.prepare('delete from klokkelop_resultat where id = ? and lop_id = ?'),
      fraKlokka: db.prepare(
        `select count(*) as n from klokkelop_resultat
         where lop_id = ? and id not like 'fil-%' and id not like 'eventor-%'`,
      ),
    }
  }

  /**
   * Alle løpene på serveren, i alle arrangementene, det nyeste først, med
   * antall resultater og når den første startet etter at løpet ble laget
   * (sekunder, `null` når ingen har): løpsarkivet (`/lop`).
   */
  alle(): (LagretKlokkeløp & { antall: number; første: number | null })[] {
    return (this.#stmt.alle.all() as Record<string, unknown>[]).map((rad) => ({
      ...tilLøp(rad),
      antall: Number(rad.antall),
      første: rad.forste === null ? null : Number(rad.forste),
    }))
  }

  /** Om koden er i bruk av et løp, utløpt eller ikke. */
  harKode(kode: string): boolean {
    return this.#stmt.påKode.get(kode) !== undefined
  }

  /**
   * Løpet koden gjelder, så lenge det er åpent. `null` for en ukjent kode
   * og for et løp som er over.
   */
  åpentMedKode(kode: string): LagretKlokkeløp | null {
    if (!/^\d{6}$/.test(kode)) return null
    const rad = this.#stmt.påKode.get(kode) as Record<string, unknown> | undefined
    if (!rad) return null
    const løp = tilLøp(rad)
    return erÅpent(løp, this.#nå()) ? løp : null
  }

  /** Løpet med koden, også når det er over: resultatene står. */
  medKode(kode: string): LagretKlokkeløp | null {
    if (!/^\d{6}$/.test(kode)) return null
    const rad = this.#stmt.påKode.get(kode) as Record<string, unknown> | undefined
    return rad ? tilLøp(rad) : null
  }

  finn(id: string): LagretKlokkeløp | null {
    const rad = this.#stmt.påId.get(id) as Record<string, unknown> | undefined
    return rad ? tilLøp(rad) : null
  }

  liste(eventId: string): (Klokkeløp & { resultater: Løpsresultat[] })[] {
    return (this.#stmt.liste.all(eventId) as Record<string, unknown>[]).map((rad) => {
      const { eventId: _e, ...løp } = tilLøp(rad)
      return { ...løp, resultater: this.resultater(løp.id) }
    })
  }

  /** `opptatt` sier om en kode alt er gitt bort andre steder (klokkekodene). */
  opprett(eventId: string, felt: Nyttløp, opptatt: (kode: string) => boolean): Klokkeløp {
    let kode: string
    do {
      kode = String(randomInt(0, 1_000_000)).padStart(6, '0')
    } while (this.harKode(kode) || opptatt(kode))
    const id = randomUUID()
    const nå = this.#nå()
    const utløper = nå + felt.dager * 24 * 60 * 60 * 1000
    this.#stmt.opprett.run(
      id,
      eventId,
      kode,
      felt.tittel,
      felt.radius,
      JSON.stringify(felt.løyper),
      nå,
      utløper,
      felt.hjelp ? 1 : 0,
      felt.visningFra,
      felt.opplasting,
      felt.offentlig ? 1 : 0,
    )
    const { eventId: _e, ...løp } = this.finn(id) as LagretKlokkeløp
    return løp
  }

  slett(eventId: string, id: string): boolean {
    return this.#stmt.slett.run(id, eventId).changes > 0
  }

  /**
   * Endrer navnet, radiusen, når koden går ut og om løperne får hjelp på klokka.
   * Med en ny radius må resultatene leses om igjen (`regnOm`).
   */
  settFelt(eventId: string, id: string, { tittel, radius, utløper, hjelp }: Løpsendring): Klokkeløp | null {
    const h = hjelp === undefined ? null : hjelp ? 1 : 0
    if (this.#stmt.felt.run(tittel ?? null, radius ?? null, utløper ?? null, h, id, eventId).changes === 0) return null
    const { eventId: _e, ...løp } = this.finn(id) as LagretKlokkeløp
    return løp
  }

  /** Flytter tidspunktet kartet og sporene kan ses fra. `null`: når koden utløper. */
  settVisningFra(eventId: string, id: string, visningFra: number | null): Klokkeløp | null {
    if (this.#stmt.visning.run(visningFra, id, eventId).changes === 0) return null
    const { eventId: _e, ...løp } = this.finn(id) as LagretKlokkeløp
    return løp
  }

  /** Hvem som kan laste opp spor på resultatsida. */
  settOpplasting(eventId: string, id: string, opplasting: Opplasting): Klokkeløp | null {
    if (this.#stmt.opplasting.run(opplasting, id, eventId).changes === 0) return null
    const { eventId: _e, ...løp } = this.finn(id) as LagretKlokkeløp
    return løp
  }

  /** Om resultatene og sporene er åpne for alle. */
  settOffentlig(eventId: string, id: string, offentlig: boolean): Klokkeløp | null {
    if (this.#stmt.offentlig.run(offentlig ? 1 : 0, id, eventId).changes === 0) return null
    const { eventId: _e, ...løp } = this.finn(id) as LagretKlokkeløp
    return løp
  }

  /** Løypene med poster som er flyttet (`medFlyttedePoster`): de samme, i samme rekkefølge. */
  settLøyper(eventId: string, id: string, løyper: Løpsløype[]): Klokkeløp | null {
    if (this.#stmt.løyper.run(JSON.stringify(løyper), id, eventId).changes === 0) return null
    const { eventId: _e, ...løp } = this.finn(id) as LagretKlokkeløp
    return løp
  }

  /**
   * Leser sporene til resultatene i løpet på nytt, når postene er flyttet eller
   * radiusen er ny: postene klokka stemplet, flyttes dit sporet var nærmest dem
   * nå, og poster den ikke stemplet, kan finnes. Tidene fra en fil er bare
   * regnet av sporet, og regnes om.
   */
  regnOm(løpId: string, sporet: (resultat: string) => Sporpunkt[] | null): void {
    const løp = this.finn(løpId)
    if (!løp) return
    for (const { id } of this.resultater(løpId)) this.lesSporetIgjen(løpId, id, () => sporet(id))
  }

  /** `regnOm` for ett resultat. Et uten spor, og brikketidene fra Eventor, står. */
  lesSporetIgjen(løpId: string, id: string, sporet: () => Sporpunkt[] | null): void {
    const løp = this.finn(løpId)
    // Fra det som er lagret, så rettelsene ikke skrives inn i det.
    const r = løp ? this.#fraKlokka(løpId, id) : null
    if (!løp || !r) return
    if (!r.kilde) {
      this.finnISporet(løpId, id, sporet)
      return
    }
    const løype = r.kilde === 'fil' ? løp.løyper.find((l) => l.id === r.løype) : undefined
    const punkter = løype ? sporet() : null
    if (!løype || !punkter) return
    const varianter = r.løypeSatt ? [løype] : løp.løyper.filter((l) => grunnløype(l) === grunnløype(løype))
    const funnet = stempleGafling(varianter, løp.radius, punkter)
    if (!funnet) return
    const { fraSpor: _f, avgang: _a, ...rest } = r
    const ny: Løpsresultat = { ...rest, ...løypefelt(funnet.løype), ...fraStempling(funnet.stempling) }
    this.#stmt.skrivPayload.run(JSON.stringify(ny), løpId, id)
    this.#stmt.merkLest.run(LESEMÅTE, løpId, id)
  }

  /** Hvilken gafling hver løper skal ha. Klokkene får den når de kobler seg til. */
  settTildeling(eventId: string, id: string, tildeling: Tildelt[]): Klokkeløp | null {
    const json = tildeling.length > 0 ? JSON.stringify(tildeling) : null
    if (this.#stmt.tildeling.run(json, id, eventId).changes === 0) return null
    const { eventId: _e, ...løp } = this.finn(id) as LagretKlokkeløp
    return løp
  }

  /** Fjerner løperen fra tildelingen i løpet (`/api/personvern`). Hvor mange som ble borte. */
  slettTildelt(løpId: string, navn: string): number {
    const løp = this.finn(løpId)
    if (!løp?.tildeling) return 0
    const igjen = løp.tildeling.filter((t) => t.navn !== navn)
    if (igjen.length === løp.tildeling.length) return 0
    this.settTildeling(løp.eventId, løpId, igjen)
    return løp.tildeling.length - igjen.length
  }

  /** Rekkefølgen løypene står i på klokka til løperen, se `rekkefølgeFor`. */
  settRekkefølge(løpId: string, løper: string, rekkefølge: { mine: number; liste: number[] }): void {
    this.#stmt.skrivRekkefølge.run(løpId, løper, JSON.stringify(rekkefølge))
  }

  /**
   * Løpet slik klokka til løperen har det: med løypene i den rekkefølgen den
   * fikk dem. Alt klokka sier om «løype n», gjelder denne lista. De første
   * `mine` er gaflingene løperen er tildelt.
   */
  påKlokka<T extends Klokkeløp>(løp: T, løper: string): T & { mine?: number } {
    const rad = this.#stmt.rekkefølge.get(løp.id, løper) as { liste: string } | undefined
    if (!rad) return løp
    try {
      const { mine, liste } = JSON.parse(rad.liste) as { mine: number; liste: number[] }
      const løyper = liste.flatMap((n) => løp.løyper[n] ?? [])
      return løyper.length === løp.løyper.length ? { ...løp, løyper, mine } : løp
    } catch {
      return løp
    }
  }

  /**
   * Legger løpet i treningsbiblioteket, eller endrer beskrivelsen og
   * sluttdatoen (`{ beskrivelse, til? }`; uten `til` står den som var), eller
   * tar det ut (`null`). Tidspunktet det ble lagt ut, står når det endres.
   */
  settBibliotek(eventId: string, id: string, valg: Bibliotekvalg | null): Klokkeløp | null {
    const før = this.finn(id)
    if (!før || før.eventId !== eventId) return null
    const til = valg?.til !== undefined ? valg.til : (før.bibliotek?.til ?? null)
    const info: Bibliotekinfo | null = valg
      ? { beskrivelse: valg.beskrivelse, lagtUt: før.bibliotek?.lagtUt ?? this.#nå(), til }
      : null
    const json = info ? JSON.stringify(info) : null
    if (this.#stmt.bibliotek.run(json, json, id, eventId).changes === 0) return null
    const { eventId: _e, ...løp } = this.finn(id) as LagretKlokkeløp
    return løp
  }

  /**
   * Løpene som står i treningsbiblioteket nå (sluttdatoen er ikke passert),
   * med antall resultater, det nyeste først.
   */
  bibliotek(): (LagretKlokkeløp & { antall: number; bibliotek: Bibliotekinfo })[] {
    const nå = this.#nå()
    return this.alle()
      .filter((l): l is LagretKlokkeløp & { antall: number; første: number | null; bibliotek: Bibliotekinfo } =>
        iBiblioteket(l.bibliotek, nå),
      )
      .sort((a, b) => b.bibliotek.lagtUt - a.bibliotek.lagtUt)
  }

  /** Løpet i Eventor brikketidene hentes fra. `null`: det som er koblet i arrangørsystemet. */
  settEventorId(eventId: string, id: string, eventorId: string | null): Klokkeløp | null {
    if (this.#stmt.eventorId.run(eventorId, id, eventId).changes === 0) return null
    const { eventId: _e, ...løp } = this.finn(id) as LagretKlokkeløp
    return løp
  }

  /**
   * Fører brikketidene fra Eventor: de som ble hentet sist, byttes ut med de
   * nye, i én transaksjon. Resultatene fra klokka og filene står urørt.
   */
  settBrikketider(løpId: string, resultater: Løpsresultat[], henting: Brikkehenting): void {
    this.#db.exec('begin')
    try {
      this.#stmt.slettBrikke.run(løpId)
      for (const r of resultater) {
        this.#stmt.skrivResultat.run(r.id, løpId, JSON.stringify(r), r.oppdatert)
      }
      this.#stmt.brikketider.run(JSON.stringify(henting), løpId)
      this.#db.exec('commit')
    } catch (feil) {
      this.#db.exec('rollback')
      throw feil
    }
  }

  /**
   * Gir løperen et nytt navn (fra avspillingen i appen), så resultatsida og
   * avspillingen sier det samme. Står fast mot det klokka sender etterpå.
   */
  giNavn(løpId: string, id: string, navn: string): Løpsresultat | null {
    const før = this.#fraKlokka(løpId, id)
    if (!før) return null
    // Raden fra Eventor skrives på nytt hver gang brikketidene hentes.
    if (før.kilde === 'eventor') {
      this.#settRettelse(løpId, id, { ...this.#rettelse(løpId, id), navn })
      return this.resultat(løpId, id)
    }
    const endret: Løpsresultat = { ...før, navn, navnSatt: true }
    this.#stmt.skrivPayload.run(JSON.stringify(endret), løpId, id)
    return this.resultat(løpId, id)
  }

  /**
   * Leser sporet til resultatet (`lesSporet`): når løperen var nærmest postene
   * klokka stemplet, postene den ikke stemplet, når hvert drag begynte, og
   * gaflingen løperen løp. Det huskes ved siden av
   * det klokka sendte. Kalles når løpet er ferdig og hver gang mer av sporet
   * kommer. Det klokka sender, er urørt: sender den resultatet på nytt,
   * regnes dette om igjen.
   */
  finnISporet(løpId: string, id: string, sporet: () => Sporpunkt[] | null): void {
    const fraKlokka = this.#fraKlokka(løpId, id)
    if (!fraKlokka || fraKlokka.kilde) return
    const løp = this.finn(løpId)
    if (!løp) return
    const rettelse = this.#rettelse(løpId, id)
    // Har verten ført resultatet i en annen løype, leses sporet for den.
    const r = iRettetLøype(fraKlokka, rettelse, løp.løyper)
    const løype = løp.løyper.find((l) => l.id === r.løype)
    if (!r.ferdig || !løype) return
    const punkter = sporet()
    if (!punkter) return
    const varianter = rettelse?.løype ? [løype] : løp.løyper.filter((l) => grunnløype(l) === grunnløype(løype))
    const funn = lesSporet(løype, varianter, løp.radius, punkter, r)
    this.#stmt.skrivFunnet.run(JSON.stringify(funn), løpId, id)
    this.#stmt.merkLest.run(LESEMÅTE, løpId, id)
  }

  /**
   * Resultatene fra klokker der sporet ikke er lest, og alle, også fra filer,
   * som er lest på en eldre måte.
   */
  ikkeSjekket(): { løpId: string; id: string }[] {
    return (this.#stmt.ikkeSjekket.all(LESEMÅTE) as { lop_id: string; id: string }[]).map((rad) => ({
      løpId: rad.lop_id,
      id: rad.id,
    }))
  }

  /** Resultatet slik klokka (eller Eventor) ga det, uten det som er funnet i sporet eller rettet. */
  #fraKlokka(løpId: string, id: string): Løpsresultat | null {
    const rad = this.#stmt.resultat.get(løpId, id) as { payload: string } | undefined
    return rad ? tilResultat({ payload: rad.payload, funnet: null, rettelse: null }, () => []) : null
  }

  #rettelse(løpId: string, id: string): Rettelse | null {
    const rad = this.#stmt.rettelse.get(løpId, id) as { rettelse: string } | undefined
    return rad ? lesRettelse(rad.rettelse) : null
  }

  #settRettelse(løpId: string, id: string, rettelse: Rettelse): void {
    if (Object.values(rettelse).every((v) => v === undefined)) this.#stmt.slettRettelse.run(løpId, id)
    else this.#stmt.skrivRettelse.run(løpId, id, JSON.stringify(rettelse))
  }

  /**
   * Retter et resultat slik verten har bedt om (`Resultatendring`). Med en ny
   * løype leses sporet på nytt for den, og rettelsene av klassen og postene i
   * den gamle faller bort. `null` når resultatet, løypa eller klassen ikke finnes.
   */
  rett(
    løpId: string,
    id: string,
    endring: Resultatendring,
    sporet: () => Sporpunkt[] | null,
  ): Løpsresultat | null {
    const løp = this.finn(løpId)
    const nå = this.resultat(løpId, id)
    const fraKlokka = this.#fraKlokka(løpId, id)
    if (!løp || !nå || !fraKlokka) return null
    const nyLøype = endring.løype !== undefined && endring.løype !== nå.løype
    const løype = løp.løyper.find((l) => l.id === (endring.løype ?? nå.løype))
    if (!løype) return null
    if (endring.klasse && !(løype.klasser ?? []).includes(endring.klasse)) return null
    if (endring.navn && endring.navn !== nå.navn) this.giNavn(løpId, id, endring.navn)
    let rettelse: Rettelse = this.#rettelse(løpId, id) ?? {}
    if (endring.nullstill) rettelse = {}
    if (nyLøype) {
      rettelse = { navn: rettelse.navn }
      if (fraKlokka.kilde === 'fil') {
        // Tidene fra en fil er regnet av sporet, og regnes om for den nye løypa.
        const punkter = sporet()
        const stempling = punkter ? stemple(løype, løp.radius, punkter) : null
        const { fraSpor: _f, avgang: _a, klasse: _k, gafling: _g, ...rest } = fraKlokka
        const klasse = klasseI(løype, fraKlokka.klasse)
        const ny: Løpsresultat = stempling
          ? { ...rest, ...løypefelt(løype), ...(klasse ? { klasse } : {}), ...fraStempling(stempling) }
          : iLøype(fraKlokka, løp.løyper.find((l) => l.id === fraKlokka.løype), løype)
        this.#stmt.skrivPayload.run(JSON.stringify({ ...ny, løypeSatt: true }), løpId, id)
      } else if (løype.id !== fraKlokka.løype || nå.valgtGafling) {
        // Også løypa på klokka må settes, når sporet ellers gir en annen gafling.
        rettelse.løype = løype.id
      }
    }
    if (endring.klasse !== undefined) rettelse.klasse = endring.klasse
    this.#settRettelse(løpId, id, rettelse)
    if (nyLøype || endring.nullstill) {
      this.#stmt.skrivFunnet.run(null, løpId, id)
      this.finnISporet(løpId, id, sporet)
    }
    if (endring.tider && !nyLøype) {
      this.#settRettelse(løpId, id, { ...rettelse, poster: undefined })
      const uten = this.resultat(løpId, id)
      if (uten && uten.tider.length === endring.tider.length) {
        const poster = posterettelse(uten, endring.tider, endring.godkjent ?? [])
        this.#settRettelse(løpId, id, { ...rettelse, poster })
      } else this.#settRettelse(løpId, id, rettelse)
    }
    return this.resultat(løpId, id)
  }

  /** Om resultatet er slettet: det klokka sender etterpå, tas ikke imot. */
  erSlettet(løpId: string, id: string): boolean {
    return this.#stmt.erSlettet.get(løpId, id) !== undefined
  }

  /** Ett resultat i løpet, eller `null`. */
  resultat(løpId: string, id: string): Løpsresultat | null {
    const rad = this.#stmt.resultat.get(løpId, id) as Resultatrad | undefined
    return rad ? tilResultat(rad, () => this.finn(løpId)?.løyper ?? []) : null
  }

  /**
   * Når løperen var ved hver post, til strekkanalysen i avspillingen. Har
   * løperen brikketider fra Eventor i samme løype (på navnet), gjelder de:
   * brikka stemplet der løperen faktisk var, også der GPS-en drev.
   */
  passeringer(løpId: string, id: string): Passeringer | null {
    const løp = this.finn(løpId)
    const eget = løp ? this.resultat(løpId, id) : null
    const løype = eget ? løp!.løyper.find((l) => l.id === eget.løype) : undefined
    if (!eget || !løype) return null
    const brikke = eget.kilde === 'eventor' ? null : brikkeradFor(this.resultater(løpId), eget)
    // Brikketidene for en annen gafling enn den klokka hadde, passer ikke til postene her.
    const r = brikke && brikke.start > 0 && brikke.løype === eget.løype ? brikke : eget
    const koder = stemplingsposter(løype).map((p) => (p[3] === 'm' ? 'Mål' : p[0]))
    if (koder.length !== r.tider.length) return null
    const start = r.start * 1000
    return {
      løype: grunnløype(løype),
      løypenavn: løype.navn,
      ...(løype.gafling ? { gafling: løype.gafling.kode } : {}),
      ...(r.klasse ? { klasse: r.klasse } : {}),
      koder,
      tider: [start, ...r.tider.map((t) => (t === null ? null : start + t * 1000))],
      // Når løperen gikk ut på hvert drag, vet bare klokka og sporet, ikke brikka.
      ...dragpasseringer(løype.drag, eget.avgang, eget.start * 1000),
      ...(r === brikke ? { kilde: 'brikke' as const, navn: brikke.navn } : {}),
    }
  }

  /** Om kartet og sporene kan ses av alle med koden nå. */
  kanSes(løp: Klokkeløp): boolean {
    return visesFra(løp) <= this.#nå()
  }

  /** Hvor mange resultater fra opplastede spor løpet har. */
  antallFraFil(løpId: string): number {
    return Number((this.#stmt.filer.get(løpId) as { n: number }).n)
  }

  /** Hvor mange resultater fra klokker løpet har (ikke filer eller brikketider). */
  antallFraKlokka(løpId: string): number {
    return Number((this.#stmt.fraKlokka.get(løpId) as { n: number }).n)
  }

  /**
   * Fører et resultat regnet av et opplastet spor (`lib/stempling.ts`). Hver
   * fil er et forsøk for seg, også fra en som har løpt med klokka.
   */
  meldFraFil(
    løp: Klokkeløp,
    løype: Løpsløype,
    navn: string,
    stempling: Stempling,
    lastetOppAv?: string,
    oppgittKlasse?: string,
  ): Løpsresultat {
    const klasse = klasseI(løype, oppgittKlasse)
    const resultat: Løpsresultat = {
      id: `fil-${randomUUID()}`,
      navn,
      ...løypefelt(løype),
      ...(klasse ? { klasse } : {}),
      ...fraStempling(stempling),
      manuelle: [],
      ferdig: true,
      oppdatert: this.#nå(),
      kilde: 'fil',
      ...(lastetOppAv ? { lastetOppAv } : {}),
    }
    this.#stmt.skrivResultat.run(resultat.id, løp.id, JSON.stringify(resultat), resultat.oppdatert)
    this.#stmt.merkLest.run(LESEMÅTE, løp.id, resultat.id)
    return resultat
  }

  /**
   * Alle resultatene i alle løpene, til innsyn og sletting per løper
   * (`/api/personvern`). Løpene er få, og hvert resultat er lite.
   */
  alleResultater(): { løpId: string; resultat: Løpsresultat }[] {
    const ut: { løpId: string; resultat: Løpsresultat }[] = []
    for (const rad of this.#stmt.alleResultater.all() as unknown as (Resultatrad & { lop_id: string })[]) {
      const resultat = tilResultat(rad, () => this.finn(rad.lop_id)?.løyper ?? [])
      if (resultat) ut.push({ løpId: rad.lop_id, resultat })
    }
    return ut
  }

  /**
   * Sletter ett resultat i løpet, med rettelsene. Sporet til det slettes i
   * `Løpssporlager`. Et resultat fra en klokke kommer ikke tilbake om klokka
   * sender mer; en rad fra Eventor kommer når brikketidene hentes på nytt.
   */
  slettResultat(løpId: string, id: string): boolean {
    const r = this.#fraKlokka(løpId, id)
    if (r && !r.kilde) this.#stmt.merkSlettet.run(løpId, id)
    this.#stmt.slettRettelse.run(løpId, id)
    return Number(this.#stmt.slettResultat.run(id, løpId).changes) > 0
  }

  resultater(løpId: string): Løpsresultat[] {
    let løyper: Løpsløype[] | null = null
    const hent = () => (løyper ??= this.finn(løpId)?.løyper ?? [])
    return (this.#stmt.resultater.all(løpId) as unknown as Resultatrad[]).flatMap((rad) => tilResultat(rad, hent) ?? [])
  }

  /**
   * Fører det klokka melder; `løp` er løpet slik klokka har det (`påKlokka`).
   * Én rad per forsøk: klokka sender hele løpet
   * hver gang, og det siste vinner. Løper noen på nytt med samme kode,
   * teller klokka opp forsøket, og det blir en ny rad.
   */
  meld(løp: Klokkeløp, løper: string, navn: string, melding: Løpsmelding): Løpsresultat | null {
    const løype = løp.løyper[melding.l]
    if (!løype) return null
    const id = resultatId(løper, melding.n)
    const før = this.#stmt.resultat.get(løp.id, id) as { payload: string } | undefined
    const satt = før ? navnSattI(før.payload) : null
    const klasse = klasseI(løype, melding.k)
    const avgang = (melding.a ?? []).filter(([plass]) => løype.drag?.includes(plass))
    const resultat: Løpsresultat = {
      id,
      navn: satt ?? navn,
      ...(satt !== null ? { navnSatt: true } : {}),
      ...(melding.klubb ? { klubb: melding.klubb } : {}),
      ...(melding.eid ? { eventorPerson: melding.eid } : {}),
      ...løypefelt(løype),
      ...(klasse ? { klasse } : {}),
      start: melding.st,
      tider: melding.t,
      manuelle: melding.m,
      hjelp: melding.h,
      ...(avgang.length > 0 ? { avgang } : {}),
      ferdig: melding.f,
      oppdatert: this.#nå(),
    }
    this.#stmt.skrivResultat.run(id, løp.id, JSON.stringify(resultat), resultat.oppdatert)
    return resultat
  }
}

/** Det et spor fra en fil gir et resultat. */
function fraStempling(s: Stempling): Pick<Løpsresultat, 'start' | 'tider' | 'fraSpor' | 'avgang'> {
  return {
    start: s.start,
    tider: s.tider,
    ...(s.utenfor.length > 0 ? { fraSpor: s.utenfor } : {}),
    ...(s.avgang ? { avgang: s.avgang } : {}),
  }
}

interface Resultatrad {
  payload: string
  funnet: string | null
  rettelse: string | null
}

function lesRettelse(rå: string): Rettelse | null {
  try {
    return JSON.parse(rå) as Rettelse
  } catch {
    return null
  }
}

/** Resultatet ført i løypa verten har satt, når det er en annen enn den på klokka. */
function iRettetLøype(r: Løpsresultat, rettelse: Rettelse | null, løyper: readonly Løpsløype[]): Løpsresultat {
  const til = rettelse?.løype && rettelse.løype !== r.løype ? løyper.find((l) => l.id === rettelse.løype) : undefined
  return til ? iLøype(r, løyper.find((l) => l.id === r.løype), til) : r
}

/**
 * Resultatet i en rad: det klokka sendte, i løypa verten har satt, så det som
 * er funnet i sporet, og til slutt resten av rettelsene. `null` for en ødelagt rad.
 */
function tilResultat(rad: Resultatrad, løyper: () => readonly Løpsløype[]): Løpsresultat | null {
  try {
    const rettelse = rad.rettelse ? lesRettelse(rad.rettelse) : null
    let r = JSON.parse(rad.payload) as Løpsresultat
    if (rettelse?.løype) r = iRettetLøype(r, rettelse, løyper())
    if (rad.funnet) r = medFunnet(r, JSON.parse(rad.funnet) as Sporfunn)
    return rettelse ? medRettelse(r, rettelse) : r
  } catch {
    return null
  }
}

/** Navnet i et lagret resultat, når det er gitt i appen; ellers `null`. */
function navnSattI(payload: string): string | null {
  try {
    const r = JSON.parse(payload) as Partial<Løpsresultat>
    return r.navnSatt && typeof r.navn === 'string' ? r.navn : null
  } catch {
    return null
  }
}

/**
 * Id-en til resultatet for et forsøk. Sporet fra klokka (`Løpssporlager`)
 * knyttes til det samme, så de to må regnes likt.
 */
export function resultatId(løper: string, forsøk: number): string {
  return forsøk > 0 ? `${løper}-${forsøk}` : løper
}

function tilLøp(rad: Record<string, unknown>): LagretKlokkeløp {
  let løyper: Løpsløype[] = []
  try {
    const lest = JSON.parse(String(rad.loyper)) as unknown
    if (Array.isArray(lest)) løyper = lest.flatMap((l) => lesLøpsløype(l) ?? [])
  } catch {
    // En ødelagt rad gir ingen løyper, ikke en serverfeil.
  }
  return {
    id: String(rad.id),
    eventId: String(rad.event_id),
    kode: String(rad.kode),
    tittel: String(rad.tittel),
    radius: Number(rad.radius),
    løyper,
    opprettet: Number(rad.opprettet),
    utløper: Number(rad.utloper),
    hjelp: rad.hjelp === undefined ? true : Number(rad.hjelp) !== 0,
    visningFra: rad.visning_fra === null || rad.visning_fra === undefined ? null : Number(rad.visning_fra),
    opplasting: lesOpplasting(rad.opplasting) ?? 'klubb',
    offentlig: rad.offentlig === null || rad.offentlig === undefined ? true : Number(rad.offentlig) !== 0,
    eventorId: typeof rad.eventor_id === 'string' && rad.eventor_id ? rad.eventor_id : null,
    brikketider: lesHenting(rad.brikketider),
    bibliotek: lesBibliotekinfo(rad.bibliotek),
    ...tildelingI(rad.tildeling, løyper),
  }
}

function tildelingI(rå: unknown, løyper: Løpsløype[]): { tildeling?: Tildelt[] } {
  if (typeof rå !== 'string' || !rå) return {}
  try {
    const tildeling = lesTildeling(JSON.parse(rå), løyper)
    return tildeling?.length ? { tildeling } : {}
  } catch {
    return {}
  }
}

function lesHenting(rå: unknown): Brikkehenting | null {
  if (typeof rå !== 'string' || !rå) return null
  try {
    const h = JSON.parse(rå) as Brikkehenting
    return typeof h?.hentet === 'number' && typeof h.eventorId === 'string' ? h : null
  } catch {
    return null
  }
}

// --- Det klokka får ----------------------------------------------------------

/**
 * Lista over løypene klokka viser før løpet: `[navn, antall poster, lengde]`.
 * Målet er ikke en post, heller ikke på oppslaget (`oppslagsløyper`).
 * Postene hentes for den ene løypa som velges, så en klokke med lite minne
 * ikke må holde alle.
 */
export function klokkeløpsoversikt(
  løp: Klokkeløp & { mine?: number },
  instansnavn = 'serveren',
  kart: Klokkekart | null = null,
) {
  return {
    // Kartflisene til arrangementet, når telefonen har tegnet dem og hjelp er
    // skrudd på for løpet: merket, flisenes side og avbildningen fra grader til
    // piksler. Klokker som kan dreie et bilde, viser da o-kartet under «Kart».
    ...(løp.hjelp && kart?.fv && kart.fl ? { k: { fv: kart.fv, fl: kart.fl, g: kart.g } } : {}),
    t: løp.tittel,
    // Tjenesten sporet blir offentlig på, til spørsmålet når løpet startes.
    i: instansnavn,
    // Om løpet er offentlig (1) eller bare for de innloggede (0), så klokka
    // ikke lover mer enn det holder. Uten feltet (eldre server): offentlig.
    o: erOffentlig(løp) ? 1 : 0,
    r: løp.radius,
    // Hjelp på klokka: 1 eller 0, siden klokka leser tall enklest.
    h: løp.hjelp ? 1 : 0,
    // Klassene bak, når løypa har flere: da spør klokka hvilken løperen løper.
    // Gaflingene av en løype står som hver sin løype, den løperen er tildelt først.
    l: løp.løyper.map((l, i) => {
      const navn = i < (løp.mine ?? 0) ? `Din: ${l.navn}` : l.navn
      const rad = [navn, l.poster.filter((p) => p[3] === 'p').length, l.lengde]
      return (l.klasser?.length ?? 0) > 1 ? [...rad, l.klasser] : rad
    }),
  }
}

/**
 * Postene i én løype. En poengløype har med `pg` (poengene, én per post
 * etter starten, som `stemplingsposter`; 0 for målet) og `pr` (makstida i
 * sekunder, trekket per påbegynte minutt og minuttene over makstida før
 * resultatet ikke teller, -1 uten grense): da stempler klokka postene i
 * hvilken som helst rekkefølge. Kort, siden klokkene med minst minne har
 * lite plass til å pakke det ut.
 */
export function klokkeløype(løp: Klokkeløp, indeks: number) {
  const løype = løp.løyper[indeks]
  if (!løype) return null
  const grunn = {
    n: løype.navn,
    r: løp.radius,
    p: løype.poster,
    // En intervalløype: postene (som i `t` i meldingen) der et drag slutter og
    // det neste begynner. Klokka tar tida på pausen der, se `a` i meldingen.
    ...(løype.drag?.length && !løype.poeng ? { d: løype.drag } : {}),
  }
  const regler = løype.poeng
  if (!regler) return grunn
  return { ...grunn, pg: regler.verdier, pr: [regler.makstid, regler.trekk, regler.grense ?? -1] }
}
