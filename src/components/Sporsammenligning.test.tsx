import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { Avspilling } from './Avspilling'
import { Avspillingsklokke, type Avspillingsspor, type Avspillingsvalg, tidslinje } from '../lib/avspilling'
import { fraStart } from '../lib/avspillingstid'
import { Sporkartlag } from '../lib/sporkartlag'

/** En løper gjennom stedene (meter), med sekundene hvert strekk tok, og `om` meter til siden på det midterste. */
function løper(id: string, navn: string, farge: string, sek: number[], om = 0): Avspillingsspor {
  const poster = [[0, 0], [300, 0], [300, 400], [0, 400]]
  const punkter = [{ x: 0, y: 0, t: 0, m: 0 }]
  const tider = [0]
  let t = 0
  let m = 0
  for (let i = 0; i < 3; i++) {
    const [a, b] = [poster[i], poster[i + 1]]
    const via = i === 1 && om ? [a, [a[0] + om, a[1]], [a[0] + om, b[1]], b] : [a, b]
    const biter = via.slice(1).map((q, k) => ({ p: via[k], q, l: Math.hypot(q[0] - via[k][0], q[1] - via[k][1]) }))
    const alt = biter.reduce((s, q) => s + q.l, 0)
    for (let s = 1; s <= sek[i]; s++) {
      let d = (alt * s) / sek[i]
      const bit = biter.find((q) => d <= q.l + 1e-9 || ((d -= q.l), false)) ?? biter.at(-1)!
      const f = Math.min(1, d / bit.l)
      t += 1000
      punkter.push({
        x: (bit.p[0] + (bit.q[0] - bit.p[0]) * f) / 10,
        y: (bit.p[1] + (bit.q[1] - bit.p[1]) * f) / 10,
        t,
        m: m + (alt * s) / sek[i],
      })
    }
    m += alt
    tider.push(t)
  }
  return {
    id,
    navn,
    farge,
    punkter,
    poster: ['s', '1', '2', 'm'],
    passeringer: { løype: 'l1', løypenavn: 'Lang', koder: ['31', '32', 'Mål'], tider },
  }
}

const spor = [
  løper('k', 'Kari Kartleser', '#e6194b', [75, 100, 75]),
  løper('o', 'Ola Omvei', '#0072ce', [75, 180, 75], 150),
  løper('p', 'Per Post', '#f57c00', [80, 105, 80]),
]

function Vert({ kartlag, start }: { kartlag: Sporkartlag; start?: Partial<Avspillingsvalg> }) {
  const [valg, setValg] = useState<Avspillingsvalg>({ felles: true, hale: null, ...start })
  const [klokke] = useState(() => {
    const k = new Avspillingsklokke()
    const { fra, til } = tidslinje(fraStart(spor), true)
    k.settGrenser(fra, til)
    return k
  })
  return (
    <Avspilling
      klokke={klokke}
      spor={spor}
      alleSpor={spor}
      vegvalg={[]}
      valg={valg}
      onValg={setValg}
      kartlag={kartlag}
      justertStart={{ ms: {}, sett: () => {}, herfra: () => {} }}
    />
  )
}

describe('sammenligningen i ruta ved kartet', () => {
  it('viser summene, hva som avgjorde og alle strekkene, og går til strekket', async () => {
    render(<Vert kartlag={new Sporkartlag()} />)
    await userEvent.click(screen.getByRole('button', { name: 'Sammenlign' }))
    const rute = screen.getByRole('region', { name: 'Sammenligning av løperne' })
    const [sum, strekk] = within(rute).getAllByRole('table')
    expect(within(sum).getAllByRole('row')[1].textContent).toContain('Kari Kartleser4:10best')
    expect(within(sum).getAllByRole('row').at(-1)!.textContent).toContain('Beste strekktider4:10')
    expect(within(strekk).getByRole('button', { name: '31 → 32' })).toBeTruthy()
    expect(within(rute).getByRole('img', { name: 'Tiden bak langs løypa' })).toBeTruthy()

    const funn = within(rute).getByRole('button', { name: /Ola Omvei tapte rundt/ })
    expect(funn.textContent).toContain('31 → 32')
    await userEvent.click(funn)
    expect(screen.getByText('Sammenligning · 31 → 32')).toBeTruthy()
    expect(within(rute).getByText('Vegvalgene')).toBeTruthy()
    expect(within(rute).getByText('til høyre')).toBeTruthy()
  })

  it('tar bort og legger til løpere', async () => {
    render(<Vert kartlag={new Sporkartlag()} />)
    await userEvent.click(screen.getByRole('button', { name: 'Sammenlign' }))
    await userEvent.click(screen.getByRole('button', { name: 'Ta bort Per Post' }))
    expect(screen.queryByRole('button', { name: 'Ta bort Per Post' })).toBeNull()
    await userEvent.selectOptions(screen.getByLabelText('Legg til en løper'), 'p')
    expect(screen.getByRole('button', { name: 'Ta bort Per Post' })).toBeTruthy()
  })

  it('setter to mot hverandre, og legger strekene i kartet bare der de løp hver sin vei', async () => {
    const kartlag = new Sporkartlag()
    render(<Vert kartlag={kartlag} start={{ duell: ['k', 'o'], valgte: ['k', 'o'] }} />)
    await userEvent.click(screen.getByRole('button', { name: 'To og to' }))
    expect(screen.getByRole('heading', { name: 'Kari Kartleser 1:20 raskere' })).toBeTruthy()
    // Hele løpet: ett tall på strekket som skilte dem, og ingen streker.
    expect(kartlag.duell!.lapper.map((l) => [l.tekst, l.farge])).toEqual([['1:20', '#e6194b']])
    expect(kartlag.duell!.streker).toEqual([])
    await userEvent.click(screen.getByRole('button', { name: /^31 → 32ulik vei/ }))
    expect(kartlag.duell!.streker.length).toBeGreaterThan(5)
    expect(screen.getByText('Hvem som ledet')).toBeTruthy()
    // Velges den andre løperen, bytter de side.
    await userEvent.selectOptions(screen.getByLabelText('Løper til venstre'), 'o')
    expect((screen.getByLabelText('Løper til høyre') as HTMLSelectElement).value).toBe('k')
    await userEvent.click(screen.getByRole('button', { name: 'Tider' }))
    expect(screen.queryByText('Hvem som ledet')).toBeNull()
    expect(kartlag.duell).toBeNull()
  })
})
