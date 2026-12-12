import { describe, expect, it } from 'vitest'
import {
  bareValgte,
  feltendringer,
  forslagTilNotat,
  medFeltendringer,
  oppsummerFeltendringer,
} from './commit'
import { erFlyttet } from './control'
import type { Control, ControlStatus, EventData } from './types'

function post(over: Partial<Control> = {}): Control {
  return {
    id: '31',
    kind: 'normal',
    code: '31',
    x: 100,
    y: 100,
    descriptions: [{ box: 'D', ref: '1.3' }],
    ...over,
  }
}

function arrangement(over: Partial<EventData> = {}): EventData {
  return {
    title: 'Testløp',
    mapFile: 'kart.ocd',
    // 1:10 000 gir 10 meter terreng per millimeter på kartet.
    mapScale: 10000,
    controls: [post()],
    courses: [],
    ...over,
  }
}

function statuser(...rader: ControlStatus[]): Map<string, ControlStatus> {
  return new Map(rader.map((r) => [r.controlId, r]))
}

describe('hva som venter på å bli en versjon', () => {
  it('finner ingenting når ingen har rettet noe', () => {
    const event = arrangement()
    const s = statuser({ controlId: '31', state: 'utsatt' })
    expect(feltendringer(event, s)).toEqual([])
  })

  it('måler flyttingen i meter i terrenget, ikke i millimeter på kartet', () => {
    const event = arrangement()
    const s = statuser({
      controlId: '31',
      state: 'utsatt',
      adjusted: { x: 104, y: 100 },
    })

    const [endring] = feltendringer(event, s)
    expect(endring.arter).toEqual(['flyttet'])
    // 4 mm på et 1:10 000-kart er 40 meter.
    expect(endring.movedM).toBeCloseTo(40)
  })

  it('tar med en rettet postkode, og hva løypefila sa', () => {
    const event = arrangement()
    const s = statuser({ controlId: '31', state: 'utsatt', code: '13' })

    const [endring] = feltendringer(event, s)
    expect(endring.arter).toEqual(['kode'])
    expect(endring.fraKode).toBe('31')
    expect(endring.tilKode).toBe('13')
    expect(endring.label).toBe('13')
  })

  it('ser ikke en endring i beskrivelser som bare er sortert annerledes', () => {
    // Løypefila skriver kolonnene i den rekkefølgen de sto i fila, mens
    // redigeringen i appen sorterer dem. Rekkefølgen er ikke en endring.
    const event = arrangement({
      controls: [
        post({
          descriptions: [
            { box: 'G', ref: '12.1N' },
            { box: 'D', ref: '1.3' },
          ],
        }),
      ],
    })
    const s = statuser({
      controlId: '31',
      state: 'utsatt',
      descriptions: [
        { box: 'D', ref: '1.3' },
        { box: 'G', ref: '12.1N' },
      ],
    })

    expect(feltendringer(event, s)).toEqual([])
  })

  it('ser en endret beskrivelse, med kolonnen og hva den ble', () => {
    const event = arrangement()
    const s = statuser({
      controlId: '31',
      state: 'utsatt',
      descriptions: [{ box: 'D', ref: '1.10' }],
    })

    const [endring] = feltendringer(event, s)
    expect(endring.arter).toEqual(['beskrivelse'])
    expect(endring.beskrivelser?.[0]).toContain('D:')
  })

  it('setter det som er flyttet øverst, og lengste flytting først', () => {
    const event = arrangement({
      controls: [post(), post({ id: '32', code: '32', x: 200 }), post({ id: '33', code: '33', x: 300 })],
    })
    const s = statuser(
      { controlId: '31', state: 'utsatt', code: '99' },
      { controlId: '32', state: 'utsatt', adjusted: { x: 201, y: 100 } },
      { controlId: '33', state: 'utsatt', adjusted: { x: 305, y: 100 } },
    )

    expect(feltendringer(event, s).map((e) => e.controlId)).toEqual([
      '33',
      '32',
      '31',
    ])
  })
})

