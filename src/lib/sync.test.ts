// jsdom har ingen IndexedDB, og sync.ts går gjennom db.ts.
import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Oppgave } from './oppgaver'
import type { SyncAdapter } from './sync'
import type { DeltGeoref } from './georefsynk'
import type { ControlStatus, Georef } from './types'

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory()
  vi.resetModules()
})

afterEach(() => {
  vi.resetModules()
})

const status = (controlId: string, at: string, state: ControlStatus['state'] = 'utsatt'): ControlStatus => ({
  controlId,
  state,
  at,
})

/** Adapter som husker hva den har fått, og kan late som den har data. */
function testAdapter(fjerne: ControlStatus[] = []) {
  const sendt: ControlStatus[][] = []
  const adapter: SyncAdapter = {
    id: 'test',
    label: 'Test',
    async pull() {
      return fjerne
    },
    async push(_kode, statuser) {
      sendt.push(statuser)
    },
  }
  return { adapter, sendt }
}

describe('syncNow', () => {
  it('sender det som ligger i kø og tømmer den', async () => {
    const db = await import('./db')
    const { syncNow } = await import('./sync')
    await db.putStatus('ev1', status('31', '2025-01-01T10:00:00.000Z'))

    const { adapter, sendt } = testAdapter()
    const res = await syncNow(adapter, 'ev1', 'DELT')

    expect(res.pushed).toBe(1)
    expect(sendt[0].map((s) => s.controlId)).toEqual(['31'])
    expect(await db.getOutbox('ev1')).toHaveLength(0)
  })

  it('sender bare siste endring per post', async () => {
    // En post som er endret tre ganger i skogen skal telle som én sending.
    const db = await import('./db')
    const { syncNow } = await import('./sync')
    await db.putStatus('ev1', status('31', '2025-01-01T10:00:00.000Z', 'utsatt'))
    await db.putStatus('ev1', status('31', '2025-01-01T11:00:00.000Z', 'problem'))
    await db.putStatus('ev1', status('31', '2025-01-01T12:00:00.000Z', 'kontrollert'))
    await db.putStatus('ev1', status('32', '2025-01-01T10:30:00.000Z'))

    const { adapter, sendt } = testAdapter()
    const res = await syncNow(adapter, 'ev1', 'DELT')

    expect(res.pushed).toBe(2)
    expect(sendt[0]).toHaveLength(2)
    const post31 = sendt[0].find((s) => s.controlId === '31')!
    expect(post31.state).toBe('kontrollert')
    // Hele køen tømmes, ikke bare de radene som ble sendt.
    expect(await db.getOutbox('ev1')).toHaveLength(0)
  })

  it('lar køen stå når sendingen feiler', async () => {
    // Verre å miste en endring enn å sende den to ganger.
    const db = await import('./db')
    const { syncNow } = await import('./sync')
    await db.putStatus('ev1', status('31', '2025-01-01T10:00:00.000Z'))

    const adapter: SyncAdapter = {
      id: 'test',
      label: 'Test',
      async pull() {
        return []
      },
      async push() {
        throw new Error('ingen dekning')
      },
    }

    await expect(syncNow(adapter, 'ev1', 'DELT')).rejects.toThrow('ingen dekning')
    expect(await db.getOutbox('ev1')).toHaveLength(1)
  })

  it('henter inn endringer fra de andre i klubben', async () => {
    const db = await import('./db')
    const { syncNow } = await import('./sync')

    const { adapter } = testAdapter([
      status('40', '2025-01-01T12:00:00.000Z', 'kontrollert'),
    ])
    const res = await syncNow(adapter, 'ev1', 'DELT')

    expect(res.merged).toBe(1)
    expect((await db.getStatuses('ev1'))[0].state).toBe('kontrollert')
  })

  it('lar egne, nyere endringer stå når andre sender eldre', async () => {
    const db = await import('./db')
    const { syncNow } = await import('./sync')
    await db.putStatus('ev1', status('31', '2025-01-01T12:00:00.000Z', 'kontrollert'))

    const { adapter } = testAdapter([
      status('31', '2025-01-01T06:00:00.000Z', 'planlagt'),
    ])
    const res = await syncNow(adapter, 'ev1', 'DELT')

    expect(res.merged).toBe(0)
    expect((await db.getStatuses('ev1'))[0].state).toBe('kontrollert')
  })

  it('gjør ingenting når det verken er kø eller nye endringer', async () => {
    const { syncNow } = await import('./sync')
    const { adapter, sendt } = testAdapter()

    expect(await syncNow(adapter, 'ev1', 'DELT')).toEqual({
      pushed: 0,
      merged: 0,
      pushedAnnotations: 0,
      mergedAnnotations: 0,
      pushedOppgaver: 0,
      mergedOppgaver: 0,
      georefEndret: false,
    })
    expect(sendt).toHaveLength(0)
  })
})

