import { describe, expect, it } from 'vitest'
import { erBareKart, lesModuler, moduleneTil, ordnet, sammeModuler, STANDARDMODULER } from './moduler'

describe('moduler', () => {
  it('et arrangement uten valg har alle', () => {
    expect([...moduleneTil({})]).toEqual(['kart', 'poster', 'løyper', 'spesialkart'])
  })

  it('et nytt løp starter uten Spesialkart', () => {
    expect(STANDARDMODULER).toEqual(['kart', 'poster', 'løyper'])
  })

  it('et arrangement med valg har bare dem', () => {
    expect([...moduleneTil({ moduler: ['poster'] })]).toEqual(['poster'])
  })

  it('uten Poster og Løypelegging er det et kart uten løp', () => {
    expect(erBareKart(['kart'])).toBe(true)
    expect(erBareKart(['kart', 'spesialkart'])).toBe(true)
    expect(erBareKart(['kart', 'poster'])).toBe(false)
  })

  it('ordner modulene og tar bort dubletter', () => {
    expect(ordnet(['spesialkart', 'kart', 'spesialkart'])).toEqual(['kart', 'spesialkart'])
  })
})

describe('moduler til og fra klubben', () => {
  it('leser en liste med kjente moduler, i fast rekkefølge', () => {
    expect(lesModuler(['spesialkart', 'poster'])).toEqual(['poster', 'spesialkart'])
    expect(lesModuler(null)).toBeNull()
    expect(lesModuler([])).toBeNull()
    expect(() => lesModuler(['tidtaking'])).toThrow(/Ukjent modul/)
    expect(() => lesModuler('poster')).toThrow()
  })

  it('uten valg er det samme som alle', () => {
    expect(sammeModuler(undefined, ['kart', 'poster', 'løyper', 'spesialkart'])).toBe(true)
    expect(sammeModuler(['poster'], null)).toBe(false)
    expect(sammeModuler(['løyper', 'poster'], ['poster', 'løyper'])).toBe(true)
  })
})