describe('løypa med feltendringene skrevet inn', () => {
  it('flytter posten dit den faktisk står', () => {
    const event = arrangement()
    const s = statuser({
      controlId: '31',
      state: 'utsatt',
      adjusted: { x: 104, y: 103 },
    })

    const ny = medFeltendringer(event, s)
    expect(ny.controls[0].x).toBe(104)
    expect(ny.controls[0].y).toBe(103)
  })

  it('gjør rettelsene til noe som ikke lenger er en endring', () => {
    // Dette er kjernen: overstyringen på statusen kan ikke slettes, for
    // løypeversjoner ligger på hver enhet for seg. I stedet peker den nå på
    // samme sted som løypa selv, og skal derfor ikke meldes som en flytting.
    const event = arrangement()
    const s = statuser({
      controlId: '31',
      state: 'utsatt',
      adjusted: { x: 104, y: 103 },
      code: '13',
      descriptions: [{ box: 'D', ref: '1.10' }],
    })

    const ny = medFeltendringer(event, s)

    expect(feltendringer(ny, s)).toEqual([])
    expect(erFlyttet(ny.controls[0], s.get('31'))).toBe(false)
  })

  it('lar løypefilas verdier stå der ingen har rettet noe', () => {
    const event = arrangement()
    const ny = medFeltendringer(event, statuser())
    expect(ny.controls[0]).toEqual(event.controls[0])
  })

  it('regner om lengden på løyper som har fått en post flyttet', () => {
    const event = arrangement({
      controls: [
        post({ id: 'S', kind: 'start', code: undefined, x: 0, y: 0 }),
        post({ id: '31', x: 100, y: 0 }),
      ],
      courses: [
        { id: 'c1', name: 'A', controlIds: ['S', '31'], lengthM: 1000 },
        { id: 'c2', name: 'B', controlIds: ['S'], lengthM: 500 },
      ],
    })
    const s = statuser({
      controlId: '31',
      state: 'utsatt',
      adjusted: { x: 150, y: 0 },
    })

    const ny = medFeltendringer(event, s)
    // 150 mm på 1:10 000 er 1500 meter.
    expect(ny.courses[0].lengthM).toBe(1500)
    // Løypa uten den flyttede posten røres ikke.
    expect(ny.courses[1].lengthM).toBe(500)
  })

  it('rører ikke knekkpunktene i strekkene', () => {
    // Knekken hører til terrenget mellom postene, ikke til posten: en ring
    // flyttet noen meter skal ikke flytte veien utenom det forbudte området.
    const event = arrangement({
      controls: [post({ id: 'S', kind: 'start', code: undefined, x: 0, y: 0 }), post()],
      legs: [
        { fromId: 'S', toId: '31', bends: [{ x: 50, y: 50 }], merking: 'ingen' },
      ],
    })
    const s = statuser({
      controlId: '31',
      state: 'utsatt',
      adjusted: { x: 120, y: 100 },
    })

    expect(medFeltendringer(event, s).legs).toEqual(event.legs)
  })
})

describe('utvalget som skal med i versjonen', () => {
  const event = arrangement({
    controls: [post(), post({ id: '32', code: '32', x: 200, y: 100 })],
  })
  const s = statuser(
    { controlId: '31', state: 'utsatt', adjusted: { x: 110, y: 100 } },
    { controlId: '32', state: 'utsatt', code: '99' },
  )

  it('skriver bare inn rettelsene på postene som er plukket', () => {
    const ny = medFeltendringer(event, bareValgte(s, new Set(['31'])))

    // Posten som er med, står der den ble dratt.
    expect(ny.controls[0].x).toBe(110)
    // Den andre står med det løypefila sier, koden inkludert.
    expect(ny.controls[1]).toEqual(event.controls[1])
  })

  it('lar rettelsene som ikke ble med, stå som forslag', () => {
    const ny = medFeltendringer(event, bareValgte(s, new Set(['31'])))

    // Statusen er ikke rørt: den nye versjonen viser fortsatt at koden på 32
    // er rettet i felt, og den kan tas med i en senere versjon.
    const igjen = feltendringer(ny, s)
    expect(igjen.map((e) => e.controlId)).toEqual(['32'])
  })

  it('gir en tom versjon når ingenting er plukket', () => {
    const ny = medFeltendringer(event, bareValgte(s, new Set()))
    expect(ny.controls).toEqual(event.controls)
  })
})

describe('oppsummeringen', () => {
  it('teller hver art for seg', () => {
    const event = arrangement({
      controls: [post(), post({ id: '32', code: '32', x: 200 })],
    })
    const s = statuser(
      { controlId: '31', state: 'utsatt', adjusted: { x: 110, y: 100 } },
      { controlId: '32', state: 'utsatt', code: '99' },
    )

    expect(oppsummerFeltendringer(feltendringer(event, s))).toBe(
      '1 flyttet · 1 med ny kode',
    )
  })

  it('foreslår et notat som forklarer hva som skjedde', () => {
    const event = arrangement()
    const s = statuser({
      controlId: '31',
      state: 'utsatt',
      adjusted: { x: 110, y: 100 },
    })

    expect(forslagTilNotat(feltendringer(event, s))).toContain('Flyttet 31')
  })

  it('sier fra når det ikke er noe å ta med', () => {
    expect(oppsummerFeltendringer([])).toBe('Ingen endringer å ta med')
  })
})
