// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { alleVarianter, alleVarianterVisning, løypestruktur } from '../lib/gafling'
import { løypedeler } from '../lib/loypedeler'
import {
  lagGafling,
  leggTilPost,
  nyLøype,
  settDrag,
  settInnILøype,
  settInnVedInnsettingspunkt,
  startUtkast,
  type Løypeutkast,
} from '../lib/loypelegging'
import type { EventData } from '../lib/types'
import { testveimotor } from '../test/veimotor'
import { rullTilValgt } from './loypeleggerHjelpere'
import { Løypeskjema } from './LoypeleggerPostPaneler'

afterEach(cleanup)

/** Start, `antall` poster og mål på rekke, 200 m mellom hver. */
function løp(antall: number) {
  const l = nyLøype(
    startUtkast({ title: 'T', mapScale: 10000, controls: [], courses: [] } as unknown as EventData),
    'Lang',
  )
  let u = l.utkast
  for (let i = 0; i <= antall + 1; i++) {
    const r = leggTilPost(u, i === 0 ? 'start' : i === antall + 1 ? 'finish' : 'normal', { x: i * 20, y: 0 })
    u = settInnILøype(r.utkast, l.id, r.id)
  }
  return { u, id: l.id }
}

/** Skjemaet slik løypeleggeren setter det opp, med et utkast som endres. */
let endre: (f: (u: Løypeutkast) => Løypeutkast) => void
let nå: Løypeutkast
function Skjema({ start, onIntervaller = vi.fn() }: { start: Løypeutkast; onIntervaller?: () => void }) {
  const [u, setU] = useState(start)
  const [veivalgspanel, setVeivalgspanel] = useState(false)
  endre = (f) => setU(f)
  nå = u
  const løype = u.event.courses[0]!
  const varianter = løype.ledd ? alleVarianter(u.event, løype) : []
  const perId = new Map(u.event.controls.map((c) => [c.id, c]))
  return (
    <Løypeskjema
      løype={løype}
      variant={null}
      varianter={varianter}
      onVelgVariant={vi.fn()}
      onTsjekkisk={vi.fn()}
      onIntervaller={onIntervaller}
      onVelgLøype={vi.fn()}
      onKlasser={vi.fn()}
      del={null}
      deler={varianter.length > 0 ? [] : løypedeler(u.event, løype)}
      onVelgDel={vi.fn()}
      poster={løype.controlIds.map((id) => perId.get(id)!)}
      standardSkala={10000}
      valgtId={null}
      utkast={u}
      gjør={setU}
      onVelg={vi.fn()}
      numre={varianter.length > 0 ? alleVarianterVisning(u.event, løype).sekvens : new Map()}
      innsettingspunkt={null}
      setter={false}
      onLeggIGrein={vi.fn()}
      onDupliser={vi.fn()}
      onSlett={vi.fn()}
      veimotor={testveimotor()}
      sprint={false}
      onVeivalg={vi.fn()}
      veivalgspanel={veivalgspanel}
      onVeivalgspanel={setVeivalgspanel}
      veivalgsliste={<p>Veivalgene på strekkene</p>}
      visVeivalg
      onVisVeivalg={vi.fn()}
      visLovlig
      onVisLovlig={vi.fn()}
      onStrekk={vi.fn()}
    />
  )
}
const knapp = () => screen.getByRole('button', { name: /Innstillinger/ })

