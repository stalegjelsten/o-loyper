import { useId, useState } from 'react'
import { LØYPEFARGER, løypecmyk, løypefargeAv } from '../lib/loypefarge'
import { cmykTilCss } from '../lib/nordlinjer'

/**
 * Fargen på løypetrykket (`lib/loypefarge.ts`): kartets egen, en av de
 * ferdige, eller en blandet selv i CMYK. Brukes i «Trykk» i Utskrift og i
 * klubbprofilen.
 */
export function Løypefargevalg({
  farge,
  onEndre,
  disabled,
}: {
  farge: string | undefined
  onEndre: (farge: string | undefined) => void
  disabled?: boolean
}) {
  const id = useId()
  const [egen, setEgen] = useState(false)
  const ferdig = LØYPEFARGER.some((f) => f.farge === farge)
  const visEgen = farge !== undefined && (egen || !ferdig)
  const cmyk = løypecmyk(farge)
  return (
    <>
      <div className="felt">
        <label htmlFor={id}>Farge på løypetrykket</label>
        <div className="loypefarge-rad">
          {cmyk && <span className="loypefarge-prove" style={{ background: cmykTilCss(cmyk) }} aria-hidden />}
          <select
            id={id}
            value={visEgen ? 'egen' : (farge ?? '')}
            disabled={disabled}
            onChange={(e) => {
              const v = e.target.value
              setEgen(v === 'egen')
              if (v === 'egen') onEndre(farge ?? LØYPEFARGER[0]!.farge)
              else onEndre(v || undefined)
            }}
          >
            <option value="">Kartets lilla (ellers normens)</option>
            {LØYPEFARGER.map((f) => (
              <option key={f.farge} value={f.farge}>
                {f.navn}
              </option>
            ))}
            <option value="egen">Egen farge (CMYK)</option>
          </select>
        </div>
      </div>
      {visEgen && cmyk && (
        <div className="loypefarge-cmyk">
          {(['Cyan', 'Magenta', 'Gul', 'Svart'] as const).map((navn, i) => (
            <label key={navn}>
              {navn} (%)
              <input
                type="number"
                min={0}
                max={100}
                step={5}
                disabled={disabled}
                value={Math.round(cmyk[i]! * 100)}
                onChange={(e) => {
                  const ny = [...cmyk]
                  ny[i] = Math.min(100, Math.max(0, Number(e.target.value) || 0)) / 100
                  // En nesten hvit løype synes ikke, og tas ikke imot.
                  if (løypecmyk(løypefargeAv(ny))) onEndre(løypefargeAv(ny))
                }}
              />
            </label>
          ))}
        </div>
      )}
    </>
  )
}
