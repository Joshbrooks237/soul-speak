import type { Track } from '@shared/types'
import { Mark } from './Mark'

export function Cover({ track, className = '' }: { track?: Track | null; className?: string }) {
  if (track?.artworkUrl) return <img className={`cover ${className}`} src={track.artworkUrl} alt="" />
  return (
    <div className={`cover cover-empty ${className}`}>
      <Mark size={28} />
    </div>
  )
}
