// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { leggTilPost, nyLøype, settInnILøype, startUtkast, type Løypeutkast } from '../lib/loypelegging'
import type { EventData } from '../lib/types'
import { IntervallDialog } from './IntervallDialog'

afterEach(cleanup)

describe('IntervallDialog', () => {
  it('merker start- og stopp-postene, viser dragene og bruker dem', () => {
    let u = startUtkast({ title: 'T', mapScale: 10000, controls: [], courses: [] } as unknown as EventData)
    const l = nyLøype(u, 'Lang')
    u = l.utkast
    for (let i = 0; i <= 7; i++) {
      const r = leggTilPost(u, i === 0 ? 'start' : i === 7 ? 'finish' : 'normal', { x: i * 10, y: 0 })
      u = settInnILøype(r.utkast, l.id, r.id)
    }
    const gjør = vi.fn()
    render(<IntervallDialog løype={u.event.courses[0]!} utkast={u} gjør={gjør} onLukk={vi.fn()} />)
    fireEvent.change(screen.getByLabelText('Poster i hvert drag'), { target: { value: '2' } })
    fireEvent.click(screen.getByRole('button', { name: 'Merk hver 2. post' }))
    expect(screen.getByRole('table', { name: 'Lengden på dragene' }).querySelectorAll('tbody tr')).toHaveLength(3)
    fireEvent.click(screen.getByRole('radio', { name: 'Drag og lengde' }))
    fireEvent.click(screen.getByRole('button', { name: 'Bruk 3 drag' }))
    const ny = gjør.mock.calls[0]![0] as Løypeutkast
    expect(ny.event.courses[0]!.kartbytter).toEqual([
      { plass: 2, drag: 'tekst' },
      { plass: 4, drag: 'tekst' },
    ])
  })
})
