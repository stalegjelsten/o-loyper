import { useId, type ReactNode } from 'react'

/**
 * Eksempler på treningskart, vist i oppsettveiviseren når brukeren krysser av
 * for at hen skal lage treningskart. Bildene er skisser av et lite kart med en
 * løype, ikke tegnet av motoren: de skal bare vise hva hvert slag gjør, så den
 * nye vet hva bolken «Treningskart» i Utskrift tilbyr før hen kommer dit.
 */

const B = 120
const H = 90
const LILLA = '#b0279e'

/** Start, postene og mål i skissekartet. */
const START: [number, number] = [18, 72]
const POSTER: [number, number][] = [
  [42, 22],
  [92, 30],
  [98, 68],
]
const MÅL: [number, number] = [60, 74]
const LØYPA: [number, number][] = [START, ...POSTER, MÅL]

const LØYPESTI = LØYPA.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join(' ')

/** Selve kartet: åpent, skog, myr, vann, kurver og en sti. */
function Kart({ kurverAlene = false, utenVegetasjon = false }: { kurverAlene?: boolean; utenVegetasjon?: boolean }) {
  return (
    <g>
      <rect width={B} height={H} fill="#fff" />
      {!kurverAlene && (
        <>
          {!utenVegetasjon && (
            <>
              <path d="M0 0H55C48 18 30 26 0 30Z" fill="#fdd56a" />
              <path d="M70 48C84 40 110 44 120 52V90H82C76 78 66 62 70 48Z" fill="#9ed78e" />
              <path d="M8 44C20 40 32 46 30 56C26 64 10 62 8 44Z" fill="#c6e7bd" />
            </>
          )}
          <path d="M58 40C66 36 74 42 70 50C64 56 54 50 58 40Z" fill="#59b7e8" />
          <path
            d="M0 84C30 70 52 60 64 52S96 20 120 14"
            fill="none"
            stroke="#222"
            strokeWidth="0.9"
            strokeDasharray="3 1.6"
          />
        </>
      )}
      <g fill="none" stroke="#b06a2c" strokeWidth="0.8">
        <path d="M30 10C50 4 76 8 82 18S70 40 52 36 22 24 30 10Z" />
        <path d="M38 15C52 11 68 14 72 20S62 32 52 30 34 22 38 15Z" />
        <path d="M84 60C94 54 112 58 112 68S96 82 88 76 78 66 84 60Z" />
        <path d="M0 50C12 48 18 56 16 66S6 86 0 88" />
        <path d="M100 0C104 8 114 10 120 8" />
      </g>
    </g>
  )
}

/** Løypa: starttrekant, postringer, mål og strekene mellom dem, kuttet ved ringene. */
function Løype({ linje = false }: { linje?: boolean }) {
  const r = 5
  const streker = LØYPA.slice(1).map(([x2, y2], i) => {
    const [x1, y1] = LØYPA[i]
    const l = Math.hypot(x2 - x1, y2 - y1)
    const ux = (x2 - x1) / l
    const uy = (y2 - y1) / l
    const inn = linje ? 0 : r + 1
    return (
      <line
        key={i}
        x1={x1 + ux * inn}
        y1={y1 + uy * inn}
        x2={x2 - ux * inn}
        y2={y2 - uy * inn}
      />
    )
  })
  return (
    <g fill="none" stroke={LILLA} strokeWidth="1.1">
      {streker}
      {!linje && (
        <>
          <path d={`M${START[0]} ${START[1] - 6}l5.2 9h-10.4Z`} />
          {POSTER.map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r={r} />
          ))}
          <circle cx={MÅL[0]} cy={MÅL[1]} r={3.5} />
          <circle cx={MÅL[0]} cy={MÅL[1]} r={5.5} />
        </>
      )}
    </g>
  )
}

/** Kartet med det hvite over seg der `hull` ikke slipper det gjennom. */
function Maskert({
  hull,
  dekk,
  utenVegetasjon,
}: {
  hull?: ReactNode
  dekk?: ReactNode
  utenVegetasjon?: boolean
}) {
  const id = useId()
  return (
    <>
      <mask id={id}>
        <rect width={B} height={H} fill={hull ? '#000' : '#fff'} />
        {hull && <g fill="#fff">{hull}</g>}
        {dekk && <g fill="#000">{dekk}</g>}
      </mask>
      <rect width={B} height={H} fill="#fff" />
      <g mask={`url(#${id})`}>
        <Kart utenVegetasjon={utenVegetasjon} />
      </g>
    </>
  )
}

/** Et belte rundt midten av hvert strekk, som en dreid ellipse. */
function midtbelter(rx: (l: number) => number, ry: number) {
  return LØYPA.slice(1).map(([x2, y2], i) => {
    const [x1, y1] = LØYPA[i]
    const l = Math.hypot(x2 - x1, y2 - y1)
    const v = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI
    return (
      <ellipse
        key={i}
        cx={(x1 + x2) / 2}
        cy={(y1 + y2) / 2}
        rx={rx(l)}
        ry={ry}
        transform={`rotate(${v} ${(x1 + x2) / 2} ${(y1 + y2) / 2})`}
      />
    )
  })
}

