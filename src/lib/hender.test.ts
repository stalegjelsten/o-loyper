import { describe, expect, it } from 'vitest'
import { pekepunkt } from './hender'
import type { Kartobjekt } from './kartobjekt'
import { TEGNERFARGER, initialer, nyFargetildeling } from './tegnerfarger'

const objekt = (type: number, ...xy: number[]): Kartobjekt => ({
  nøkkel: 1,
  sym: 1000,
  type,
  ang: 0,
  punkter: xy.flatMap((x, i) => (i % 2 ? [] : [{ x, y: xy[i + 1]!, xf: 0, yf: 0 }])),
})
const synsfelt = { minX: 0, minY: 0, maxX: 1000, maxY: 1000 }

describe('hånda til en annen', () => {
  it('peker på det nederste av objektet, så den ikke dekker det', () => {
    expect(pekepunkt([objekt(2, 100, 900, 500, 200, 800, 700)], synsfelt)).toEqual({ x: 500, y: 200, punkt: false })
  })

  it('holder seg på den delen som synes, og er borte når ingenting gjør det', () => {
    expect(pekepunkt([objekt(2, 500, -4000, 400, 600, 300, 800)], synsfelt)).toMatchObject({ x: 400, y: 600 })
    expect(pekepunkt([objekt(2, 5000, 5000, 6000, 6000)], synsfelt)).toBeNull()
    expect(pekepunkt([], synsfelt)).toBeNull()
  })
})

describe('fargene', () => {
  it('er den samme for den samme, og ulike så lenge de rekker', () => {
    const farge = nyFargetildeling()
    const navn = ['Kari', 'Ola', 'Gaute', 'Per', 'Anne', 'Siri']
    const gitt = navn.map(farge)
    expect(new Set(gitt).size).toBe(TEGNERFARGER.length)
    expect(navn.map(farge)).toEqual(gitt)
    expect(TEGNERFARGER).toContain(farge('Én til'))
    // Den første som kommer, får den samme fargen hos alle.
    expect(nyFargetildeling()('Gaute')).toBe(nyFargetildeling()('Gaute'))
  })

  it('kan leses med hvit skrift', () => {
    const lys = (hex: string) =>
      [1, 3, 5]
        .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
        .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
        .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i]!, 0)
    for (const f of TEGNERFARGER) expect(1.05 / (lys(f) + 0.05), f).toBeGreaterThan(4.5)
  })

  it('gir initialer', () => {
    expect(initialer('Kari Nordmann')).toBe('KN')
    expect(initialer('Gaute')).toBe('G')
  })
})
