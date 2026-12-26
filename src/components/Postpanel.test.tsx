// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  leggTilPost,
  nyLøype,
  settBeskrivelse,
  settInnILøype,
  settLøypetype,
  settMedKartbytte,
  startUtkast,
  type Løypeutkast,
} from '../lib/loypelegging'
import type { EventData } from '../lib/types'
import { Postpanel } from './LoypeleggerPostPaneler'

afterEach(cleanup)

function vis(endre: (u: Løypeutkast, id: string) => Løypeutkast = (u) => u) {
  const l = nyLøype(
    startUtkast({ title: 'T', mapScale: 10000, controls: [], courses: [] } as unknown as EventData),
    'Lang',
  )
  let u = l.utkast
  for (let i = 0; i <= 4; i++) {
    const r = leggTilPost(u, i === 0 ? 'start' : i === 4 ? 'finish' : 'normal', { x: i * 10, y: 0 })
    u = settInnILøype(r.utkast, l.id, r.id)
  }
  const løype = () => u.event.courses[0]!
  const postId = løype().controlIds[2]!
  u = settBeskrivelse(endre(u, l.id), postId, [
    { box: 'D', ref: '1.1' },
    { box: 'G', ref: '11.1N' },
  ])
  const gjør = vi.fn()
  render(
    <Postpanel
      post={u.event.controls.find((c) => c.id === postId)!}
      løype={løype()}
      variant={null}
      onVelgVariant={vi.fn()}
      onLeggIGrein={vi.fn()}
      onSettKlype={vi.fn()}
      antallLøyper={1}
      utkast={u}
      gjør={gjør}
      onLukk={vi.fn()}
    />,
  )
  return { gjør, postId }
}

describe('Postpanel', () => {
  it('viser verken gafling, klyper eller kartbytte i en vanlig løype', () => {
    vis()
    expect(screen.queryByText('+ Gafling')).toBeNull()
    expect(screen.queryByText('Klype-O')).toBeNull()
    expect(screen.queryByRole('radiogroup', { name: 'Ved posten' })).toBeNull()
    expect(screen.queryByText('Bytt ut …')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Flere valg/ }))
    expect(screen.getByText('Bytt ut …')).toBeTruthy()
  })

  it('viser det som hører til typen, og bare det', () => {
    vis((u, id) => settLøypetype(u, id, 'gaflet'))
    expect(screen.getByText('+ Gafling')).toBeTruthy()
    expect(screen.queryByText('Klype-O')).toBeNull()
    cleanup()
    vis((u, id) => settLøypetype(u, id, 'klype'))
    expect(screen.getByText('Klype-O')).toBeTruthy()
    expect(screen.queryByText('+ Gafling')).toBeNull()
    cleanup()
    vis((u, id) => settLøypetype(u, id, 'intervaller'))
    expect(screen.getAllByRole('radio').map((r) => r.textContent)).toEqual(['Rett videre', 'Nytt drag'])
    // En intervalløype kan også gafles.
    expect(screen.getByText('+ Gafling')).toBeTruthy()
    cleanup()
    vis((u, id) => settMedKartbytte(u, id, true))
    expect(screen.getAllByRole('radio').map((r) => r.textContent)).toEqual([
      'Rett videre',
      'Kartbytte',
      'Kartvending ↻',
    ])
  })

  it('krysset i en beskrivelsesrute tømmer bare den ruta', () => {
    const { gjør, postId } = vis()
    const kryss = screen.getAllByTitle('Ta bort')
    expect(kryss).toHaveLength(2)
    fireEvent.click(kryss[0]!)
    const ny = gjør.mock.calls[0]![0] as Løypeutkast
    expect(ny.event.controls.find((c) => c.id === postId)!.descriptions).toEqual([{ box: 'G', ref: '11.1N' }])
  })
})
