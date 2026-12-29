import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { Innfeltvalg } from './Innfeltvalg'
import type { Innfeltramme } from '../lib/innfelt'
import { FORHÅNDSVALG } from '../lib/trykk/kartfilter'

afterEach(cleanup)

const RAMME: Innfeltramme = {
  id: '1',
  art: 'ramme',
  punkter: [{ x: 0, y: 20 }, { x: 40, y: 0 }],
  innfelt: { midt: { x: 0, y: 0 }, målestokk: 5000 },
}

function Panel({ bildekart, siste }: { bildekart?: boolean; siste: { o: Innfeltramme } }) {
  const [o, setO] = useState(RAMME)
  siste.o = o
  return (
    <Innfeltvalg
      objekt={o}
      utskriftsmålestokk={10000}
      bildekart={bildekart}
      endre={(felt) => setO((f) => ({ ...f, ...felt }) as Innfeltramme)}
    />
  )
}

describe('Innfeltvalg', () => {
  it('følger kartet rundt til et eget kartinnhold velges, og kan gå tilbake', () => {
    const siste = { o: RAMME }
    render(<Panel siste={siste} />)
    const valg = screen.getByLabelText('Kartinnhold') as HTMLSelectElement
    expect(valg.value).toBe('rundt')
    fireEvent.change(valg, { target: { value: 'kurvekart' } })
    expect(siste.o.innfelt.filter).toEqual(FORHÅNDSVALG.find((f) => f.id === 'kurvekart')!.filter)
    expect(valg.value).toBe('kurvekart')
    fireEvent.change(valg, { target: { value: 'normalt' } })
    expect(siste.o.innfelt.filter).toEqual({ skjul: [] })
    fireEvent.change(valg, { target: { value: 'rundt' } })
    expect(siste.o.innfelt.filter).toBeUndefined()
  })

  it('lar symbolgruppene krysses av ett og ett fra kartet som er valgt', () => {
    const siste = { o: RAMME }
    render(<Panel siste={siste} />)
    fireEvent.change(screen.getByLabelText('Kartinnhold'), { target: { value: 'kurvekart' } })
    fireEvent.change(screen.getByLabelText('Kartinnhold'), { target: { value: 'eget' } })
    fireEvent.click(screen.getByLabelText('Stein og stup (2xx)'))
    fireEvent.click(screen.getByLabelText('Gråtoner'))
    expect(siste.o.innfelt.filter).toEqual({ skjul: ['vann', 'vegetasjon', 'stier', 'menneskeskapt'], gråtoner: true })
  })

  it('tilbyr bare gråtoner for et kart som er et bilde', () => {
    render(<Panel bildekart siste={{ o: RAMME }} />)
    const valg = [...screen.getByLabelText('Kartinnhold').querySelectorAll('option')].map((o) => o.textContent)
    expect(valg).toEqual(['Som kartet rundt', 'Normalt kart', 'Gråtoner'])
  })
})
