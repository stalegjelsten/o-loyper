import type { ControlState } from './types'

/**
 * Streng modus: koden må tastes før en post krysses av.
 *
 * En avkryssing er et vitnesbyrd om at noen har stått ved posten og sett på
 * den. Problemet med en knapp er at den er like lett å trykke på i bilen som i
 * skogen, og at koden står rett over den — leser man den av skjermen og trykker
 * ja, har man bekreftet appens påstand framfor terrenget. Det er
 * bekreftelsesfella, og den koster en løper posten sin når enheten viser seg å
 * henge et annet sted enn løypa sier.
 *
 * Derfor: koden skjules, og den som krysser av må taste den fra enheten som
 * henger foran hen. Det er ikke et hinder for den som faktisk står der — koden
 * er tre siffer og står med store tall — men det er umulig å komme gjennom for
 * den som ikke er der.
 */

/**
 * Trinnene som krever kode.
 *
 * Utsetting og kontroll er de to gangene noen skal ha vært borti selve
 * enheten, og de to som hele arrangementet hviler på. Prøveløping er en annen
 * sjekk — at posten lar seg finne fra løypa — og en prøveløper som har funnet
 * fram har alt bevist det som er å bevise. Angring og problem står utenfor:
 * det ville vært bakvendt å kreve at man står ved posten for å melde fra om at
 * noe er galt med den.
 *
 * Trinnene før utsettingen — postplassen sjekket, merkinga satt opp og
 * kontrollert — kan ikke kreve kode, uansett hvor gjerne man skulle sikret dem
 * på samme vis: enheten henger ikke der ennå, så det finnes ingen kode å taste.
 * Et krav vi ikke kan oppfylle ville bare stengt trinnene ute.
 */
export const KREVER_KODE: ControlState[] = ['utsatt', 'kontrollert']

/** Streng modus er på til noen har slått den av. Sikring skal være standard. */
export const STRENG_STANDARD = true

/**
 * Om avkryssingen skal gå gjennom kodesjekken.
 *
 * En post uten kode slipper unna, og det er ingen lekkasje: start, mål og
 * passeringspunkter har ingen kode på enheten å taste, og et krav vi ikke kan
 * oppfylle ville bare stengt dem ute.
 */
export function kreverKode(
  state: ControlState,
  kode: string | undefined,
  strengModus: boolean,
): boolean {
  return strengModus && Boolean(kode) && KREVER_KODE.includes(state)
}

/**
 * Om det som ble tastet er koden.
 *
 * Mellomrom og store/små bokstaver ses det bort fra: «31 a» og «31A» er samme
 * enhet, og den som står i regnet med hansker skal ikke få nei på formen.
 */
export function kodeStemmer(tastet: string, kode: string): boolean {
  return reinKode(tastet) === reinKode(kode)
}

function reinKode(s: string): string {
  return s.replace(/\s+/g, '').toUpperCase()
}

/**
 * Om koden kan tastes på et tastatur med bare siffer.
 *
 * Nesten alle postkoder er tall, og for dem er sifferpanelet både raskere og
 * sikrere enn telefonens eget tastatur. Bokstavkoder finnes likevel, og de må
 * ha et vanlig felt — ellers ville streng modus gjort dem umulige å krysse av.
 */
export function erTallkode(kode: string): boolean {
  return /^\d+$/.test(kode.trim())
}
