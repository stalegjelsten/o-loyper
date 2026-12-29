/**
 * Postmarkeringen i et løp: hva som står ute på postene, og dermed hvordan
 * løperen får kvittert for at hen har vært der.
 *
 * Oppsettveiviseren spør om det i starten av et nytt løp (steget «Poster»), og
 * det endres under «Postmarkering» i Oppsett (`PostmarkeringDialog`). Svaret
 * avgjør hva resten av appen har å spørre om:
 *
 * - sjekkpunktene som foreslås (`forslagFor` i lib/oppgaver.ts): batteriet
 *   leses av på en emiTag-enhet, ikke på et merkebånd,
 * - trinnene et løp begynner med (`trinnFor` i lib/lopstype.ts): er posten et
 *   merkebånd, er det ingen egen runde for å merke den,
 * - streng modus (`harKodePåPosten`): uten en enhet er det ingen kode å taste,
 * - stemplingsenhetene i postpanelet og postoversikten (`brukerEnheter`),
 * - klubbens postregister (`registerFor`), som bare gjelder sitt eget system.
 *
 * Deles med laget som modulene: den siste som sender, vinner
 * (`postmarkeringUsendt`, `synkPostmarkering` i lib/deltarrangement.ts, feltet
 * `postmarkering` på serveren, retten `løyper`). Uten svar (`null`: alle løp
 * fra før spørsmålet kom) er appen som den alltid har vært.
 *
 * Ren modul uten React, importeres av serveren.
 */
import type { Brikkesystem, Postregister } from './postregister.ts'

export type Postmarkering = Brikkesystem | 'merkebånd' | 'ingen'

export interface Postmarkeringinfo {
  id: Postmarkering
  navn: string
  /** Hva som står ute, og hvordan løperen kvitterer. */
  beskrivelse: string
}

/** Valgene, i den rekkefølgen de står i veiviseren og i dialogen. */
export const POSTMARKERINGER: readonly Postmarkeringinfo[] = [
  {
    id: 'ekt',
    navn: 'Emit (EKT)',
    beskrivelse: 'Postenheter løperen legger EKT-brikka i.',
  },
  {
    id: 'emitag',
    navn: 'emiTag',
    beskrivelse: 'Berøringsfrie postenheter. Batteriet på enhetene bør leses av før løpet.',
  },
  {
    id: 'merkebånd',
    navn: 'Merkebånd',
    beskrivelse: 'Et bånd på hver post, uten stempling. Det er ingen kode å taste når posten settes ut.',
  },
  {
    id: 'ingen',
    navn: 'Ingenting i terrenget',
    beskrivelse:
      'Løperne finner postene på kartet alene. De kan få tidene av «Løp med klokka» eller sporet sitt.',
  },
]

/** Navnet slik det står i en rad eller en oppsummering. */
export function postmarkeringsnavn(m: Postmarkering): string {
  return POSTMARKERINGER.find((p) => p.id === m)!.navn
}

/**
 * Om det henger stemplingsenheter på postene. Uten svar er det ja: det er det
 * appen har gått ut fra i alle løp fra før.
 */
export function brukerEnheter(m: Postmarkering | null | undefined): boolean {
  return m !== 'merkebånd' && m !== 'ingen'
}

/**
 * Om posten har en kode den som står der, kan lese av og taste. Koden står på
 * enheten, så uten enheter har streng modus (lib/streng.ts) ingenting å spørre
 * om.
 */
export function harKodePåPosten(m: Postmarkering | null | undefined): boolean {
  return brukerEnheter(m)
}

/**
 * Klubbens postregister når det gjelder dette løpet, ellers `null`.
 *
 * Registeret fra arrangørsystemet er alt silt på ett brikkesystem, og enhetene
 * i de to virker ikke sammen. Er løpet satt til noe annet, er kodene og
 * avvikene i registeret om enheter som ikke skal ut.
 */
export function registerFor(
  register: Postregister | null | undefined,
  m: Postmarkering | null | undefined,
): Postregister | null {
  if (!register) return null
  return !m || m === register.system ? register : null
}

/** Postmarkeringen fra en forespørsel. Kaster med en tekst som sier hva som var galt. */
export function lesPostmarkering(verdi: unknown): Postmarkering | null {
  if (verdi === null) return null
  const funnet = POSTMARKERINGER.find((p) => p.id === verdi)
  if (!funnet) throw new Error(`Ukjent postmarkering: ${String(verdi)}.`)
  return funnet.id
}
