import { describe, expect, it } from 'vitest'
import { byggKlokkeoppsett, lesKlokkeoppsett } from './klokke'
import type { Control, ControlStatus } from './types'

const post = (id: string, x: number, y: number): Control =>
  ({ id, kind: 'normal', code: id, x, y, descriptions: [] }) as Control

/** En «georeferering» som er lett å lese svaret av. */
const tilWgs84 = (x: number, y: number) => ({ lat: 58 + y / 1000, lon: 8 + x / 1000 })

describe('byggKlokkeoppsett', () => {
  it('regner om alle postene og tar med trinnene', () => {
    const oppsett = byggKlokkeoppsett(
      [post('31', 10, 20), post('32', 30, 40)],
      new Map(),
      ['planlagt', 'utsatt'],
      tilWgs84,
    )
    expect(oppsett).toEqual({
      steg: ['planlagt', 'utsatt'],
      punkter: [
        { id: '31', lat: 58.02, lon: 8.01 },
        { id: '32', lat: 58.04, lon: 8.03 },
      ],
    })
  })

  it('bruker posisjonen ringen er dratt til', () => {
    const statuser = new Map<string, ControlStatus>([
      ['31', { controlId: '31', state: 'planlagt', adjusted: { x: 100, y: 200 } }],
    ])
    const { punkter } = byggKlokkeoppsett([post('31', 10, 20)], statuser, [], tilWgs84)
    expect(punkter).toEqual([{ id: '31', lat: 58.2, lon: 8.1 }])
  })

  it('utelater en post som ikke lar seg plassere', () => {
    const { punkter } = byggKlokkeoppsett([post('31', 10, 20)], new Map(), [], () => ({
      lat: Number.NaN,
      lon: 8,
    }))
    expect(punkter).toEqual([])
  })
})

describe('lesKlokkeoppsett', () => {
  it('leser et gyldig oppsett og siler ukjente trinn', () => {
    expect(
      lesKlokkeoppsett({
        steg: ['planlagt', 'tull', 'utsatt'],
        punkter: [{ id: '31', lat: 58, lon: 8, ekstra: true }],
      }),
    ).toEqual({ steg: ['planlagt', 'utsatt'], punkter: [{ id: '31', lat: 58, lon: 8 }] })
  })

  it('avviser punkter utenfor kloden og kropper som ikke er oppsett', () => {
    expect(lesKlokkeoppsett(null)).toBeNull()
    expect(lesKlokkeoppsett({ steg: [] })).toBeNull()
    expect(lesKlokkeoppsett({ steg: [], punkter: [{ id: '31', lat: 91, lon: 8 }] })).toBeNull()
    expect(lesKlokkeoppsett({ steg: [], punkter: [{ id: '', lat: 58, lon: 8 }] })).toBeNull()
  })
})
