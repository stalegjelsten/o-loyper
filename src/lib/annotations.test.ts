import { describe, expect, it } from 'vitest'
import {
  anchorOf,
  arrowAngleDeg,
  arrowLengthM,
  erNotat,
  erÅpen,
  forPost,
  geometriPunkter,
  flettSvar,
  flettVedlegg,
  lastActivity,
  linjeAv,
  medByttetStatus,
  medEndring,
  medFlyttetPunkt,
  openCount,
  preview,
  sammeVedlegg,
  skrevetNår,
  sortAnnotations,
  strekkMidt,
  typeAv,
  type Annotation,
} from './annotations'

const kommentar = (over: Partial<Annotation> = {}): Annotation => ({
  id: 'a1',
  eventId: 'ev1',
  geometry: { kind: 'lapp', at: { x: 10, y: 20 } },
  text: 'For tett her',
  at: '2026-07-01T10:00:00.000Z',
  status: 'åpen',
  replies: [],
  ...over,
})

describe('ankerpunkt', () => {
  it('setter lappen der den ble satt', () => {
    expect(anchorOf(kommentar())).toEqual({ x: 10, y: 20 })
  })

  it('setter pila på spissen, ikke på halen', () => {
    // Pila peker på det den handler om, og der hører kommentaren hjemme.
    const pil = kommentar({
      geometry: { kind: 'pil', from: { x: 0, y: 0 }, to: { x: 5, y: 5 } },
    })
    expect(anchorOf(pil)).toEqual({ x: 5, y: 5 })
  })
})

describe('punkter som kan flyttes', () => {
  const pil = {
    kind: 'pil',
    from: { x: 0, y: 0 },
    to: { x: 5, y: 5 },
  } as const
  const lapp = { kind: 'lapp', at: { x: 10, y: 20 } } as const

  it('gir lappen ett punkt', () => {
    expect(geometriPunkter(lapp)).toEqual([{ del: 'at', punkt: { x: 10, y: 20 } }])
  })

  it('gir pila begge endene, i den rekkefølgen den leses', () => {
    expect(geometriPunkter(pil)).toEqual([
      { del: 'from', punkt: { x: 0, y: 0 } },
      { del: 'to', punkt: { x: 5, y: 5 } },
    ])
  })

  it('flytter halen uten å røre spissen', () => {
    expect(medFlyttetPunkt(pil, 'from', { x: -3, y: 7 })).toEqual({
      kind: 'pil',
      from: { x: -3, y: 7 },
      to: { x: 5, y: 5 },
    })
  })

  it('flytter spissen uten å røre halen', () => {
    expect(medFlyttetPunkt(pil, 'to', { x: 9, y: 9 })).toEqual({
      kind: 'pil',
      from: { x: 0, y: 0 },
      to: { x: 9, y: 9 },
    })
  })

  it('flytter lappen', () => {
    expect(medFlyttetPunkt(lapp, 'at', { x: 1, y: 2 })).toEqual({
      kind: 'lapp',
      at: { x: 1, y: 2 },
    })
  })

  it('lar geometrien stå når delen ikke hører hjemme i den', () => {
    // Et håndtak som henger igjen fra forrige valg skal ikke få en lapp til å
    // bli en pil, eller omvendt.
    expect(medFlyttetPunkt(lapp, 'to', { x: 1, y: 2 })).toEqual(lapp)
    expect(medFlyttetPunkt(pil, 'at', { x: 1, y: 2 })).toEqual(pil)
  })
})

