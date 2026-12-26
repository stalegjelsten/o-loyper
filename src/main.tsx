import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { ErrorBoundary } from './components/ErrorBoundary'
import { PassordPort } from './components/PassordDialog'
import { SuperadminVarsel } from './components/SuperadminVarsel'
import { Tilgangsforesporsler } from './components/Tilgangsforesporsler'
import { Oppstart, UpdatePrompt } from './components/UpdatePrompt'
import './styles.css'
import { hindreRisteangre } from './lib/risteangre'
import { fangInstallering } from './lib/installering'
import { merkHjemskjerm } from './lib/helskjerm'
import { fangManglendeKodefiler } from './lib/nyversjon'
import { klarTilStart, lastPåNyttVedBytte, tjenerINettleseren } from './lib/oppdatering'

// En app som sto åpen under en utrulling, ber om filer som er borte. Se
// lib/nyversjon.ts.
fangManglendeKodefiler()

// Chrome sier fra om at appen kan installeres, gjerne før React har startet;
// forslaget på startsida trenger hendelsen (lib/installering.ts).
fangInstallering()

// Se lib/risteangre.ts: iOS tilbyr ellers å angre skriving i felt som for
// lenge siden er lukket, hver gang telefonen ristes.
hindreRisteangre()

// Fra hjemskjermen på iPhone fyller appen skjermen, også bak klokka.
merkHjemskjerm()

const rot = createRoot(document.getElementById('root')!)

// En ny versjon tas i bruk før appen åpner noe: en omlasting etterpå leste
// kartet to ganger og spurte to ganger om posisjonen, se lib/oppdatering.ts.
const tjener = tjenerINettleseren()
if (tjener) lastPåNyttVedBytte(tjener, () => location.reload())
rot.render(<Oppstart />)
void klarTilStart(tjener, () => rot.render(<Oppstart henter />)).then((klar) => {
  if (!klar) return
  rot.render(
    <StrictMode>
      <ErrorBoundary>
        <App />
        <UpdatePrompt />
        <PassordPort />
        <Tilgangsforesporsler />
      </ErrorBoundary>
      {/* Utenfor feilgrensa: ramma skal stå også når appen har krasjet. */}
      <SuperadminVarsel />
    </StrictMode>,
  )
})
