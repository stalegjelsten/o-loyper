import { useState } from 'react'
import { Portal } from './Ark'
import { målestokkTekst } from '../lib/kartnorm'
import {
  KORT_MM,
  diagonalTommer,
  enhetspiksler,
  fraDiagonal,
  type Målekilde,
  type Skjerminfo,
} from '../lib/ektestorrelse'

const KILDE: Record<Målekilde, string> = {
  kalibrert: 'kalibrert på denne skjermen',
  kjent: 'anslått ut fra skjermtypen',
  css: 'anslått etter CSS-standarden (96 piksler per tomme) — trolig unøyaktig',
}

const tall = (v: number, d = 1) => v.toLocaleString('nb-NO', { maximumFractionDigits: d })

/**
 * Viser hva appen vet om skjermen, og lar løypeleggeren kalibrere den, så
 * 1:1-visningen i løypeleggeren blir like stor som arket.
 */
export function EkteStorrelseDialog({
  skjerm,
  mmPerPiksel,
  kilde,
  navn,
  kartPiksler,
  målestokk,
  onKalibrer,
  onLukk,
}: {
  skjerm: Skjerminfo
  mmPerPiksel: number
  kilde: Målekilde
  navn?: string
  /** Kartflaten i CSS-piksler, når den er kjent. */
  kartPiksler?: { bredde: number; høyde: number }
  /** Målestokken løypa skrives ut i. */
  målestokk: number
  /** Millimeter per CSS-piksel, eller null for å glemme kalibreringen. */
  onKalibrer: (mmPerPiksel: number | null) => void
  onLukk: () => void
}) {
  const [a, b] = enhetspiksler(skjerm)
  const [tommer, setTommer] = useState(() =>
    tall(diagonalTommer(mmPerPiksel / skjerm.dpr, skjerm)),
  )
  const [kortPx, setKortPx] = useState(() => Math.round(KORT_MM.bredde / mmPerPiksel))
  const tommerTall = Number(tommer.replace(',', '.'))
  const gyldigTommer = Number.isFinite(tommerTall) && tommerTall >= 3 && tommerTall <= 100

  return (
    <Portal>
      <div className="overlegg" onClick={onLukk}>
        <div
          className="dialog ekte-størrelse-dialog"
          role="dialog"
          aria-label="Ekte størrelse på skjermen"
          onClick={(e) => e.stopPropagation()}
        >
          <h2>Ekte størrelse</h2>
          <p className="hjelp">
            I 1:1 står kartet like stort som på arket løypa skrives ut på, så du ser hva
            løperen faktisk får i hånda. Nettleseren vet hvor mange piksler skjermen har,
            men ikke hvor stor den er — kalibrer for å være sikker.
          </p>

          <dl className="nokkeltall">
            <div>
              <dt>Skjerm</dt>
              <dd>
                {navn ? `${navn}, ` : ''}
                {a} × {b} px
                {skjerm.dpr !== 1 ? ` (×${tall(skjerm.dpr, 2)})` : ''}
              </dd>
            </div>
            <div>
              <dt>Én piksel</dt>
              <dd>
                {tall(mmPerPiksel, 3)} mm, {KILDE[kilde]}
              </dd>
            </div>
            {kartPiksler && (
              <div>
                <dt>Kartet viser i 1:1</dt>
                <dd>
                  {tall((kartPiksler.bredde * mmPerPiksel) / 10)} ×{' '}
                  {tall((kartPiksler.høyde * mmPerPiksel) / 10)} cm av arket, i{' '}
                  {målestokkTekst(målestokk)}
                </dd>
              </div>
            )}
          </dl>

          <h3>Med skjermdiagonalen</h3>
          <div className="felt ekte-størrelse-rad">
            <label>
              Diagonal i tommer
              <input
                inputMode="decimal"
                value={tommer}
                onChange={(e) => setTommer(e.target.value)}
                aria-invalid={!gyldigTommer}
              />
            </label>
            <button
              disabled={!gyldigTommer}
              onClick={() => {
                const mm = fraDiagonal(tommerTall, skjerm) * skjerm.dpr
                onKalibrer(mm)
                setKortPx(Math.round(KORT_MM.bredde / mm))
              }}
            >
              Bruk diagonalen
            </button>
          </div>
          <p className="hjelp">
            Står i produktarket til skjermen. Treffer best når skjermen står i
            standardoppløsningen, og nettleseren på 100 %.
          </p>

          <h3>Med et bankkort</h3>
          <p className="hjelp">
            Hold et bankkort mot skjermen og dra til rammen er like stor som kortet.
          </p>
          <div
            className="ekte-størrelse-kort"
            style={{
              width: kortPx,
              height: (kortPx * KORT_MM.høyde) / KORT_MM.bredde,
            }}
          >
            85,6 × 54 mm
          </div>
          <div className="felt ekte-størrelse-rad">
            <button onClick={() => setKortPx((p) => p - 1)} aria-label="Mindre">
              −
            </button>
            <input
              type="range"
              min={150}
              max={700}
              value={kortPx}
              onChange={(e) => setKortPx(Number(e.target.value))}
              aria-label="Størrelsen på kortet"
            />
            <button onClick={() => setKortPx((p) => p + 1)} aria-label="Større">
              +
            </button>
            <button
              onClick={() => {
                const mm = KORT_MM.bredde / kortPx
                onKalibrer(mm)
                setTommer(tall(diagonalTommer(mm / skjerm.dpr, skjerm)))
              }}
            >
              Bruk kortet
            </button>
          </div>

          <div className="knapperad fyll">
            {kilde === 'kalibrert' && (
              <button onClick={() => onKalibrer(null)}>Glem kalibreringen</button>
            )}
            <button className="primar" onClick={onLukk}>
              Ferdig
            </button>
          </div>
        </div>
      </div>
    </Portal>
  )
}
