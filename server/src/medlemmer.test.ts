// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { CACHE_MS, Medlemsliste } from './medlemmer.ts'

const klubben = [
  { eksternId: '1', navn: 'Ola Nordmann' },
  { eksternId: '2', navn: 'Kari Nordli' },
  { eksternId: '3', navn: 'Per Olsen' },
]

describe('medlemslista', () => {
  it('henter lista én gang i timen, og søker på alle ordene', async () => {
    let nå = 0
    const hent = vi.fn(async () => klubben)
    const liste = new Medlemsliste('eventor', hent, () => nå)

    expect((await liste.søk('nord')).map((m) => m.eksternId)).toEqual(['2', '1'])
    expect((await liste.søk('ola nord')).map((m) => m.eksternId)).toEqual(['1'])
    // Et ord som begynner et ledd i navnet, kommer før et som står inni.
    expect((await liste.søk('ol')).map((m) => m.eksternId)).toEqual(['1', '3'])
    expect(await liste.søk('  ')).toEqual([])
    expect(hent).toHaveBeenCalledTimes(1)

    nå = CACHE_MS + 1
    await liste.søk('per')
    expect(hent).toHaveBeenCalledTimes(2)
  })

  it('bruker den gamle lista når kilden svikter, og venter før neste forsøk', async () => {
    let nå = 0
    const hent = vi.fn(async () => klubben)
    const liste = new Medlemsliste('eventor', hent, () => nå)
    await liste.alle()

    hent.mockRejectedValue(new Error('nede'))
    nå = CACHE_MS + 1
    expect(await liste.finn('3')).toEqual(klubben[2])
    nå += 1000
    await liste.alle()
    expect(hent).toHaveBeenCalledTimes(2)
  })

  it('kaster når kilden svikter og det ikke finnes noen liste', async () => {
    const liste = new Medlemsliste('eventor', async () => {
      throw new Error('nede')
    })
    await expect(liste.søk('ola')).rejects.toThrow('nede')
    await expect(liste.søk('ola')).rejects.toThrow(/Prøv igjen/)
  })
})
