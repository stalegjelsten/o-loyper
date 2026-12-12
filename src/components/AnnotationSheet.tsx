import { X } from 'lucide-react'
import { ArkHank } from './Ark'
import { Vedleggsrad } from './Vedleggsrad'
import { useEffect, useRef, useState } from 'react'
import {
  arrowLengthM,
  erNotat,
  gjelderKartet,
  skrevetNår,
  type Annotation,
  type Reply,
  type Vedlegg,
} from '../lib/annotations'

export interface AnnotationSheetProps {
  annotation: Annotation
  /** Sann når kommentaren er nyskrevet og ikke lagret ennå. */
  erUtkast: boolean
  mapScale: number
  /** Postkoden kommentaren gjelder, hvis den er knyttet til en post. */
  controlLabel?: string
  /** `tilKarttegner` er avkrysningen slik den sto da det ble lagret. */
  onSave: (text: string, tilKarttegner: boolean) => void
  /** Krysser lappen av eller på som noe karttegneren skal ha, utenom redigering. */
  onTilKarttegner: (på: boolean) => void
  onReply: (text: string) => void
  onToggleStatus: () => void
  onDelete: () => void
  onClose: () => void
  /** Sann når punktene kan dras i kartet. */
  flytter: boolean
  onToggleFlytt: () => void
  /** Rapporterer panelets høyde, så kartet kan holde kommentaren synlig. */
  onHeight?: (px: number) => void
  /** Adressen til et vedlegg på serveren, eller `null` uten deling. */
  vedleggsadresse: (id: string) => string | null
  onLeggVed: (fil: Blob, sekunder?: number) => void
  onSlettVedlegg: (id: Vedlegg['id']) => void
  /**
   * Sann for den som bare har innsyn i arrangementet: kommentaren, svarene og
   * vedleggene kan leses, men ingenting kan skrives, løses eller slettes.
   */
  bareLes?: boolean
}

/**
 * Panelet for én kommentar i kartet.
 *
 * Et utkast lagres ikke før det har fått tekst. Et tomt notat på kartet ville
 * bare vært en gul flekk ingen tør fjerne, fordi ingen vet hva den betydde.
 */
