import { describe, expect, it } from 'vitest'
import {
  ALLE_STATUSER,
  FASTE_STEG,
  STEG,
  aktiveSteg,
  angreTekst,
  antallNådd,
  erUtsatt,
  forrigeSteg,
  framdrift,
  merkTekst,
  nesteSteg,
  normaliserState,
  oppgaveTekst,
  synligeStatuser,
  tellStatuser,
  OPPGAVE_LABEL,
  STATE_LABEL,
} from './status'
import type { ControlState } from './types'

/** Stigen slik den var før trinnene før utsettingen kom til. */
const KORT = aktiveSteg(['kontrollert', 'prøveløpt'])

describe('stigen', () => {
  it('går fra planlagt til hentet inn, i den rekkefølgen arbeidet gjøres', () => {
    expect(STEG).toEqual([
      'planlagt',
      'sjekket',
      'merket',
      'merke-kontrollert',
      'utsatt',
      'kontrollert',
      'prøveløpt',
      'innhentet',
    ])
  })

  it('holder problem utenfor stigen, men med i lista over statuser', () => {
    // Problem er ikke et trinn på veien, men en beskjed om at noe må ordnes.
    expect(STEG).not.toContain('problem')
    expect(ALLE_STATUSER[0]).toBe('problem')
  })

  it('regner alt fra utsatt og oppover som ute i skogen', () => {
    expect(erUtsatt('utsatt')).toBe(true)
    expect(erUtsatt('kontrollert')).toBe(true)
    expect(erUtsatt('prøveløpt')).toBe(true)
  })

  it('regner ikke arbeidet før utsettingen som satt ut', () => {
    // Postplassen er sett og merkinga henger, men enheten er ikke i skogen —
    // og det er dette spørsmålet opptellingen «satt ut» stiller.
    expect(erUtsatt('planlagt')).toBe(false)
    expect(erUtsatt('sjekket')).toBe(false)
    expect(erUtsatt('merket')).toBe(false)
    expect(erUtsatt('merke-kontrollert')).toBe(false)
  })

  it('regner ikke en post med problem som satt ut', () => {
    // En post med problem skal stå igjen som noe som gjenstår, uansett hvor
    // langt den var kommet før problemet ble meldt.
    expect(erUtsatt('problem')).toBe(false)
  })

  it('regner ikke en post som er hentet inn som satt ut', () => {
    // Unntaket i rekka: stigen måler ellers hvor langt fram arbeidet er
    // kommet, mens innhentingen tar posten ut av skogen igjen. Uten dette
    // ville opptellingen sagt «40 av 40 satt ut» om et løp der alt var ryddet.
    expect(erUtsatt('innhentet')).toBe(false)
  })

  it('går ett trinn av gangen, opp og ned', () => {
    expect(nesteSteg('planlagt')).toBe('sjekket')
    expect(nesteSteg('merket')).toBe('merke-kontrollert')
    expect(nesteSteg('utsatt')).toBe('kontrollert')
    expect(forrigeSteg('prøveløpt')).toBe('kontrollert')
    expect(forrigeSteg('utsatt')).toBe('merke-kontrollert')
  })

  it('stopper i hver ende', () => {
    expect(nesteSteg('innhentet')).toBeUndefined()
    expect(forrigeSteg('planlagt')).toBeUndefined()
  })

  it('gir problem verken vei videre eller vei tilbake', () => {
    expect(nesteSteg('problem')).toBeUndefined()
    expect(forrigeSteg('problem')).toBeUndefined()
  })
})

