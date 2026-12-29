import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { TOMT_UTKAST, medEndret, medNytt, utenObjekt, type Kartobjekt, type Kartutkast } from './kartobjekt'
import type { Flyttearbeider } from './utkastflyttingArbeider'
import { flyttUtkast } from './utkastflytting'

const stein: Kartobjekt = { nøkkel: 0, sym: 206000, type: 1, ang: 0, punkter: [{ x: 1, y: 1, xf: 0, yf: 0 }] }
const flyttetStein = { ...stein, punkter: [{ x: 90, y: 1, xf: 0, yf: 0 }] }

async function rigg() {
  const db = await import('./db')
  const lager = await import('./kartutkastlager')
  const versjon = (fileName: string) => db.addMapRevision('ev1', { fileName, buffer: new ArrayBuffer(4) })
  const v1 = await versjon('a.ocd')
  const v2 = await versjon('b.ocd')
  /** Objektene i hver kartfil, i stedet for å lese dem i en arbeider. */
  const filer = new Map<string, Kartobjekt[]>([
    [v1.id, [stein]],
    [v2.id, [stein]],
  ])
  const arbeider = (): Flyttearbeider => ({
    last: async () => {},
    flytt: async (u, { fra, til, sammeRekke, start, navn }) =>
      flyttUtkast(u, { gammelt: filer.get(fra)!, nytt: filer.get(til)!, symboler: new Set([206000]), sammeRekke, start, navn }),
    lukk: () => {},
  })
  return { db, lager, v1, v2, filer, arbeider }
}

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory()
  vi.resetModules()
})

const utkast = medEndret(TOMT_UTKAST, flyttetStein)

describe('flyttKartutkast', () => {
  it('flytter utkastet til versjonen i bruk, og tar det bort fra den gamle', async () => {
    const { db, lager, v1, v2, arbeider } = await rigg()
    await db.skrivUtkast('kartutkast', 'ev1', v1.id, utkast)
    const f = (await lager.flyttKartutkast('ev1', v2.id, arbeider))!
    expect(f).toMatchObject({ medfulgt: 1, konflikter: 0 })
    // Ingenting er skrevet før den som kaller, sier at det kan det.
    expect(await db.lesUtkast('kartutkast', 'ev1', v1.id)).toEqual(utkast)
    await lager.lagreFlyttet('ev1', f)
    expect(await db.lesAlleUtkast('kartutkast', 'ev1')).toEqual([
      { rev: v2.id, utkast, synk: { seq: 0, rader: {}, kø: { o0: { sett: 0 } } } },
    ])
    expect(lager.flyttetTekst(f)).toBe('Kartutkastet ditt er flyttet til v2, med 1 endring.')
  })

  it('skiller det som alt var felles, fra det brukeren ikke har fått sendt', async () => {
    const { db, lager, v1, v2, filer, arbeider } = await rigg()
    const to = { ...stein, nøkkel: 1, punkter: [{ x: 7000, y: 1, xf: 0, yf: 0 }] }
    for (const v of [v1, v2]) filer.set(v.id, [stein, to])
    await db.skrivUtkast('kartutkast', 'ev1', v1.id, medEndret(utkast, { ...to, ang: 5 }), {
      synk: { seq: 4, rader: { o0: { seq: 4, av: 'Kari' } }, kø: { o1: { sett: 0 } } },
    })
    const f = (await lager.flyttKartutkast('ev1', v2.id, arbeider))!
    expect(f.synk).toEqual({ seq: 0, rader: {}, kø: { o0: { sett: 0, svak: true }, o1: { sett: 0 } } })
  })

  it('lar utkastet på en nyere versjon ligge når man går tilbake til en gammel', async () => {
    const { db, lager, v1, v2, arbeider } = await rigg()
    await db.skrivUtkast('kartutkast', 'ev1', v2.id, utkast)
    expect(await lager.flyttKartutkast('ev1', v1.id, arbeider)).toBeNull()
    expect(await db.lesUtkast('kartutkast', 'ev1', v2.id)).toEqual(utkast)
  })

  it('beholder utkastet når den gamle kartfila mangler', async () => {
    const { db, lager, v1, v2 } = await rigg()
    await db.skrivUtkast('kartutkast', 'ev1', v1.id, utkast)
    const f = (await lager.flyttKartutkast('ev1', v2.id, () => {
      throw new Error('Arbeideren stoppet.')
    }))!
    expect(f.feil).toBe('Arbeideren stoppet.')
    await lager.lagreFlyttet('ev1', f)
    expect(await db.lesUtkast<Kartutkast>('kartutkast', 'ev1', v1.id)).toEqual(utkast)
    expect(lager.flyttetTekst(f)).toContain('De ligger på v1')
  })

  it('tar bort et utkast der alt alt er gjort', async () => {
    const { db, lager, v1, v2, filer, arbeider } = await rigg()
    filer.set(v2.id, [])
    await db.skrivUtkast('kartutkast', 'ev1', v1.id, utenObjekt(TOMT_UTKAST, 0))
    const f = (await lager.flyttKartutkast('ev1', v2.id, arbeider))!
    expect(f.utkast).toBeNull()
    await lager.lagreFlyttet('ev1', f)
    expect(await db.lesAlleUtkast('kartutkast', 'ev1')).toEqual([])
  })

  it('legger utkastet oppå det som alt ligger på den nye', async () => {
    const { db, lager, v1, v2, arbeider } = await rigg()
    const { nøkkel: _, ...ny } = { ...stein, punkter: [{ x: 5000, y: 5, xf: 0, yf: 0 }] }
    await db.skrivUtkast('kartutkast', 'ev1', v1.id, utkast)
    await db.skrivUtkast('kartutkast', 'ev1', v2.id, medNytt(TOMT_UTKAST, ny).utkast)
    const f = (await lager.flyttKartutkast('ev1', v2.id, arbeider))!
    expect(f.utkast!.nye).toHaveLength(1)
    expect(f.utkast!.endret[0]).toEqual(flyttetStein)
  })
})
