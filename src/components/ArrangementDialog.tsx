import { useState } from 'react'
import { ArkHank } from './Ark'

/**
 * Navn og dato på løpet.
 *
 * Lå før gjemt øverst i versjonsdialogen, bak en linje som så ut som ren tekst.
 * Det er arrangementet man endrer, ikke en versjon av noe, og derfor står det i
 * menyen bak tittelen. Filnavnene ved nedlasting bygges av disse to.
 */
export function ArrangementDialog({
  title: gammelTittel,
  eventDate: gammelDato,
  kartprosjekt = false,
  onSave,
  onClose,
}: {
  title: string
  eventDate: string
  /**
   * Et kart uten løp (`StoredEvent.kartprosjekt`). Da er datoen et valg, og
   * med en dato blir det et løp.
   */
  kartprosjekt?: boolean
  onSave: (title: string, eventDate: string) => Promise<void>
  onClose: () => void
}) {
  const [title, setTitle] = useState(gammelTittel)
  const [eventDate, setEventDate] = useState(gammelDato)
  const [lagrer, setLagrer] = useState(false)
  const [feil, setFeil] = useState<string | null>(null)
  const uendret = title.trim() === gammelTittel && eventDate === gammelDato

  const lagre = async () => {
    setLagrer(true)
    setFeil(null)
    try {
      await onSave(title.trim(), eventDate)
      onClose()
    } catch (e) {
      setFeil(e instanceof Error ? e.message : 'Kunne ikke lagre.')
      setLagrer(false)
    }
  }

  return (
    <div className="overlegg" onClick={lagrer ? undefined : onClose}>
      <div
        className="dialog"
        role="dialog"
        aria-label={kartprosjekt ? 'Navn, eller gjør om til løp' : 'Navn og dato'}
        onClick={(e) => e.stopPropagation()}
      >
        <ArkHank onClose={lagrer ? () => {} : onClose} />
        <h2>{kartprosjekt ? 'Navn, eller gjør om til løp' : 'Navn og dato'}</h2>
        {kartprosjekt && (
          <p className="hjelp">
            Dette er et kart uten løp: bare Kart, Utskrift og Eksport. Gi det en
            dato, så blir det et løp med løyper, utsetting og deling med klubben.
          </p>
        )}
        <div className="felt">
          <label htmlFor="arr-navn">{kartprosjekt ? 'Navn' : 'Navn på løpet'}</label>
          <input
            id="arr-navn"
            type="text"
            autoComplete="off"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>
        <div className="felt">
          <label htmlFor="arr-dato">
            {kartprosjekt ? 'Dato for løpet (gjør det om til et løp)' : 'Dato for løpet'}
          </label>
          <input
            id="arr-dato"
            type="date"
            value={eventDate}
            onChange={(e) => setEventDate(e.target.value)}
          />
        </div>
        <p className="hjelp">Filnavnene ved nedlasting bygges av navnet og datoen.</p>
        {feil && <p className="feil">{feil}</p>}
        <div className="knapperad fyll">
          <button onClick={onClose} disabled={lagrer}>
            Avbryt
          </button>
          <button
            className="primar"
            disabled={lagrer || uendret || !title.trim() || (!eventDate && !kartprosjekt)}
            onClick={() => void lagre()}
          >
            {kartprosjekt && eventDate ? 'Gjør om til løp' : 'Lagre'}
          </button>
        </div>
      </div>
    </div>
  )
}