describe('pendingCount', () => {
  it('teller endringene som venter på å bli delt', async () => {
    const db = await import('./db')
    const { pendingCount } = await import('./sync')

    expect(await pendingCount('ev1')).toBe(0)
    await db.putStatus('ev1', status('31', '2025-01-01T10:00:00.000Z'))
    await db.putStatus('ev1', status('32', '2025-01-01T10:01:00.000Z'))
    expect(await pendingCount('ev1')).toBe(2)
  })

  it('teller bare det arrangementet man spør om', async () => {
    const db = await import('./db')
    const { pendingCount } = await import('./sync')
    await db.putStatus('ev1', status('31', '2025-01-01T10:00:00.000Z'))
    await db.putStatus('ev2', status('31', '2025-01-01T10:00:00.000Z'))

    expect(await pendingCount('ev1')).toBe(1)
  })
})

describe('oppgavene laget gir hverandre', () => {
  const oppgave = (id: string, at: string, over: Partial<Oppgave> = {}): Oppgave => ({
    id,
    eventId: 'ev1',
    trinn: 'kontrollert',
    tekst: 'Les av batterinivået',
    n: 0,
    at,
    ...over,
  })

  /** Adapter som tar imot oppgaver i tillegg til status. */
  function medOppgaver(fjerne: Oppgave[] = []) {
    const sendt: Oppgave[][] = []
    const adapter: SyncAdapter = {
      id: 'test',
      label: 'Test',
      async pull() {
        return []
      },
      async push() {},
      async pullOppgaver() {
        return fjerne
      },
      async pushOppgaver(_kode, oppgaver) {
        sendt.push(oppgaver)
      },
    }
    return { adapter, sendt }
  }

  it('sender nye oppgaver videre til klubben', async () => {
    const db = await import('./db')
    const { syncNow } = await import('./sync')
    await db.putOppgave(oppgave('o1', '2026-08-22T10:00:00.000Z'))

    const { adapter, sendt } = medOppgaver()
    const res = await syncNow(adapter, 'ev1', 'DELT')

    expect(res.pushedOppgaver).toBe(1)
    expect(sendt[0].map((o) => o.id)).toEqual(['o1'])
    expect(await db.getOutbox('ev1')).toHaveLength(0)
  })

  it('sender bare siste utgave per oppgave', async () => {
    // En oppgave skrevet om tre ganger uten dekning er én oppgave med én
    // gjeldende tekst.
    const db = await import('./db')
    const { syncNow } = await import('./sync')
    await db.putOppgave(oppgave('o1', '2026-08-22T10:00:00.000Z', { tekst: 'A' }))
    await db.putOppgave(oppgave('o1', '2026-08-22T11:00:00.000Z', { tekst: 'B' }))
    await db.putOppgave(oppgave('o1', '2026-08-22T12:00:00.000Z', { tekst: 'C' }))

    const { adapter, sendt } = medOppgaver()
    const res = await syncNow(adapter, 'ev1', 'DELT')

    expect(res.pushedOppgaver).toBe(1)
    expect(sendt[0][0].tekst).toBe('C')
  })

  it('henter inn oppgaver fra de andre', async () => {
    const db = await import('./db')
    const { syncNow } = await import('./sync')

    const { adapter } = medOppgaver([oppgave('o1', '2026-08-22T10:00:00.000Z')])
    const res = await syncNow(adapter, 'ev1', 'DELT')

    expect(res.mergedOppgaver).toBe(1)
    expect(await db.listOppgaver('ev1')).toHaveLength(1)
  })

  it('lar oppgavene stå i kø når backenden ikke har dem', async () => {
    // Bytter man tjeneste senere, skal de fortsatt komme fram.
    const db = await import('./db')
    const { syncNow } = await import('./sync')
    await db.putOppgave(oppgave('o1', '2026-08-22T10:00:00.000Z'))

    const { adapter } = testAdapter()
    const res = await syncNow(adapter, 'ev1', 'DELT')

    expect(res.pushedOppgaver).toBe(0)
    expect(await db.getOutbox('ev1')).toHaveLength(1)
  })
})