describe('trinnene et arrangement bruker', () => {
  it('gir hele stigen når ingen har valgt noe', () => {
    expect(aktiveSteg(undefined)).toEqual(STEG)
  })

  it('gir trinnet til den som har bedt om det', () => {
    expect(aktiveSteg(['innhentet'])).toContain('innhentet')
  })

  it('tar med de faste trinnene uansett hva som er valgt', () => {
    // En stige uten «planlagt» ville latt en ny post stå uten status, og en
    // uten «utsatt» ville tatt bort selve spørsmålet appen finnes for.
    const valgt = aktiveSteg([])
    for (const fast of FASTE_STEG) expect(valgt).toContain(fast)
  })

  it('beholder stigens egen rekkefølge, ikke den de ble valgt i', () => {
    expect(aktiveSteg(['prøveløpt', 'sjekket'])).toEqual([
      'planlagt',
      'sjekket',
      'utsatt',
      'prøveløpt',
    ])
  })

  it('hopper over trinnene som er slått av', () => {
    expect(nesteSteg('planlagt', KORT)).toBe('utsatt')
    expect(forrigeSteg('utsatt', KORT)).toBe('planlagt')
  })

  it('finner vei videre også fra et trinn som er slått av', () => {
    // Posten ble krysset av før trinnet forsvant, eller den kom inn fra en i
    // laget som har det på. Uten dette ville den stått uten vei videre.
    expect(nesteSteg('merket', KORT)).toBe('utsatt')
    expect(forrigeSteg('merket', KORT)).toBe('planlagt')
  })
})

describe('normalisering av status', () => {
  it('lar dagens statuser stå urørt', () => {
    for (const state of ALLE_STATUSER) {
      expect(normaliserState(state)).toBe(state)
    }
  })

  it('leser tomt og ukjent som planlagt', () => {
    // Tryggest vei: posten blir stående i lista som noe som gjenstår, framfor
    // å bli borte i en gruppe ingen ser på.
    expect(normaliserState(undefined)).toBe('planlagt')
    expect(normaliserState('noe-vi-ikke-kjenner')).toBe('planlagt')
  })
})

describe('opptelling', () => {
  it('teller hver status, og nuller dem ingen står på', () => {
    const tall = tellStatuser([
      'utsatt',
      'utsatt',
      'prøveløpt',
      'problem',
    ] as ControlState[])

    expect(tall.utsatt).toBe(2)
    expect(tall.prøveløpt).toBe(1)
    expect(tall.problem).toBe(1)
    expect(tall.kontrollert).toBe(0)
    expect(tall.planlagt).toBe(0)
  })

  it('teller alle som har kommet minst så langt', () => {
    // Den som er prøveløpt har åpenbart også vært merket. Spørsmålet er hvor
    // mye av arbeidet som er gjort, ikke hvor postene står i køen akkurat nå.
    const tall = tellStatuser([
      'merket',
      'utsatt',
      'prøveløpt',
      'planlagt',
    ] as ControlState[])

    expect(antallNådd(tall, 'merket')).toBe(3)
    expect(antallNådd(tall, 'utsatt')).toBe(2)
    expect(antallNådd(tall, 'prøveløpt')).toBe(1)
  })

  it('lar ikke en post med problem se ut som framdrift', () => {
    const tall = tellStatuser(['problem', 'utsatt'] as ControlState[])
    expect(antallNådd(tall, 'utsatt')).toBe(1)
  })
})

describe('framdriften til oppsummeringen', () => {
  const tall = tellStatuser([
    'planlagt',
    'utsatt',
    'utsatt',
    'prøveløpt',
  ] as ControlState[])

  it('lar planlagt være: en linje som alltid står fullt sier ingenting', () => {
    expect(framdrift(tall, KORT).map((f) => f.state)).toEqual([
      'utsatt',
      'kontrollert',
      'prøveløpt',
    ])
  })

  it('måler mot alle postene, også dem som har problem', () => {
    const med = tellStatuser(['problem', 'utsatt'] as ControlState[])
    expect(framdrift(med, KORT)[0]).toMatchObject({
      state: 'utsatt',
      nådd: 1,
      total: 2,
      andel: 0.5,
    })
  })

  it('tar med et avslått trinn noen faktisk står på', () => {
    // Ellers ville de postene forsvunnet ut av oppsummeringen uten spor.
    const med = tellStatuser(['merket', 'planlagt'] as ControlState[])
    expect(framdrift(med, KORT).map((f) => f.state)).toContain('merket')
  })

  it('tåler et arrangement uten poster', () => {
    expect(framdrift(tellStatuser([]), KORT)[0].andel).toBe(0)
  })
})