describe('pilretning', () => {
  // Null grader er rett nord, og vinkelen vokser med klokka — samme regning
  // som en CSS-rotasjon av et symbol som peker opp.
  const origo = { x: 0, y: 0 }

  it('peker rett nord når pila går oppover i kartet', () => {
    expect(arrowAngleDeg(origo, { x: 0, y: 10 })).toBeCloseTo(0)
  })

  it('peker rett øst når pila går mot høyre', () => {
    expect(arrowAngleDeg(origo, { x: 10, y: 0 })).toBeCloseTo(90)
  })

  it('peker rett sør når pila går nedover', () => {
    expect(Math.abs(arrowAngleDeg(origo, { x: 0, y: -10 }))).toBeCloseTo(180)
  })

  it('peker mot vest med negativ vinkel', () => {
    expect(arrowAngleDeg(origo, { x: -10, y: 0 })).toBeCloseTo(-90)
  })

  it('treffer diagonalen', () => {
    expect(arrowAngleDeg(origo, { x: 10, y: 10 })).toBeCloseTo(45)
  })
})

describe('pillengde', () => {
  it('regner om til meter etter målestokken', () => {
    // 3-4-5: 5 mm på 1:10 000 er 50 m.
    const pil = kommentar({
      geometry: { kind: 'pil', from: { x: 0, y: 0 }, to: { x: 3, y: 4 } },
    })
    expect(arrowLengthM(pil.geometry, 10000)).toBeCloseTo(50)
  })

  it('gir ingen lengde for en lapp', () => {
    expect(arrowLengthM(kommentar().geometry, 10000)).toBeNull()
  })
})

describe('kommentar og notat', () => {
  it('leser en lapp uten art som kommentar', () => {
    // Alt som ble skrevet før notatene fantes, var noe noen ville ha svar på.
    // Å lese dem som notat ville tatt dem ut av opptellingen, og et spørsmål
    // ingen lenger ser at står ubesvart er verre enn en lapp i feil bunke.
    expect(typeAv(kommentar())).toBe('kommentar')
    expect(erNotat(kommentar())).toBe(false)
  })

  it('kjenner et notat igjen', () => {
    expect(erNotat(kommentar({ type: 'notat' }))).toBe(true)
  })

  it('regner ikke et notat som noe som venter på svar', () => {
    // Et notat er en huskelapp, ikke en oppgave — uansett hva som står i
    // status-feltet det arvet fra kommentarene.
    expect(erÅpen(kommentar({ type: 'notat' }))).toBe(false)
    expect(erÅpen(kommentar())).toBe(true)
    expect(erÅpen(kommentar({ status: 'løst' }))).toBe(false)
  })
})

describe('lappene på én post', () => {
  it('tar bare med dem som er knyttet til posten', () => {
    // En lapp satt i terrenget ved siden av hører til stedet, ikke til posten.
    const liste = [
      kommentar({ id: 'min', controlId: 'c1' }),
      kommentar({ id: 'annen', controlId: 'c2' }),
      kommentar({ id: 'løs' }),
    ]
    expect(forPost(liste, 'c1').map((a) => a.id)).toEqual(['min'])
  })

  it('setter det som gjenstår øverst', () => {
    const liste = [
      kommentar({
        id: 'løst',
        controlId: 'c1',
        status: 'løst',
        at: '2026-07-01T00:00:00.000Z',
      }),
      kommentar({ id: 'åpen', controlId: 'c1', at: '2026-01-01T00:00:00.000Z' }),
    ]
    expect(forPost(liste, 'c1').map((a) => a.id)).toEqual(['åpen', 'løst'])
  })
})

