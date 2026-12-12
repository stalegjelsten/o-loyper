import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { ArkHank, Portal } from './Ark'
import { KOLONNE_NAVN, symbolText } from '../lib/iof'
import {
  RETNINGER,
  RETNING_NAVN,
  delRef,
  harRetning,
  symbolSvg,
  type Retning,
} from '../lib/iofSymbols'
import { useMediaQuery } from '../lib/skjerm'
import { andreNavn, søkSymboler } from '../lib/symbolsok'
import type { DescriptionBox } from '../lib/types'

export interface SymbolPickerProps {
  box: DescriptionBox
  /** Gjeldende referanse, for eksempel "1.10" eller "12.4NE". */
  value: string | null
  onChange: (ref: string | null) => void
  onClose: () => void
}

/** Viser ett symbol i en fast rute. */
export function Symbol({
  box,
  ref: reference,
  size = 34,
}: {
  box: DescriptionBox
  ref: string
  size?: number
}) {
  const svg = symbolSvg(box, reference)
  if (!svg) return <span className="kode">{reference}</span>
  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      aria-hidden="true"
      style={{ display: 'block' }}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  )
}

/**
 * Retningene lagt ut som et kompass: nord øverst, vest til venstre. Midten er
 * symbolet selv, så hver retning står på den siden av symbolet den gjelder.
 */
const KOMPASS: (Retning | null)[] = ['NW', 'N', 'NE', 'W', null, 'E', 'SW', 'S', 'SE']

/** Piltastene setter de rette retningene når søkefeltet er tomt. */
const PILRETNING: Record<string, Retning> = {
  ArrowUp: 'N',
  ArrowDown: 'S',
  ArrowLeft: 'W',
  ArrowRight: 'E',
}

/**
 * Lar brukeren velge symbol for én kolonne i postbeskrivelsen.
 *
 * Bare symbolene som hører hjemme i kolonnen vises, og retningen velges for
 * seg der symbolet tar en. Å skrive inn IOF-koder for hånd er upraktisk i
 * felt, og lett å gjøre feil.
 *
 * Med tastatur kan man skrive for å finne symbolet — «skrent» finner stupet
 * like godt som «stup» — og Enter velger det øverste treffet. Tar symbolet
 * retning, setter piltastene den etterpå, og Enter lukker.
 */
