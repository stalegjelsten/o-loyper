import { Delete } from 'lucide-react'
import { Portal } from './Ark'
import { useState } from 'react'
import { erTallkode, kodeStemmer } from '../lib/streng'

export interface KodeDialogProps {
  /** Koden som gjelder for posten nå. Vises aldri — den skal leses i skogen. */
  kode: string
  /** Avkryssingen som venter, som setning: «Merk som utsatt». */
  handling: string
  /**
   * Koden stemte, og avkryssingen kan gjøres.
   *
   * Er `nyKode` satt, har enheten en annen kode enn løypefila, og den skal
   * lagres på posten sammen med statusen.
   */
  onBekreft: (nyKode?: string) => void
  onAvbryt: () => void
}

const SIFRE = ['1', '2', '3', '4', '5', '6', '7', '8', '9']

/**
 * Sifferpanelet som står mellom en avkryssing og skogen.
 *
 * Dialogen dekker skjermen helt, og det er hele poenget: koden står i
 * postpanelet og i kartet under, og en sjekk du kan lese svaret på er ingen
 * sjekk. Se lib/streng.ts for hvorfor.
 */
export function KodeDialog({
  kode,
  handling,
  onBekreft,
  onAvbryt,
}: KodeDialogProps) {
  const [tastet, setTastet] = useState('')
  /** Koden som ble tastet feil sist, og som svaret nå står til. */
  const [bom, setBom] = useState<string | null>(null)
  const tall = erTallkode(kode)

  const prøv = () => {
    const rein = tastet.trim()
    if (!rein) return
    if (kodeStemmer(rein, kode)) {
      onBekreft()
      return
    }
    setBom(rein)
    setTastet('')
  }

  const skriv = (siffer: string) => {
    setBom(null)
    // Ingen øvre grense på lengden: koden er fasiten, og et siffer for mye blir
    // uansett avvist. En grense ville bare kunnet lekke hvor lang koden er.
    setTastet((n) => n + siffer)
  }

  return (
    <Portal>
      <div className="overlegg tett" role="dialog" aria-modal="true" aria-label="Tast postkoden">
        <div className="dialog kodesjekk">
          <h2>Tast koden på posten</h2>
          <p className="hjelp" style={{ marginTop: 0 }}>
            Les koden på enheten som henger foran deg, og tast den inn. Koden er
            skjult her, slik at avkryssingen kommer fra skogen og ikke fra
            skjermen.
          </p>

          {tall ? (
            <>
              <output className="kodefelt" aria-live="polite" aria-label="Tastet kode">
                {tastet || <span className="tom">–</span>}
              </output>
              <div className="numpad">
                {SIFRE.map((s) => (
                  <button key={s} onClick={() => skriv(s)}>
                    {s}
                  </button>
                ))}
                <button
                  onClick={() => {
                    setBom(null)
                    setTastet((n) => n.slice(0, -1))
                  }}
                  aria-label="Slett siste siffer"
                  disabled={!tastet}
                >
                  <Delete aria-hidden="true" />
                </button>
                <button onClick={() => skriv('0')}>0</button>
                <button className="primar" onClick={prøv} disabled={!tastet}>
                  OK
                </button>
              </div>
            </>
          ) : (
            // Bokstavkoder finnes, og de kan ikke tastes på et sifferpanel.
            <form
              className="felt"
              onSubmit={(e) => {
                e.preventDefault()
                prøv()
              }}
            >
              <label htmlFor="tastet-kode">Koden på enheten</label>
              <input
                id="tastet-kode"
                type="text"
                autoFocus
                autoComplete="off"
                autoCapitalize="characters"
                value={tastet}
                onChange={(e) => {
                  setBom(null)
                  setTastet(e.target.value)
                }}
              />
              <button
                type="submit"
                className="primar"
                style={{ width: '100%' }}
                disabled={!tastet.trim()}
              >
                OK
              </button>
            </form>
          )}

          {bom && (
            <>
              {/* Hva som er riktig står ikke her. Sa vi det, ville sjekken vært
                  borte etter første forsøk. */}
              <p className="feil" role="alert">
                «{bom}» er ikke koden på denne posten. Sjekk at du står ved riktig
                post, og at du leste koden på enheten.
              </p>
              {/* Løypefila tar ikke alltid rett: enheten som faktisk ble hengt
                  opp kan ha en annen kode, og da er det koden i skogen som
                  gjelder. Utveien står her framfor bare i postpanelet, så den
                  som står ved posten slipper å gjette seg til den — men den må
                  velges med åpne øyne, og derfor står koden i knappen. */}
              <button
                style={{ width: '100%', marginTop: 'var(--rom-2)' }}
                onClick={() => onBekreft(bom)}
              >
                Enheten har «{bom}» — rett koden og {handling.toLowerCase()}
              </button>
            </>
          )}

          <div className="knapperad fyll" style={{ marginTop: 'var(--rom-3)' }}>
            <button onClick={onAvbryt}>
              Avbryt
            </button>
          </div>
        </div>
      </div>
    </Portal>
  )
}
