import { describe, expect, it } from 'vitest'
import {
  OPPGAVETRINN,
  OPPGAVE_EIER,
  erAvkrysset,
  forTrinn,
  forslagFor,
  gjenstår,
  gjenstårTekst,
  live,
  medAvkryssing,
  medAvkryssinger,
  gjelderFor,
  nesteN,
  postinfo,
  posterMedGjenstående,
  ryddAvkryssinger,
  sjekklisteTrinn,
  trinnMedOppgaver,
  type Oppgave,
} from './oppgaver'
import { STEG, aktiveSteg } from './status'
import type { ControlState, ControlStatus, Utført } from './types'

const KARI = 'Kari N.'
const NÅ = '2026-08-22T10:00:00.000Z'

function oppgave(over: Partial<Oppgave> & { id: string }): Oppgave {
  return {
    eventId: 'ev1',
    trinn: 'kontrollert',
    tekst: 'Batterinivået på postenheten er lest av',
    n: 0,
    at: NÅ,
    ...over,
  }
}

function status(
  over: Partial<ControlStatus> = {},
): ControlStatus {
  return { controlId: 'c1', state: 'utsatt', ...over }
}

function hake(by = KARI, at = NÅ): Utført {
  return { by, at }
}

describe('trinnene som kan ha oppgaver', () => {
  it('er hele stigen utenom planlagt', () => {
    // Planlagt er der posten står før noen har rørt den. En oppgave der ville
    // aldri hatt noen å møte.
    expect(OPPGAVETRINN).toEqual(STEG.filter((s) => s !== 'planlagt'))
  })

  it('har en setning om hvem oppgavene møter, for hvert av dem', () => {
    for (const trinn of OPPGAVETRINN) {
      expect(OPPGAVE_EIER[trinn]).toBeTruthy()
    }
  })

  it('har forslag til kontrolløren om det brukeren faktisk glemmer', () => {
    const kontroll = forslagFor('kontrollert', null)
    expect(kontroll.some((f) => /batteri/i.test(f))).toBe(true)
    expect(kontroll.some((f) => /flagg/i.test(f))).toBe(true)
    expect(kontroll.some((f) => /bukk/i.test(f))).toBe(true)
  })
})

describe('forTrinn', () => {
  it('gir bare oppgavene på trinnet, i rekkefølgen de er satt opp i', () => {
    const liste = [
      oppgave({ id: 'b', n: 1, tekst: 'B' }),
      oppgave({ id: 'a', n: 0, tekst: 'A' }),
      oppgave({ id: 'p', trinn: 'prøveløpt', n: 0, tekst: 'P' }),
    ]
    expect(forTrinn(liste, 'kontrollert').map((o) => o.tekst)).toEqual(['A', 'B'])
  })

  it('lar tidspunktet skille to som har fått samme plass', () => {
    // To enheter kan ha lagt til hver sin oppgave uten å se hverandre, og gitt
    // dem samme `n`. Lista skal se lik ut på begge telefonene.
    const liste = [
      oppgave({ id: 'sen', n: 0, at: '2026-08-22T12:00:00.000Z', tekst: 'Sen' }),
      oppgave({ id: 'tidlig', n: 0, at: '2026-08-22T09:00:00.000Z', tekst: 'Tidlig' }),
    ]
    expect(forTrinn(liste, 'kontrollert').map((o) => o.tekst)).toEqual([
      'Tidlig',
      'Sen',
    ])
  })

  it('utelater oppgaver som er fjernet', () => {
    const liste = [oppgave({ id: 'a', deletedAt: NÅ })]
    expect(forTrinn(liste, 'kontrollert')).toEqual([])
    expect(live(liste)).toEqual([])
  })
})

