import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { Map as MapIcon } from 'lucide-react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Fanelinje, Kartvenstre, Kortfliser, Kortlagring, Områdekort } from './Omradekort'

describe('kortet over fanen', () => {
  it('lukkes av Escape og av et trykk utenfor, men ikke av et trykk i det', () => {
    const lukk = vi.fn()
    render(
      <Områdekort tittel="Poster" onLukk={lukk}>
        <p>Innhold</p>
      </Områdekort>,
    )
    fireEvent.click(screen.getByText('Innhold'))
    expect(lukk).not.toHaveBeenCalled()
    fireEvent.keyDown(window, { key: 'Escape' })
    fireEvent.click(document.querySelector('.kortlag')!)
    expect(lukk).toHaveBeenCalledTimes(2)
  })

  it('lukker kortet før flisa gjør sitt, og sier tilstanden til skjermlesere', () => {
    const rekkefølge: string[] = []
    render(
      <Kortfliser
        fliser={[
          { id: 'v', navn: 'Versjoner', ikon: MapIcon, merkelapp: 'v7', onClick: () => rekkefølge.push('åpne') },
        ]}
        onLukk={() => rekkefølge.push('lukk')}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Versjoner, v7' }))
    expect(rekkefølge).toEqual(['lukk', 'åpne'])
  })

  it('deler flisene i bolker med overskrift', () => {
    const flis = (navn: string, bolk?: string) => ({ id: navn, navn, bolk, ikon: MapIcon, onClick: vi.fn() })
    render(
      <Kortfliser
        fliser={[flis('Gjør om'), flis('Navn og dato', 'Om løpet'), flis('Moduler', 'Om løpet'), flis('Hjelp', 'Appen')]}
        onLukk={vi.fn()}
      />,
    )
    expect(screen.getAllByRole('heading').map((h) => h.textContent)).toEqual(['Om løpet', 'Appen'])
    const omLøpet = within(screen.getByRole('region', { name: 'Om løpet' }))
    expect(omLøpet.getAllByRole('button').map((k) => k.textContent)).toEqual(['Navn og dato', 'Moduler'])
  })
})

describe('å lagre eller forkaste i kortet', () => {
  it('har begge knappene, og lukker kortet før de gjør sitt', () => {
    const rekkefølge: string[] = []
    render(
      <Kortlagring
        lagre="Lagre som versjon 3"
        onLagre={() => rekkefølge.push('lagre')}
        onForkast={() => rekkefølge.push('forkast')}
        onLukk={() => rekkefølge.push('lukk')}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Forkast endringene' }))
    fireEvent.click(screen.getByRole('button', { name: 'Lagre som versjon 3' }))
    expect(rekkefølge).toEqual(['lukk', 'forkast', 'lukk', 'lagre'])
  })

  it('slår av begge mens det lagres', () => {
    render(<Kortlagring lagre="Lagrer …" av onLagre={vi.fn()} onForkast={vi.fn()} onLukk={vi.fn()} />)
    for (const knapp of screen.getAllByRole('button')) expect(knapp).toBeDisabled()
  })
})

describe('nederst til venstre i kartet', () => {
  it('står ikke når det ikke er noe å angre og alle postene vises', () => {
    const { container } = render(<Kartvenstre løype={null} />)
    expect(container).toBeEmptyDOMElement()
  })
})

describe('fanelinja på en telefon', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  const FANER = [
    { id: 'kart', navn: 'Kart', harKort: true },
    { id: 'løyper', navn: 'Løyper', harKort: true },
    { id: 'eksport', navn: 'Eksport', harKort: false },
  ]
  /** Tre faner på 100 px hver, i en linje som begynner 740 px ned på skjermen. */
  const MIDT = { kart: 50, løyper: 150, eksport: 250 }

  function vis() {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const i = FANER.findIndex((f) => f.id === this.getAttribute('data-fane'))
      const [left, width] = i < 0 ? [0, 300] : [i * 100, 100]
      return { left, width, right: left + width, top: 740, height: 50, bottom: 790, x: left, y: 740 } as DOMRect
    })
    const onVelg = vi.fn()
    const onÅpne = vi.fn()
    const trykk = vi.fn()
    const { container, unmount } = render(
      <Fanelinje faner={FANER} onVelg={onVelg} onÅpne={onÅpne}>
        {FANER.map((f) => (
          <button key={f.id} data-fane={f.id} onClick={() => trykk(f.id)}>
            {f.navn}
          </button>
        ))}
      </Fanelinje>,
    )
    const fane = (id: keyof typeof MIDT) => container.querySelector(`[data-fane="${id}"]`)!
    const finger = (hva: 'pointerDown' | 'pointerMove' | 'pointerUp' | 'pointerCancel', el: Element | Window, x: number, y = 765) =>
      fireEvent[hva](el, { pointerId: 1, clientX: x, clientY: y, button: 0 })
    return { onVelg, onÅpne, trykk, fane, finger, container, unmount }
  }

  it('velger fanen fingeren slippes på, og bytter ikke underveis', () => {
    const { onVelg, onÅpne, trykk, fane, finger, container } = vis()
    finger('pointerDown', fane('kart'), MIDT.kart)
    finger('pointerMove', window, MIDT.løyper)
    expect(fane('løyper')).toHaveAttribute('data-under')
    expect(container.querySelector('.fanelapp')).toHaveTextContent('Løyper')
    finger('pointerMove', window, MIDT.eksport)
    expect(fane('løyper')).not.toHaveAttribute('data-under')
    expect(onVelg).not.toHaveBeenCalled()
    finger('pointerUp', window, MIDT.eksport)
    expect(onVelg.mock.calls).toEqual([['eksport']])
    expect(container.querySelector('.fanelapp')).toBeNull()
    // Klikket nettleseren kan gi etterpå, skal ikke telle.
    fireEvent.click(fane('kart'))
    expect(trykk).not.toHaveBeenCalled()
    expect(onÅpne).not.toHaveBeenCalled()
  })

  it('åpner kortet for fanen fingeren har glidd til, når den går opp over linja', () => {
    const { onVelg, onÅpne, fane, finger } = vis()
    finger('pointerDown', fane('kart'), MIDT.kart)
    finger('pointerMove', window, MIDT.løyper)
    // Tommelen går i en bue: litt høyere enn der den begynte, men ikke over linja.
    finger('pointerMove', window, MIDT.løyper, 735)
    expect(onÅpne).not.toHaveBeenCalled()
    finger('pointerMove', window, MIDT.løyper, 710)
    finger('pointerMove', window, MIDT.eksport, 600)
    finger('pointerUp', window, MIDT.eksport, 600)
    expect(onÅpne.mock.calls).toEqual([['løyper']])
    expect(onVelg).not.toHaveBeenCalled()
  })

  it('åpner kortet når en fane dras rett opp eller holdes, og svelger klikket etterpå', () => {
    const { onÅpne, trykk, fane, finger } = vis()
    finger('pointerDown', fane('løyper'), MIDT.løyper)
    finger('pointerMove', window, MIDT.løyper + 4, 735)
    expect(onÅpne.mock.calls).toEqual([['løyper']])
    finger('pointerUp', window, MIDT.løyper, 735)
    act(() => vi.advanceTimersByTime(400))

    finger('pointerDown', fane('kart'), MIDT.kart)
    act(() => vi.advanceTimersByTime(500))
    expect(onÅpne).toHaveBeenLastCalledWith('kart')
    finger('pointerUp', window, MIDT.kart)
    fireEvent.click(fane('kart'))
    expect(trykk).not.toHaveBeenCalled()
  })

  it('lar et vanlig trykk gå til knappen, også når fingeren skjelver', () => {
    const { onVelg, onÅpne, trykk, fane, finger } = vis()
    finger('pointerDown', fane('løyper'), MIDT.løyper)
    finger('pointerMove', window, MIDT.løyper + 6, 760)
    finger('pointerUp', window, MIDT.løyper + 6, 760)
    fireEvent.click(fane('løyper'))
    expect(trykk).toHaveBeenCalledWith('løyper')
    act(() => vi.advanceTimersByTime(600))
    expect(onVelg).not.toHaveBeenCalled()
    expect(onÅpne).not.toHaveBeenCalled()
  })

  it('slipper draget når telefonen avbryter det, eller linja forsvinner', () => {
    const { onVelg, onÅpne, fane, finger, unmount } = vis()
    finger('pointerDown', fane('kart'), MIDT.kart)
    finger('pointerMove', window, MIDT.løyper)
    finger('pointerCancel', window, MIDT.løyper)
    expect(fane('løyper')).not.toHaveAttribute('data-under')
    finger('pointerDown', fane('kart'), MIDT.kart)
    unmount()
    act(() => vi.advanceTimersByTime(600))
    expect(onVelg).not.toHaveBeenCalled()
    expect(onÅpne).not.toHaveBeenCalled()
  })
})