describe('visningen av løypa', () => {
  const valgt = () => screen.getAllByRole('tab', { selected: true }).map((t) => t.textContent)

  it('«Veivalg» står i stedet for postene, og de andre visningene lukker den', () => {
    render(<Skjema start={løp(3).u} />)
    expect(valgt()).toContain('Liste')
    fireEvent.click(screen.getByRole('tab', { name: 'Veivalg' }))
    expect(screen.getByText('Veivalgene på strekkene')).toBeTruthy()
    expect(valgt()).toEqual(expect.arrayContaining(['Veivalg']))
    expect(valgt()).not.toContain('Liste')
    fireEvent.click(screen.getByRole('tab', { name: 'IOF-ark' }))
    expect(screen.queryByText('Veivalgene på strekkene')).toBeNull()
    expect(valgt()).toContain('IOF-ark')
  })

  it('en poengløype har ingen strekk, og ingen veivalg', () => {
    const { u, id } = løp(3)
    render(<Skjema start={{ ...u, event: { ...u.event, courses: u.event.courses.map((l) => (l.id === id ? { ...l, art: 'poeng' as const } : l)) } }} />)
    expect(screen.queryByRole('tab', { name: 'Veivalg' })).toBeNull()
  })
})

describe('Løypeskjema', () => {
  it('har bare hodet over postene, og innstillingene bak en knapp', () => {
    render(<Skjema start={løp(3).u} />)
    expect(screen.getByRole('heading', { name: 'Lang' })).toBeTruthy()
    expect(screen.getByText('0,80 km · 3 poster')).toBeTruthy()
    expect(knapp().getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByLabelText('Løypetype')).toBeNull()
    fireEvent.click(knapp())
    for (const felt of ['Navn', 'Løypetype', 'Klasser', 'Stigning (m)', 'Nummerering på kart', 'Målestokk for denne løypa']) {
      expect(screen.getByLabelText(felt)).toBeTruthy()
    }
    fireEvent.click(knapp())
    expect(screen.queryByLabelText('Løypetype')).toBeNull()
  })

  it('åpner med innstillingene i en tom løype, og lukker dem ved den første posten uten å miste navnet', () => {
    const { u, id } = løp(0)
    render(<Skjema start={u} />)
    expect(knapp().getAttribute('aria-expanded')).toBe('true')
    const navn = screen.getByLabelText<HTMLInputElement>('Navn')
    act(() => navn.focus())
    fireEvent.change(navn, { target: { value: 'Kort' } })
    // Et trykk rett i kartet, mens feltet ennå har fokus.
    const ny = leggTilPost(nå, 'normal', { x: 10, y: 5 })
    act(() => endre(() => settInnILøype(ny.utkast, id, ny.id, 1)))
    expect(knapp().getAttribute('aria-expanded')).toBe('false')
    expect(nå.event.courses[0]!.name).toBe('Kort')
    expect(nå.event.courses[0]!.controlIds).toHaveLength(3)
  })

  it('viser numrene fra kartet i treet, også når variantene har ulikt', () => {
    const { u, id } = løp(4)
    let g = lagGafling(u, id, 2, 'gafling', 2)
    const gafling = løypestruktur(g.event.courses[0]!).find((l) => l.slag === 'gafling')
    if (gafling?.slag !== 'gafling') throw new Error('ingen gafling')
    const ny = leggTilPost(g, 'normal', { x: 50, y: 20 })
    g = settInnVedInnsettingspunkt(ny.utkast, id, { slag: 'etter', ledd: gafling.greiner[1]!.hode }, ny.id).utkast
    render(<Skjema start={g} />)
    const merker = [...document.querySelectorAll('.postrad')].map((r) => [
      r.querySelector('strong')!.textContent,
      r.querySelector('.postrad-merke')!.textContent,
    ])
    expect(merker.filter(([, nr]) => nr)).toEqual([
      ['31', '1'],
      ['32', '2'],
      ['35', '3'],
      ['33', '3/4'],
      ['34', '4/5'],
    ])
  })

  describe('greinene i en gafling', () => {
    /** Gaflet fra 31, med post 34 i grein B, i en liste på `bredde` piksler. */
    function gaflet(bredde: number) {
      vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(bredde)
      const { u, id } = løp(3)
      const g = lagGafling(u, id, 1, 'gafling', 2)
      const gafling = løypestruktur(g.event.courses[0]!).find((l) => l.slag === 'gafling')
      if (gafling?.slag !== 'gafling') throw new Error('ingen gafling')
      const ny = leggTilPost(g, 'normal', { x: 50, y: 20 })
      render(
        <Skjema
          start={settInnVedInnsettingspunkt(ny.utkast, id, { slag: 'etter', ledd: gafling.greiner[1]!.hode }, ny.id).utkast}
        />,
      )
    }
    afterEach(() => vi.restoreAllMocks())

    it('står ved siden av hverandre når lista er bred nok', () => {
      gaflet(340)
      const greiner = document.querySelector<HTMLElement>('.gaffel.spalter > .gaffel-greiner')!
      expect(greiner.style.gridTemplateColumns.match(/minmax/g)).toHaveLength(2)
      expect(screen.getByRole('group', { name: 'Grein A: 31 – 32' })).toBeTruthy()
      expect(screen.getByRole('group', { name: 'Grein B: 31 – 34 – 32' }).querySelector('.postrad.i-spalte')).toBeTruthy()
    })

    it('står under hverandre når den er for smal', () => {
      gaflet(140)
      expect(document.querySelector('.gaffel')).toBeTruthy()
      expect(document.querySelector('.gaffel.spalter')).toBeNull()
      expect(screen.getByRole('group', { name: 'Grein B: 31 – 34 – 32' })).toBeTruthy()
    })
  })

  it('har dragene på rad, og «Intervaller …» bak dem', () => {
    const { u, id } = løp(4)
    const onIntervaller = vi.fn()
    render(<Skjema start={settDrag(u, id, ['3'], 'tekst')} onIntervaller={onIntervaller} />)
    expect(screen.getByRole('button', { name: 'Drag 1: 0,40 km, Start – 32, 2 poster' })).toBeTruthy()
    expect(screen.getByRole('button', { name: /^Drag 2/ })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Intervaller …' }))
    expect(onIntervaller).toHaveBeenCalled()
  })
})

describe('rullTilValgt', () => {
  /** En liste på 100–500 px med et hode på 60, og rader på 30 px fra `topper`. */
  function liste(rader: { topp: number; valgt?: boolean; ledd?: string; merke?: boolean }[]) {
    const el = document.createElement('div')
    const boks = (e: HTMLElement, topp: number, høyde: number) => {
      e.getBoundingClientRect = () => new DOMRect(0, topp, 300, høyde)
    }
    boks(el, 100, 400)
    const hode = document.createElement('div')
    hode.className = 'løypehode'
    Object.defineProperty(hode, 'offsetHeight', { value: 60 })
    el.append(hode)
    for (const r of rader) {
      const rad = document.createElement('div')
      if (r.valgt) rad.setAttribute('aria-current', 'true')
      if (r.merke) rad.className = 'treplass her'
      if (r.ledd) rad.dataset.ledd = r.ledd
      boks(rad, r.topp, 30)
      el.append(rad)
    }
    el.scrollTop = 200
    rullTilValgt(el)
    return el.scrollTop
  }

  it('står i ro når raden synes', () => {
    expect(liste([{ topp: 300, valgt: true }])).toBe(200)
  })

  it('ruller akkurat så langt at raden kommer fram, under hodet eller over panelet', () => {
    expect(liste([{ topp: 120, valgt: true }])).toBe(200 - (100 + 60 + 6 - 120))
    expect(liste([{ topp: 600, valgt: true }])).toBe(200 + (630 - 494))
  })

  it('tar med merket for neste post rett under raden', () => {
    expect(liste([{ topp: 460, valgt: true, ledd: 'a' }, { topp: 490, merke: true, ledd: 'a' }])).toBe(200 + (520 - 494))
  })

  it('velger raden foran merket når posten står flere steder', () => {
    const rader = [
      { topp: 0, valgt: true, ledd: 'a' },
      { topp: 300, valgt: true, ledd: 'b' },
      { topp: 330, merke: true, ledd: 'b' },
    ]
    expect(liste(rader)).toBe(200)
  })

  it('ruller til merket alene når ingen post er valgt', () => {
    expect(liste([{ topp: 700, merke: true, ledd: 'a' }])).toBe(200 + (730 - 494))
  })
})
