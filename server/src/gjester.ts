import { randomUUID } from 'node:crypto'
import type { DatabaseSync, StatementSync } from 'node:sqlite'
import { erGyldigNøkkel, lagDelingsnøkkel } from '../../src/lib/deling.ts'
import {
  type Gjestelenke,
  type Lenkeløype,
  type Lenkemodus,
  lesLenkemodus,
} from '../../src/lib/gjestelenke.ts'

/**
 * Gjestelenkene: lenker til enkelte løyper i et arrangement, se
 * `src/lib/gjestelenke.ts`.
 *
 * Nøkkelen står i klartekst, som arrangementets egen delingsnøkkel: eieren
 * skal kunne kopiere lenka igjen uten å lage en ny. Den gir mindre enn
 * delingsnøkkelen, og kan trekkes tilbake.
 *
 * Kommentarene en gjest skriver, merkes med lenka i en egen tabell. Det er
 * dem — og bare dem — gjesten får se igjen, med svarene laget har gitt.
 */

const SKJEMA = `
create table if not exists gjestelenker (
  id         text primary key,
  event_id   text not null references events (id) on delete cascade,
  nokkel     text unique not null,
  navn       text not null,
  modus      text not null,
  -- [{ id, navn }], se Lenkeløype.
  loyper     text not null,
  opprettet  integer not null,
  sist_brukt integer,
  endret     integer not null
);

create index if not exists gjestelenker_by_event on gjestelenker (event_id);

create table if not exists gjestekommentarer (
  annotation_id text primary key,
  lenke_id      text not null references gjestelenker (id) on delete cascade
);
`

/**
 * Kapselen som slipper en gjest forbi innloggingssida til selve appen. Den
 * bærer nøkkelen, og gir ikke noe mer enn den: API-et leser nøkkelen fra
 * adressen, og appen kan uten den bare lastes.
 */
export const GJEST_COOKIE = 'loypelegging_gjest'

/** `Set-Cookie` for gjestekapselen. 400 dager er taket nettleserne setter. */
export function gjestekapsel(nøkkel: string, sikker: boolean): string {
  return [
    `${GJEST_COOKIE}=${nøkkel}`,
    'Path=/',
    `Max-Age=${400 * 24 * 60 * 60}`,
    'HttpOnly',
    'SameSite=Lax',
    ...(sikker ? ['Secure'] : []),
  ].join('; ')
}

/** Hvor ofte «sist brukt» skrives: ikke for hvert kall i synken. */
const BRUKT_OPPLØSNING_MS = 60 * 60 * 1000

/** En lenke slik serveren trenger den for å slippe gjesten inn. */
export interface LagretGjestelenke extends Gjestelenke {
  eventId: string
  /**
   * Klokkeløpet lenka ble laget for, av «Se sporene» på resultatsida. Den
   * slipper bare inn fra `visesFra(løpet)`, sjekket ved hvert kall, og gir
   * sporene i løpet i tillegg til løypene.
   */
  løpId: string | null
  /** Når navnet, modusen eller løypene sist ble endret. Inngår i merkene. */
  endret: number
}

export class Gjestelager {
  #nå: () => number
  #stmt: Record<
    | 'finn'
    | 'påId'
    | 'liste'
    | 'opprett'
    | 'oppdater'
    | 'slett'
    | 'brukt'
    | 'merk'
    | 'egne'
    | 'forLøp'
    | 'knyttLøp'
    | 'slettForLøp',
    StatementSync
  >
  /** Nøkkel → lenke, for de mange kallene i en synk. Tømmes ved hver endring. */
  #bufret = new Map<string, LagretGjestelenke | null>()

