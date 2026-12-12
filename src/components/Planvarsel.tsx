import { useMemo } from 'react'
import { PLAN_ENDRES, finnPlanavvik, planavvikTekst } from '../lib/planavvik'
import type { Course } from '../lib/types'
import type { Klasseplan } from '../lib/utkast'

/**
 * Advarselen når løypefila ikke stemmer med klasseplanen fra arrangørsystemet.
 *
 * Står der fila velges, før den lastes opp: det er løypeleggeren som kan rette
 * den, og avviket vises ellers først i arrangørsystemet, der hen ikke ser. Den
 * hindrer ingenting — det kan like gjerne være planen som er gammel, og da
 * sier siste linje hvor den endres. Se lib/planavvik.ts.
 */
export function Planvarsel({
  plan,
  løyper,
}: {
  plan: Klasseplan | null | undefined
  løyper: Course[]
}) {
  const tekst = useMemo(() => {
    const avvik = finnPlanavvik(plan, løyper)
    return avvik ? planavvikTekst(avvik) : null
  }, [plan, løyper])
  if (!tekst) return null

  return (
    <>
      {tekst.avvik.length > 0 && (
        <div className="varsel planvarsel" role="status">
          <strong>Løypefila stemmer ikke med klasseplanen</strong>
          <ul>
            {tekst.avvik.map((linje) => (
              <li key={linje}>{linje}</li>
            ))}
          </ul>
          <p>{PLAN_ENDRES}</p>
        </div>
      )}
      {/* Mildere, og derfor ikke i den gule boksen: uten klasser i fila kobles
          de gjennom løypenavnet, og det er en helt vanlig måte å jobbe på. */}
      {tekst.merknader.map((linje) => (
        <p key={linje} className="hjelp planmerknad">
          {linje}
        </p>
      ))}
    </>
  )
}
