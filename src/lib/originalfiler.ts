/**
 * Kartfiler fra disken som er åpnet i «Sammenlign kart», husket i minnet så
 * lenge appen er åpen.
 *
 * Originalen fra OCAD lastes som regel ikke opp: den sammenlignes mot kartet
 * i arrangementet rett fra disken. En lagret rapport (lib/kartrapport.ts)
 * kjenner den bare på navnet og størrelsen, og her finner rapporten fila når
 * PDF-en lages, og sammenligningen når den åpnes fra rapporten — uten at
 * brukeren må velge den på nytt. Etter en ny innlasting må fila velges igjen.
 */
import { kartId, type Rapportkart } from './kartrapport'

const filer = new Map<string, { kart: Rapportkart; buffer: ArrayBuffer }>()

export function filkart(navn: string, størrelse: number): Rapportkart {
  return { navn, fil: { navn, størrelse } }
}

export function huskOriginal(kart: Rapportkart, buffer: ArrayBuffer): void {
  if (kart.fil) filer.set(kartId(kart), { kart, buffer })
}

export function finnOriginal(kart: Rapportkart): ArrayBuffer | undefined {
  return filer.get(kartId(kart))?.buffer
}

/** Alle filene som er husket, til lista over kart i sammenligningen. */
export function husketeOriginaler(): { kart: Rapportkart; buffer: ArrayBuffer }[] {
  return [...filer.values()]
}
