import { describe, expect, it } from 'vitest'
import { foreslåNavn, fraBase64url, tilBase64url } from './passkey'

describe('passkey', () => {
  it('oversetter base64url begge veier, uten fyll og med de trygge tegnene', () => {
    const byte = new Uint8Array([251, 255, 254, 0, 1])
    const tekst = tilBase64url(byte.buffer)
    expect(tekst).toBe('-__-AAE')
    expect([...new Uint8Array(fraBase64url(tekst))]).toEqual([...byte])
  })

  it('foreslår enheten som navn på nøkkelen', () => {
    expect(foreslåNavn('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)')).toBe('iPhone')
    expect(foreslåNavn('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)')).toBe('Mac')
    expect(foreslåNavn('Mozilla/5.0 (Linux; Android 15; Pixel 9)')).toBe('Android-telefon')
    expect(foreslåNavn('noe helt annet')).toBe('Passnøkkel')
  })
})
