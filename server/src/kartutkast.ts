import type { DatabaseSync, StatementSync } from 'node:sqlite'
import {
  HER_MS,
  LUKKET_MS,
  type Her,
  type Tegner as TegnerHer,
  type Utkastrad,
  type Utkastspørsmål,
  type Utkastsvar,
  type Utkastverdi,
} from '../../src/lib/kartutkastdeling.ts'

/**
 * De felles kartutkastene: det laget har tegnet på en kartversjon, og som ikke
 * er skrevet inn i en ny ennå. Se `src/lib/kartutkastdeling.ts`.
 *
 * Én rad per post, med løpenummeret den sist fikk. En post som er tatt bort,
 * står igjen uten verdi, så en enhet som var borte da, får vite om det. Serveren
 * leser aldri kartet, og bryr seg bare om hvem som var først.
 */

const SKJEMA = `
create table if not exists kartutkast (
  event_id  text not null references events (id) on delete cascade,
  rev_id    text not null,
  post      text not null,
  seq       integer not null,
  verdi     text,
  av        text,
  av_id     text not null,
  endret    text not null,
  primary key (event_id, rev_id, post)
);
create index if not exists kartutkast_seq on kartutkast (event_id, rev_id, seq);
create table if not exists kartutkast_lukket (
  event_id  text not null references events (id) on delete cascade,
  rev_id    text not null,
  av        text,
  av_id     text not null,
  til       integer not null,
  primary key (event_id, rev_id)
);
`

/** Så mange poster kan det være i ett utkast. Mer enn noen tegner. */
const MAKS_POSTER = 50_000
/** Så lenge ligger utkastet til en kartversjon laget ikke bruker lenger. */
export const UTKAST_LEVETID_DAGER = 60

/** Den som spør: navnet de andre ser, og hvem det er. */
export interface Tegner {
  navn?: string
  id: string
}

interface Rad {
  post: string
  seq: number
  verdi: string | null
  av: string | null
  av_id: string
}

/**
 * Hvem som tegner hvor akkurat nå. Bare i minnet, som posisjonene: en omstart
 * glemmer det, og enhetene sier det på nytt i neste kall.
 */
export class Tegnerlager {
  #nå: () => number
  /** Per arrangement og kartversjon, så per enhet. */
  #inne = new Map<string, Map<string, { hvem: Tegner; her: Her; tid: number }>>()

  constructor(oppsett: { nå?: () => number } = {}) {
    this.#nå = oppsett.nå ?? Date.now
  }

  /**
   * Fører hvor den som spør, er (eller at hen har gått), og gir de andre. En
   * annen enhet med den samme brukeren er ikke en annen.
   */
  møt(eventId: string, revId: string, enhet: string, hvem: Tegner, her: Her | undefined): TegnerHer[] {
    const nå = this.#nå()
    const nøkkel = `${eventId}/${revId}`
    let inne = this.#inne.get(nøkkel)
    if (!inne) {
      if (!her) return []
      this.#rydd()
      this.#inne.set(nøkkel, (inne = new Map()))
    }
    if (her) inne.set(enhet, { hvem, her, tid: nå })
    else inne.delete(enhet)
    const ut: TegnerHer[] = []
    for (const [id, t] of inne) {
      if (nå - t.tid > HER_MS) inne.delete(id)
      else if (t.hvem.id !== hvem.id) ut.push({ enhet: id, navn: t.hvem.navn ?? 'Uten navn', ...t.her })
    }
    if (inne.size === 0) this.#inne.delete(nøkkel)
    return ut.sort((a, b) => a.navn.localeCompare(b.navn, 'nb') || a.enhet.localeCompare(b.enhet))
  }

  #rydd(): void {
    for (const [nøkkel, inne] of this.#inne) {
      for (const [id, t] of inne) if (this.#nå() - t.tid > HER_MS) inne.delete(id)
      if (inne.size === 0) this.#inne.delete(nøkkel)
    }
  }
}

export class Kartutkastlager {
  #db: DatabaseSync
  #nå: () => number
  #stmt: Record<
    'siste' | 'siden' | 'finn' | 'skriv' | 'antall' | 'lukket' | 'lukk' | 'åpne' | 'rydd' | 'ryddLukket',
    StatementSync
  >