export function SymbolPicker({
  box,
  value,
  onChange,
  onClose,
}: SymbolPickerProps) {
  const { base, retning } = value ? delRef(value) : { base: '', retning: undefined }
  const trengerRetning = base ? harRetning(box, base) : false

  const [søk, setSøk] = useState('')
  const [aktiv, setAktiv] = useState(0)
  const treff = søkSymboler(box, søk)
  const søker = søk.trim() !== ''

  // På en telefon ville tastaturet dekket halve arket; der begynner man ikke
  // å skrive uten å be om det.
  const harMus = useMediaQuery('(pointer: fine)')
  const felt = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (harMus) felt.current?.focus()
  }, [harMus])

  // Escape skal lukke velgeren (eller tømme søket) uansett om fokus står i
  // søkefeltet eller på en symbolknapp.
  useEffect(() => {
    const lytter = (e: globalThis.KeyboardEvent) => {
      if (e.defaultPrevented || e.key !== 'Escape') return
      e.preventDefault()
      if (søker) {
        setSøk('')
        setAktiv(0)
      } else {
        onClose()
      }
    }
    window.addEventListener('keydown', lytter)
    return () => window.removeEventListener('keydown', lytter)
  }, [søker, onClose])

  const velg = (nyBase: string) => {
    if (harRetning(box, nyBase)) {
      // Behold retningen hvis den fortsatt gir mening, ellers start på nord.
      onChange(`${nyBase}${retning ?? (nyBase === '0.2' ? 'NE' : 'N')}`)
    } else {
      onChange(nyBase)
    }
  }

  const velgRetning = (r: Retning) => onChange(`${base}${r}`)

  const endreSøk = (tekst: string) => {
    setSøk(tekst)
    setAktiv(0)
  }

  const tast = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      if (søker) endreSøk('')
      else onClose()
      return
    }
    if (e.key === 'Enter') {
      e.preventDefault()
      if (!søker) return onClose()
      const valgt = treff[aktiv]
      if (!valgt) return
      velg(valgt.ref)
      endreSøk('')
      // Uten retning er det ingenting mer å velge.
      if (!harRetning(box, valgt.ref)) onClose()
      return
    }
    if (søker && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault()
      const steg = e.key === 'ArrowDown' ? 1 : -1
      setAktiv((i) => (i + steg + treff.length) % Math.max(1, treff.length))
      return
    }
    if (!søker && e.key === 'Delete') {
      e.preventDefault()
      onChange(null)
      onClose()
      return
    }
    if (!søker && trengerRetning && e.shiftKey && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
      e.preventDefault()
      const nå = RETNINGER.indexOf(retning ?? 'N')
      const steg = e.key === 'ArrowRight' ? 1 : -1
      velgRetning(RETNINGER[(nå + steg + RETNINGER.length) % RETNINGER.length]!)
      return
    }
    if (!søker && trengerRetning && e.key in PILRETNING) {
      e.preventDefault()
      velgRetning(PILRETNING[e.key]!)
    }
  }

  return (
    <Portal>
      <div className="overlegg" onClick={onClose}>
        <div
          className="dialog"
          role="dialog"
          aria-label={`Velg symbol for kolonne ${box}`}
          onClick={(e) => e.stopPropagation()}
        >
          <ArkHank onClose={onClose} />
          <h2>
            {KOLONNE_NAVN[box]} <span className="panel-rolle">· kolonne {box}</span>
          </h2>

          <input
            ref={felt}
            type="search"
            className="symbolsok"
            placeholder="Skriv for å søke, f.eks. «skrent»"
            aria-label="Søk etter symbol"
            value={søk}
            onChange={(e) => endreSøk(e.target.value)}
            onKeyDown={tast}
            autoComplete="off"
            spellCheck={false}
          />

          <div className="symbolvalg">
            {!søker && (
              <button
                className={!base ? 'valgt' : ''}
                onClick={() => onChange(null)}
                aria-label="Tom rute"
              >
                <span style={{ fontSize: '1.2rem', opacity: 0.5 }}>–</span>
                <small>tom</small>
              </button>
            )}

            {treff.map(({ ref: s, via }, i) => {
              const navn = symbolText({ box, ref: s }) ?? s
              const andre = andreNavn(s)
              const klasser = [
                s === base ? 'valgt' : '',
                søker && i === aktiv ? 'aktiv' : '',
              ]
                .filter(Boolean)
                .join(' ')
              return (
                <button
                  key={s}
                  className={klasser}
                  onClick={() => velg(s)}
                  aria-label={navn}
                  title={andre.length ? `${navn} (også: ${andre.join(', ')})` : navn}
                >
                  <Symbol box={box} ref={s} size={32} />
                  <small>
                    {navn}
                    {via && <em className="via"> ({via})</em>}
                  </small>
                </button>
              )
            })}
          </div>

          {søker && treff.length === 0 && (
            <p style={{ color: 'var(--tekst-svak)', fontSize: '0.85rem' }}>Ingen symboler i denne kolonnen passer «{søk.trim()}».</p>
          )}

          {trengerRetning && (
            <>
              <h2 style={{ fontSize: '0.95rem', marginTop: 'var(--rom-4)' }}>Retning</h2>
              <div className="retningsrose">
                {KOMPASS.map((r) =>
                  r ? (
                    <button
                      key={r}
                      className={r === retning ? 'valgt' : ''}
                      onClick={() => velgRetning(r)}
                    >
                      <Symbol box={box} ref={`${base}${r}`} size={32} />
                      <small>{RETNING_NAVN[r]}</small>
                    </button>
                  ) : (
                    <div key="midt" className="retningsrose-midt" aria-hidden="true">
                      <small>{value ? symbolText({ box, ref: value }) ?? value : ''}</small>
                    </div>
                  ),
                )}
              </div>
            </>
          )}

          {/* Står fast nederst, så velgeren kan lukkes uten å rulle forbi hele lista. */}
          <div className="knapperad fyll symbolvelger-fot">
            <button className="primar" onClick={onClose}>
              Ferdig
            </button>
          </div>
        </div>
      </div>
    </Portal>
  )
}
