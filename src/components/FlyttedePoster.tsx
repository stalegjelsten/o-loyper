import { type Flyttet, flyttedePoster, grunnløype, type Klokkeløp, type Løpsløype } from '../lib/klokkelop'
import type { Course } from '../lib/types'

/**
 * Løypene i et klokkeløp er et bilde av hvordan postene sto da det ble laget.
 * Er en post flyttet siden (en ring dratt på plass i felt, eller en ny
 * løypeversjon), stempler klokkene der den sto før. Her sies det fra, med en
 * knapp som tar de nye plassene inn i løpet, med den samme koden.
 */
export function FlyttedePoster({
  løp,
  åpent,
  løyper,
  gjeldende,
  jobber,
  onOppdater,
}: {
  løp: Pick<Klokkeløp, 'løyper'>
  /** Om koden fortsatt slipper noen inn. Etterpå er en løype med andre poster ikke noe å si fra om. */
  åpent: boolean
  løyper: readonly Course[]
  /** Løypa slik den er nå, eller `null` når den eller gaflingen ikke finnes lenger. */
  gjeldende: (løype: Course, kode?: string) => Løpsløype | null
  jobber: boolean
  onOppdater: (løyper: Løpsløype[]) => void
}) {
  const nye: Løpsløype[] = []
  const flyttet = new Map<string, Flyttet>()
  const andre = new Set<string>()
  for (const l of løp.løyper) {
    const navn = l.gafling?.navn ?? l.navn
    const course = løyper.find((c) => c.id === grunnløype(l))
    const nå = course ? gjeldende(course, l.gafling?.kode) : null
    const endret = nå ? flyttedePoster(l, nå) : null
    if (!nå || !endret) {
      andre.add(navn)
      continue
    }
    if (endret.length === 0) continue
    nye.push({ ...l, poster: nå.poster, lengde: nå.lengde })
    for (const f of endret) flyttet.set(f.kode, f)
  }
  const poster = [...flyttet.values()]
  const visAndre = åpent && andre.size > 0
  if (poster.length === 0 && !visAndre) return null
  const tekst = (f: Flyttet) =>
    `${f.kode} (${[f.het ? `het ${f.het}` : '', f.meter >= 2 ? `${f.meter} m` : ''].filter(Boolean).join(', ')})`
  return (
    <div className="kort klokkelop-flyttet" role="status">
      {poster.length > 0 && (
        <>
          <strong>
            {poster.length === 1 ? 'Én post er flyttet' : `${poster.length} poster er flyttet`} siden løpet ble laget
          </strong>
          <p>
            {poster.slice(0, 12).map(tekst).join(', ')}
            {poster.length > 12 ? ' …' : ''}. Klokkene stempler der de sto før.
          </p>
          <button className="primar" disabled={jobber} onClick={() => onOppdater(nye)}>
            Oppdater løpet
          </button>
          <p className="hjelp">
            Koden er den samme. Den som alt har valgt løype på klokka, må velge den på nytt i
            løpemenyen før start. Resultatene som er kommet, regnes om av sporene.
          </p>
        </>
      )}
      {visAndre && (
        <p className="hjelp">
          {[...andre].map((n) => `«${n}»`).join(' og ')} har andre poster nå enn da løpet ble laget.
          Lag et nytt løp for å få det med.
        </p>
      )}
    </div>
  )
}
