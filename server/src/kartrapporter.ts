import type { DatabaseSync, StatementSync } from 'node:sqlite'
import type { Kartrapport } from '../../src/lib/kartrapport.ts'

/**
 * Rapportene til karttegneren som er lagret i et arrangement, se
 * `src/lib/kartrapport.ts`. Hver rapport er én rad med hele rapporten som
 * JSON: den endres samlet, og serveren avviser en lagring som bygger på en
 * eldre utgave enn den som står (`forrige`), så to som retter samtidig ikke
 * skriver over hverandre uten å vite det.
 */

const SKJEMA = `
create table if not exists kartrapporter (
  id        text primary key,
  event_id  text not null references events (id) on delete cascade,
  payload   text not null,
  endret    text not null
);
create index if not exists kartrapporter_by_event on kartrapporter (event_id);
`

/** Svaret fra `lagre`: rapporten som står, og om lagringen ble avvist. */
export type Lagring = { ok: true; rapport: Kartrapport } | { ok: false; rapport: Kartrapport | null }

export class Kartrapportlager {
  #nå: () => Date
  #stmt: Record<'liste' | 'finn' | 'skriv' | 'slett', StatementSync>

  constructor(db: DatabaseSync, oppsett: { nå?: () => Date } = {}) {
    this.#nå = oppsett.nå ?? (() => new Date())
    db.exec(SKJEMA)
    this.#stmt = {
      liste: db.prepare('select payload from kartrapporter where event_id = ? order by endret desc'),
      finn: db.prepare('select payload, event_id from kartrapporter where id = ?'),
      skriv: db.prepare(
        `insert into kartrapporter (id, event_id, payload, endret) values (?, ?, ?, ?)
         on conflict (id) do update set payload = excluded.payload, endret = excluded.endret`,
      ),
      slett: db.prepare('delete from kartrapporter where id = ? and event_id = ?'),
    }
  }

  liste(eventId: string): Kartrapport[] {
    return (this.#stmt.liste.all(eventId) as { payload: string }[]).map(
      (r) => JSON.parse(r.payload) as Kartrapport,
    )
  }

  finn(eventId: string, id: string): Kartrapport | null {
    const rad = this.#stmt.finn.get(id) as { payload: string; event_id: string } | undefined
    return rad && rad.event_id === eventId ? (JSON.parse(rad.payload) as Kartrapport) : null
  }

  /**
   * Lagrer rapporten. `forrige` er `endret` på utgaven den som lagrer, bygde
   * på (ingen for en ny rapport); står det en annen, avvises lagringen.
   * Tidspunktet settes her, så klokka på enheten ikke avgjør noe.
   */
  lagre(eventId: string, rapport: Kartrapport, forrige: string | undefined, av?: string): Lagring {
    const rad = this.#stmt.finn.get(rapport.id) as { payload: string; event_id: string } | undefined
    if (rad && rad.event_id !== eventId) return { ok: false, rapport: null }
    const står = rad ? (JSON.parse(rad.payload) as Kartrapport) : null
    if (står ? står.endret !== forrige : forrige !== undefined) return { ok: false, rapport: står }
    let tid = this.#nå().getTime()
    if (står) {
      const forrigeTid = Date.parse(står.endret)
      if (Number.isFinite(forrigeTid) && tid <= forrigeTid) tid = forrigeTid + 1
    }
    const ny: Kartrapport = {
      ...rapport,
      opprettet: står?.opprettet ?? rapport.opprettet,
      endret: new Date(tid).toISOString(),
    }
    if (av) ny.endretAv = av
    else delete ny.endretAv
    this.#stmt.skriv.run(ny.id, eventId, JSON.stringify(ny), ny.endret)
    return { ok: true, rapport: ny }
  }

  slett(eventId: string, id: string): boolean {
    return Number(this.#stmt.slett.run(id, eventId).changes) > 0
  }
}
