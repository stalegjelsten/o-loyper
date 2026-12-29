import { randomUUID } from 'node:crypto'
import type { DatabaseSync, StatementSync } from 'node:sqlite'
import {
  LEVETID_DAGER,
  type Løpssporinfo,
  type Løpssporkilde,
  flett,
  flettPuls,
  iTidsrekkefølge,
  pakk,
  pakkPuls,
  pakkUt,
  pakkUtPuls,
} from '../../src/lib/lopsspor.ts'
import { lesPulsbytes, type Pulspunkt, type Sporpunkt } from '../../src/lib/sporfil.ts'

/**
 * Løpssporene: spor i full oppløsning til avspilling etter løpet, se
 * `src/lib/lopsspor.ts` og docs/avspilling-av-spor.md.
 *
 * Punktene står pakket i `punkter`, og fila som ble lastet opp, urørt i
 * `original`, så den kan leses på nytt og sendes videre til Livelox som den
 * var. Pulsen leses ut av den første gang noen som skal se den, spør
 * (`pulsen`), og står i `puls`; fra klokka kommer den med bitene, når løperen
 * har sagt ja til det (`leggTilFraKlokke`). Sporene slettes med arrangementet, og ryddes når de er eldre enn
 * `LEVETID_DAGER` (eller `SPOR_LEVETID_DAGER` i miljøet, se `konfig.ts`). Det er et
 * arbeidslager, ikke et arkiv.
 */

const SKJEMA = `
create table if not exists lopsspor (
  id         text primary key,
  event_id   text not null references events (id) on delete cascade,
  navn       text not null,
  kilde      text not null,
  filnavn    text,
  -- Pakket, se pakk i src/lib/lopsspor.ts.
  punkter    blob not null,
  original   blob,
  start      integer not null,
  slutt      integer not null,
  antall     integer not null,
  opprettet  integer not null
);

create index if not exists lopsspor_by_event on lopsspor (event_id, start);
create index if not exists lopsspor_by_opprettet on lopsspor (opprettet);
`

const DAG_MS = 24 * 60 * 60 * 1000

export interface NyttLøpsspor {
  eventId: string
  navn: string
  kilde: Løpssporkilde
  filnavn: string | null
  punkter: Sporpunkt[]
  original: Uint8Array | null
}

export class Løpssporlager {
  #nå: () => number
  #levetid: number
  #stmt: Record<
    | 'liste'
    | 'info'
    | 'punkter'
    | 'original'
    | 'pulsgrunnlag'
    | 'settPuls'
    | 'lagre'
    | 'slett'
    | 'rydd'
    | 'påResultat'
    | 'oppdater'
    | 'slettForLøp'
    | 'knytt'
    | 'navn'
    | 'navnPåResultat'
    | 'skjul'
    | 'iLøpet'
    | 'alle'
    | 'slettPåResultat'
    | 'fraKlokka',
    StatementSync
  >
  #sistRyddet = 0

