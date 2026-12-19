import { Camera, Mic, Square, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Vedlegg } from '../lib/annotations'
import { hentVedleggsfil } from '../lib/db'
import {
  kanTaOppLyd,
  krympBilde,
  LYD_MAKS_SEK,
  startLydopptak,
  synligeVedlegg,
  type Lydopptak,
} from '../lib/vedlegg'

export interface VedleggsradProps {
  vedlegg: Vedlegg[] | undefined
  /** Adressen på serveren, eller `null` når arrangementet ikke er delt. */
  adresse: (id: string) => string | null
  onLeggVed: (fil: Blob, sekunder?: number) => void
  onSlett: (id: string) => void
  /** Sann for den som bare har innsyn: vedleggene kan ses og høres, ikke endres. */
  bareLes?: boolean
  /**
   * Et felt å skrive i, som får knappene for bilde og lyd som ikoner ved
   * siden av seg, slik et chattefelt har dem. Uten står de som en rad knapper
   * med tekst.
   */
  svarfelt?: ReactNode
}

/**
 * Bildene og lydklippene på en kommentar, med knapper for å ta flere.
 *
 * Et vedlegg tatt her vises fra telefonen selv, så det kan ses før det er
 * sendt; de andres hentes fra serveren. Se lib/vedlegg.ts.
 */