  constructor(db: DatabaseSync, oppsett: { nå?: () => number } = {}) {
    this.#db = db
    this.#nå = oppsett.nå ?? Date.now
    db.exec(SKJEMA)
    this.#stmt = {
      siste: db.prepare('select max(seq) as seq from kartutkast where event_id = ? and rev_id = ?'),
      siden: db.prepare(
        'select post, seq, verdi, av, av_id from kartutkast where event_id = ? and rev_id = ? and seq > ? order by seq',
      ),
      finn: db.prepare(
        'select post, seq, verdi, av, av_id from kartutkast where event_id = ? and rev_id = ? and post = ?',
      ),
      skriv: db.prepare(
        `insert into kartutkast (event_id, rev_id, post, seq, verdi, av, av_id, endret)
         values (?, ?, ?, ?, ?, ?, ?, ?)
         on conflict (event_id, rev_id, post) do update set
           seq = excluded.seq, verdi = excluded.verdi, av = excluded.av,
           av_id = excluded.av_id, endret = excluded.endret`,
      ),
      antall: db.prepare('select count(*) as n from kartutkast where event_id = ? and rev_id = ?'),
      lukket: db.prepare('select av, av_id, til from kartutkast_lukket where event_id = ? and rev_id = ?'),
      lukk: db.prepare(
        `insert into kartutkast_lukket (event_id, rev_id, av, av_id, til) values (?, ?, ?, ?, ?)
         on conflict (event_id, rev_id) do update set av = excluded.av, av_id = excluded.av_id, til = excluded.til`,
      ),
      åpne: db.prepare('delete from kartutkast_lukket where event_id = ? and rev_id = ? and av_id = ?'),
      rydd: db.prepare(
        `delete from kartutkast where endret < ?
         and rev_id is not (select map_rev_id from events where events.id = kartutkast.event_id)`,
      ),
      ryddLukket: db.prepare('delete from kartutkast_lukket where til < ?'),
    }
  }

  #siste(eventId: string, revId: string): number {
    return (this.#stmt.siste.get(eventId, revId) as { seq: number | null }).seq ?? 0
  }

  /** Hvem som holder utkastet lukket nå, om noen. */
  #lukketAv(eventId: string, revId: string): { av: string | null; av_id: string } | null {
    const rad = this.#stmt.lukket.get(eventId, revId) as
      | { av: string | null; av_id: string; til: number }
      | undefined
    return rad && rad.til > this.#nå() ? rad : null
  }

  /**
   * Tar imot endringene, og svarer med det som er nytt siden sist.
   *
   * `iBruk` er om laget bruker kartversjonen utkastet er på. Gjør det ikke det,
   * er utkastet ferdig: det kan leses, men en endring der ville ingen sett.
   */
  synk(eventId: string, revId: string, spm: Utkastspørsmål, hvem: Tegner, iBruk: boolean): Utkastsvar {
    const lukket = this.#lukketAv(eventId, revId)
    const tatt: Utkastsvar['tatt'] = []
    const avvist = new Map<string, Rad>()

    if (iBruk && !lukket && spm.endringer.length > 0) {
      this.#db.exec('begin immediate')
      try {
        let seq = this.#siste(eventId, revId)
        let plass = MAKS_POSTER - (this.#stmt.antall.get(eventId, revId) as { n: number }).n
        const endret = new Date(this.#nå()).toISOString()
        for (const e of spm.endringer) {
          const rad = this.#stmt.finn.get(eventId, revId, e.id) as Rad | undefined
          const verdi = e.verdi === null ? null : JSON.stringify(e.verdi)
          if (rad && rad.verdi === verdi) {
            // Alt slik: svaret på forrige forsøk kom ikke fram, eller to gjorde det samme.
            tatt.push({ id: e.id, seq: rad.seq })
            continue
          }
          if (rad ? e.svak || rad.seq !== e.sett : false) {
            avvist.set(e.id, rad!)
            continue
          }
          if (!rad && plass-- <= 0) throw new Error('Utkastet er for stort.')
          this.#stmt.skriv.run(eventId, revId, e.id, ++seq, verdi, hvem.navn ?? null, hvem.id, endret)
          tatt.push({ id: e.id, seq })
        }
        this.#db.exec('commit')
      } catch (err) {
        this.#db.exec('rollback')
        throw err
      }
    }

    const egne = new Set(tatt.map((t) => t.id))
    const rader = new Map(avvist)
    for (const rad of this.#stmt.siden.all(eventId, revId, spm.fra) as unknown as Rad[]) {
      if (!egne.has(rad.post)) rader.set(rad.post, rad)
    }
    return {
      seq: this.#siste(eventId, revId),
      rader: [...rader.values()].map((r) => this.#tilRad(r, hvem)),
      tatt,
      avvist: [...avvist.keys()],
      ...(lukket
        ? { lukket: { ...(lukket.av ? { av: lukket.av } : {}), ...(lukket.av_id === hvem.id ? { min: true as const } : {}) } }
        : {}),
      ...(iBruk ? {} : { utdatert: true as const }),
    }
  }

  #tilRad(r: Rad, hvem: Tegner): Utkastrad {
    return {
      id: r.post,
      seq: r.seq,
      verdi: r.verdi === null ? null : (JSON.parse(r.verdi) as Utkastverdi),
      ...(r.av ? { av: r.av } : {}),
      ...(r.av_id === hvem.id ? { min: true as const } : {}),
    }
  }

  /**
   * Lukker utkastet mens det skrives inn i en kartversjon, så ingen endring
   * havner mellom to versjoner. Går bare når den som lukker, har hentet alt.
   * Blir hen borte, åpner det seg av seg selv.
   */
  lukk(eventId: string, revId: string, seq: number, hvem: Tegner): boolean {
    const lukket = this.#lukketAv(eventId, revId)
    if (lukket && lukket.av_id !== hvem.id) return false
    if (this.#siste(eventId, revId) !== seq) return false
    this.#stmt.lukk.run(eventId, revId, hvem.navn ?? null, hvem.id, this.#nå() + LUKKET_MS)
    return true
  }

  /** Åpner utkastet igjen, når kartversjonen ikke ble noe av. */
  åpne(eventId: string, revId: string, hvem: Tegner): void {
    this.#stmt.åpne.run(eventId, revId, hvem.id)
  }

  /** Tar bort gamle utkast på kartversjoner laget ikke bruker lenger. */
  rydd(): number {
    const grense = new Date(this.#nå() - UTKAST_LEVETID_DAGER * 86_400_000).toISOString()
    this.#stmt.ryddLukket.run(this.#nå())
    return Number(this.#stmt.rydd.run(grense).changes)
  }
}