describe('gruppene i postlista', () => {
  it('viser problem og trinnene arrangementet bruker', () => {
    expect(synligeStatuser(tellStatuser([]), KORT)).toEqual([
      'problem',
      'planlagt',
      'utsatt',
      'kontrollert',
      'prøveløpt',
    ])
  })

  it('viser et avslått trinn når noen står på det', () => {
    // Postene skal være å finne, ikke bare telles: en post som ble krysset av
    // rett før trinnet ble slått av, skal ikke bli borte fra lista.
    const tall = tellStatuser(['merket'] as ControlState[])
    expect(synligeStatuser(tall, KORT)).toContain('merket')
  })
})

describe('knappetekstene', () => {
  it('sier det løypeleggere sier', () => {
    expect(merkTekst('sjekket')).toBe('Merk som sjekket')
    expect(merkTekst('utsatt')).toBe('Merk som utsatt')
    expect(merkTekst('kontrollert')).toBe('Merk som kontrollert')
    expect(merkTekst('prøveløpt')).toBe('Merk som prøveløpt')
  })

  it('angrer trinnet man står på, ikke utsettingen', () => {
    expect(angreTekst('prøveløpt')).toBe('Angre prøveløping')
    expect(angreTekst('kontrollert')).toBe('Angre kontroll')
    expect(angreTekst('utsatt')).toBe('Angre utsetting')
    expect(angreTekst('merket')).toBe('Angre merking')
  })
})

describe('oppgavenavnene', () => {
  it('står i bydeform, mens statusen står i fortid', () => {
    // Statusen svarer på hva som er gjort. En oppgave er ikke gjort ennå, og
    // ber om noe: Jens får ikke «Satt ut», han får beskjed om å sette ut.
    expect(STATE_LABEL.utsatt).toBe('Satt ut')
    expect(oppgaveTekst('utsatt')).toBe('Sett ut post')
    expect(STATE_LABEL.innhentet).toBe('Hentet inn')
    expect(oppgaveTekst('innhentet')).toBe('Ta inn post')
  })

  it('sier hva som skal gjøres med hva', () => {
    // «Sjekk merkebånd» og «Kontroller post» er to ulike runder i skogen.
    expect(oppgaveTekst('merke-kontrollert')).toBe('Sjekk merkebånd')
    expect(oppgaveTekst('kontrollert')).toBe('Kontroller post')
  })

  it('gir hvert trinn som kan fordeles sitt eget navn', () => {
    // Et trinn uten eget navn ville falt tilbake på statusen, og da var
    // skillet mellom gjort og gjenstående borte igjen.
    for (const s of STEG.filter((t) => t !== 'planlagt')) {
      expect(OPPGAVE_LABEL[s], s).toBeDefined()
      expect(oppgaveTekst(s), s).not.toBe(STATE_LABEL[s])
    }
  })

  it('lar planlagt og problem være uten, siden de ikke deles ut', () => {
    // Planlagt er løypeleggerens eget arbeid; problem er en beskjed om at noe
    // må ordnes, ikke et stykke arbeid med en oppskrift.
    expect(OPPGAVE_LABEL.planlagt).toBeUndefined()
    expect(OPPGAVE_LABEL.problem).toBeUndefined()
    expect(oppgaveTekst('planlagt')).toBe('Planlagt')
  })
})

describe('trinnet før et problem', () => {
  it('er det posten sto på', async () => {
    const { trinnFørProblem } = await import('./status')
    expect(trinnFørProblem({ førProblem: 'kontrollert' })).toBe('kontrollert')
  })

  it('leses av det som er ført som gjort, når trinnet ikke er husket', async () => {
    const { trinnFørProblem } = await import('./status')
    expect(trinnFørProblem({ utført: { sjekket: {}, utsatt: {} } })).toBe('utsatt')
    expect(trinnFørProblem(undefined)).toBe('planlagt')
  })

  it('faller ned til nærmeste trinn arrangementet har', async () => {
    const { trinnFørProblem, aktiveSteg } = await import('./status')
    expect(trinnFørProblem({ førProblem: 'merke-kontrollert' }, aktiveSteg(['kontrollert']))).toBe(
      'planlagt',
    )
    expect(trinnFørProblem({ førProblem: 'prøveløpt' }, aktiveSteg(['kontrollert']))).toBe(
      'kontrollert',
    )
  })
})
