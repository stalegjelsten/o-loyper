import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { ErrorBoundary } from './components/ErrorBoundary'
import { PassordPort } from './components/PassordDialog'
import { SuperadminVarsel } from './components/SuperadminVarsel'
import { Tilgangsforesporsler } from './components/Tilgangsforesporsler'
import { UpdatePrompt } from './components/UpdatePrompt'
import './styles.css'
import { hindreRisteangre } from './lib/risteangre'
import { fangInstallering } from './lib/installering'

// Chrome sier fra om at appen kan installeres, gjerne før React har startet;
// forslaget på startsida trenger hendelsen (lib/installering.ts).
fangInstallering()

// Se lib/risteangre.ts: iOS tilbyr ellers å angre skriving i felt som for
// lenge siden er lukket, hver gang telefonen ristes.
hindreRisteangre()

createRoot(document.getElementById('root')!).render(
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
