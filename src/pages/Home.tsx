import { Icon } from '../components/Icon'
import { Lighthouse } from '../components/Lighthouse'
import { Avatar, Empty, formatDate, Markdown } from '../components/ui'
import { useImage } from '../lib/images'
import { get, useStore, visible } from '../lib/store'
import type { WorldMap } from '../lib/types'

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
        <Lighthouse />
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
                    <Avatar name={p.name} color={p.color} image={p.portrait} crop={p.crop} />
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
