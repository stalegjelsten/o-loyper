import type { ReactNode } from 'react'

/**
 * Slår av alt det går an å trykke og skrive i, for den som bare har innsyn.
 *
 * Et avslått `fieldset` tar med seg hver knapp og hvert felt inni, så en ny
 * knapp i et panel er stengt uten at noen må huske det. Innholdet står der
 * fortsatt: innsyn er å se det samme som de andre, ikke et tommere panel.
 * Se `kanMed` i `lib/minTilgang.ts` for hvem det gjelder.
 */
export function BareLes({ på, children }: { på: boolean | undefined; children: ReactNode }) {
  if (!på) return <>{children}</>
  return (
    <fieldset className="bare-les" disabled>
      {children}
    </fieldset>
  )
}