describe('nesteN', () => {
  it('legger en ny oppgave nederst på sitt eget trinn', () => {
    const liste = [
      oppgave({ id: 'a', n: 0 }),
      oppgave({ id: 'b', n: 3 }),
      oppgave({ id: 'p', trinn: 'prøveløpt', n: 9 }),
    ]
    expect(nesteN(liste, 'kontrollert')).toBe(4)
    expect(nesteN(liste, 'prøveløpt')).toBe(10)
    expect(nesteN(liste, 'utsatt')).toBe(0)
  })
})

describe('trinnMedOppgaver', () => {
  it('svarer i stigens rekkefølge, ikke i den de ble skrevet', () => {
    const liste = [
      oppgave({ id: 'p', trinn: 'prøveløpt' }),
      oppgave({ id: 'u', trinn: 'utsatt' }),
    ]
    expect(trinnMedOppgaver(liste)).toEqual(['utsatt', 'prøveløpt'])
  })
})

describe('avkryssinger', () => {
  it('fører hvem som huket av, og når', () => {
    const avkrysset = medAvkryssing(undefined, 'a', true, KARI, NÅ)
    expect(avkrysset).toEqual({ a: { by: KARI, at: NÅ } })
    expect(erAvkrysset(status({ avkrysset }), 'a')).toBe(true)
  })

  it('fører hakket også uten signatur', () => {
    // Et hakk uten navn er fortsatt bedre enn ingen hukommelse om at oppgaven
    // ble gjort.
    const avkrysset = medAvkryssing(undefined, 'a', true, undefined, NÅ)
    expect(avkrysset?.a.at).toBe(NÅ)
  })

  it('tar hakket bort igjen, og lar de andre stå', () => {
    const før = status({ avkrysset: { a: hake(), b: hake() } })
    expect(medAvkryssing(før, 'a', false, KARI, NÅ)).toEqual({ b: hake() })
  })

  it('svarer ingenting når det siste hakket tas bort', () => {
    const før = status({ avkrysset: { a: hake() } })
    expect(medAvkryssing(før, 'a', false, KARI, NÅ)).toBeUndefined()
  })

  it('sier hva som gjenstår på trinnet', () => {
    const liste = [
      oppgave({ id: 'a', tekst: 'A' }),
      oppgave({ id: 'b', tekst: 'B' }),
      oppgave({ id: 'p', trinn: 'prøveløpt', tekst: 'P' }),
    ]
    const s = status({ avkrysset: { a: hake() } })
    expect(gjenstår(liste, s, 'kontrollert').map((o) => o.tekst)).toEqual(['B'])
    expect(gjenstår(liste, s, 'prøveløpt').map((o) => o.tekst)).toEqual(['P'])
  })
})

describe('ryddAvkryssinger', () => {
  const liste = [
    oppgave({ id: 'u', trinn: 'utsatt' }),
    oppgave({ id: 'k', trinn: 'kontrollert' }),
    oppgave({ id: 'p', trinn: 'prøveløpt' }),
  ]

  it('rydder hakk på trinn som forlates', () => {
    // Kontrollen angres fordi den viste seg å ikke være gjort. Da skal ikke
    // kontrollørens hakk bli stående og si at batteriet var lest av.
    const før = status({ avkrysset: { u: hake(), k: hake(), p: hake() } })
    expect(ryddAvkryssinger(før, 'utsatt', liste)).toEqual({ u: hake() })
  })

  it('lar hakk på trinnet man går til bli stående', () => {
    const før = status({ avkrysset: { u: hake(), k: hake() } })
    expect(ryddAvkryssinger(før, 'kontrollert', liste)).toEqual({
      u: hake(),
      k: hake(),
    })
  })

  it('rører ingenting når posten får et problem', () => {
    // En post kan ha et problem uten at det som er gjort på den blir ugjort.
    const før = status({ avkrysset: { p: hake() } })
    expect(ryddAvkryssinger(før, 'problem', liste)).toEqual({ p: hake() })
  })

  it('lar hakk på oppgaver appen ikke kjenner bli stående', () => {
    // Oppgaven kom inn fra en enhet som har synket; denne har den ikke ennå.
    // Å rydde bort hakket ville vært å slette andres arbeid på et grunnlag som
    // forsvinner ved neste synkronisering.
    const før = status({ avkrysset: { ukjent: hake() } })
    expect(ryddAvkryssinger(før, 'planlagt', liste)).toEqual({ ukjent: hake() })
  })

  it('svarer ingenting når alt ryddes bort', () => {
    const før = status({ avkrysset: { p: hake() } })
    expect(ryddAvkryssinger(før, 'utsatt', liste)).toBeUndefined()
  })
})

