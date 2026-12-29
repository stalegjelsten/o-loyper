import { useState } from 'react'

/**
 * Korridor fra en post til en annen, på deler av løypa: velg hvor den begynner
 * og hvor den slutter. Postene underveis ligger inni korridoren.
 */
export function Korridorstrekning({
  poster,
  videre,
  onLag,
}: {
  /** Postene i den rekkefølgen løypa har dem, med navnet de har på kartet. */
  poster: readonly { id: string; navn: string }[]
  /** Veiene videre fra posten på plassen: id-ene fra og med den til og med der korridoren kan slutte. */
  videre: (plass: number) => string[][]
  onLag: (vei: string[]) => void
}) {
  const [fra, setFra] = useState(0)
  const [lengde, setLengde] = useState(0)
  const navn = new Map(poster.map((c) => [c.id, c.navn]))
  // En post som er tatt ut av løypa siden, skal ikke låse valget.
  const plass = videre(fra).length > 0 ? fra : 0
  const veier = videre(plass)
  const vei = veier[Math.min(lengde, veier.length - 1)]
  const inni = (vei?.length ?? 0) - 2
  if (!vei) return null
  return (
    <span className="korridorstrekning" data-omvisning="korridor-på-strekk">
      <label>
        <span>Fra</span>
        <select
          aria-label="Korridoren går fra"
          value={plass}
          onChange={(e) => {
            setFra(Number(e.target.value))
            setLengde(0)
          }}
        >
          {poster.map((c, i) =>
            videre(i).length > 0 ? (
              <option key={`${i}|${c.id}`} value={i}>
                {c.navn}
              </option>
            ) : null,
          )}
        </select>
      </label>
      <label>
        <span>til</span>
        <select aria-label="Korridoren går til" value={veier.indexOf(vei)} onChange={(e) => setLengde(Number(e.target.value))}>
          {veier.map((v, i) => (
            <option key={`${i}|${v[v.length - 1]}`} value={i}>
              {navn.get(v[v.length - 1]!)}
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        onClick={() => onLag(vei)}
        title={inni > 0 ? `${inni} ${inni === 1 ? 'post' : 'poster'} ligger inni korridoren` : 'Korridoren går på dette strekket'}
      >
        Lag korridor
      </button>
    </span>
  )
}