  constructor(db: DatabaseSync, oppsett: { nå?: () => number; levetidDager?: number } = {}) {
    this.#nå = oppsett.nå ?? Date.now
    this.#levetid = (oppsett.levetidDager ?? LEVETID_DAGER) * DAG_MS
    db.exec(SKJEMA)
    // Sporene fra klokka hører til et resultat i et klokkeløp. Kolonnene kom
    // etter tabellen, se docs/avspilling-av-spor.md.
    const har = (db.prepare('pragma table_info(lopsspor)').all() as { name: string }[]).map((k) => k.name)
    if (!har.includes('lop_id')) db.exec('alter table lopsspor add column lop_id text')
    if (!har.includes('resultat')) db.exec('alter table lopsspor add column resultat text')
    // Navnet er gitt i appen (`giNavn`), og klokka skal ikke skrive over det.
    if (!har.includes('navn_satt')) db.exec('alter table lopsspor add column navn_satt integer')
    // Skjult for alle av den som kan føre (`skjul`): gjester får det ikke, og
    // avspillingen tar det ikke med. Sporet står ellers urørt.
    if (!har.includes('skjult')) db.exec('alter table lopsspor add column skjult integer')
    // Pulsen, pakket (`pakkPuls`). `null` er ikke lett etter ennå: sporene fra
    // før pulsen kom, har den bare i `original`.
    if (!har.includes('puls')) db.exec('alter table lopsspor add column puls blob')
    db.exec('create index if not exists lopsspor_by_resultat on lopsspor (lop_id, resultat)')
    const kolonner = 'id, navn, kilde, filnavn, start, slutt, antall, opprettet, resultat, lop_id, navn_satt, skjult'
    this.#stmt = {
      liste: db.prepare(`select ${kolonner} from lopsspor where event_id = ? order by start`),
      info: db.prepare(`select ${kolonner} from lopsspor where id = ? and event_id = ?`),
      punkter: db.prepare('select punkter from lopsspor where id = ? and event_id = ?'),
      original: db.prepare('select original, filnavn, navn from lopsspor where id = ? and event_id = ?'),
      pulsgrunnlag: db.prepare('select puls, start, slutt, filnavn from lopsspor where id = ? and event_id = ?'),
      settPuls: db.prepare('update lopsspor set puls = ? where id = ?'),
      lagre: db.prepare(
        `insert into lopsspor (id, event_id, navn, kilde, filnavn, punkter, original, start, slutt, antall, opprettet)
         values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ),
      slett: db.prepare('delete from lopsspor where id = ? and event_id = ?'),
      rydd: db.prepare('delete from lopsspor where opprettet < ?'),
      påResultat: db.prepare('select id, event_id, punkter from lopsspor where lop_id = ? and resultat = ?'),
      oppdater: db.prepare(
        `update lopsspor set navn = case when navn_satt = 1 then navn else ? end,
         punkter = ?, start = ?, slutt = ?, antall = ? where id = ?`,
      ),
      slettForLøp: db.prepare('delete from lopsspor where lop_id = ?'),
      alle: db.prepare(`select event_id, ${kolonner} from lopsspor order by start`),
      fraKlokka: db.prepare(
        `select resultat, punkter from lopsspor
         where lop_id = ? and kilde = 'klokke' and resultat is not null and start <= ? and slutt >= ?`,
      ),
      slettPåResultat: db.prepare('delete from lopsspor where lop_id = ? and resultat = ?'),
      iLøpet: db.prepare('select count(*) as n from lopsspor where lop_id = ?'),
      knytt: db.prepare('update lopsspor set lop_id = ?, resultat = ? where id = ?'),
      navn: db.prepare('update lopsspor set navn = ?, navn_satt = 1 where id = ? and event_id = ?'),
      navnPåResultat: db.prepare('update lopsspor set navn = ?, navn_satt = 1 where lop_id = ? and resultat = ?'),
      skjul: db.prepare('update lopsspor set skjult = ? where id = ? and event_id = ?'),
    }
  }

  /**
   * Sletter sporene som er eldre enn levetiden. Kjøres av lista og lagringen
   * selv, høyst en gang i timen: da trengs ingen egen klokke i serveren, og et
   * spor som har gått ut, vises aldri.
   */
  rydd(): number {
    const nå = this.#nå()
    if (nå - this.#sistRyddet < 60 * 60 * 1000) return 0
    this.#sistRyddet = nå
    return Number(this.#stmt.rydd.run(nå - this.#levetid).changes)
  }

  liste(eventId: string): Løpssporinfo[] {
    this.rydd()
    return (this.#stmt.liste.all(eventId) as Record<string, unknown>[]).map(tilInfo)
  }

  info(eventId: string, id: string): Løpssporinfo | null {
    const rad = this.#stmt.info.get(id, eventId) as Record<string, unknown> | undefined
    return rad ? tilInfo(rad) : null
  }

  /** Punktene i pakket form, eller `null` for et ukjent spor. */
  punkter(eventId: string, id: string): Uint8Array | null {
    const rad = this.#stmt.punkter.get(id, eventId) as { punkter: Uint8Array } | undefined
    return rad ? rad.punkter : null
  }

  /** Fila slik den ble lastet opp, når den finnes. */
  original(eventId: string, id: string): { data: Uint8Array | null; filnavn: string | null; navn: string } | null {
    const rad = this.#stmt.original.get(id, eventId) as
      | { original: Uint8Array | null; filnavn: string | null; navn: string }
      | undefined
    return rad ? { data: rad.original, filnavn: rad.filnavn, navn: rad.navn } : null
  }

  /**
   * Pulsen i sporet, eller tom når det ikke har noen: lest av fila som ble
   * lastet opp, bare den delen sporet dekker (en fil fra resultatsida er
   * klippet til løpet), og husket, så fila leses én gang. Det er en
   * helseopplysning: ruta som gir den ut, avgjør hvem som skal ha den.
   */
  pulsen(eventId: string, id: string): Pulspunkt[] {
    const rad = this.#stmt.pulsgrunnlag.get(id, eventId) as
      | { puls: Uint8Array | null; start: number; slutt: number; filnavn: string | null }
      | undefined
    if (!rad) return []
    if (rad.puls) return pakkUtPuls(rad.puls)
    const original = rad.filnavn ? this.original(eventId, id)?.data : null
    // Et spor fra klokka uten puls: løperen har ikke sagt ja, eller den ble ikke målt.
    if (!original) return []
    const puls = lesPulsbytes(rad.filnavn!, original).filter(([t]) => t >= rad.start && t <= rad.slutt)
    this.#stmt.settPuls.run(pakkPuls(puls), id)
    return puls
  }

  lagre(nytt: NyttLøpsspor): Løpssporinfo {
    this.rydd()
    const punkter = iTidsrekkefølge(nytt.punkter)
    if (punkter.length === 0) throw new Error('Sporet har ingen punkter.')
    const info: Løpssporinfo = {
      id: randomUUID(),
      navn: nytt.navn,
      kilde: nytt.kilde,
      filnavn: nytt.filnavn,
      start: punkter[0][2],
      slutt: punkter[punkter.length - 1][2],
      antall: punkter.length,
      opprettet: this.#nå(),
    }
    this.#stmt.lagre.run(
      info.id,
      nytt.eventId,
      info.navn,
      info.kilde,
      info.filnavn,
      pakk(punkter),
      nytt.original,
      info.start,
      info.slutt,
      info.antall,
      info.opprettet,
    )
    return info
  }

  /**
   * Legger punkter fra klokka til sporet for et resultat i et klokkeløp, og
   * lager sporet første gang. Klokka sender i biter, kanskje samme bit to
   * ganger, og ikke nødvendigvis i rekkefølge: de flettes inn på tid, og
   * pulsen likeså, når biten har den.
   */
  leggTilFraKlokke(nytt: {
    eventId: string
    løpId: string
    resultat: string
    navn: string
    punkter: Sporpunkt[]
    puls?: Pulspunkt[]
  }): Løpssporinfo | null {
    if (nytt.punkter.length === 0) return null
    const rad = this.#stmt.påResultat.get(nytt.løpId, nytt.resultat) as
      | { id: string; punkter: Uint8Array }
      | undefined
    if (!rad) {
      const info = this.lagre({
        eventId: nytt.eventId,
        navn: nytt.navn,
        kilde: 'klokke',
        filnavn: null,
        punkter: nytt.punkter,
        original: null,
      })
      this.#stmt.knytt.run(nytt.løpId, nytt.resultat, info.id)
      this.#leggTilPuls(nytt.eventId, info.id, nytt.puls)
      return { ...info, resultat: nytt.resultat, løp: nytt.løpId }
    }
    const flettet = flett(pakkUt(rad.punkter), nytt.punkter)
    // Begrens sporet så ett løpsspor ikke kan vokse ubegrenset i basen.
    const punkter = flettet.length > 50_000 ? flettet.slice(0, 50_000) : flettet
    this.#stmt.oppdater.run(
      nytt.navn,
      pakk(punkter),
      punkter[0][2],
      punkter[punkter.length - 1][2],
      punkter.length,
      rad.id,
    )
    this.#leggTilPuls(nytt.eventId, rad.id, nytt.puls)
    return this.info(nytt.eventId, rad.id)
  }

  /** Fletter pulsen inn i den sporet alt har. */
  #leggTilPuls(eventId: string, id: string, puls: readonly Pulspunkt[] | undefined): void {
    if (!puls || puls.length === 0) return
    this.#stmt.settPuls.run(pakkPuls(flettPuls(this.pulsen(eventId, id), puls).slice(0, 50_000)), id)
  }

  /**
   * Gir løperen bak sporet et nytt navn (fra avspillingen i appen). Navnet
   * står fast: bitene klokka sender etterpå, skriver ikke over det.
   */
  giNavn(eventId: string, id: string, navn: string): Løpssporinfo | null {
    if (Number(this.#stmt.navn.run(navn, id, eventId).changes) === 0) return null
    return this.info(eventId, id)
  }

  /** Som `giNavn`, for sporet til et resultat i et klokkeløp, når det har et. */
  giNavnForResultat(løpId: string, resultat: string, navn: string): void {
    this.#stmt.navnPåResultat.run(navn, løpId, resultat)
  }

  /**
   * Skjuler sporet for alle, eller tar det fram igjen. Et skjult spor står
   * på serveren som før, men gjester får det ikke, og avspillingen viser det
   * ikke (bare lista over skjulte spor, for den som kan føre).
   */
  skjul(eventId: string, id: string, skjult: boolean): Løpssporinfo | null {
    if (Number(this.#stmt.skjul.run(skjult ? 1 : null, id, eventId).changes) === 0) return null
    return this.info(eventId, id)
  }

  /** Punktene i sporet fra klokka til et resultat i et klokkeløp, eller `null`. */
  forResultat(løpId: string, resultat: string): Sporpunkt[] | null {
    const rad = this.#stmt.påResultat.get(løpId, resultat) as { punkter: Uint8Array } | undefined
    return rad ? pakkUt(rad.punkter) : null
  }

  /** Pulsen i sporet til et resultat i et klokkeløp, til innsynet per løper. */
  pulsForResultat(løpId: string, resultat: string): Pulspunkt[] {
    const rad = this.#stmt.påResultat.get(løpId, resultat) as { id: string; event_id: string } | undefined
    return rad ? this.pulsen(rad.event_id, rad.id) : []
  }

  /** Sporene fra klokkeappen i løpet som var i gang mellom `fra` og `til` (ms). */
  fraKlokka(løpId: string, fra: number, til: number): { resultat: string; punkter: Sporpunkt[] }[] {
    const rader = this.#stmt.fraKlokka.all(løpId, til, fra) as { resultat: string; punkter: Uint8Array }[]
    return rader.map((r) => ({ resultat: r.resultat, punkter: pakkUt(r.punkter) }))
  }

  /**
   * Legger pulsen fra en fil til sporet klokka sendte for resultatet: bare den
   * delen sporet dekker, og bare pulsen, ikke fila. Gir antallet målinger.
   */
  leggTilPulsFraFil(løpId: string, resultat: string, puls: readonly Pulspunkt[]): number {
    const rad = this.#stmt.påResultat.get(løpId, resultat) as { id: string; event_id: string } | undefined
    const info = rad && this.info(rad.event_id, rad.id)
    if (!info) return 0
    const iLøpet = puls.filter(([t]) => t >= info.start && t <= info.slutt)
    this.#leggTilPuls(rad.event_id, rad.id, iLøpet)
    return iLøpet.length
  }

  /** Knytter et spor til et resultat i et klokkeløp. */
  knytt(id: string, løpId: string, resultat: string): void {
    this.#stmt.knytt.run(løpId, resultat, id)
  }

  /** Om resultatet i løpet alt har et spor (klokka fletter da inn i det). */
  harSpor(løpId: string, resultat: string): boolean {
    return this.#stmt.påResultat.get(løpId, resultat) !== undefined
  }

  /** Hvor mange spor som er knyttet til løpet. */
  antallILøpet(løpId: string): number {
    return Number((this.#stmt.iLøpet.get(løpId) as { n: number }).n)
  }

  /** Sletter sporene i et løp, når løpet slettes. */
  slettForLøp(løpId: string): void {
    this.#stmt.slettForLøp.run(løpId)
  }

  /** Alle sporene på serveren, uten punktene, til innsyn per løper. */
  alle(): (Løpssporinfo & { eventId: string })[] {
    this.rydd()
    return (this.#stmt.alle.all() as Record<string, unknown>[]).map((rad) => ({
      ...tilInfo(rad),
      eventId: String(rad.event_id),
    }))
  }

  /** Sletter sporet til et resultat i et klokkeløp, når resultatet slettes. */
  slettForResultat(løpId: string, resultat: string): number {
    return Number(this.#stmt.slettPåResultat.run(løpId, resultat).changes)
  }

  slett(eventId: string, id: string): boolean {
    return Number(this.#stmt.slett.run(id, eventId).changes) > 0
  }
}

function tilInfo(rad: Record<string, unknown>): Løpssporinfo {
  return {
    id: String(rad.id),
    navn: String(rad.navn),
    kilde: rad.kilde === 'klokke' ? 'klokke' : 'fil',
    filnavn: typeof rad.filnavn === 'string' ? rad.filnavn : null,
    start: Number(rad.start),
    slutt: Number(rad.slutt),
    antall: Number(rad.antall),
    opprettet: Number(rad.opprettet),
    resultat: typeof rad.resultat === 'string' ? rad.resultat : null,
    løp: typeof rad.lop_id === 'string' ? rad.lop_id : null,
    ...(rad.navn_satt === 1 ? { navnSatt: true } : {}),
    ...(rad.skjult === 1 ? { skjult: true } : {}),
  }
}