describe('sjekklisteTrinn', () => {
  const steg = aktiveSteg(undefined)

  it('viser arbeidet som står for tur', () => {
    const liste = [oppgave({ id: 'k', trinn: 'kontrollert' })]
    expect(sjekklisteTrinn('utsatt', steg, liste)).toBe('kontrollert')
  })

  it('faller tilbake på trinnet posten står på når det ikke er mer å gjøre', () => {
    const liste = [oppgave({ id: 'p', trinn: 'prøveløpt' })]
    expect(sjekklisteTrinn('prøveløpt', steg, liste)).toBe('prøveløpt')
  })

  it('hopper over et trinn som ikke har oppgaver', () => {
    const liste = [oppgave({ id: 'u', trinn: 'utsatt' })]
    expect(sjekklisteTrinn('utsatt', steg, liste)).toBe('utsatt')
  })

  it('svarer ingenting når arrangementet ikke har oppgaver', () => {
    // De aller fleste arrangementer har ingen, og da skal postpanelet se ut
    // akkurat som før.
    expect(sjekklisteTrinn('utsatt', steg, [])).toBeNull()
  })

  it('hopper over et trinn arrangementet har slått av', () => {
    const uten: ControlState[] = aktiveSteg([])
    const liste = [
      oppgave({ id: 'k', trinn: 'kontrollert' }),
      oppgave({ id: 'p', trinn: 'prøveløpt' }),
    ]
    // Uten kontrolltrinnet går stigen fra utsatt til ingenting, og da er det
    // ingen kommende liste å vise.
    expect(uten).not.toContain('kontrollert')
    expect(sjekklisteTrinn('utsatt', uten, liste)).toBeNull()
  })
})

describe('gjenstårTekst', () => {
  it('teller, og sier hvem sjekkpunktene er til', () => {
    expect(gjenstårTekst(1, 'kontrollert')).toContain('1 sjekkpunkt')
    expect(gjenstårTekst(3, 'kontrollert')).toContain('3 sjekkpunkter')
    expect(gjenstårTekst(3, 'prøveløpt')).toContain('Prøveløperen')
  })
})

describe('posterMedGjenstående', () => {
  const liste = [
    oppgave({ id: 'k', trinn: 'kontrollert' }),
    oppgave({ id: 'p', trinn: 'prøveløpt' }),
  ]

  it('teller poster som er tatt til trinnet med oppgaver stående igjen', () => {
    const statuser: ControlStatus[] = [
      { controlId: 'c1', state: 'kontrollert', utført: { kontrollert: hake() } },
      {
        controlId: 'c2',
        state: 'kontrollert',
        utført: { kontrollert: hake() },
        avkrysset: { k: hake() },
      },
    ]
    expect(posterMedGjenstående(liste, statuser)).toBe(1)
  })

  it('teller ikke poster som ikke er kommet dit ennå', () => {
    // En post som ikke er kontrollert har ikke glemt kontrollørens oppgaver.
    // Den venter bare på kontrolløren.
    const statuser: ControlStatus[] = [{ controlId: 'c1', state: 'utsatt' }]
    expect(posterMedGjenstående(liste, statuser)).toBe(0)
  })

  it('teller ingenting når arrangementet ikke har oppgaver', () => {
    const statuser: ControlStatus[] = [
      { controlId: 'c1', state: 'kontrollert', utført: { kontrollert: hake() } },
    ]
    expect(posterMedGjenstående([], statuser)).toBe(0)
  })
})

