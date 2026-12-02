export function Wordmark({ size = 'md' }: { size?: 'sm' | 'md' | 'xl' }) {
  return (
    <div className={`wordmark wordmark-${size}`} aria-label="Soul Speak">
      <span className="wordmark-soul">SOUL</span>
      <span className="wordmark-speak">SPEAK</span>
    </div>
  )
}
