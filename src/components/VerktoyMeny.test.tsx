import { fireEvent, render, screen, within } from '@testing-library/react'
import { Map as MapIcon } from 'lucide-react'
import { describe, expect, it, vi } from 'vitest'
import { iBolker, somFliser, Verktoyliste, type Verktoy } from './VerktoyMeny'

const rad = (navn: string, bolk?: string, over: Partial<Verktoy> = {}): Verktoy => ({
  id: navn,
  navn,
  bolk,
  ikon: MapIcon,
  hjelp: `Om ${navn}`,
  ariaLabel: navn,
  onClick: vi.fn(),
  ...over,
})

describe('radene med verktøy', () => {
  it('samler det som står etter hverandre i samme bolk, i samme rekkefølge', () => {
    const rader = [rad('Rediger'), rad('Kartfil', 'Kartet'), rad('Kalibrering', 'Kartet'), rad('Sammenlign', 'Endringer')]
    expect(iBolker(rader).map((b) => [b.navn, b.rader.map((r) => r.navn)])).toEqual([
      [undefined, ['Rediger']],
      ['Kartet', ['Kartfil', 'Kalibrering']],
      ['Endringer', ['Sammenlign']],
    ])
    expect(iBolker([])).toEqual([])
  })

  it('viser bolkene som navngitte grupper, og rader uten bolk uten overskrift', () => {
    render(<Verktoyliste verktoy={[rad('Rediger'), rad('Kartfil', 'Kartet'), rad('Kalibrering', 'Kartet')]} />)
    expect(screen.getAllByRole('heading')).toHaveLength(1)
    const kartet = within(screen.getByRole('group', { name: 'Kartet' }))
    expect(kartet.getAllByRole('button')).toHaveLength(2)
    expect(kartet.queryByRole('button', { name: 'Rediger' })).not.toBeInTheDocument()
  })

  it('lukker menyen før raden gjør sitt', () => {
    const rekkefølge: string[] = []
    render(
      <Verktoyliste
        verktoy={[rad('Kartfil', 'Kartet', { onClick: () => rekkefølge.push('åpne') })]}
        onValgt={() => rekkefølge.push('lukk')}
      />,
    )
    fireEvent.click(screen.getByRole('menuitem', { name: 'Kartfil' }))
    expect(rekkefølge).toEqual(['lukk', 'åpne'])
  })

  it('tar med bolken og det korte navnet til flisene på telefon', () => {
    expect(somFliser([rad('Kartfil og kartversjoner', 'Kartet', { kort: 'Kartfil' })])[0]).toMatchObject({
      navn: 'Kartfil',
      bolk: 'Kartet',
    })
  })
})
