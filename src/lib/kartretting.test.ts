import { describe, expect, it } from 'vitest'
import { LINJEOBJEKT, TOMT_UTKAST, endringslogg, medNytt, type Kartobjekt, type Kartutkast } from './kartobjekt'
import {
  medIRetting,
  medRetting,
  rettingFor,
  rettingene,
  utenIRetting,
  utenRetting,
  ventende,
} from './kartretting'

const linje = (nøkkel: number, x: number): Kartobjekt => ({
  nøkkel,
  sym: 506000,
  type: LINJEOBJEKT,
  ang: 0,
  punkter: [
    { x, y: 0, xf: 0, yf: 0 },
    { x: x + 100, y: 0, xf: 0, yf: 0 },
  ],
})

const fila = new Map([5, 6, 7].map((n) => [n, linje(n, n * 100)]))
const fraFila = (n: number) => fila.get(n)

function utkast(): Kartutkast {
  const { utkast: u } = medNytt(TOMT_UTKAST, linje(0, 0), -1)
  return { ...u, endret: { 5: linje(5, 999) }, slettet: [6] }
}

describe('kartrettinger', () => {
  it('samler det som venter, og det neste begynner på nytt', () => {
    const u = medRetting(utkast(), '  Stien er flyttet ', undefined, 'a')
    expect(u.rettinger).toEqual([{ id: 'a', kommentar: 'Stien er flyttet', nøkler: [6, 5, -1] }])
    expect(ventende(u)).toEqual([])
    const videre = { ...u, slettet: [...u.slettet, 7] }
    expect(ventende(videre)).toEqual([7])
    expect(rettingFor(videre, 5)?.id).toBe('a')
  })

  it('lar et objekt høre til bare én retting', () => {
    let u = medRetting(utkast(), 'første', [5, 6], 'a')
    u = medRetting(u, 'andre', [6, -1], 'b')
    expect(u.rettinger!.map((r) => [r.id, r.nøkler])).toEqual([
      ['a', [5]],
      ['b', [6, -1]],
    ])
    u = medIRetting(u, 'b', [5])
    expect(u.rettinger!.map((r) => r.id)).toEqual(['b'])
  })

  it('tar ut og løser opp uten å røre endringene', () => {
    let u = medRetting(utkast(), 'x', undefined, 'a')
    u = utenIRetting(u, 5)
    expect(ventende(u)).toEqual([5])
    u = utenRetting(u, 'a')
    expect(ventende(u).sort()).toEqual([-1, 5, 6])
    expect(u.slettet).toEqual([6])
  })

  it('glemmer objekter som ikke lenger er endret', () => {
    const u = medRetting(utkast(), 'x', undefined, 'a')
    const angret = { ...u, nye: [], endret: {}, slettet: [] }
    expect(rettingene(angret)).toEqual([])
  })

  it('følger med i endringsloggen', () => {
    const u = medRetting(utkast(), 'Ny sti', [-1, 6], 'a')
    const logg = endringslogg(u, 'rev', fraFila)
    expect(logg.rettinger).toEqual([{ id: 'a', kommentar: 'Ny sti', nøkler: [-1, 6] }])
    expect(endringslogg(TOMT_UTKAST, 'rev', fraFila).rettinger).toBeUndefined()
  })
})