  constructor(db: DatabaseSync, oppsett: { nå?: () => number } = {}) {
    this.#nå = oppsett.nå ?? Date.now
    db.exec(SKJEMA)
    const kolonner = db.prepare('pragma table_info(gjestelenker)').all() as { name: string }[]
    if (!kolonner.some((k) => k.name === 'lop_id')) {
      db.exec('alter table gjestelenker add column lop_id text')
    }
    this.#stmt = {
      finn: db.prepare('select * from gjestelenker where nokkel = ?'),
      påId: db.prepare('select * from gjestelenker where id = ? and event_id = ?'),
      liste: db.prepare('select * from gjestelenker where event_id = ? order by opprettet'),
      opprett: db.prepare(
        `insert into gjestelenker (id, event_id, nokkel, navn, modus, loyper, opprettet, endret)
         values (?, ?, ?, ?, ?, ?, ?, ?)`,
      ),
      oppdater: db.prepare(
        'update gjestelenker set navn = ?, modus = ?, loyper = ?, endret = ? where id = ? and event_id = ?',
      ),
      slett: db.prepare('delete from gjestelenker where id = ? and event_id = ?'),
      brukt: db.prepare('update gjestelenker set sist_brukt = ? where id = ?'),
      merk: db.prepare(
        'insert into gjestekommentarer (annotation_id, lenke_id) values (?, ?) on conflict do nothing',
      ),
      egne: db.prepare('select annotation_id from gjestekommentarer where lenke_id = ?'),
      forLøp: db.prepare('select * from gjestelenker where lop_id = ? and event_id = ?'),
      knyttLøp: db.prepare('update gjestelenker set lop_id = ? where id = ?'),
      slettForLøp: db.prepare('delete from gjestelenker where lop_id = ?'),
    }
  }

  /** Lenka med nøkkelen, eller `null`. */
  finn(nøkkel: string): LagretGjestelenke | null {
    if (!erGyldigNøkkel(nøkkel)) return null
    const bufret = this.#bufret.get(nøkkel)
    if (bufret !== undefined) return bufret
    const rad = this.#stmt.finn.get(nøkkel) as Record<string, unknown> | undefined
    const lenke = rad ? tilLenke(rad) : null
    if (this.#bufret.size > 500) this.#bufret.clear()
    this.#bufret.set(nøkkel, lenke)
    return lenke
  }

  liste(eventId: string): Gjestelenke[] {
    return (this.#stmt.liste.all(eventId) as Record<string, unknown>[]).map((rad) =>
      utenIntern(tilLenke(rad)),
    )
  }

  opprett(
    eventId: string,
    felt: { navn: string; modus: Lenkemodus; løyper: Lenkeløype[] },
  ): Gjestelenke {
    const id = randomUUID()
    const nå = this.#nå()
    this.#stmt.opprett.run(
      id,
      eventId,
      lagDelingsnøkkel(),
      felt.navn,
      felt.modus,
      JSON.stringify(felt.løyper),
      nå,
      nå,
    )
    this.#bufret.clear()
    return utenIntern(tilLenke(this.#stmt.påId.get(id, eventId) as Record<string, unknown>))
  }

  oppdater(
    eventId: string,
    id: string,
    felt: { navn: string; modus: Lenkemodus; løyper: Lenkeløype[] },
  ): Gjestelenke | null {
    const før = this.#stmt.påId.get(id, eventId) as Record<string, unknown> | undefined
    if (!før) return null
    this.#stmt.oppdater.run(
      felt.navn,
      felt.modus,
      JSON.stringify(felt.løyper),
      Math.max(this.#nå(), Number(før.endret) + 1),
      id,
      eventId,
    )
    this.#bufret.clear()
    return utenIntern(tilLenke(this.#stmt.påId.get(id, eventId) as Record<string, unknown>))
  }

  /**
   * Lenka «Se sporene» gir for et klokkeløp: én per løp, laget første gang
   * noen ber om den. Den står i lista til eieren som andre lenker, så eieren
   * kan trekke den tilbake.
   */
  forLøp(eventId: string, løpId: string, felt: { navn: string; løyper: Lenkeløype[] }): LagretGjestelenke {
    const før = this.#stmt.forLøp.get(løpId, eventId) as Record<string, unknown> | undefined
    if (før) return tilLenke(før)
    const ny = this.opprett(eventId, { navn: felt.navn, modus: 'visning', løyper: felt.løyper })
    this.#stmt.knyttLøp.run(løpId, ny.id)
    this.#bufret.clear()
    return this.finn(ny.nøkkel) as LagretGjestelenke
  }

  /** Lenkene til et klokkeløp som slettes. */
  slettForLøp(løpId: string) {
    this.#stmt.slettForLøp.run(løpId)
    this.#bufret.clear()
  }

  /** Trekker lenka tilbake. Kommentarene gjesten skrev, blir stående. */
  slett(eventId: string, id: string): boolean {
    const slettet = this.#stmt.slett.run(id, eventId).changes > 0
    this.#bufret.clear()
    return slettet
  }

  /** Merker at lenka er i bruk, høyst en gang i timen. */
  brukt(lenke: LagretGjestelenke) {
    const nå = this.#nå()
    if (lenke.sistBrukt !== null && nå - lenke.sistBrukt < BRUKT_OPPLØSNING_MS) return
    this.#stmt.brukt.run(nå, lenke.id)
    lenke.sistBrukt = nå
  }

  /** Kommentarene skrevet gjennom lenka. */
  egneKommentarer(lenkeId: string): Set<string> {
    return new Set(
      (this.#stmt.egne.all(lenkeId) as { annotation_id: string }[]).map((r) => r.annotation_id),
    )
  }

  merkKommentar(lenkeId: string, annotationId: string) {
    this.#stmt.merk.run(annotationId, lenkeId)
  }
}

function tilLenke(rad: Record<string, unknown>): LagretGjestelenke {
  let løyper: Lenkeløype[] = []
  try {
    const lest = JSON.parse(String(rad.loyper)) as unknown
    if (Array.isArray(lest)) løyper = lest.flatMap((l) => lesLenkeløype(l) ?? [])
  } catch {
    // En ødelagt rad gir ingen løyper, ikke en serverfeil.
  }
  return {
    id: String(rad.id),
    eventId: String(rad.event_id),
    nøkkel: String(rad.nokkel),
    navn: String(rad.navn),
    modus: lesLenkemodus(rad.modus) ?? 'visning',
    løyper,
    opprettet: Number(rad.opprettet),
    sistBrukt: rad.sist_brukt === null || rad.sist_brukt === undefined ? null : Number(rad.sist_brukt),
    endret: Number(rad.endret),
    løpId: typeof rad.lop_id === 'string' ? rad.lop_id : null,
  }
}

function utenIntern(lenke: LagretGjestelenke): Gjestelenke {
  const { eventId: _e, endret: _n, løpId: _l, ...ut } = lenke
  return ut
}

export function lesLenkeløype(verdi: unknown): Lenkeløype | null {
  if (!verdi || typeof verdi !== 'object') return null
  const { id, navn } = verdi as { id?: unknown; navn?: unknown }
  if (typeof id !== 'string' || !id || id.length > 100) return null
  return { id, navn: typeof navn === 'string' ? navn.slice(0, 200) : '' }
}
