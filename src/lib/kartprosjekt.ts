import type { EventData } from './types'

/** En boks i kartets millimeter. */
type Boks = { minX: number; minY: number; maxX: number; maxY: number }

/**
 * Løypefila med hele kartet som utsnitt, når den ikke har noe annet å skrive ut.
 *
 * Utskriften legger arket rundt postene, eller rundt utsnittet i fila. Et kart
 * uten løp (`StoredEvent.kartprosjekt`) har ingen av delene, og da ville det
 * ikke vært noe å skrive ut. Med hele kartet som utsnitt står arket midt på
 * kartet, og «Det lagrede utsnittet» er kartet i sin helhet. Det legges bare
 * på i minnet; lagres arket i løypefila, står det der som et vanlig utsnitt.
 */
export function medKartetSomUtsnitt(event: EventData, kartet: Boks): EventData {
  if (event.controls.length > 0 || event.utskrift?.område) return event
  if (![kartet.minX, kartet.minY, kartet.maxX, kartet.maxY].every(Number.isFinite)) return event
  if (kartet.maxX <= kartet.minX || kartet.maxY <= kartet.minY) return event
  return { ...event, utskrift: { ...event.utskrift, område: { ...kartet } } }
}
