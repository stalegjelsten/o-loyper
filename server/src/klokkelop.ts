import { randomInt, randomUUID } from 'node:crypto'
import type { DatabaseSync, StatementSync } from 'node:sqlite'
import {
  brikkeradFor,
  type Brikkehenting,
  erOffentlig,
  klasseI,
  type Klokkeløp,
  lesLøpsløype,
  type Løpsløype,
  type Løpsmelding,
  type Løpsresultat,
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
import type { Stempling } from '../../src/lib/stempling.ts'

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
  primary key (lop_id, id)
);

create index if not exists klokkelop_resultat_by_lop on klokkelop_resultat (lop_id);
`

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
      resultater: db.prepare(
        'select payload from klokkelop_resultat where lop_id = ? order by oppdatert',
      ),
      resultat: db.prepare('select payload from klokkelop_resultat where lop_id = ? and id = ?'),
      skrivResultat: db.prepare(
        `insert into klokkelop_resultat (id, lop_id, payload, oppdatert) values (?, ?, ?, ?)
         on conflict (lop_id, id) do update set payload = excluded.payload, oppdatert = excluded.oppdatert`,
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
        `select k.*, (select count(*) from klokkelop_resultat r where r.lop_id = k.id) as antall
         from klokkelop k where k.event_id in (select id from events where slettet is null)
         order by k.opprettet desc`,
      ),
      filer: db.prepare(
        `select count(*) as n from klokkelop_resultat where lop_id = ? and id like 'fil-%'`,
      ),
      alleResultater: db.prepare('select lop_id, payload from klokkelop_resultat'),
      slettResultat: db.prepare('delete from klokkelop_resultat where id = ? and lop_id = ?'),
      fraKlokka: db.prepare(
        `select count(*) as n from klokkelop_resultat
         where lop_id = ? and id not like 'fil-%' and id not like 'eventor-%'`,
      ),
    }
  }

  /**
   * Alle løpene på serveren, i alle arrangementene, det nyeste først, med
   * antall resultater: løpsarkivet (`/lop` for den som er logget inn).
   */
  alle(): (LagretKlokkeløp & { antall: number })[] {
    return (this.#stmt.alle.all() as Record<string, unknown>[]).map((rad) => ({
      ...tilLøp(rad),
      antall: Number(rad.antall),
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
      .filter((l): l is LagretKlokkeløp & { antall: number; bibliotek: Bibliotekinfo } =>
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
    const før = this.resultat(løpId, id)
    if (!før) return null
    const resultat: Løpsresultat = { ...før, navn, navnSatt: true }
    this.#stmt.skrivResultat.run(id, løpId, JSON.stringify(resultat), før.oppdatert)
    return resultat
  }

  /** Ett resultat i løpet, eller `null`. */
  resultat(løpId: string, id: string): Løpsresultat | null {
    const rad = this.#stmt.resultat.get(løpId, id) as { payload: string } | undefined
    if (!rad) return null
    try {
      return JSON.parse(rad.payload) as Løpsresultat
    } catch {
      return null
    }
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
    const r = brikke && brikke.start > 0 ? brikke : eget
    const koder = stemplingsposter(løype).map((p) => (p[3] === 'm' ? 'Mål' : p[0]))
    if (koder.length !== r.tider.length) return null
    const start = r.start * 1000
    return {
      løype: løype.id,
      løypenavn: løype.navn,
      ...(r.klasse ? { klasse: r.klasse } : {}),
      koder,
      tider: [start, ...r.tider.map((t) => (t === null ? null : start + t * 1000))],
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
    løypeIndeks: number,
    navn: string,
    stempling: Stempling,
    lastetOppAv?: string,
    oppgittKlasse?: string,
  ): Løpsresultat | null {
    const løype = løp.løyper[løypeIndeks]
    if (!løype) return null
    const klasse = klasseI(løype, oppgittKlasse)
    const resultat: Løpsresultat = {
      id: `fil-${randomUUID()}`,
      navn,
      løype: løype.id,
      løypenavn: løype.navn,
      ...(klasse ? { klasse } : {}),
      start: stempling.start,
      tider: stempling.tider,
      manuelle: [],
      ferdig: true,
      oppdatert: this.#nå(),
      kilde: 'fil',
      ...(lastetOppAv ? { lastetOppAv } : {}),
    }
    this.#stmt.skrivResultat.run(resultat.id, løp.id, JSON.stringify(resultat), resultat.oppdatert)
    return resultat
  }

  /**
   * Alle resultatene i alle løpene, til innsyn og sletting per løper
   * (`/api/personvern`). Løpene er få, og hvert resultat er lite.
   */
  alleResultater(): { løpId: string; resultat: Løpsresultat }[] {
    const ut: { løpId: string; resultat: Løpsresultat }[] = []
    for (const rad of this.#stmt.alleResultater.all() as { lop_id: string; payload: string }[]) {
      try {
        ut.push({ løpId: rad.lop_id, resultat: JSON.parse(rad.payload) as Løpsresultat })
      } catch {
        // En ødelagt rad hoppes over.
      }
    }
    return ut
  }

  /** Sletter ett resultat i løpet. Sporet til det slettes i `Løpssporlager`. */
  slettResultat(løpId: string, id: string): boolean {
    return Number(this.#stmt.slettResultat.run(id, løpId).changes) > 0
  }

  resultater(løpId: string): Løpsresultat[] {
    const ut: Løpsresultat[] = []
    for (const rad of this.#stmt.resultater.all(løpId) as { payload: string }[]) {
      try {
        ut.push(JSON.parse(rad.payload) as Løpsresultat)
      } catch {
        // En ødelagt rad hoppes over.
      }
    }
    return ut
  }

  /**
   * Fører det klokka melder. Én rad per forsøk: klokka sender hele løpet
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
    const resultat: Løpsresultat = {
      id,
      navn: satt ?? navn,
      ...(satt !== null ? { navnSatt: true } : {}),
      ...(melding.klubb ? { klubb: melding.klubb } : {}),
      ...(melding.eid ? { eventorPerson: melding.eid } : {}),
      løype: løype.id,
      løypenavn: løype.navn,
      ...(klasse ? { klasse } : {}),
      start: melding.st,
      tider: melding.t,
      manuelle: melding.m,
      hjelp: melding.h,
      ferdig: melding.f,
      oppdatert: this.#nå(),
    }
    this.#stmt.skrivResultat.run(id, løp.id, JSON.stringify(resultat), resultat.oppdatert)
    return resultat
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
 * Postene hentes for den ene løypa som velges, så en klokke med lite minne
 * ikke må holde alle.
 */
export function klokkeløpsoversikt(
  løp: Klokkeløp,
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
    l: løp.løyper.map((l) =>
      (l.klasser?.length ?? 0) > 1
        ? [l.navn, stemplingsposter(l).length, l.lengde, l.klasser]
        : [l.navn, stemplingsposter(l).length, l.lengde],
    ),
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
  const grunn = { n: løype.navn, r: løp.radius, p: løype.poster }
  const regler = løype.poeng
  if (!regler) return grunn
  return { ...grunn, pg: regler.verdier, pr: [regler.makstid, regler.trekk, regler.grense ?? -1] }
}
