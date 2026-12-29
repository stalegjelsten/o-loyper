/** En rad med knapper der én er valgt — som en segmentert kontroll. */
export function Valgknapper<T extends string>({
  navn,
  verdi,
  valg,
  onChange,
}: {
  navn: string
  verdi: T
  valg: [T, string][]
  onChange: (v: T) => void
}) {
  return (
    <div className="valgknapper" role="radiogroup" aria-label={navn}>
      <span className="valgknapper-navn">{navn}</span>
      {valg.map(([v, tekst]) => (
        <button
          key={v}
          role="radio"
          aria-checked={verdi === v}
          onClick={() => onChange(v)}
        >
          {tekst}
        </button>
      ))}
    </div>
  )
}
