import { afterEach, describe, expect, it } from 'vitest'
import { hindreRisteangre, slippRamme } from './risteangre'

let stopp: (() => void) | null = null
let tømt = 0
const tell = () => {
  tømt++
}
afterEach(() => {
  stopp?.()
  stopp = null
  tømt = 0
  document.body.innerHTML = ''
})

const angring = (mål: EventTarget) => {
  const e = new InputEvent('beforeinput', {
    inputType: 'historyUndo',
    bubbles: true,
    cancelable: true,
  })
  mål.dispatchEvent(e)
  return e.defaultPrevented
}

describe('slippRamme', () => {
  it('setter inn en ramme og tar den ut igjen', () => {
    slippRamme()
    expect(document.querySelector('iframe')).toBeNull()
  })
})

describe('hindreRisteangre', () => {
  it('stopper en angring når ingen tekstfelt har fokus', () => {
    stopp = hindreRisteangre(tell)
    expect(angring(document.body)).toBe(true)
  })

  it('lar angring virke i feltet man skriver i', () => {
    stopp = hindreRisteangre(tell)
    const felt = document.createElement('textarea')
    document.body.appendChild(felt)
    felt.focus()
    expect(angring(felt)).toBe(false)
  })

  it('lar vanlig skriving være i fred', () => {
    stopp = hindreRisteangre(tell)
    const e = new InputEvent('beforeinput', {
      inputType: 'insertText',
      bubbles: true,
      cancelable: true,
    })
    document.body.dispatchEvent(e)
    expect(e.defaultPrevented).toBe(false)
  })

  it('tømmer stabelen når feltet man skrev i forsvinner med fokus', async () => {
    stopp = hindreRisteangre(tell)
    const felt = document.createElement('input')
    document.body.appendChild(felt)
    felt.focus()
    felt.value = '31'
    felt.dispatchEvent(new Event('input', { bubbles: true }))
    // Som når «Lagre» bytter feltet ut med knappen: ingen focusout i Safari.
    felt.remove()
    await new Promise((r) => setTimeout(r, 0))
    expect(tømt).toBe(1)
  })

  it('slipper feltet og tømmer når skjermen slukkes på en telefon', () => {
    const matchMedia = window.matchMedia
    window.matchMedia = ((q: string) => ({ matches: q === '(pointer: coarse)' })) as never
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'hidden',
    })
    try {
      stopp = hindreRisteangre(tell)
      const felt = document.createElement('textarea')
      document.body.appendChild(felt)
      felt.focus()
      felt.value = 'råtten stubbe'
      felt.dispatchEvent(new Event('input', { bubbles: true }))
      document.dispatchEvent(new Event('visibilitychange'))
      expect(document.activeElement).not.toBe(felt)
      expect(tømt).toBe(1)
    } finally {
      window.matchMedia = matchMedia
      delete (document as { visibilityState?: string }).visibilityState
    }
  })

  it('slipper og tømmer et felt appen har tømt etter sending, på en telefon', async () => {
    const matchMedia = window.matchMedia
    window.matchMedia = ((q: string) => ({ matches: q === '(pointer: coarse)' })) as never
    try {
      stopp = hindreRisteangre(tell)
      const felt = document.createElement('input')
      document.body.appendChild(felt)
      felt.focus()
      felt.value = 'hengt opp'
      felt.dispatchEvent(new Event('input', { bubbles: true }))
      await new Promise((r) => setTimeout(r, 0))
      // Som svarfeltet: Enter sender, og appen tømmer feltet som står igjen.
      felt.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
      felt.value = ''
      await new Promise((r) => setTimeout(r, 0))
      expect(document.activeElement).not.toBe(felt)
      expect(tømt).toBe(1)
    } finally {
      window.matchMedia = matchMedia
    }
  })

  it('lar feltet stå når man bare har slettet teksten selv', async () => {
    stopp = hindreRisteangre(tell)
    const felt = document.createElement('input')
    document.body.appendChild(felt)
    felt.focus()
    felt.value = 'a'
    felt.dispatchEvent(new Event('input', { bubbles: true }))
    felt.value = ''
    felt.dispatchEvent(new Event('input', { bubbles: true }))
    await new Promise((r) => setTimeout(r, 0))
    document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await new Promise((r) => setTimeout(r, 0))
    expect(document.activeElement).toBe(felt)
    expect(angring(felt)).toBe(false)
  })
})
