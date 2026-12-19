/**
 * Passnøkler (passkey) i nettleseren: oversetter mellom det serveren sender og
 * det `navigator.credentials` vil ha.
 *
 * Serveren snakker JSON med base64url (se `server/src/passkey.ts`), nettleseren
 * vil ha og gir `ArrayBuffer`. Nyere nettlesere kan oversette selv
 * (`parseCreationOptionsFromJSON`, `toJSON`), men ikke alle telefonene laget
 * har i lomma, og det er noen få linjer å gjøre det for hånd.
 *
 * Innloggingssida har sin egen utgave av innloggingshalvdelen, skrevet inn i
 * sida: den kan ikke laste noe av appen, se `server/src/innlogging.ts`.
 */

export function fraBase64url(tekst: string): ArrayBuffer {
  const b64 = tekst.replace(/-/g, '+').replace(/_/g, '/')
  const pad = b64 + '='.repeat((4 - (b64.length % 4)) % 4)
  const rå = atob(pad)
  const byte = new Uint8Array(rå.length)
  for (let i = 0; i < rå.length; i++) byte[i] = rå.charCodeAt(i)
  return byte.buffer
}

export function tilBase64url(buffer: ArrayBuffer): string {
  let rå = ''
  for (const byte of new Uint8Array(buffer)) rå += String.fromCharCode(byte)
  return btoa(rå).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** Kan denne nettleseren lage og bruke passnøkler? */
export function støtterPasskey(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.PublicKeyCredential === 'function' &&
    typeof navigator.credentials?.create === 'function'
  )
}

/** Valgene serveren sender for å lage en nøkkel. Bare det vi leser. */
export interface Opprettvalg {
  challenge: string
  rp: { id?: string; name: string }
  user: { id: string; name: string; displayName: string }
  pubKeyCredParams: { type: 'public-key'; alg: number }[]
  timeout?: number
  attestation?: AttestationConveyancePreference
  excludeCredentials?: { id: string; type: 'public-key' }[]
  authenticatorSelection?: AuthenticatorSelectionCriteria
}

/** Valgene serveren sender for å logge inn. */
export interface Brukvalg {
  challenge: string
  rpId?: string
  timeout?: number
  userVerification?: UserVerificationRequirement
}

/** Ber enheten lage en nøkkel, og gir svaret slik serveren vil ha det. */
export async function lagPassnøkkel(valg: Opprettvalg): Promise<unknown> {
  const nøkkel = (await navigator.credentials.create({
    publicKey: {
      ...valg,
      challenge: fraBase64url(valg.challenge),
      user: { ...valg.user, id: fraBase64url(valg.user.id) },
      excludeCredentials: (valg.excludeCredentials ?? []).map((e) => ({
        type: 'public-key' as const,
        id: fraBase64url(e.id),
      })),
    },
  })) as PublicKeyCredential | null
  if (!nøkkel) throw new Error('Enheten laget ingen passnøkkel.')

  const svar = nøkkel.response as AuthenticatorAttestationResponse
  return {
    id: nøkkel.id,
    rawId: tilBase64url(nøkkel.rawId),
    type: nøkkel.type,
    response: {
      clientDataJSON: tilBase64url(svar.clientDataJSON),
      attestationObject: tilBase64url(svar.attestationObject),
      transports: svar.getTransports?.() ?? [],
    },
    clientExtensionResults: nøkkel.getClientExtensionResults(),
    authenticatorAttachment: nøkkel.authenticatorAttachment ?? undefined,
  }
}

/** Ber enheten signere med en nøkkel den har for denne adressen. */
export async function brukPassnøkkel(valg: Brukvalg): Promise<unknown> {
  const nøkkel = (await navigator.credentials.get({
    publicKey: {
      challenge: fraBase64url(valg.challenge),
      rpId: valg.rpId,
      timeout: valg.timeout,
      userVerification: valg.userVerification,
    },
  })) as PublicKeyCredential | null
  if (!nøkkel) throw new Error('Enheten ga ingen passnøkkel.')

  const svar = nøkkel.response as AuthenticatorAssertionResponse
  return {
    id: nøkkel.id,
    rawId: tilBase64url(nøkkel.rawId),
    type: nøkkel.type,
    response: {
      clientDataJSON: tilBase64url(svar.clientDataJSON),
      authenticatorData: tilBase64url(svar.authenticatorData),
      signature: tilBase64url(svar.signature),
      userHandle: svar.userHandle ? tilBase64url(svar.userHandle) : undefined,
    },
    clientExtensionResults: nøkkel.getClientExtensionResults(),
    authenticatorAttachment: nøkkel.authenticatorAttachment ?? undefined,
  }
}

/**
 * Lukket brukeren ruta fra enheten? Da har hen ombestemt seg, og det er ingen
 * feil å vise. `InvalidStateError` ved oppretting betyr at enheten alt har en
 * nøkkel her.
 */
export function erAvbrutt(feil: unknown): boolean {
  return (
    feil instanceof Error && (feil.name === 'NotAllowedError' || feil.name === 'AbortError')
  )
}

export function harNøkkelFraFør(feil: unknown): boolean {
  return feil instanceof Error && feil.name === 'InvalidStateError'
}

/** Et navn å foreslå for nøkkelen: enheten den ligger på. */
export function foreslåNavn(agent = typeof navigator === 'undefined' ? '' : navigator.userAgent) {
  if (/iPhone/.test(agent)) return 'iPhone'
  if (/iPad/.test(agent)) return 'iPad'
  if (/Android/.test(agent)) return 'Android-telefon'
  if (/Macintosh|Mac OS X/.test(agent)) return 'Mac'
  if (/Windows/.test(agent)) return 'Windows-PC'
  if (/Linux/.test(agent)) return 'Linux-PC'
  return 'Passnøkkel'
}
