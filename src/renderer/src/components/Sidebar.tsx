import { IconHome, IconLibrary, IconSignal } from './Icons'
import { Mark } from './Mark'
import type { View } from '../view'

const ITEMS: Array<{ id: View; label: string; icon: 'home' | 'library' | 'signal' | 'mark' }> = [
  { id: 'home', label: 'Home', icon: 'home' },
  { id: 'library', label: 'My Library', icon: 'library' },
  { id: 'spotify', label: 'Spotify', icon: 'mark' },
  { id: 'playlists', label: 'Playlists', icon: 'library' },
  { id: 'audio', label: 'Audio', icon: 'signal' },
  { id: 'about', label: 'About', icon: 'mark' }
]

export function Sidebar({ view, onChange }: { view: View; onChange: (view: View) => void }) {
  return (
    <aside className="sidebar">
      <div className="brand">
        <Mark size={28} />
        <span>Soul Speak</span>
      </div>
      <nav>
        {ITEMS.map((item) => (
          <button
            key={item.id}
            className={view === item.id ? 'nav-btn active' : 'nav-btn'}
            onClick={() => onChange(item.id)}
            type="button"
          >
            {item.icon === 'home' && <IconHome />}
            {item.icon === 'library' && <IconLibrary />}
            {item.icon === 'signal' && <IconSignal />}
            {item.icon === 'mark' && <Mark size={16} />}
            {item.label}
          </button>
        ))}
      </nav>
    </aside>
  )
}
