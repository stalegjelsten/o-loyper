import { describe, expect, it } from 'vitest'
import { avstandISammeLøp } from './sammelop'
import type { Sporpunkt } from './sporfil'

const T0 = Date.UTC(2026, 11, 1, 10)
/** Løp nordover i 3 m/s, `øst` meter til siden, ett punkt hvert `steg` sekund. */
const spor = (fra: number, til: number, steg = 1, øst = 0, forsinket = 0): Sporpunkt[] => {
  const ut: Sporpunkt[] = []
  for (let s = fra; s <= til; s += steg) ut.push([59.9 + (s * 3) / 111_195, 10.7 + øst / 55_800, T0 + (s + forsinket) * 1000])
  return ut
}

describe('avstandISammeLøp', () => {
  const klokke = spor(0, 600)

  it('kjenner igjen fila fra den samme klokka, også med oppvarming, nedjogg og glisne punkter', () => {
    expect(avstandISammeLøp(klokke, spor(-900, 1500))).toBeLessThan(0.1)
    expect(avstandISammeLøp(klokke, spor(-6, 606, 7))).toBeLessThan(0.1)
    // En annen klokke på samme arm: litt til siden, og et par sekunder etter.
    expect(avstandISammeLøp(klokke, spor(-10, 610, 1, 8, 2))).toBeCloseTo(10, 0)
  })

  it('tar ikke en som løp et annet sted, eller den samme løypa til en annen tid', () => {
    expect(avstandISammeLøp(klokke, spor(-10, 610, 1, 80))).toBeNull()
    expect(avstandISammeLøp(klokke, spor(0, 600, 1, 0, 120))).toBeNull()
    expect(avstandISammeLøp(klokke, spor(0, 600, 1, 0, 86_400))).toBeNull()
  })

  it('krever at fila dekker det meste av løpet, og at sporet er langt nok', () => {
    expect(avstandISammeLøp(klokke, spor(0, 300))).toBeNull()
    // Et hull på fem minutter er ikke noe spor, selv om endene stemmer.
    expect(avstandISammeLøp(klokke, [...spor(0, 100), ...spor(400, 600)])).toBeNull()
    expect(avstandISammeLøp(spor(0, 20), spor(0, 600))).toBeNull()
    expect(avstandISammeLøp([], klokke)).toBeNull()
    expect(avstandISammeLøp(klokke, [])).toBeNull()
  })
})
