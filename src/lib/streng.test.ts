import { describe, expect, it } from 'vitest'
import { STRENG_STANDARD, erTallkode, kodeStemmer, kreverKode } from './streng'

describe('når koden skal kreves', () => {
  it('krever den ved utsetting og kontroll', () => {
    expect(kreverKode('utsatt', '31', true)).toBe(true)
    expect(kreverKode('kontrollert', '31', true)).toBe(true)
  })

  it('lar prøveløping, angring og problem gå gjennom', () => {
    // Prøveløperen har funnet posten fra løypa, og har alt bevist det som er å
    // bevise. Og det ville vært bakvendt å kreve at man står ved posten for å
    // melde fra om at noe er galt med den.
    expect(kreverKode('prøveløpt', '31', true)).toBe(false)
    expect(kreverKode('planlagt', '31', true)).toBe(false)
    expect(kreverKode('problem', '31', true)).toBe(false)
  })

  it('slipper poster uten kode gjennom', () => {
    // Start, mål og passeringspunkter har ingen kode på enheten å taste.
    expect(kreverKode('utsatt', undefined, true)).toBe(false)
    expect(kreverKode('utsatt', '', true)).toBe(false)
  })

  it('krever ingenting når streng modus er av', () => {
    expect(kreverKode('utsatt', '31', false)).toBe(false)
  })

  it('er på til noen har slått den av', () => {
    // En sikring som må slås på for å virke, virker ikke.
    expect(STRENG_STANDARD).toBe(true)
  })
})

describe('sammenlikningen av koder', () => {
  it('godtar koden', () => {
    expect(kodeStemmer('31', '31')).toBe(true)
  })

  it('avviser en annen kode', () => {
    expect(kodeStemmer('13', '31')).toBe(false)
    expect(kodeStemmer('3', '31')).toBe(false)
    expect(kodeStemmer('311', '31')).toBe(false)
  })

  it('ser bort fra mellomrom og store bokstaver', () => {
    // Den som står i regnet med hansker skal ikke få nei på formen.
    expect(kodeStemmer('31 a', '31A')).toBe(true)
    expect(kodeStemmer('  31  ', '31')).toBe(true)
  })
})

describe('hva slags tastatur koden trenger', () => {
  it('bruker sifferpanel til tallkoder', () => {
    expect(erTallkode('31')).toBe(true)
    expect(erTallkode(' 108 ')).toBe(true)
  })

  it('krever et vanlig felt til bokstavkoder', () => {
    // Ellers ville streng modus gjort dem umulige å krysse av.
    expect(erTallkode('31A')).toBe(false)
    expect(erTallkode('MÅL')).toBe(false)
  })
})