describe('sortering og telling', () => {
  it('teller bare de uløste', () => {
    const liste = [
      kommentar({ id: 'a' }),
      kommentar({ id: 'b', status: 'løst' }),
      kommentar({ id: 'c' }),
    ]
    expect(openCount(liste)).toBe(2)
  })

  it('teller ikke notat som noe som gjenstår', () => {
    const liste = [kommentar({ id: 'a' }), kommentar({ id: 'b', type: 'notat' })]
    expect(openCount(liste)).toBe(1)
  })

  it('lar uløste stå foran løste, uansett hvor nye de løste er', () => {
    // Det som er avklart skal ikke skyve ned det som fortsatt henger.
    const liste = [
      kommentar({ id: 'gammel-åpen', at: '2026-01-01T00:00:00.000Z' }),
      kommentar({ id: 'ny-løst', at: '2026-07-01T00:00:00.000Z', status: 'løst' }),
    ]
    expect(sortAnnotations(liste).map((a) => a.id)).toEqual([
      'gammel-åpen',
      'ny-løst',
    ])
  })

  it('sorterer nyeste først innenfor samme status', () => {
    const liste = [
      kommentar({ id: 'eldst', at: '2026-01-01T00:00:00.000Z' }),
      kommentar({ id: 'nyest', at: '2026-07-01T00:00:00.000Z' }),
    ]
    expect(sortAnnotations(liste).map((a) => a.id)).toEqual(['nyest', 'eldst'])
  })

  it('lar et svar løfte en gammel kommentar', () => {
    // En samtale som lever er mer aktuell enn en gammel lapp ingen har rørt.
    const liste = [
      kommentar({ id: 'stille', at: '2026-06-01T00:00:00.000Z' }),
      kommentar({
        id: 'besvart',
        at: '2026-01-01T00:00:00.000Z',
        replies: [{ text: 'Enig', at: '2026-07-01T00:00:00.000Z' }],
      }),
    ]
    expect(sortAnnotations(liste).map((a) => a.id)).toEqual([
      'besvart',
      'stille',
    ])
  })

  it('regner siste aktivitet fra det seneste svaret', () => {
    const med = kommentar({
      at: '2026-01-01T00:00:00.000Z',
      replies: [
        { text: 'ett', at: '2026-02-01T00:00:00.000Z' },
        { text: 'to', at: '2026-03-01T00:00:00.000Z' },
      ],
    })
    expect(lastActivity(med)).toBe('2026-03-01T00:00:00.000Z')
  })

  it('lar originalen gjelde når den er nyere enn svarene', () => {
    // Redigeres teksten, kan kommentaren være nyere enn svaret på den.
    const med = kommentar({
      at: '2026-05-01T00:00:00.000Z',
      replies: [{ text: 'gammelt', at: '2026-01-01T00:00:00.000Z' }],
    })
    expect(lastActivity(med)).toBe('2026-05-01T00:00:00.000Z')
  })
})

describe('en endring som skal nå laget', () => {
  const nå = '2026-07-01T14:00:00.000Z'

  it('flytter tidspunktet synkroniseringen går etter', () => {
    // Uten dette er utgaven ikke nyere enn den serveren har, og forkastes der:
    // kommentaren ble stående åpen hos alle andre enn den som løste den.
    const løst = medEndring(kommentar(), { status: 'løst' }, nå)
    expect(løst.status).toBe('løst')
    expect(løst.at).toBe(nå)
  })

  it('tar vare på når kommentaren ble skrevet', () => {
    const original = kommentar()
    const endret = medEndring(original, { text: 'Ny tekst' }, nå)
    expect(skrevetNår(endret)).toBe(original.at)

    // Også gjennom en endring til: det er det første tidspunktet som gjelder.
    const igjen = medEndring(endret, { status: 'løst' }, '2026-07-01T15:00:00.000Z')
    expect(skrevetNår(igjen)).toBe(original.at)
  })

  it('leser en kommentar som aldri er endret som skrevet da den ble lagret', () => {
    expect(skrevetNår(kommentar())).toBe('2026-07-01T10:00:00.000Z')
  })

  it('går aldri bakover, selv om klokka på enheten står feil', () => {
    const endret = medEndring(kommentar(), { text: 'x' }, '2020-01-01T00:00:00.000Z')
    expect(endret.at).toBe('2026-07-01T10:00:00.000Z')
  })
})