interface Eksempel {
  navn: string
  tekst: string
  bilde: () => ReactNode
}

const EKSEMPLER: Eksempel[] = [
  {
    navn: 'Kurvekart',
    tekst: 'Bare høydekurvene og løypa — eller uten stier, uten vegetasjon, i gråtoner.',
    bilde: () => (
      <>
        <Kart kurverAlene />
        <Løype />
      </>
    ),
  },
  {
    navn: 'Golf',
    tekst: 'Kartet synes bare rundt postene. Strekene går over det hvite.',
    bilde: () => (
      <>
        <Maskert
          hull={[START, ...POSTER, MÅL].map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r={13} />
          ))}
        />
        <Løype />
      </>
    ),
  },
  {
    navn: 'Smultring',
    tekst: 'Et hvitt belte rundt hver post: finn posten med det du ser innerst.',
    bilde: () => (
      <>
        <Maskert
          dekk={POSTER.map(([x, y], i) => (
            <path
              key={i}
              fillRule="evenodd"
              d={`M${x - 16} ${y}a16 16 0 1 0 32 0a16 16 0 1 0 -32 0ZM${x - 4} ${y}a4 4 0 1 0 8 0a4 4 0 1 0 -8 0Z`}
            />
          ))}
        />
        <Løype />
      </>
    ),
  },
  {
    navn: 'Blinde strekk',
    tekst: 'Midten av strekkene er hvit, så veivalget må gjøres før man går.',
    bilde: () => (
      <>
        <Maskert dekk={midtbelter((l) => l * 0.28, 11)} />
        <Løype />
      </>
    ),
  },
  {
    navn: 'Korridor',
    tekst: 'Kartet synes bare i et belte langs løypa, eller en del av den. Tegn det selv med «Korridor» (K).',
    bilde: () => (
      <>
        <Maskert
          hull={
            <path
              d={LØYPESTI}
              fill="none"
              stroke="#fff"
              strokeWidth="16"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          }
        />
        <Løype />
      </>
    ),
  },
  {
    navn: 'Mikro-O',
    tekst: 'En del av løypa i større målestokk på det samme arket, med «Innfelt kart» (N).',
    bilde: () => <Mikro />,
  },
  {
    navn: 'Uten nord',
    tekst: 'Rundt kart dreid i en tilfeldig retning, uten nordlinjer. Kan også speilvendes.',
    bilde: () => <UtenNord />,
  },
  {
    navn: 'Forenkling',
    tekst: 'Bare detaljene som trengs — en sti, en høyde, et vann — skrapt fram med en pensel. Resten er hvitt.',
    bilde: () => (
      <>
        <Maskert
          utenVegetasjon
          hull={
            <>
              <path
                d="M34 68C46 63 56 57 64 52S88 28 102 19"
                fill="none"
                stroke="#fff"
                strokeWidth="10"
                strokeLinecap="round"
              />
              <ellipse cx={54} cy={22} rx={30} ry={17} />
              <circle cx={64} cy={45} r={10} />
              <ellipse cx={98} cy={68} rx={16} ry={12} />
            </>
          }
        />
        <Løype />
      </>
    ),
  },
  {
    navn: 'Linje-O',
    tekst: 'Én lilla strek gjennom hele løypa, uten postringer. Postene settes ut langs den.',
    bilde: () => (
      <>
        <Kart />
        <Løype linje />
      </>
    ),
  },
  {
    navn: 'Form',
    tekst: 'Kartet synes bare inne i et hjerte, en stjerne, et juletre — eller din egen SVG.',
    bilde: () => (
      <>
        <Maskert
          hull={
            <path d="M60 86C30 66 6 48 8 26 10 8 30 2 44 10 52 14 58 20 60 26 62 20 68 14 76 10 90 2 110 8 112 26 114 48 90 66 60 86Z" />
          }
        />
        <path
          d="M60 86C30 66 6 48 8 26 10 8 30 2 44 10 52 14 58 20 60 26 62 20 68 14 76 10 90 2 110 8 112 26 114 48 90 66 60 86Z"
          fill="none"
          stroke="#222"
          strokeWidth="0.6"
        />
        <Løype />
      </>
    ),
  },
  {
    navn: 'Karthusk',
    tekst: 'Ett lite kart per strekk i et rutenett, til å klippe opp og henge på postene.',
    bilde: () => <Karthusk />,
  },
]

/** Et område av kartet forstørret i ei ramme, med tre poster til. */
function Mikro() {
  const id = useId()
  const poster: [number, number][] = [[42, 18], [52, 27], [66, 22]]
  return (
    <>
      <Kart />
      <Løype />
      <clipPath id={id}>
        <rect x={62} y={46} width={54} height={40} rx={4} />
      </clipPath>
      <g clipPath={`url(#${id})`}>
        <g transform="translate(89 66) scale(1.6) translate(-54 -23)">
          <Kart />
          <g fill="none" stroke={LILLA} strokeWidth="0.7">
            {poster.map(([x, y], i) => (
              <circle key={i} cx={x} cy={y} r={3.2} />
            ))}
            <path d="M44.8 20.4L49.2 24.6M55.1 26L62.9 23.1" />
          </g>
        </g>
      </g>
      <rect x={62} y={46} width={54} height={40} rx={4} fill="none" stroke={LILLA} strokeWidth="1" />
    </>
  )
}

