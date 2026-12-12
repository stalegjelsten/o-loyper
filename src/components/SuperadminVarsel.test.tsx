import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SuperadminVarsel } from './SuperadminVarsel'

const økt = (til: number | null) => ({
  innlogget: true,
  bruker: null,
  måter: [],
  passkey: false,
  lokale: false,
  egetPassord: false,
  superadmin: { kan: true, til },
})

function serverSvarer(til: number | null) {
  const kall = vi.fn((_adresse: unknown, _valg?: RequestInit) =>
    Promise.resolve(new Response(JSON.stringify(økt(til)), { status: 200 })),
  )
  vi.stubGlobal('fetch', kall)
  return kall
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('SuperadminVarsel', () => {
  it('tegner ramma når modusen står på', async () => {
    serverSvarer(Date.now() + 60 * 60 * 1000)
    render(<SuperadminVarsel />)
    expect(await screen.findByRole('status', { name: 'Superadmin-modus er på' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Avslutt' })).toBeTruthy()
  })

  it('tegner ingenting når modusen er av', async () => {
    const kall = serverSvarer(null)
    render(<SuperadminVarsel />)
    await waitFor(() => expect(kall).toHaveBeenCalled())
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('tegner ingenting når tida alt er ute', async () => {
    const kall = serverSvarer(Date.now() - 1000)
    render(<SuperadminVarsel />)
    await waitFor(() => expect(kall).toHaveBeenCalled())
    await waitFor(() => expect(screen.queryByRole('status')).toBeNull())
  })
})
