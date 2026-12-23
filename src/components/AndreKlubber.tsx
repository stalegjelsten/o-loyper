import { useEffect, useState } from 'react'
import { Users } from 'lucide-react'
import type { Arkivkart } from '../lib/kartarkiv'

/**
 * Kartarkivet viser bare klubbens egne kart til vanlig. Kart som eies av en
 * annen klubb (`Arkivkart.annenEier`, med eller uten bruksavtale), kommer fram med knappen «Andre
 * klubbers kart» (`AndreKlubberBryter`). Valget huskes på enheten, og
 * gjelder kartarkivet, velgeren og bolken på startsida samlet.
 */

const NØKKEL = 'kartarkiv.andreKlubber'
const HENDELSE = 'kartarkiv-andre-klubber'

function les(): boolean {
  try {
    return localStorage.getItem(NØKKEL) === '1'
  } catch {
    return false
  }
}

/** Om andre klubbers kart vises, og en funksjon som endrer det. */
export function useAndreKlubber(): [boolean, (vis: boolean) => void] {
  const [vis, setVis] = useState(les)
  useEffect(() => {
    const oppdater = () => setVis(les())
    window.addEventListener(HENDELSE, oppdater)
    return () => window.removeEventListener(HENDELSE, oppdater)
  }, [])
  const endre = (ny: boolean) => {
    try {
      localStorage.setItem(NØKKEL, ny ? '1' : '0')
    } catch {
      // Uten lagring gjelder valget bare her.
    }
    setVis(ny)
    window.dispatchEvent(new Event(HENDELSE))
  }
  return [vis, endre]
}

/** Kartene som vises: alle, eller bare klubbens egne. */
export function medAndreKlubber<T extends Pick<Arkivkart, 'annenEier'>>(
  kart: T[],
  vis: boolean,
): T[] {
  return vis ? kart : kart.filter((k) => !k.annenEier)
}

export interface AndreKlubberBryterProps {
  kart: Pick<Arkivkart, 'annenEier'>[]
  vis: boolean
  onEndre: (vis: boolean) => void
}

/**
 * Bryteren, en knapp som er fylt når andre klubbers kart vises, med tallet på
 * dem. Står bare når det finnes noen.
 */
export function AndreKlubberBryter({ kart, vis, onEndre }: AndreKlubberBryterProps) {
  const andre = kart.filter((k) => k.annenEier).length
  if (andre === 0) return null
  return (
    <button
      type="button"
      className="andre-klubber"
      data-omvisning="andre-klubber"
      aria-pressed={vis}
      title={vis ? 'Vis bare klubbens egne kart' : 'Vis også kartene andre klubber eier'}
      onClick={() => onEndre(!vis)}
    >
      <Users aria-hidden />
      Andre klubbers kart <small>{andre}</small>
    </button>
  )
}
