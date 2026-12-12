import { useEffect, useRef, useState } from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'
import {
  endringsposterFra,
  invers,
  påAffin,
  type Affin,
  type Forskjell,
} from '../lib/kartforskjell'
import { hvaEndret, posttittel, symbolnavnFra } from '../lib/kartendringsrapport'
import type { RapportKart } from '../lib/trykk/kartendringsPdf'

/** Sida på hver rute i forhåndsvisningen, i CSS-piksler. */
const RUTE_PX = 150

type Lest = { kart: RapportKart; symboler: Parameters<typeof symbolnavnFra>[0] }

/** Hver kartfil leses én gang, også når man blar fram og tilbake. */
const lest = new WeakMap<() => Promise<ArrayBuffer>, Promise<Lest>>()
function les(fil: () => Promise<ArrayBuffer>): Promise<Lest> {
  let p = lest.get(fil)
  if (!p) {
    p = (async () => {
      const { lesOcadFil } = await import('../lib/ocadLes')
      const kart = await lesOcadFil((await fil()).slice(0))
      return {
        kart: kart as unknown as RapportKart,
        symboler: kart.symbols as unknown as Lest['symboler'],
      }
    })()
    lest.set(fil, p)
    p.catch(() => lest.delete(fil))
  }
  return p
}

/**
 * Den valgte forskjellen slik den blir i PDF-en til karttegneren: kartet før
 * og etter i det samme utsnittet, med objektet merket i rosa. Rutene tegnes
 * av `endringsrute`, den samme funksjonen som PDF-en bruker, så det som
 * merkes her, er det som merkes der.
 */
export function PdfForhandsvisning({
  forskjell,
  affin,
  filFør,
  filEtter,
}: {
  forskjell: Forskjell
  /** Fra høyre kartets millimeter til venstres. */
  affin: Affin
  filFør: () => Promise<ArrayBuffer>
  filEtter: () => Promise<ArrayBuffer>
}) {
  const [åpen, setÅpen] = useState(() => {
    try {
      return localStorage.getItem('sammenligning.pdfvisning') !== 'lukket'
    } catch {
      return true
    }
  })
  const veksle = () =>
    setÅpen((å) => {
      try {
        localStorage.setItem('sammenligning.pdfvisning', å ? 'lukket' : 'åpen')
      } catch {
        // Huskes bare så lenge vinduet er åpent.
      }
      return !å
    })

  const før = useRef<HTMLCanvasElement>(null)
  const etter = useRef<HTMLCanvasElement>(null)
  const [tekst, setTekst] = useState<{ tittel: string; hva?: string } | null>(null)
  const [tilstand, setTilstand] = useState<'tegner' | 'klar' | string>('tegner')

  useEffect(() => {
    if (!åpen) return
    let avbrutt = false
    setTilstand('tegner')
    // Litt venting, så rask blaing ikke tegner hver forskjell den går forbi.
    const t = setTimeout(() => {
      void (async () => {
        try {
          const [{ endringsrute }, { tilLerret }, kartFør, kartEtter] = await Promise.all([
            import('../lib/trykk/kartendringsPdf'),
            import('../lib/trykk/tilLerret'),
            les(filFør),
            les(filEtter),
          ])
          if (avbrutt) return
          const post = endringsposterFra([{ forskjell }], affin)[0]!
          const samme = affin.every((v, i) => Math.abs(v - [1, 0, 0, 0, 1, 0][i]!) < 1e-9)
          const valg = {
            kart: (_p: unknown, t: 'før' | 'etter') => (t === 'før' ? kartFør.kart : kartEtter.kart),
            etterRom: samme
              ? undefined
              : {
                  punkt: (x: number, y: number) => påAffin(invers(affin), x, y),
                  skala: 1 / Math.hypot(affin[0], affin[3]),
                },
          }
          const navn = symbolnavnFra([...kartEtter.symboler, ...kartFør.symboler])
          const målestokk = Number((kartFør.kart as { getCrs?: () => { scale?: unknown } }).getCrs?.().scale) || 10000
          setTekst({
            tittel: posttittel(post, navn),
            hva: post.før && post.etter ? hvaEndret(post.før, post.etter, målestokk, navn) : undefined,
          })
          const px = Math.round(RUTE_PX * (window.devicePixelRatio || 1))
          for (const [side, lerret] of [
            ['før', før.current],
            ['etter', etter.current],
          ] as const) {
            if (!lerret) continue
            const { felt, utsnitt } = endringsrute(post, side, valg)
            const bilde = await tilLerret(felt, utsnitt, px / (utsnitt.maxX - utsnitt.minX), px, px)
            if (avbrutt) return
            lerret.width = px
            lerret.height = px
            lerret.getContext('2d')?.drawImage(bilde, 0, 0)
            bilde.width = 0
          }
          setTilstand('klar')
        } catch (e) {
          if (!avbrutt) setTilstand(e instanceof Error ? e.message : 'Fikk ikke tegnet utsnittet.')
        }
      })()
    }, 120)
    return () => {
      avbrutt = true
      clearTimeout(t)
    }
  }, [åpen, forskjell, affin, filFør, filEtter])

  return (
    <aside className={`pdfvisning${åpen ? '' : ' lukket'}`} aria-label="Slik blir den i PDF-en">
      <button className="pdfvisning-hode" onClick={veksle} aria-expanded={åpen}>
        Slik blir den i PDF-en
        {åpen ? <ChevronDown aria-hidden="true" size={16} /> : <ChevronUp aria-hidden="true" size={16} />}
      </button>
      {åpen && (
        <>
          {tekst && (
            <p className="pdfvisning-tittel">
              <strong>{tekst.tittel}</strong>
              {tekst.hva && <span>{tekst.hva}</span>}
            </p>
          )}
          <div className="pdfvisning-ruter">
            {(['Før', 'Etter'] as const).map((navn, i) => (
              <figure key={navn}>
                <figcaption>{navn}</figcaption>
                <canvas
                  ref={i === 0 ? før : etter}
                  style={{ width: RUTE_PX, height: RUTE_PX }}
                  className={tilstand === 'klar' ? '' : 'venter'}
                />
              </figure>
            ))}
          </div>
          {tilstand !== 'klar' && tilstand !== 'tegner' && (
            <p className="pdfvisning-feil">{tilstand}</p>
          )}
        </>
      )}
    </aside>
  )
}
