/**
 * Løypebildene: hver løype i et arrangement tegnet på kartet slik utskriften
 * gjør det, til et kartarkiv utenfor appen. Arkivkartet (lib/arkivkart.ts) er
 * kartet uten løyper; et kartarkiv som tegner løypene selv på det, får andre
 * symboler, numre og plasseringer enn utskriften. Løypebildet er hele arket
 * løypa får i Utskrift, med ramma, tittelen, tegnforklaringen og
 * postbeskrivelsen, i 300 dpi (`løypebildeside` i lib/trykk/engangsbilder.ts,
 * `ARKBILDE_DPI`). Hjørnene er arkets hjørner regnet om til kartet, så et
 * kartarkiv kan legge sporet rett på det.
 *
 * Appen tegner dem når noen som kan føre for laget, har et delt og
 * georeferert arrangement åpent (`useLøypebildeSynk`), bare for løypene der
 * serveren ikke alt har det samme merket (`fv`), og laster dem opp rått
 * (`PUT /api/events/:kode/loypebilder/:loype?fv=…&hjorner=…`). Kartarkivet
 * får `bilde: { bredde, hoyde, hjorner }` på hver løype i eksportene, og
 * henter bildet med `…/loyper/<id>.jpg` (server/src/ruter/arkivkart.ts).
 *
 * Modulen er ren og uten avhengigheter, og importeres av serveren.
 */
import type { Arkivhjørner } from './arkivkart'

/** Største løypebilde serveren tar imot, i byte. */
export const MAKS_LØYPEBILDE_BYTE = 16 * 1024 * 1024

/** Flest løypebilder serveren tar vare på for ett arrangement. */
export const MAKS_LØYPEBILDER = 100

/** Merket som sier hva bildet er tegnet av, som merket til arkivkartet. */
export const erLøypebildemerke = (fv: unknown): fv is string => typeof fv === 'string' && /^[\w-]{1,40}$/.test(fv)

/** En løype-id som kan stå i adressen: det kartarkivet godtar. */
export const erLøypebildeId = (id: unknown): id is string =>
  typeof id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(id)

/** Det serveren har om et løypebilde, utenom bildet. */
export interface Løypebildeinfo {
  fv: string
  bredde: number
  høyde: number
  hjørner: Arkivhjørner
}

/** Bildet slik det står på en løype i eksportene. Feltnavnene er uten æøå. */
export interface Eksportbilde {
  bredde: number
  hoyde: number
  hjorner: Arkivhjørner
}

export const tilEksportbilde = (b: Løypebildeinfo | undefined | null): Eksportbilde | null =>
  b ? { bredde: b.bredde, hoyde: b.høyde, hjorner: b.hjørner } : null
