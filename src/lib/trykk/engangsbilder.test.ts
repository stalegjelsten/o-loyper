import { describe, expect, it } from 'vitest'
import { engangsside } from './engangsbilder'
import type { Trykkvalg } from './utskriftsvalg'
import type { Paatrykk } from '../kartnorm'
import type { Control, ControlKind, EventData, Kartobjekt } from '../types'

const post = (id: string, x: number, y: number, kind: ControlKind = 'normal'): Control => ({
  id,
  kind,
  code: kind === 'normal' ? id : undefined,
  x,
  y,
  descriptions: [],
})

const objekt = (id: string, art: Kartobjekt['art'], x: number, løyper?: string[]): Kartobjekt => ({
  id,
  art,
  punkter: [
    { x, y: 20 },
    { x: x + 20, y: 30 },
  ],
  ...(løyper ? { løyper } : {}),
})

const løp = (): EventData => ({
  title: 'Trening',
  mapFile: 'kart.ocd',
  mapScale: 10000,
  controls: [post('s', 0, 50, 'start'), post('31', 30, 50), post('32', 30, 10), post('m', 400, 10, 'finish')],
  courses: [{ id: '1', name: 'Lang', controlIds: ['s', '31', '32', 'm'], lengthM: 4400 }],
  objekter: [objekt('ramme', 'ramme', -50), objekt('tekst', 'tekst', 100), objekt('felt', 'whiteout', 40, ['1'])],
})

const PAATRYKK: Paatrykk = { kartmålestokk: 10000, utskriftsmålestokk: 10000, modus: 'kart' }

describe('bildene av engangsløypene', () => {
  it('tegner løypa på kartfeltet, uten layouten på arket', () => {
    const side = engangsside(løp(), '1', PAATRYKK)!
    expect(side).toMatchObject({ løypeId: '1', paatrykk: { utskriftsmålestokk: 10000 } })
    // Bare det hvite feltet som dekker terreng i løypa, ikke ramma og teksten.
    expect(side.event.objekter?.map((o) => o.id)).toEqual(['felt'])
    expect(side).not.toHaveProperty('papir')
    expect(side).not.toHaveProperty('utenKart')
    expect(side).not.toHaveProperty('rotasjon')
    expect(side).not.toHaveProperty('sirkel')
    expect(side).not.toHaveProperty('maske')
  })

  it('tar med alle postene, også utenfor arket', () => {
    const u = engangsside(løp(), '1', PAATRYKK)!.utsnitt!
    // Målposten står 400 mm ut: langt utenfor et A4-ark i 1:10 000.
    expect(u.minX).toBeLessThan(0)
    expect(u.maxX).toBeGreaterThan(400)
    expect(u.minY).toBeLessThan(10)
    expect(u.maxY).toBeGreaterThan(50)
  })

  it('bruker målestokken som er husket for løypa i utskriften', () => {
    const side = engangsside(løp(), '1', PAATRYKK, {
      husket: { '1': { løypeId: '1', målestokk: 7500, papir: 'a4-stående', lilla: 'over', midt: { x: 15, y: 30 } } },
    })!
    expect(side.paatrykk.utskriftsmålestokk).toBe(7500)
    expect(side.lilla).toBe('over')
  })

  const KURVEKART: Trykkvalg = {
    lilla: 'over',
    strek: null,
    grupper: [],
    filter: { skjul: ['stein', 'vann', 'vegetasjon', 'stier', 'menneskeskapt'] },
    maske: { slag: 'golf', radius: 10 } as Trykkvalg['maske'],
    form: { grader: 30 } as Trykkvalg['form'],
  }

  it('tegner et kurvekart som kurvekart, uten maskering og dreining', () => {
    const side = engangsside(løp(), '1', PAATRYKK, { trykk: KURVEKART })!
    expect(side.filter).toEqual(KURVEKART.filter)
    expect(side.lilla).toBe('over')
    expect(side).not.toHaveProperty('maske')
    expect(side).not.toHaveProperty('rotasjon')
  })

  it('lar trykket løypa har for seg selv, gå foran det felles', () => {
    const eget: Trykkvalg = { lilla: 'over', strek: 1, grupper: ['stein'], filter: { skjul: ['stier'] } }
    const side = engangsside(løp(), '1', PAATRYKK, {
      trykk: KURVEKART,
      husket: {
        '1': { løypeId: '1', målestokk: 5000, papir: 'a4-stående', lilla: 'over', midt: { x: 15, y: 30 }, trykk: eget },
      },
    })!
    expect(side.filter).toEqual({ skjul: ['stier'] })
    expect(side.tynning).toEqual({ strekforstørrelse: 1, grupper: ['stein'] })
  })

  it('tar bare med gråtonene når kartet er et bilde', () => {
    const trykk: Trykkvalg = { ...KURVEKART, filter: { skjul: ['stier'], gråtoner: true } }
    expect(engangsside(løp(), '1', PAATRYKK, { trykk, raster: true })!.filter).toEqual({ skjul: [], gråtoner: true })
    expect(engangsside(løp(), '1', PAATRYKK, { trykk: KURVEKART, raster: true })).not.toHaveProperty('filter')
  })

  it('gir ingenting for en løype som ikke finnes', () => {
    expect(engangsside(løp(), '9', PAATRYKK)).toBeNull()
  })
})