describe('georefereringen', () => {
  const kalibrering = {
    kind: 'kalibrering' as const,
    points: [
      { x: 0, y: 0, lat: 58.18, lon: 7.91 },
      { x: 100, y: 0, lat: 58.18, lon: 7.93 },
    ],
    a: 10,
    b: 0,
    tx: 0,
    ty: 0,
    rmseM: 0,
  }

  /** Adapter med en «server» som lar den sist lagrede vinne, som den ekte. */
  function georefAdapter(start: DeltGeoref | null = null) {
    let lagret = start
    const sendt: DeltGeoref[] = []
    const adapter: SyncAdapter = {
      ...testAdapter().adapter,
      async pullGeoref() {
        return lagret
      },
      async pushGeoref(_kode, delt) {
        sendt.push(delt)
        if (!lagret || lagret.at <= delt.at) lagret = delt
        return lagret
      },
    }
    return { adapter, sendt, lagret: () => lagret }
  }

  it('sender en georeferering lagret her, og bare én gang', async () => {
    const db = await import('./db')
    const { syncNow } = await import('./sync')
    await db.saveGeoref('ev1', kalibrering)

    const server = georefAdapter()
    expect((await syncNow(server.adapter, 'ev1', 'DELT')).georefEndret).toBe(false)
    expect(server.lagret()?.georef).toEqual(kalibrering)

    await syncNow(server.adapter, 'ev1', 'DELT')
    expect(server.sendt).toHaveLength(1)
  })

  it('tar i bruk en georeferering lagret på en annen enhet', async () => {
    const db = await import('./db')
    const { syncNow } = await import('./sync')

    const server = georefAdapter({ georef: kalibrering, at: '2026-12-05T16:00:00.000Z' })
    expect((await syncNow(server.adapter, 'ev1', 'DELT')).georefEndret).toBe(true)
    expect(await db.getGeoref('ev1')).toEqual(kalibrering)
    expect(server.sendt).toHaveLength(0)
  })

  it('deler en nullstilling, så kartfilas egen gjelder overalt', async () => {
    const db = await import('./db')
    const { syncNow } = await import('./sync')
    const server = georefAdapter({ georef: kalibrering, at: '2026-12-05T16:00:00.000Z' })
    await syncNow(server.adapter, 'ev1', 'DELT')

    await db.deleteGeoref('ev1')
    expect(await db.getGeoref('ev1')).toBeUndefined()
    await syncNow(server.adapter, 'ev1', 'DELT')
    expect(server.lagret()?.georef).toBeNull()
  })

  it('lar en nyere georeferering på serveren vinne over en gammel usendt her', async () => {
    const db = await import('./db')
    const { syncNow } = await import('./sync')
    await db.saveGeoref('ev1', kalibrering)
    const nyere: Georef = { ...kalibrering, tx: 15, ty: 10 }
    const server = georefAdapter({ georef: nyere, at: '2999-01-01T00:00:00.000Z' })

    expect((await syncNow(server.adapter, 'ev1', 'DELT')).georefEndret).toBe(true)
    expect(await db.getGeoref('ev1')).toEqual(nyere)
  })

  it('beholder utboksen og henter georeferering når adapteren bare leser', async () => {
    const db = await import('./db')
    const { syncNow } = await import('./sync')
    await db.putStatus('ev1', {
      controlId: 'c1',
      state: 'utsatt',
      updatedAt: '2026-12-05T12:00:00.000Z',
    })
    expect(await db.countOutbox('ev1')).toBe(1)

    const kunLes = {
      id: 'les',
      label: 'Kun les',
      pull: async () => [],
      pullGeoref: async () => ({ georef: kalibrering, at: '2026-12-05T16:00:00.000Z' }),
    }
    const res = await syncNow(kunLes, 'ev1', 'DELT')
    expect(res.georefEndret).toBe(true)
    expect(await db.getGeoref('ev1')).toEqual(kalibrering)
    expect(await db.countOutbox('ev1')).toBe(1)
  })
})