export function Vedleggsrad({
  vedlegg,
  adresse,
  onLeggVed,
  onSlett,
  bareLes,
  svarfelt,
}: VedleggsradProps) {
  const synlige = synligeVedlegg(vedlegg)
  const [stort, setStort] = useState<{ id: string; src: string } | null>(null)
  const [opptak, setOpptak] = useState<Lydopptak | null>(null)
  const [sekunder, setSekunder] = useState(0)
  const [feil, setFeil] = useState<string | null>(null)
  const filvelger = useRef<HTMLInputElement>(null)

  // Klokke på opptaket, og stopp ved taket.
  useEffect(() => {
    if (!opptak) return
    const start = Date.now()
    setSekunder(0)
    const tikk = setInterval(() => {
      const s = Math.floor((Date.now() - start) / 1000)
      setSekunder(s)
      if (s >= LYD_MAKS_SEK) void stoppOpptak()
    }, 500)
    return () => clearInterval(tikk)
  }, [opptak])

  // Et opptak som står på når panelet lukkes, skal ikke holde mikrofonen.
  const opptakRef = useRef(opptak)
  opptakRef.current = opptak
  useEffect(() => () => opptakRef.current?.avbryt(), [])

  async function stoppOpptak() {
    const pågår = opptakRef.current
    if (!pågår) return
    setOpptak(null)
    const { fil, sekunder } = await pågår.stopp()
    if (fil.size > 0) onLeggVed(fil, sekunder)
  }

  async function startOpptak() {
    setFeil(null)
    try {
      setOpptak(await startLydopptak())
    } catch {
      setFeil('Fikk ikke tilgang til mikrofonen. Sjekk at appen har lov i innstillingene.')
    }
  }

  return (
    <div className="vedlegg">
      {synlige.length > 0 && (
        <div className="vedlegg-rad">
          {synlige.map((v) => (
            <Vedleggsvisning
              key={v.id}
              vedlegg={v}
              adresse={adresse(v.id)}
              onÅpne={(src) => setStort({ id: v.id, src })}
              onSlett={
                bareLes
                  ? undefined
                  : () => {
                      if (confirm('Slette lydklippet?')) onSlett(v.id)
                    }
              }
            />
          ))}
        </div>
      )}

      {!bareLes && (
        <div className={svarfelt ? 'svarlinje' : 'knapperad'}>
          {svarfelt}
          <button
            className={svarfelt ? 'ikon' : undefined}
            onClick={() => filvelger.current?.click()}
            disabled={Boolean(opptak)}
            aria-label={svarfelt ? 'Legg ved bilde' : undefined}
            title={svarfelt ? 'Legg ved bilde' : undefined}
          >
            <Camera aria-hidden="true" />
            {!svarfelt && ' Bilde'}
          </button>
          <input
            ref={filvelger}
            type="file"
            accept="image/*"
            hidden
            onChange={async (e) => {
              const fil = e.target.files?.[0]
              e.target.value = ''
              if (fil) onLeggVed(await krympBilde(fil))
            }}
          />
          {kanTaOppLyd() &&
            (opptak ? (
              // Opptaket må synes tydelig, også i chattefeltet: mikrofonen står på.
              <button className="fare" onClick={() => void stoppOpptak()}>
                <Square aria-hidden="true" /> Stopp {formatTid(sekunder)}
              </button>
            ) : (
              <button
                className={svarfelt ? 'ikon' : undefined}
                onClick={() => void startOpptak()}
                aria-label={svarfelt ? 'Ta opp lyd' : undefined}
                title={svarfelt ? 'Ta opp lyd' : undefined}
              >
                <Mic aria-hidden="true" />
                {!svarfelt && ' Ta opp lyd'}
              </button>
            ))}
        </div>
      )}
      {feil && <p className="hjelp">{feil}</p>}

      {stort && (
        <div className="vedlegg-stort" role="dialog" aria-modal="true" aria-label="Bilde" onClick={() => setStort(null)}>
          <img src={stort.src} alt="Vedlagt bilde" />
          <div className="knapperad" onClick={(e) => e.stopPropagation()}>
            {!bareLes && (
            <button
              className="fare"
              onClick={() => {
                if (confirm('Slette bildet?')) {
                  onSlett(stort.id)
                  setStort(null)
                }
              }}
            >
              <Trash2 aria-hidden="true" /> Slett
            </button>
            )}
            <button onClick={() => setStort(null)}>
              <X aria-hidden="true" /> Lukk
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

/** Ett vedlegg: et miniatyrbilde, eller en avspiller for lyd. */
function Vedleggsvisning({
  vedlegg,
  adresse,
  onÅpne,
  onSlett,
}: {
  vedlegg: Vedlegg
  adresse: string | null
  onÅpne: (src: string) => void
  /** Uten: klippet kan høres, men ikke slettes. */
  onSlett?: () => void
}) {
  const [lokal, setLokal] = useState<string | null>(null)
  const [mangler, setMangler] = useState(false)

  useEffect(() => {
    let url: string | null = null
    let avbrutt = false
    void hentVedleggsfil(vedlegg.id).then((fil) => {
      if (!fil || avbrutt) return
      url = URL.createObjectURL(fil.blob)
      setLokal(url)
    })
    return () => {
      avbrutt = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [vedlegg.id])

  const src = lokal ?? adresse
  const hvem = vedlegg.by ? ` fra ${vedlegg.by}` : ''

  if (!src || mangler) {
    return (
      <span className="vedlegg-venter" title={`Ikke kommet fram ennå${hvem}`}>
        {vedlegg.art === 'lyd' ? <Mic aria-hidden="true" /> : <Camera aria-hidden="true" />}
        venter
      </span>
    )
  }
  if (vedlegg.art === 'lyd') {
    return (
      <span className="vedlegg-lyd">
        <audio
          controls
          preload="none"
          src={src}
          title={`Lydklipp${hvem}`}
          onError={() => setMangler(true)}
        />
        {onSlett && (
          <button className="ikon" onClick={onSlett} aria-label="Slett lydklippet">
          <Trash2 aria-hidden="true" />
        </button>
        )}
      </span>
    )
  }
  return (
    <button className="vedlegg-bilde" onClick={() => onÅpne(src)} aria-label={`Bilde${hvem}`}>
      <img src={src} alt="" loading="lazy" onError={() => setMangler(true)} />
    </button>
  )
}

function formatTid(s: number): string {
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
