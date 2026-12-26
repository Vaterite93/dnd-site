import { Icon } from '../components/Icon'
import { Avatar, Empty, formatDate, Markdown } from '../components/ui'
import { useImage } from '../lib/images'
import { get, useStore, visible } from '../lib/store'
import type { WorldMap } from '../lib/types'

/** Lighthouse at night, drawn for the front page. */
function Hero() {
  return (
    <svg className="hero-art" viewBox="0 0 1200 420" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#16296f" /><stop offset="1" stopColor="#4c74c9" /></linearGradient>
        <linearGradient id="beam" x1="1" x2="0"><stop offset="0" stopColor="#ffe9a8" stopOpacity=".95" /><stop offset="1" stopColor="#ffe9a8" stopOpacity="0" /></linearGradient>
      </defs>
      <rect width="1200" height="420" fill="url(#sky)" />
      {[[620, 50], [700, 110], [790, 40], [1090, 60], [1150, 130], [560, 130], [1040, 25], [860, 85], [470, 60], [380, 30]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i % 3 ? 2 : 3} fill="#fff" />)}
      <circle cx="1100" cy="110" r="38" fill="#f6f1df" /><circle cx="1086" cy="102" r="34" fill="#2a4596" />
      <path d="M940 128 300 20V200L940 146z" fill="url(#beam)" />
      <path d="M0 300C140 250 240 262 340 286S560 240 700 292 900 300 1200 262V420H0z" fill="#2c4da6" />
      <path d="M720 330C780 262 830 252 880 238c60-14 110-8 150 20 60 40 110 40 170 62V420H700z" fill="#122258" />
      <path d="M1030 258c60 40 110 40 170 62V420H960z" fill="#0c1842" />
      <path d="M916 250 926 158h34l10 92z" fill="#f6f1df" /><path d="M943 158h17l10 92h-27z" fill="#c9d0e6" />
      <path d="M922.5 190h41l2.5 24h-46z" fill="#d43f22" /><path d="M943 190h20.500l2.5 24h-23z" fill="#a52c17" />
      <path d="M918 158h50v-6h-50zM928 152v-26h30v26z" fill="#0c1842" /><path d="M932 150v-20h22v20z" fill="#ffe9a8" /><path d="M922 126 943 106l21 20z" fill="#d43f22" />
      <path d="M985 262v-26l18-14 18 14v26z" fill="#f6f1df" /><path d="M980 238l23-20 23 20z" fill="#d43f22" /><path d="M999 262v-14h9v14z" fill="#0c1842" />
      <path d="M0 356c60-14 90 14 150 0s90 14 150 0 90 14 150 0 90 14 150 0 90 14 150 0 90 14 150 0 90 14 150 0 90 14 150 0V420H0z" fill="#1b3786" />
      <path d="M0 388c60-12 90 12 150 0s90 12 150 0 90 12 150 0 90 12 150 0 90 12 150 0 90 12 150 0 90 12 150 0 90 12 150 0V420H0z" fill="#122a6d" />
      <path d="M560 356h92l-16 24h-62z" fill="#0c1842" /><path d="M604 354v-62c26 12 40 34 42 56z" fill="#f6f1df" /><path d="M600 354v-50c-16 14-24 30-26 44z" fill="#d43f22" />
    </svg>
  )
}

function MapCard({ map }: { map: WorldMap }) {
  const url = useImage(map.image)
  return (
    <a className="map-card" href={`#map-${map.id}`}>
      {url && <img src={url} alt="" loading="lazy" />}
      <span>{map.name}</span>
    </a>
  )
}

export function Home() {
  useStore()
  const c = get('campaign', 'main')
  const latest = visible('notes').filter((n) => n.kind === 'session' && n.visibility === 'party').sort((a, b) => b.number - a.number)[0]
  const party = visible('characters')
  const maps = visible('maps')
  const battle = c?.activeBattle ? visible('battles').find((b) => b.id === c.activeBattle) : undefined
  const next = c?.nextSession ? new Date(c.nextSession) : null
  return (
    <>
      <section className="hero">
        <Hero />
        <div>
          <h1>{c?.name}</h1>
          {c?.tagline && <p>{c.tagline}</p>}
          {next && next.getTime() > Date.now() && (
            <p className="next">
              Next session {next.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })} at {next.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}
            </p>
          )}
          {battle && (
            <a className="btn accent" href={`#battle-${battle.id}`}>
              <Icon name="swords" /> Join the battle: {battle.name}
            </a>
          )}
        </div>
      </section>
      <div className="page home">
        <section>
          <h2>Last session</h2>
          {latest ? (
            <article>
              <h3><a href={`#note-${latest.id}`}>{latest.title}</a></h3>
              <p className="meta">Session {latest.number}, {formatDate(latest.date)}</p>
              <Markdown text={latest.body} />
            </article>
          ) : (
            <Empty title="No sessions yet"><a className="btn" href="#notes">Write the first one</a></Empty>
          )}
        </section>
        <div>
          <section>
            <h2>The party</h2>
            <ul className="party">
              {party.map((p) => (
                <li key={p.id}>
                  <a href={`#character-${p.id}`}>
                    <Avatar name={p.name} color={p.color} image={p.portrait} />
                    <span><strong>{p.name}</strong><small>Level {p.level} {p.className}</small></span>
                    <span className="hp-mini"><i style={{ width: `${(100 * p.hp) / Math.max(1, p.maxHp)}%` }} /><b>{p.hp} / {p.maxHp}</b></span>
                  </a>
                </li>
              ))}
            </ul>
            {!party.length && <Empty title="No characters yet"><a className="btn" href="#characters">Add a character</a></Empty>}
          </section>
          <section>
            <h2>Maps</h2>
            <div className="map-cards">{maps.slice(0, 4).map((m) => <MapCard key={m.id} map={m} />)}</div>
            {!maps.length && <Empty title="No maps yet"><a className="btn" href="#maps">Go to maps</a></Empty>}
          </section>
        </div>
      </div>
    </>
  )
}
