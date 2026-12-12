import { describe, expect, it } from 'vitest'
import { innloggingsside } from './innlogging.ts'
import type { Klokkeløp, Løpsresultat } from '../../src/lib/klokkelop.ts'
import { løpsarkiv, løpsside } from './lopsside.ts'

const løp = {
  id: 'l',
  kode: '123456',
  tittel: 'Kveldsløp',
  radius: 15,
  opprettet: 0,
  utløper: 0,
  hjelp: true,
  visningFra: 0,
  løyper: [
    {
      id: 'a',
      navn: 'A',
      lengde: 1200,
      poster: [
        ['S', 59.2, 10.9, 's'],
        ['31', 59.201, 10.9, 'p'],
        ['32', 59.202, 10.901, 'p'],
        ['M', 59.2, 10.901, 'm'],
      ],
    },
  ],
} as Klokkeløp
const resultat = (id: string, tider: (number | null)[]): Løpsresultat => ({
  id,
  navn: id,
  løype: 'a',
  løypenavn: 'A',
  start: 0,
  tider,
  manuelle: [],
  ferdig: true,
  oppdatert: 0,
})

/**
 * Sidene serveren skriver selv, har skriptet sitt i en template-streng, der
 * `\/` i et regex-uttrykk blir til `/` uten at noen ser det. Da feiler hele
 * skriptet, og skjemaet sendes som en vanlig GET — innloggingen «gjør
 * ingenting». Her tolkes hvert skript, uten å kjøres.
 */
function skript(html: string): string[] {
  return [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((treff) => treff[1])
}

function tolkes(kilde: string): void {
  // eslint-disable-next-line @typescript-eslint/no-implied-eval
  new Function(kilde)
}

describe('skriptene i sidene serveren skriver', () => {
  const eventor = { id: 'eventor', navn: 'Eventor', hjelp: '', felt: [] }
  const sider: [string, string][] = [
    ['innloggingssida', innloggingsside()],
    ['innloggingssida med passnøkkel', innloggingsside(undefined, true)],
    ['innloggingssida med flere måter', innloggingsside([eventor, eventor], true)],
    ['løpsarkivet', løpsarkiv([])],
    [
      'resultatsida',
      løpsside('123456', løp, [resultat('Kari', [60, 130, 200]), resultat('Ola', [70, 200, 260])], {
        kanSes: true,
        innlogget: true,
        kanLasteOpp: true,
        eventor: false,
      }),
    ],
  ]

  it.each(sider)('%s kan tolkes', (_, html) => {
    const alle = skript(html)
    for (const kilde of alle) expect(() => tolkes(kilde)).not.toThrow()
  })

  it('innloggingssida har et skript', () => {
    expect(skript(innloggingsside()).length).toBeGreaterThan(0)
  })
})
