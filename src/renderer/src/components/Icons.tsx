interface IconProps {
  size?: number
}

export function IconPlay({ size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d="M8 5.5v13l11-6.5-11-6.5z" />
    </svg>
  )
}

export function IconPause({ size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d="M7 5h3.2v14H7zM13.8 5H17v14h-3.2z" />
    </svg>
  )
}

export function IconPrev({ size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d="M6 5h2.2v14H6zM18 6.2 9.8 12 18 17.8V6.2z" />
    </svg>
  )
}

export function IconNext({ size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d="M15.8 5H18v14h-2.2zM6 6.2 14.2 12 6 17.8V6.2z" />
    </svg>
  )
}

export function IconHome({ size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path fill="none" stroke="currentColor" strokeWidth="1.6" d="M4 11.5 12 5l8 6.5V20H4v-8.5z" />
    </svg>
  )
}

export function IconLibrary({ size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path fill="none" stroke="currentColor" strokeWidth="1.6" d="M6 4h3v16H6zM11 4h3v16h-3zM16 4h2.5v16H16z" />
    </svg>
  )
}

export function IconSignal({ size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" d="M5 16v3M10 12v7M15 8v11M20 4v15" />
    </svg>
  )
}
