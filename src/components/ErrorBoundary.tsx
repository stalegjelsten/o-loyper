import { Component, type ErrorInfo, type ReactNode } from 'react'

interface Props {
  children: ReactNode
}

interface State {
  error: Error | null
  details: string | null
}

/**
 * Fanger opp krasj i grensesnittet.
 *
 * Uten dette forsvinner hele React-treet ved en feil, og brukeren sitter igjen
 * med en blank skjerm uten noe å melde fra om. I skogen, på en telefon uten
 * utviklerverktøy, er en lesbar feilmelding forskjellen på et problem som kan
 * rettes og et som bare er «appen virker ikke».
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, details: null }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[o-løyper]', error, info.componentStack)
    this.setState({ details: info.componentStack ?? null })
  }

  render() {
    const { error, details } = this.state
    if (!error) return this.props.children

    return (
      <div className="midtstilt">
        <div className="kort">
          <h2>Noe gikk galt</h2>
          <p>{error.message || 'Ukjent feil.'}</p>
          <div className="knapperad fyll">
            <button className="primar" onClick={() => location.reload()}>
              Last appen på nytt
            </button>
          </div>
          {details && (
            <details style={{ marginTop: 'var(--rom-3)' }}>
              <summary className="hjelp">Tekniske detaljer</summary>
              <pre
                style={{
                  fontSize: '0.7rem',
                  overflowX: 'auto',
                  whiteSpace: 'pre-wrap',
                  color: 'var(--tekst-svak)',
                }}
              >
                {error.stack ?? ''}
                {details}
              </pre>
            </details>
          )}
        </div>
      </div>
    )
  }
}
