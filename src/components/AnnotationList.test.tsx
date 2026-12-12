import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { AnnotationList, type AnnotationListProps } from './AnnotationList'
import type { Annotation } from '../lib/annotations'

const kommentar = (over: Partial<Annotation> = {}): Annotation => ({
  id: 'a1',
  eventId: 'ev1',
  geometry: { kind: 'lapp', at: { x: 10, y: 20 } },
  text: 'For tett vegetasjon her',
  at: '2026-07-01T10:00:00.000Z',
  status: 'åpen',
  replies: [],
  ...over,
})

function oppsett(over: Partial<AnnotationListProps> = {}) {
  const props: AnnotationListProps = {
    annotations: [kommentar()],
    mapScale: 10000,
    onSelect: vi.fn(),
    ...over,
  }
  render(<AnnotationList {...props} />)
  return props
}

describe('oversikten over kommentarer', () => {
  it('teller åpne og løste hver for seg', () => {
    oppsett({
      annotations: [
        kommentar({ id: 'a1' }),
        kommentar({ id: 'a2' }),
        kommentar({ id: 'a3', status: 'løst' }),
      ],
    })
    // Det som gjenstår er tallet man er ute etter; totalen står ved siden av.
    expect(screen.getByText('åpne').previousSibling).toHaveTextContent('2')
    expect(screen.getByText('løste').previousSibling).toHaveTextContent('1')
    expect(screen.getByText('totalt').previousSibling).toHaveTextContent('3')
  })

  it('setter uløste i egen gruppe over de løste, og notatene nederst', () => {
    oppsett({
      annotations: [
        kommentar({ id: 'a1' }),
        kommentar({ id: 'a2', status: 'løst' }),
        kommentar({ id: 'a3', type: 'notat' }),
      ],
    })
    const grupper = screen.getAllByRole('heading')
    expect(grupper[0]).toHaveTextContent('Åpne kommentarer (1)')
    expect(grupper[1]).toHaveTextContent('Løste kommentarer (1)')
    expect(grupper[2]).toHaveTextContent('Notat (1)')
  })

  it('teller ikke notat som noe som gjenstår', () => {
    // Et notat er en huskelapp, ikke en oppgave. Telte det med, ville de tingene
    // som faktisk må ordnes druknet i lapper som bare er greie å vite.
    oppsett({
      annotations: [
        kommentar({ id: 'a1' }),
        kommentar({ id: 'a2', type: 'notat' }),
      ],
    })
    expect(screen.getByText('åpne').previousSibling).toHaveTextContent('1')
    expect(screen.getByText('notat').previousSibling).toHaveTextContent('1')
  })

  it('viser lengden på en pil i meter terreng', () => {
    // 30 mm i kartet med målestokk 1:10 000 er 300 meter.
    oppsett({
      annotations: [
        kommentar({
          geometry: { kind: 'pil', from: { x: 0, y: 0 }, to: { x: 30, y: 0 } },
        }),
      ],
    })
    expect(screen.getByRole('button')).toHaveTextContent('300 m')
  })

  it('viser posten kommentaren er knyttet til', () => {
    oppsett({
      annotations: [kommentar({ controlId: 'c1' })],
      controlLabel: (id) => (id === 'c1' ? '31' : undefined),
    })
    expect(screen.getByRole('button')).toHaveTextContent('post 31')
  })

  it('sier hva en kommentar uten tekst er, framfor å bli en tom rad', () => {
    oppsett({
      annotations: [
        kommentar({
          text: '   ',
          geometry: { kind: 'pil', from: { x: 0, y: 0 }, to: { x: 1, y: 1 } },
        }),
      ],
    })
    expect(screen.getByRole('button')).toHaveTextContent('Pil uten tekst')
  })

  it('teller svar, så en pågående samtale er synlig fra lista', () => {
    oppsett({
      annotations: [
        kommentar({
          replies: [{ text: 'Enig', at: '2026-07-02T10:00:00.000Z' }],
        }),
      ],
    })
    expect(screen.getByRole('button')).toHaveTextContent('1 svar')
  })

  it('melder fra når kommentaren velges', async () => {
    const props = oppsett()
    await userEvent.click(screen.getByRole('button'))
    expect(props.onSelect).toHaveBeenCalledWith('a1')
  })

  it('forteller hvordan man setter den første kommentaren', () => {
    oppsett({ annotations: [] })
    expect(screen.getByText(/Ingen kommentarer ennå/)).toBeInTheDocument()
  })
})