/** Kartet og løypa dreid, klippet til en sirkel. */
function UtenNord() {
  const id = useId()
  return (
    <>
      <rect width={B} height={H} fill="#fff" />
      <clipPath id={id}>
        <circle cx={B / 2} cy={H / 2} r={42} />
      </clipPath>
      <g clipPath={`url(#${id})`}>
        <g transform={`translate(${B / 2} ${H / 2}) rotate(-38) scale(0.66) translate(${-B / 2} ${-H / 2})`}>
          <Kart />
          <Løype />
        </g>
      </g>
      <circle cx={B / 2} cy={H / 2} r={42} fill="none" stroke="#222" strokeWidth="0.8" />
    </>
  )
}

/** Fire små ruter med ett strekk hver, i en ellipse rundt strekket. */
function Karthusk() {
  const id = useId()
  const ruter = LØYPA.slice(1).map((til, i) => ({ fra: LØYPA[i], til }))
  return (
    <>
      <rect width={B} height={H} fill="#fff" />
      {ruter.map(({ fra, til }, i) => {
        const kol = i % 2
        const rad = Math.floor(i / 2)
        const [x1, y1] = fra
        const [x2, y2] = til
        const mx = (x1 + x2) / 2
        const my = (y1 + y2) / 2
        const l = Math.hypot(x2 - x1, y2 - y1)
        const v = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI
        const s = Math.min(40 / Math.abs(x2 - x1), 26 / Math.abs(y2 - y1), 1.4)
        const cx = 30 + kol * 60
        const cy = 22.5 + rad * 45
        return (
          <g key={i}>
            <clipPath id={`${id}-${i}`}>
              <rect x={cx - 29} y={cy - 21.5} width={58} height={43} />
            </clipPath>
            <g clipPath={`url(#${id}-${i})`}>
              <g transform={`translate(${cx} ${cy}) scale(${s}) translate(${-mx} ${-my})`}>
                <mask id={`${id}-m${i}`}>
                  <rect width={B} height={H} fill="#000" />
                  <ellipse
                    cx={mx}
                    cy={my}
                    rx={l / 2 + 10}
                    ry={12}
                    fill="#fff"
                    transform={`rotate(${v} ${mx} ${my})`}
                  />
                </mask>
                <g mask={`url(#${id}-m${i})`}>
                  <Kart />
                </g>
                <g fill="none" stroke={LILLA} strokeWidth={1.1 / s}>
                  <circle cx={x1} cy={y1} r={5} />
                  <circle cx={x2} cy={y2} r={5} />
                  <line
                    x1={x1 + ((x2 - x1) / l) * 6}
                    y1={y1 + ((y2 - y1) / l) * 6}
                    x2={x2 - ((x2 - x1) / l) * 6}
                    y2={y2 - ((y2 - y1) / l) * 6}
                  />
                </g>
              </g>
            </g>
          </g>
        )
      })}
      <g stroke="#888" strokeWidth="0.5" strokeDasharray="2 1.5">
        <line x1={60} y1={0} x2={60} y2={H} />
        <line x1={0} y1={45} x2={B} y2={45} />
      </g>
    </>
  )
}

export default function TreningskartEksempler() {
  return (
    <div className="treningskart-eksempler" data-omvisning="treningskart-eksempler">
      <ul className="treningskart-galleri">
        {EKSEMPLER.map((e) => (
          <li key={e.navn}>
            <svg viewBox={`0 0 ${B} ${H}`} role="img" aria-label={`Eksempel: ${e.navn}`}>
              {e.bilde()}
            </svg>
            <strong>{e.navn}</strong>
            <small>{e.tekst}</small>
          </li>
        ))}
      </ul>
      <div className="treningskart-slik">
        <strong>Slik fungerer det</strong>
        <ol>
          <li>Legg løypene som vanlig i <strong>Løyper</strong> — treningskartet lages av den samme løypa.</li>
          <li>
            Gå til <strong>Utskrift</strong>. Bolken «Treningskart» står under «Trykk» i sidespalta, med
            «Maskering», «Kartinnhold» og «Nord og retning». Forhåndsvisningen viser resultatet med en gang.
          </li>
          <li>
            Valgene gjelder alle løypene, eller bare én med «Gjelder». Vil du ha både vanlig kart og
            treningskart av samme løype, lager du en utgave av løypa og gir den «Sitt eget trykk».
          </li>
          <li>
            <strong>Forenkling:</strong> legg løypa, og skrap så bort det hvite med
            «Skrapepensel» (S) bare over detaljene løperen skal bruke — stien, høyden, vannet. Skjul
            gjerne vegetasjonen eller andre symbolgrupper under «Kartinnhold». Alt annet blir hvitt.
          </li>
          <li>Kartfila endres aldri. «Tilbake til vanlig kart» nederst i bolken tar bort alt igjen.</li>
        </ol>
      </div>
    </div>
  )
}
