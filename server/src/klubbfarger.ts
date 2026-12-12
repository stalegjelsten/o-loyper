import { randomUUID } from 'node:crypto'
import type { DatabaseSync, StatementSync } from 'node:sqlite'
import type { Fargejustering } from '../../src/lib/fargejustering.ts'
import type { Klubbfargeoppsett } from '../../src/lib/klubbfarger.ts'

/**
 * Klubbens fargeoppsett på tjenesten, se `src/lib/klubbfarger.ts`. Hvilke
 * arkivkart et oppsett er anbefalt for, står på oppsettet (`kart`), så et
 * kart som tas ut av arkivet, bare tas ut av lista (`utenKart`).
 */

const SKJEMA = `
create table if not exists klubbfarger (
  id          text primary key,
  navn        text not null,
  beskrivelse text not null default '',
  justering   text not null,
  fargenavn   text not null default '{}',
  kart        text not null default '[]',
  endret      integer not null
);
`

type Felt = Pick<Klubbfargeoppsett, 'navn' | 'beskrivelse' | 'justering' | 'fargenavn' | 'kart'>

export class Klubbfargedata {
  #nå: () => number
  #stmt: Record<'liste' | 'finn' | 'opprett' | 'endre' | 'slett', StatementSync>

  constructor(db: DatabaseSync, oppsett: { nå?: () => number } = {}) {
    this.#nå = oppsett.nå ?? Date.now
    db.exec(SKJEMA)
    this.#stmt = {
      liste: db.prepare('select * from klubbfarger order by navn collate nocase'),
      finn: db.prepare('select * from klubbfarger where id = ?'),
      opprett: db.prepare(
        `insert into klubbfarger (id, navn, beskrivelse, justering, fargenavn, kart, endret)
         values (?, ?, ?, ?, ?, ?, ?)`,
      ),
      endre: db.prepare(
        `update klubbfarger set navn = ?, beskrivelse = ?, justering = ?, fargenavn = ?, kart = ?, endret = ?
         where id = ?`,
      ),
      slett: db.prepare('delete from klubbfarger where id = ?'),
    }
  }

  liste(): Klubbfargeoppsett[] {
    return (this.#stmt.liste.all() as Record<string, unknown>[]).map(tilOppsett)
  }

  finn(id: string): Klubbfargeoppsett | null {
    const rad = this.#stmt.finn.get(id) as Record<string, unknown> | undefined
    return rad ? tilOppsett(rad) : null
  }

  opprett(felt: Felt): Klubbfargeoppsett {
    const id = randomUUID()
    this.#stmt.opprett.run(
      id,
      felt.navn,
      felt.beskrivelse,
      JSON.stringify(felt.justering),
      JSON.stringify(felt.fargenavn),
      JSON.stringify(felt.kart),
      this.#nå(),
    )
    return this.finn(id)!
  }

  /** Endrer det som står i `felt`; resten blir som det var. */
  endre(id: string, felt: Partial<Felt>): Klubbfargeoppsett | null {
    const før = this.finn(id)
    if (!før) return null
    const ny = { ...før, ...felt }
    this.#stmt.endre.run(
      ny.navn,
      ny.beskrivelse,
      JSON.stringify(ny.justering),
      JSON.stringify(ny.fargenavn),
      JSON.stringify(ny.kart),
      this.#nå(),
      id,
    )
    return this.finn(id)
  }

  slett(id: string): boolean {
    return Number(this.#stmt.slett.run(id).changes) > 0
  }

  /**
   * Setter hvilke oppsett som er anbefalt for arkivkartet: de i `ider` får
   * kartet, de andre mister det. Ukjente id-er hoppes over.
   */
  anbefalFor(arkivkart: string, ider: readonly string[]) {
    const ønsket = new Set(ider)
    for (const o of this.liste()) {
      const har = o.kart.includes(arkivkart)
      const skal = ønsket.has(o.id)
      if (har === skal) continue
      this.endre(o.id, { kart: skal ? [...o.kart, arkivkart] : o.kart.filter((k) => k !== arkivkart) })
    }
  }

  /** Tar et arkivkart som er tatt ut av arkivet, ut av oppsettene. */
  utenKart(arkivkart: string) {
    this.anbefalFor(arkivkart, [])
  }
}

function lesJson<T>(verdi: unknown, standard: T): T {
  if (typeof verdi !== 'string') return standard
  try {
    return JSON.parse(verdi) as T
  } catch {
    return standard
  }
}

function tilOppsett(rad: Record<string, unknown>): Klubbfargeoppsett {
  const kart = lesJson<unknown>(rad.kart, [])
  return {
    id: String(rad.id),
    navn: String(rad.navn),
    beskrivelse: String(rad.beskrivelse ?? ''),
    justering: lesJson<Fargejustering>(rad.justering, {}),
    fargenavn: lesJson<Record<string, string>>(rad.fargenavn, {}),
    kart: Array.isArray(kart) ? kart.filter((k): k is string => typeof k === 'string') : [],
    endret: Number(rad.endret ?? 0),
  }
}
