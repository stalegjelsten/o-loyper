import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { AndreKlubberBryter, medAndreKlubber, useAndreKlubber } from './AndreKlubber'

const kart = [
  { id: 'a', bruksavtale: false },
  { id: 'b', bruksavtale: true },
]

function Prøve() {
  const [vis, setVis] = useAndreKlubber()
  return (
    <>
      <AndreKlubberBryter kart={kart} vis={vis} onEndre={setVis} />
      <p>{medAndreKlubber(kart, vis).map((k) => k.id).join(',')}</p>
    </>
  )
}

describe('andre klubbers kart', () => {
  // Testmiljøet har ikke alltid lagring; en enkel en holder.
  beforeEach(() => {
    const lager = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => lager.get(k) ?? null,
      setItem: (k: string, v: string) => void lager.set(k, v),
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('viser bare egne kart til bryteren slås på, og husker valget', () => {
    const { unmount } = render(<Prøve />)
    expect(screen.getByText('a')).toBeTruthy()
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: /Andre klubbers kart/ }))
    })
    expect(screen.getByText('a,b')).toBeTruthy()
    unmount()
    render(<Prøve />)
    expect(screen.getByText('a,b')).toBeTruthy()
  })

  it('står ikke når ingen kart er andre klubbers', () => {
    render(<AndreKlubberBryter kart={[kart[0]!]} vis={false} onEndre={() => {}} />)
    expect(screen.queryByRole('button')).toBeNull()
  })
})
