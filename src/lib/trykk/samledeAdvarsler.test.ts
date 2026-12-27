import { describe, expect, it } from 'vitest'
import { samledeAdvarsler } from './samledeAdvarsler'

const varianter = Array.from({ length: 128 }, (_, i) => `Intervaller ${i}`)

describe('advarslene samlet', () => {
  it('sier det samme om mange varianter én gang, også når en annen løype er uten', () => {
    const skrift = varianter.map((om) => ({ om, tekst: 'Skrift mangler' }))
    expect(samledeAdvarsler(skrift, 129, 'bilder')).toEqual(['128 av 129 bilder: Skrift mangler'])
    expect(samledeAdvarsler(skrift, 128, 'bilder')).toEqual(['Alle bilder: Skrift mangler'])
  })

  it('nevner arkene når det er få, og hvert ark én gang', () => {
    expect(
      samledeAdvarsler([
        { om: 'A', tekst: 'Skrift mangler' },
        { om: 'A', tekst: 'Skrift mangler' },
        { om: 'B', tekst: 'Skrift mangler' },
        { om: 'C', tekst: 'Annet' },
      ], 5, 'løyper'),
    ).toEqual(['A, B: Skrift mangler', 'C: Annet'])
    expect(samledeAdvarsler([{ om: 'A', tekst: 'Skrift mangler' }], 1, 'løyper')).toEqual(['A: Skrift mangler'])
  })
})
