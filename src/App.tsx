import { useEffect, useState } from 'react'
import { DiceTray } from './components/DiceTray'
import { openSample } from './Gate'
import { Icon, type IconName } from './components/Icon'
import { useRoute } from './lib/router'
import { get, setMe, useStore, visible } from './lib/store'
import { Battles } from './pages/Battles'
import { Characters } from './pages/Characters'
import { Home } from './pages/Home'
import { Items } from './pages/Items'
import { Maps } from './pages/Maps'
import { Monsters } from './pages/Monsters'
import { Notes } from './pages/Notes'
import { Npcs } from './pages/Npcs'
import { SettingsPage } from './pages/Settings'

const NAV: { page: string; also: string; label: string; icon: IconName }[] = [
  { page: 'home', also: 'home', label: 'Home', icon: 'home' },
  { page: 'notes', also: 'note', label: 'Notes', icon: 'book' },
  { page: 'npcs', also: 'npc', label: 'NPCs', icon: 'mask' },
  { page: 'monsters', also: 'monster', label: 'Monsters', icon: 'claw' },
  { page: 'items', also: 'item', label: 'Items', icon: 'flask' },
  { page: 'maps', also: 'map', label: 'Maps', icon: 'map' },
  { page: 'characters', also: 'character', label: 'Characters', icon: 'people' },
  { page: 'battles', also: 'battle', label: 'Battle', icon: 'swords' },
]

export function App() {
  const { me, persistent, error, cloud, account } = useStore()
  const isDm = !cloud || account?.role === 'dm'
  const route = useRoute()
  const id = route.id
  // Links between pages say #note-..., also when the page is an NPC, monster or item.
  const kind = route.page === 'note' ? get('notes', id)?.kind : undefined
  const marker = route.page === 'marker' ? visible('markers').find((m) => m.id === id) : undefined
  const page = route.page === 'marker' ? 'map' : kind === 'npc' || kind === 'monster' || kind === 'item' ? kind : route.page
  const [dice, setDice] = useState(false)
  const toggleDice = () => setDice((d) => !d)
  const name = get('campaign', 'main')?.name ?? 'Campaign'
  useEffect(() => { document.title = name }, [name])
  useEffect(() => { document.querySelector('main')?.scrollTo(0, 0) }, [page, id])
  // On a phone the menu is wider than the screen.
  useEffect(() => { document.querySelector('.nav ul [aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }) }, [page])

  const view = {
    home: <Home />, notes: <Notes id="" />, note: <Notes id={id} />, npcs: <Npcs id="" />, npc: <Npcs id={id} />, monsters: <Monsters id="" />, monster: <Monsters id={id} />, items: <Items id="" />, item: <Items id={id} />, maps: <Maps id="" />, map: <Maps id={route.page === 'marker' ? marker?.mapId ?? id : id} marker={marker?.id} />,
    characters: <Characters id="" />, character: <Characters id={id} />, battles: <Battles id="" onDice={toggleDice} />, battle: <Battles id={id} onDice={toggleDice} />, campaign: <SettingsPage />,
  }[page] ?? <Home />
  return (
    <div className={`app ${dice ? 'with-dice' : ''}`}>
      <nav className="nav" aria-label="Main">
        <a className="brand" href="#home">{name}</a>
        <ul>
          {NAV.map((n) => (
            <li key={n.page}>
              <a href={`#${n.page}`} aria-current={page === n.page || page === n.also ? 'page' : undefined}><Icon name={n.icon} size={22} /><span>{n.label}</span></a>
            </li>
          ))}
          <li><button type="button" aria-expanded={dice} onClick={toggleDice}><Icon name="die" size={22} /><span>Dice</span></button></li>
        </ul>
        <div className="nav-foot">
          {me.role === 'dm' && <a href="#campaign" aria-current={page === 'campaign' ? 'page' : undefined}><Icon name="gear" size={20} /><span>Settings</span></a>}
          {isDm && <label htmlFor="view-as">Viewing as</label>}
          {isDm ? <select id="view-as" value={me.id} onChange={(e) => setMe(e.target.value)}>
            {visible('users').sort((a, b) => a.role.localeCompare(b.role)).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select> : <span className="signed-in">{me.name}</span>}
          {cloud && <button type="button" className="sign-out" onClick={() => import('./lib/firebase').then((f) => f.leave())}>Sign out</button>}
          {!cloud && !import.meta.env.VITE_SAMPLE_ONLY && <button type="button" className="sign-out" onClick={() => openSample(false)}>Leave sample</button>}
        </div>
      </nav>
      <main>
        {error && <p className="banner error" role="alert">{error}</p>}
        {!persistent && <p className="banner">This browser isn't saving data here, so changes are lost when you close the page.</p>}
        {view}
      </main>
      <DiceTray open={dice} setOpen={setDice} />
    </div>
  )
}
