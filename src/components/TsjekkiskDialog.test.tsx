// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { leggTilPost, nyLøype, settInnILøype, startUtkast, type Løypeutkast } from '../lib/loypelegging'
import type { EventData } from '../lib/types'
import { TsjekkiskDialog } from './TsjekkiskDialog'

afterEach(cleanup)

function utkast(): { u: Løypeutkast; id: string } {
  let u = startUtkast({ title: 'T', mapScale: 10000, controls: [], courses: [] } as unknown as EventData)
  const l = nyLøype(u, 'Grunn')
  u = l.utkast
  for (let i = 0; i <= 8; i++) {
    const r = leggTilPost(u, i === 0 ? 'start' : i === 8 ? 'finish' : 'normal', { x: i * 10, y: (i % 4) * 8 })
    u = settInnILøype(r.utkast, l.id, r.id)
  }
  return { u, id: l.id }
}

describe('TsjekkiskDialog', () => {
  it('merker vekslingspunktene, viser lengdene og lager løypene', () => {
    const { u, id } = utkast()
    const gjør = vi.fn()
    const velg = vi.fn()
    render(
      <TsjekkiskDialog
        løype={u.event.courses[0]!}
        utkast={u}
        gjør={gjør}
        onVelgLøype={velg}
        onLukk={vi.fn()}
      />,
    )
    const knapp = () => screen.getByRole('button', { name: /Lag (fire|to) løyper/ }) as HTMLButtonElement
    expect(knapp().disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Merk hver 4. post' }))
    expect((screen.getByRole('checkbox', { name: 'Post 34 er vekslingspunkt' }) as HTMLInputElement).checked).toBe(true)
    expect(screen.getByRole('table', { name: 'Lengden på løypene' }).textContent).toContain('Kort 2')
    fireEvent.click(screen.getByRole('checkbox', { name: /Lag korte løyper/ }))
    fireEvent.click(knapp())
    const ny = gjør.mock.calls[0]![0] as Løypeutkast
    expect(ny.event.courses.map((l) => l.name)).toEqual(['Grunn', 'Løper 1', 'Løper 2'])
    expect(velg).toHaveBeenCalledWith(ny.event.courses.find((l) => l.id !== id)!.id)
  })
})
