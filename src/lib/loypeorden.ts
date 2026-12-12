import type { Course, EventData } from './types'

/**
 * Rekkefølgen løypene står i, i nedtrekket og overalt ellers.
 *
 * Løypa har to navn. `id` er det løypeleggeren selv ga den i løypeprogrammet —
 * «1», «2», «Løype A» — og det er en rekkefølge noen har bestemt: enkleste
 * løype først, eller den lengste, eller slik de skal skrives ut. `name` er
 * klassene løypa kjøres for, «H21» og «D15-16», og de er satt av hvem som
 * melder seg på, ikke av hvordan løypene henger sammen. Sorterer man på det,
 * står nedtrekket i alfabetisk rekkefølge etter første bokstav i en klassekode
 * — som ser tilfeldig ut, fordi det er det.
 *
 * Tallene teller som tall: uten det kommer løype 10 mellom 1 og 2.
 *
 * Har løypeleggeren selv flyttet på løypene, er det den rekkefølgen som
 * gjelder: `orden` er Purple Pens `order`, plassen løypa har i programmets
 * egen liste. Løyper uten — OCAD-filer, og arrangementer lest før feltet
 * fantes — kommer etter dem som har en, og seg imellom etter id.
 */
export function påLøypeorden(a: Course, b: Course): number {
  const etterOrden = (a.orden ?? Infinity) - (b.orden ?? Infinity)
  // Infinity - Infinity er NaN: da har ingen av dem en plass, og id-en avgjør.
  return etterOrden || a.id.localeCompare(b.id, 'nb', { numeric: true })
}

/**
 * Arrangementet med løypene i riktig rekkefølge.
 *
 * Parserne sorterer allerede når fila leses, men et arrangement som ble lastet
 * opp før den regelen fantes, ligger i basen med den gamle rekkefølgen — og
 * ingen skal måtte laste opp løypefila si på nytt for å få nedtrekket i orden.
 * Sorteringen gjøres derfor også når arrangementet leses, på samme måte som
 * gamle statusverdier oversettes ved lesing, se `normaliserState` i
 * lib/status.ts.
 *
 * Er rekkefølgen allerede riktig, returneres arrangementet urørt. Det er ikke
 * bare spart arbeid: identiteten på objektet er det React måler endringer med.
 */
export function iLøypeorden(event: EventData): EventData {
  const sortert = [...event.courses].sort(påLøypeorden)
  const likt = sortert.every((c, i) => c === event.courses[i])
  return likt ? event : { ...event, courses: sortert }
}
