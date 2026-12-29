import { initialer, tegnerfarge } from '../lib/tegnerfarger'
import type { Tegner } from '../lib/kartutkastdeling'
import './Tegnere.css'

/**
 * De andre som har kartredigereren framme nå, hver i sin farge. Et trykk på et
 * navn viser i kartet hvor hen holder på.
 */
export function Tegnere({ andre, onVis, korte }: {
  andre: Tegner[]
  onVis: (t: Tegner) => void
  /** Bare initialene, på en telefon. */
  korte: boolean
}) {
  if (andre.length === 0) return null
  return (
    <ul className={`tegnere${korte ? ' korte' : ''}`} aria-label="Tegner i kartet nå" data-omvisning="tegnere">
      {andre.map((t) => (
        <li key={t.enhet}>
          <button
            type="button"
            style={{ background: tegnerfarge(t.navn) }}
            onClick={() => onVis(t)}
            aria-label={`Vis hvor ${t.navn} holder på`}
            title={`${t.navn} tegner i kartet nå. Trykk for å se hvor.`}
          >
            {korte ? initialer(t.navn) : t.navn}
          </button>
        </li>
      ))}
    </ul>
  )
}
