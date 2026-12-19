import { Ellipsis, Map as MapIcon, SendHorizontal, X } from 'lucide-react'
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
  /** Hva posten er («Stein»), så man ser hva kommentaren gjelder uten å lete. */
  controlName?: string
  /** Åpner posten kommentaren gjelder. */
  onGåTilPost?: () => void
  /** `tilKarttegner` er avkrysningen slik den sto da det ble lagret. */
  onSave: (text: string, tilKarttegner: boolean) => void
  /** Krysser lappen av eller på som noe karttegneren skal ha, utenom redigering. */
  onTilKarttegner: (på: boolean) => void
  /** `løs` er sann når svaret også løser kommentaren («Svar og løs»). */
  onReply: (text: string, løs?: boolean) => void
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
  controlName,
  onGåTilPost,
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
  const [meny, setMeny] = useState(false)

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
    setMeny(false)
  }, [annotation.id, annotation.text, annotation.kategori, erUtkast])

  function sendSvar(løs = false) {
    const tekst = svar.trim()
    if (!tekst) return
    onReply(tekst, løs)
    setSvar('')
  }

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
        {controlLabel &&
          (onGåTilPost ? (
            <button
              className="lenkeknapp kommentar-post"
              onClick={onGåTilPost}
              title="Åpne posten"
            >
              {controlName ? `${controlLabel} ${controlName}` : `Post ${controlLabel}`}
            </button>
          ) : (
            <span className="panel-rolle">
              {controlName ? `${controlLabel} ${controlName}` : `post ${controlLabel}`}
            </span>
          ))}
        {(form || lengde !== null) && (
          <span className="panel-rolle">
            {form}
            {lengde !== null ? ` ${Math.round(lengde)} m` : null}
          </span>
        )}
        <span className="panel-topp-knapper">
          {!bareLes && !redigerer && (
            <span className="kommentar-meny">
              <button
                className="panel-lukk"
                onClick={() => setMeny((v) => !v)}
                aria-haspopup="menu"
                aria-expanded={meny}
                aria-label="Mer"
                title="Endre, flytt eller slett"
              >
                <Ellipsis aria-hidden="true" />
              </button>
              {meny && (
                <div className="layoutmeny" role="menu" aria-label="Mer">
                  <button
                    role="menuitem"
                    onClick={() => {
                      setMeny(false)
                      setRedigerer(true)
                    }}
                  >
                    Endre teksten
                  </button>
                  <button
                    role="menuitem"
                    onClick={() => {
                      setMeny(false)
                      onToggleFlytt()
                    }}
                  >
                    {flytter ? 'Ferdig flyttet' : form ? 'Flytt endene' : 'Flytt'}
                  </button>
                  <button
                    role="menuitem"
                    className="fare"
                    onClick={() => {
                      setMeny(false)
                      if (confirm(notat ? 'Slette dette notatet?' : 'Slette denne kommentaren?')) {
                        onDelete()
                      }
                    }}
                  >
                    Slett
                  </button>
                </div>
              )}
            </span>
          )}
          <button className="panel-lukk" onClick={onClose} aria-label="Lukk">
            <X aria-hidden="true" />
          </button>
        </span>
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
          <div className="kommentar-signaturlinje">
            <p className="kommentar-signatur">
              {annotation.by ?? 'Ukjent'} · {tidspunkt(skrevetNår(annotation))}
              {løst ? ' · løst' : ''}
              {notat ? ' · notat' : ''}
            </p>
            {/* Det de fleste kommentarer på en post ikke gjelder, så det står
                lite og stille. Påslått lyser det, så karttegnerens lapper
                kjennes igjen. */}
            {bareLes ? (
              tilKart && (
                <span className="kartbryter pa" title={KARTFORKLARING}>
                  <MapIcon aria-hidden="true" /> Gjelder kartet
                </span>
              )
            ) : (
              <button
                className={`kartbryter${tilKart ? ' pa' : ''}`}
                aria-pressed={tilKart}
                title={KARTFORKLARING}
                onClick={() => {
                  setTilKart(!tilKart)
                  onTilKarttegner(!tilKart)
                }}
              >
                <MapIcon aria-hidden="true" /> Gjelder kartet
              </button>
            )}
          </div>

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

          <Vedleggsrad
            vedlegg={annotation.vedlegg}
            adresse={vedleggsadresse}
            onLeggVed={onLeggVed}
            onSlett={onSlettVedlegg}
            bareLes={bareLes}
            svarfelt={
              bareLes ? undefined : (
                <span className="svarfelt">
                  <input
                    type="text"
                    aria-label="Svar"
                    autoComplete="off"
                    placeholder="Skriv et svar"
                    value={svar}
                    onChange={(e) => setSvar(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && svar.trim()) sendSvar()
                    }}
                  />
                  <button
                    className="ikon"
                    disabled={!svar.trim()}
                    onClick={() => sendSvar()}
                    aria-label="Send svar"
                    title="Send svar"
                  >
                    <SendHorizontal aria-hidden="true" />
                  </button>
                </span>
              )
            }
          />

          {flytter && (
            <>
              <p className="hjelp" style={{ margin: 'var(--rom-2) 0 0' }}>
                {form === 'pil'
                  ? 'Dra i knottene i kartet — «fra» der pila starter, «til» der den peker. Punktet ligger over fingeren, så du ser hvor det havner.'
                  : form === 'strekk'
                    ? 'Dra i knottene i kartet for å rette start og slutt på strekket. Punktet ligger over fingeren, så du ser hvor det havner.'
                    : 'Dra i knotten i kartet. Punktet ligger over fingeren, så du ser hvor det havner.'}
              </p>
              <div className="knapperad fyll">
                <button aria-pressed onClick={onToggleFlytt}>
                  Ferdig flyttet
                </button>
              </div>
            </>
          )}

          {/* Det ene man gjør med en kommentar: ordner det og sier fra. Med et
              svar skrevet er det som regel «Rettet nå», så knappen gjør begge. */}
          {!bareLes && !notat && !flytter && (
            <div className="knapperad fyll kommentar-handling">
              {løst ? (
                <button onClick={onToggleStatus}>Åpne igjen</button>
              ) : (
                <button className="gronn" onClick={() => (svar.trim() ? sendSvar(true) : onToggleStatus())}>
                  {svar.trim() ? 'Svar og løs' : 'Marker som løst'}
                </button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}

const KARTFORKLARING = 'Tas med i rapporten til karttegneren, under Kart'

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
