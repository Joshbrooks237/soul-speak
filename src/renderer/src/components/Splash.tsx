import { useEffect } from 'react'
import { Mark } from './Mark'
import { Wordmark } from './Wordmark'

export function Splash({ onDone }: { onDone: () => void }) {
  useEffect(() => {
    const id = window.setTimeout(onDone, 2800)
    return () => window.clearTimeout(id)
  }, [onDone])

  return (
    <button className="splash" onClick={onDone} type="button">
      <div className="splash-glow" />
      <Mark size={92} />
      <Wordmark size="xl" />
      <p className="splash-love">Made with love.</p>
    </button>
  )
}
