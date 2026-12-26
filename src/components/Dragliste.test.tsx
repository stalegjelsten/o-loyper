// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { dragVedGaflingene } from '../lib/gafling'
import {
  lagGafling,
  leggTilPost,
  nyLøype,
  settDrag,
  settInnILøype,
  settInnVedInnsettingspunkt,
  startUtkast,
} from '../lib/loypelegging'
import type { EventData } from '../lib/types'
import { Dragliste } from './LoypeleggerPostPaneler'

afterEach(cleanup)

/** Start, fire poster og mål, 200 m mellom hver. */
function løp() {
  const l = nyLøype(
    startUtkast({ title: 'T', mapScale: 10000, controls: [], courses: [] } as unknown as EventData),
    'Lang',
  )
  let u = l.utkast
  for (let i = 0; i <= 5; i++) {
    const r = leggTilPost(u, i === 0 ? 'start' : i === 5 ? 'finish' : 'normal', { x: i * 20, y: 0 })
    u = settInnILøype(r.utkast, l.id, r.id)
  }
  return { u, id: l.id }
}
const lengder = () => [...document.querySelectorAll('.delrad-lengde')].map((e) => e.textContent)

describe('Dragliste', () => {
  it('viser lengden på hvert drag, og velger draget som trykkes på', () => {
    const { u, id } = løp()
    const med = settDrag(u, id, ['3'], 'tekst').event
    const onVelg = vi.fn()
    const vis = (valgt: number | null) => (
      <Dragliste løype={med.courses[0]!} variant={null} event={med} del={{ valgt, onVelg }} />
    )
    const { rerender } = render(vis(null))
    expect(lengder()).toEqual(['0,40', '0,60'])
    fireEvent.click(screen.getByRole('button', { name: /Drag 2/ }))
    expect(onVelg).toHaveBeenLastCalledWith(1)
    rerender(vis(1))
    fireEvent.click(screen.getByRole('button', { name: /Drag 2/ }))
    expect(onVelg).toHaveBeenLastCalledWith(null)
  })

  it('viser ingenting uten drag', () => {
    const { u } = løp()
    const { container } = render(<Dragliste løype={u.event.courses[0]!} variant={null} event={u.event} del={null} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('viser spennet mellom variantene i en gaflet løype, og én variant når den er valgt', () => {
    const start = løp()
    let u = lagGafling(start.u, start.id, 2, 'gafling', 2)
    const hode = u.event.courses[0]!.ledd!.find((x) => x.gafling)!.gafling!.greiner[1]!
    const ny = leggTilPost(u, 'normal', { x: 50, y: 24 })
    u = settInnVedInnsettingspunkt(ny.utkast, start.id, { slag: 'etter', ledd: hode }, ny.id).utkast
    const event = settDrag(u, start.id, dragVedGaflingene(u.event, u.event.courses[0]!), 'tekst').event
    render(<Dragliste løype={event.courses[0]!} variant={null} event={event} del={null} />)
    expect(lengder()).toEqual(['0,40', '0,20–0,52', '0,40'])
    expect(screen.queryByRole('button')).toBeNull()
    cleanup()
    render(<Dragliste løype={event.courses[0]!} variant="B" event={event} del={null} />)
    expect(lengder()).toEqual(['0,40', '0,52', '0,40'])
  })
})
