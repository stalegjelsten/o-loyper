import { randomUUID } from 'node:crypto'
import type { DatabaseSync, StatementSync } from 'node:sqlite'
import type { Klubblogo } from '../../src/lib/klubblogoer.ts'

/** Klubbens logoer på tjenesten, se `src/lib/klubblogoer.ts`. */

const SKJEMA = `
create table if not exists klubblogoer (
  id      text primary key,
  navn    text not null,
  slag    text not null default 'annet',
  format  text not null,
  data    text not null,
  forhold real not null,
  endret  integer not null
);
`

type Felt = Pick<Klubblogo, 'navn' | 'slag' | 'format' | 'data' | 'forhold'>

export class Klubblogodata {
  #nå: () => number
  #stmt: Record<'liste' | 'antall' | 'finn' | 'opprett' | 'endre' | 'slett', StatementSync>

  constructor(db: DatabaseSync, oppsett: { nå?: () => number } = {}) {
    this.#nå = oppsett.nå ?? Date.now
    db.exec(SKJEMA)
    this.#stmt = {
      liste: db.prepare('select * from klubblogoer order by slag, navn collate nocase'),
      antall: db.prepare('select count(*) as n from klubblogoer'),
      finn: db.prepare('select * from klubblogoer where id = ?'),
      opprett: db.prepare(
        `insert into klubblogoer (id, navn, slag, format, data, forhold, endret) values (?, ?, ?, ?, ?, ?, ?)`,
      ),
      endre: db.prepare(
        `update klubblogoer set navn = ?, slag = ?, format = ?, data = ?, forhold = ?, endret = ? where id = ?`,
      ),
      slett: db.prepare('delete from klubblogoer where id = ?'),
    }
  }

  liste(): Klubblogo[] {
    return (this.#stmt.liste.all() as Record<string, unknown>[]).map(tilLogo)
  }

  antall(): number {
    return Number((this.#stmt.antall.get() as { n: number }).n)
  }

  finn(id: string): Klubblogo | null {
    const rad = this.#stmt.finn.get(id) as Record<string, unknown> | undefined
    return rad ? tilLogo(rad) : null
  }

  opprett(felt: Felt): Klubblogo {
    const id = randomUUID()
    this.#stmt.opprett.run(id, felt.navn, felt.slag, felt.format, felt.data, felt.forhold, this.#nå())
    return this.finn(id)!
  }

  /** Endrer det som står i `felt`; resten blir som det var. */
  endre(id: string, felt: Partial<Felt>): Klubblogo | null {
    const før = this.finn(id)
    if (!før) return null
    const ny = { ...før, ...felt }
    this.#stmt.endre.run(ny.navn, ny.slag, ny.format, ny.data, ny.forhold, this.#nå(), id)
    return this.finn(id)
  }

  slett(id: string): boolean {
    return Number(this.#stmt.slett.run(id).changes) > 0
  }
}

function tilLogo(rad: Record<string, unknown>): Klubblogo {
  const slag = rad.slag === 'sponsor' || rad.slag === 'klubb' ? rad.slag : 'annet'
  const format = rad.format === 'svg' || rad.format === 'jpeg' ? rad.format : 'png'
  return {
    id: String(rad.id),
    navn: String(rad.navn),
    slag,
    format,
    data: String(rad.data),
    forhold: Number(rad.forhold),
    endret: Number(rad.endret ?? 0),
  }
}