describe('sjekkpunkter etter slag post', () => {
  const alle = oppgave({ id: 'a' })
  const post = oppgave({ id: 'p', gjelder: 'post' })
  const start = oppgave({ id: 's', gjelder: 'start' })
  const mål = oppgave({ id: 'm', gjelder: 'mål' })
  const liste = [alle, post, start, mål]

  it('gir hvert slag post bare punktene som gjelder det', () => {
    const ider = (kind: Parameters<typeof gjelderFor>[1]) =>
      forTrinn(liste, 'kontrollert', kind).map((o) => o.id)
    expect(ider('normal')).toEqual(['a', 'p'])
    expect(ider('start')).toEqual(['a', 's'])
    expect(ider('finish')).toEqual(['a', 'm'])
    // Kartbytte og passeringspunkt er poster i denne sammenhengen.
    expect(ider('map-exchange')).toEqual(['a', 'p'])
  })

  it('viser hele lista når ingen spør for et slag', () => {
    expect(forTrinn(liste, 'kontrollert')).toHaveLength(4)
  })

  it('teller ikke et startpunkt som glemt på en vanlig post', () => {
    const status: ControlStatus = {
      controlId: 'c1',
      state: 'kontrollert',
      utført: { kontrollert: { by: KARI, at: NÅ } },
      avkrysset: { a: { by: KARI, at: NÅ }, p: { by: KARI, at: NÅ } },
    }
    expect(posterMedGjenstående(liste, [status])).toBe(1)
    expect(posterMedGjenstående(liste, [status], () => 'normal')).toBe(0)
  })
})

describe('sjekkpunkter per tagg og per post', () => {
  const alle = oppgave({ id: 'a' })
  const hardt = oppgave({ id: 'h', tagg: 'Hardt underlag' })
  const bare31 = oppgave({ id: 'p31', post: 'c31' })
  const liste = [alle, hardt, bare31]
  const ider = (controlId: string, tagger?: Record<string, Utført>) =>
    forTrinn(
      liste,
      'kontrollert',
      postinfo({ id: controlId, kind: 'normal' }, { controlId, state: 'utsatt', tagger }),
    ).map((o) => o.id)

  it('gir hver post bare punktene for taggene den har, og sine egne', () => {
    expect(ider('c30')).toEqual(['a'])
    expect(ider('c31')).toEqual(['a', 'p31'])
    // Taggen sammenliknes uten store og små bokstaver.
    expect(ider('c30', { 'hardt underlag': { by: KARI, at: NÅ } })).toEqual(['a', 'h'])
  })

  it('holder dem utenfor når det bare spørres for et slag, som klokka gjør', () => {
    expect(forTrinn(liste, 'kontrollert', 'normal').map((o) => o.id)).toEqual(['a'])
  })

  it('teller en tagget post med punktet igjen som glemt', () => {
    const tagget: ControlStatus = {
      controlId: 'c30',
      state: 'kontrollert',
      utført: { kontrollert: { by: KARI, at: NÅ } },
      avkrysset: { a: { by: KARI, at: NÅ } },
      tagger: { 'Hardt underlag': { by: KARI, at: NÅ } },
    }
    const uten: ControlStatus = { ...tagget, controlId: 'c29', tagger: undefined }
    expect(posterMedGjenstående(liste, [tagget, uten], () => 'normal')).toBe(1)
  })
})

describe('alt sjekket', () => {
  it('huker av flere i ett, og lar de som alt står, stå', () => {
    const før = { a: { by: 'Jens H.', at: '2026-08-21T10:00:00.000Z' } }
    const etter = medAvkryssinger(
      { controlId: 'c1', state: 'utsatt', avkrysset: før },
      ['a', 'b', 'c'],
      KARI,
      NÅ,
    )
    expect(etter).toEqual({
      a: før.a,
      b: { by: KARI, at: NÅ },
      c: { by: KARI, at: NÅ },
    })
  })
})
