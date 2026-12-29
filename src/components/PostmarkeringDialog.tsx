import { useState } from 'react'
import { ArkHank } from './Ark'
import { Dialog } from './Dialog'
import { Postmarkeringvalg } from './Postmarkeringvalg'
import type { Postmarkering } from '../lib/postmarkering'
import type { Brikkesystem } from '../lib/postregister'

/**
 * «Postmarkering» i Oppsett: hva som står ute på postene. Det samme valget
 * som oppsettveiviseren spør om i steget «Poster». Den som åpner et nytt løp
 * uten veiviseren, får spørsmålet her (`nytt`). Se `lib/postmarkering.ts`.
 */
export function PostmarkeringDialog({
  nytt = false,
  postmarkering,
  registersystem,
  medPoster = true,
  onSave,
  onClose,
}: {
  /** Løpet er nettopp laget: dialogen er et spørsmål, og kan svares på senere. */
  nytt?: boolean
  postmarkering: Postmarkering | null
  /** Brikkesystemet i klubbens postregister, når løpet har et. */
  registersystem?: Brikkesystem
  /** Om løpet bruker Postutsetting. */
  medPoster?: boolean
  onSave: (postmarkering: Postmarkering) => Promise<void>
  onClose: () => void
}) {
  const [valgt, setValgt] = useState<Postmarkering | null>(postmarkering ?? registersystem ?? null)
  const [lagrer, setLagrer] = useState(false)
  const [feil, setFeil] = useState<string | null>(null)

  const lagre = async () => {
    if (!valgt) return
    setLagrer(true)
    setFeil(null)
    try {
      await onSave(valgt)
    } catch (e) {
      setFeil(e instanceof Error ? e.message : 'Kunne ikke lagre.')
      setLagrer(false)
    }
  }

  return (
    <Dialog
      label="Postmarkering"
      onClose={lagrer ? undefined : onClose}
      lukkPåEscape={false}
    >
      <ArkHank onClose={lagrer ? () => {} : onClose} />
      <h2>{nytt ? 'Hva står ute på postene?' : 'Postmarkering'}</h2>
      <p className="hjelp">
        {nytt
          ? 'Hvordan stempler løperne, og hva henger på postene? Det kan endres under «Postmarkering» i Oppsett.'
          : 'Hva står ute på postene, og hvordan stempler løperne? Valget gjelder hele klubben.'}
      </p>
      <Postmarkeringvalg
        valgt={valgt}
        onVelg={setValgt}
        registersystem={registersystem}
        medPoster={medPoster}
        låst={lagrer}
      />
      {feil && <p className="feil">{feil}</p>}
      <div className="knapperad">
        <button type="button" disabled={lagrer} onClick={onClose}>
          {nytt ? 'Ikke bestemt ennå' : 'Avbryt'}
        </button>
        <button
          type="button"
          className="primar"
          disabled={lagrer || !valgt || valgt === postmarkering}
          onClick={() => void lagre()}
        >
          {lagrer ? 'Lagrer …' : 'Lagre'}
        </button>
      </div>
    </Dialog>
  )
}