export function AnnotationSheet({
  annotation,
  erUtkast,
  mapScale,
  controlLabel,
  onSave,
  onTilKarttegner,
  onReply,
  onToggleStatus,
  onDelete,
  onClose,
  onHeight,
  flytter,
  onToggleFlytt,
  vedleggsadresse,
  onLeggVed,
  onSlettVedlegg,
  bareLes,
}: AnnotationSheetProps) {
  const panelRef = useRef<HTMLDivElement>(null)
  const [redigerer, setRedigerer] = useState(erUtkast)
  const [utkast, setUtkast] = useState(annotation.text)
  const [svar, setSvar] = useState('')
  const [tilKart, setTilKart] = useState(gjelderKartet(annotation))

  // Panelet endrer høyde når teksten redigeres eller svar kommer til, og
  // kartet må vite om det for å holde kommentaren synlig over panelet.
  useEffect(() => {
    const el = panelRef.current
    if (!el || !onHeight) return
    const observer = new ResizeObserver(() =>
      onHeight(el.getBoundingClientRect().height),
    )
    observer.observe(el)
    onHeight(el.getBoundingClientRect().height)
    return () => {
      observer.disconnect()
      onHeight(0)
    }
  }, [onHeight])

  // Bytter man til en annen kommentar, skal panelet vise den — ikke bli
  // stående med teksten fra den forrige.
  useEffect(() => {
    setUtkast(annotation.text)
    setRedigerer(erUtkast)
    setSvar('')
    setTilKart(annotation.kategori === 'kart')
  }, [annotation.id, annotation.text, annotation.kategori, erUtkast])

  const lengde = arrowLengthM(annotation.geometry, mapScale)
  const notat = erNotat(annotation)
  // Et notat er ingen oppgave, og har derfor verken løst-knapp eller løst-merke.
  // Se lib/annotations.ts for hvorfor skillet finnes.
  const løst = !notat && annotation.status === 'løst'
  const kartkryss = (
    <label className="avkryss">
      <input
        type="checkbox"
        checked={tilKart}
        disabled={bareLes}
        onChange={(e) => {
          setTilKart(e.target.checked)
          // Under redigering følger krysset med når det lagres; ellers gjelder
          // det med én gang.
          if (!redigerer) onTilKarttegner(e.target.checked)
        }}
      />
      <span>
        Gjelder kartet
        <small>Tas med i rapporten til karttegneren, under Kart</small>
      </span>
    </label>
  )
  const form =
    annotation.geometry.kind === 'pil'
      ? 'pil'
      : annotation.geometry.kind === 'strekk'
        ? 'strekk'
        : null

  return (
    <div className="panel" ref={panelRef}>
      <ArkHank onClose={onClose} />
      <div className="panel-topp">
        <span className="panel-kode" style={{ fontSize: '1.1rem' }}>
          {notat ? 'Notat' : 'Kommentar'}
        </span>
        <span className="panel-rolle">
          {form}
          {controlLabel ? ` post ${controlLabel}` : null}
          {lengde !== null ? ` ${Math.round(lengde)} m` : null}
        </span>
        <button className="panel-lukk" onClick={onClose} aria-label="Lukk">
          <X aria-hidden="true" />
        </button>
      </div>

      {redigerer ? (
        <>
          <textarea
            aria-label={notat ? 'Notat' : 'Kommentar'}
            rows={3}
            autoFocus
            placeholder={
              notat
                ? 'Noe å huske om dette stedet'
                : 'Hva må ordnes her?'
            }
            value={utkast}
            onChange={(e) => setUtkast(e.target.value)}
          />
          {kartkryss}
          <div className="knapperad fyll" style={{ marginTop: 'var(--rom-2)' }}>
            <button
              className="primar"
              disabled={!utkast.trim()}
              onClick={() => {
                onSave(utkast.trim(), tilKart)
                setRedigerer(false)
              }}
            >
              Lagre
            </button>
            <button
              onClick={() => {
                // Et utkast uten tekst har ingenting å falle tilbake på.
                if (erUtkast) onDelete()
                else {
                  setUtkast(annotation.text)
                  setTilKart(gjelderKartet(annotation))
                  setRedigerer(false)
                }
              }}
            >
              Avbryt
            </button>
          </div>
        </>
      ) : (
        <>
          <p className={`kommentar-tekst ${løst ? 'løst' : ''}`}>
            {annotation.text}
          </p>
          <p className="kommentar-signatur">
            {annotation.by ?? 'Ukjent'} · {tidspunkt(skrevetNår(annotation))}
            {løst ? ' · løst' : ''}
            {notat ? ' · notat' : ''}
          </p>
          {kartkryss}

          {annotation.replies.length > 0 && (
            <ul className="svar">
              {annotation.replies.map((r, i) => (
                <li key={`${r.at}-${i}`}>
                  <span className="kommentar-signatur">
                    {r.by ?? 'Ukjent'} · {tidspunkt(r.at)}
                  </span>
                  <span>{r.text}</span>
                </li>
              ))}
            </ul>
          )}

          {!bareLes && (
          <div className="felt" style={{ marginTop: 'var(--rom-2)' }}>
            <label htmlFor="svar">Svar</label>
            <input
              id="svar"
              type="text"
              autoComplete="off"
              placeholder="Skriv et svar"
              value={svar}
              onChange={(e) => setSvar(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && svar.trim()) {
                  onReply(svar.trim())
                  setSvar('')
                }
              }}
            />
          </div>
          )}

          <Vedleggsrad
            vedlegg={annotation.vedlegg}
            adresse={vedleggsadresse}
            onLeggVed={onLeggVed}
            onSlett={onSlettVedlegg}
            bareLes={bareLes}
          />

          {flytter && (
            <p className="hjelp" style={{ margin: 'var(--rom-2) 0 0' }}>
              {form === 'pil'
                ? 'Dra i knottene i kartet — «fra» der pila starter, «til» der den peker. Punktet ligger over fingeren, så du ser hvor det havner.'
                : form === 'strekk'
                  ? 'Dra i knottene i kartet for å rette start og slutt på strekket. Punktet ligger over fingeren, så du ser hvor det havner.'
                  : 'Dra i knotten i kartet. Punktet ligger over fingeren, så du ser hvor det havner.'}
            </p>
          )}

          {!bareLes && (
          <div className="knapperad">
            <button
              disabled={!svar.trim()}
              onClick={() => {
                onReply(svar.trim())
                setSvar('')
              }}
            >
              Send svar
            </button>
            {!notat && (
              <button className={løst ? '' : 'gronn'} onClick={onToggleStatus}>
                {løst ? 'Åpne igjen' : 'Marker som løst'}
              </button>
            )}
            <button onClick={() => setRedigerer(true)}>Endre</button>
            <button aria-pressed={flytter} onClick={onToggleFlytt}>
              {flytter ? 'Ferdig flyttet' : form ? 'Flytt endene' : 'Flytt'}
            </button>
            <button
              className="fare"
              onClick={() => {
                if (confirm(notat ? 'Slette dette notatet?' : 'Slette denne kommentaren?')) {
                  onDelete()
                }
              }}
            >
              Slett
            </button>
          </div>
          )}
        </>
      )}
    </div>
  )
}

/** Dato og klokkeslett, kort nok til å stå på én linje under teksten. */
function tidspunkt(iso: string): string {
  return new Date(iso).toLocaleString('nb-NO', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}

/** Bygger et svar med navn og tidspunkt. */
export function nyttSvar(text: string, by?: string): Reply {
  return { text, by, at: new Date().toISOString() }
}