describe('fletting av svar', () => {
  const svar = (at: string, text: string, by = 'Kari N.') => ({ at, text, by })

  it('beholder svar fra begge sider, i den rekkefølgen de ble skrevet', () => {
    const a = [svar('2026-07-01T12:00:00.000Z', 'Enig')]
    const b = [svar('2026-07-01T11:00:00.000Z', 'Flytter den')]
    expect(flettSvar(a, b).map((s) => s.text)).toEqual(['Flytter den', 'Enig'])
  })

  it('kjenner igjen et svar som kommer inn to ganger', () => {
    const a = [svar('2026-07-01T12:00:00.000Z', 'Enig')]
    expect(flettSvar(a, [...a])).toHaveLength(1)
  })

  it('tåler at en av listene mangler', () => {
    const a = [svar('2026-07-01T12:00:00.000Z', 'Enig')]
    expect(flettSvar(undefined, a)).toEqual(a)
    expect(flettSvar(a, undefined)).toEqual(a)
  })
})

describe('forhåndsvisning', () => {
  it('lar korte tekster stå urørt', () => {
    expect(preview('For tett her')).toBe('For tett her')
  })

  it('slår sammen linjeskift, så lista ikke sprekker', () => {
    expect(preview('For tett\n\n  her')).toBe('For tett her')
  })

  it('korter av med ellipse', () => {
    expect(preview('abcdefghij', 5)).toBe('abcd…')
  })
})

describe('strekk', () => {
  const strekk = {
    kind: 'strekk' as const,
    punkter: [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 30 },
    ],
  }

  it('har lappen halvveis langs linja', () => {
    expect(strekkMidt(strekk)).toEqual({ x: 10, y: 10 })
  })

  it('måles langs alle punktene', () => {
    // 40 mm i 1:10 000 er 400 m.
    expect(arrowLengthM(strekk, 10000)).toBeCloseTo(400)
  })

  it('flytter bare endene', () => {
    expect(geometriPunkter(strekk).map((p) => p.del)).toEqual(['from', 'to'])
    expect(medFlyttetPunkt(strekk, 'to', { x: 5, y: 5 })).toEqual({
      kind: 'strekk',
      punkter: [
        { x: 0, y: 0 },
        { x: 10, y: 0 },
        { x: 5, y: 5 },
      ],
    })
    expect(linjeAv(strekk)).toBe(strekk.punkter)
  })
})

describe('vedlegg', () => {
  const v = (id: string, at: string, deletedAt?: string) => ({
    id,
    art: 'bilde' as const,
    type: 'image/jpeg',
    at,
    ...(deletedAt ? { deletedAt } : {}),
  })

  it('tar med vedleggene fra begge sider, og en sletting står seg', () => {
    const a = [v('1', '2026-01-01T10:00:00Z'), v('2', '2026-01-01T11:00:00Z')]
    const b = [v('1', '2026-01-01T10:00:00Z', '2026-01-02T00:00:00Z'), v('3', '2026-01-01T09:00:00Z')]
    expect(flettVedlegg(a, b)).toEqual([
      v('3', '2026-01-01T09:00:00Z'),
      v('1', '2026-01-01T10:00:00Z', '2026-01-02T00:00:00Z'),
      v('2', '2026-01-01T11:00:00Z'),
    ])
    expect(flettVedlegg(b, a)[1].deletedAt).toBe('2026-01-02T00:00:00Z')
  })

  it('kjenner igjen like lister', () => {
    expect(sammeVedlegg([v('1', 'x')], [v('1', 'x')])).toBe(true)
    expect(sammeVedlegg([v('1', 'x')], [v('1', 'x', 'y')])).toBe(false)
    expect(sammeVedlegg(undefined, [])).toBe(true)
  })
})

describe('medByttetStatus', () => {
  it('løser en åpen kommentar, og åpner en løst igjen', () => {
    const løst = medByttetStatus(kommentar({ status: 'åpen' }))
    expect(løst.status).toBe('løst')
    expect(medByttetStatus(løst).status).toBe('åpen')
  })

  it('lar et notat være, siden det ikke har noen status å løse', () => {
    const notat = kommentar({ type: 'notat', status: 'åpen' })
    expect(medByttetStatus(notat)).toBe(notat)
  })
})
