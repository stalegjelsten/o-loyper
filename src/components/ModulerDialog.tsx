import { useState } from 'react'
import { ArkHank } from './Ark'
import { Modulvalg } from './Modulvalg'
import { erBareKart, type Modul } from '../lib/moduler'

/**
 * «Moduler» i menyen bak tittelen: legg til eller ta bort delene av appen
 * arrangementet bruker. Se `lib/moduler.ts`.
 *
 * Et løp har alltid Postutsetting eller Løypelegging — uten dem er det et
 * kart uten løp, og det blir man ikke ved å ta bort moduler. Et kart uten
 * løp får dem ved å få en dato («Navn, eller gjør om til løp»).
 */
export function ModulerDialog({
  moduler: gamle,
  kartprosjekt = false,
  onSave,
  onGjørOmTilLøp,
  onClose,
}: {
  moduler: Modul[]
  kartprosjekt?: boolean
  onSave: (moduler: Modul[]) => Promise<void>
  onGjørOmTilLøp: () => void
  onClose: () => void
}) {
  const [valgt, setValgt] = useState<Modul[]>(() =>
    kartprosjekt ? gamle.filter((m) => m !== 'poster' && m !== 'løyper') : gamle,
  )
  const [lagrer, setLagrer] = useState(false)
  const [feil, setFeil] = useState<string | null>(null)
  const utenLøp = !kartprosjekt && erBareKart(valgt)
  const uendret = valgt.join() === gamle.join()

  const lagre = async () => {
    setLagrer(true)
    setFeil(null)
    try {
      await onSave(valgt)
    } catch (e) {
      setFeil(e instanceof Error ? e.message : 'Kunne ikke lagre.')
      setLagrer(false)
    }
  }

  const trengerDato = 'Et kart uten løp får dette når det får en dato.'
  return (
    <div className="overlegg" onClick={lagrer ? undefined : onClose}>
      <div
        className="dialog modul-dialog"
        role="dialog"
        aria-label="Moduler"
        onClick={(e) => e.stopPropagation()}
      >
        <ArkHank onClose={lagrer ? () => {} : onClose} />
        <h2>Moduler</h2>
        <p className="hjelp">
          Det løpet bruker av appen. Utskrift og Eksport er alltid med. Det du tar
          bort, blir ikke slettet — det kommer tilbake når modulen legges til igjen.
        </p>
        <Modulvalg
          valgt={valgt}
          onEndre={setValgt}
          låst={kartprosjekt ? { poster: trengerDato, løyper: trengerDato } : {}}
        />
        {kartprosjekt && (
          <p className="hjelp">
            Dette er et kart uten løp.{' '}
            <button type="button" className="lenkeknapp" onClick={onGjørOmTilLøp}>
              Gjør det om til et løp
            </button>{' '}
            for å få Postutsetting og Løypelegging.
          </p>
        )}
        {utenLøp && (
          <p className="varsel">
            Et løp må ha Postutsetting og løypekontroll eller Løypelegging.
          </p>
        )}
        {feil && <p className="feil">{feil}</p>}
        <div className="knapperad">
          <button type="button" disabled={lagrer} onClick={onClose}>
            Avbryt
          </button>
          <button
            type="button"
            className="primar"
            disabled={lagrer || uendret || utenLøp || valgt.length === 0}
            onClick={() => void lagre()}
          >
            {lagrer ? 'Lagrer …' : 'Lagre'}
          </button>
        </div>
      </div>
    </div>
  )
}
