export function Mark({ size = 64 }: { size?: number }) {
  return (
    <svg className="mark" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <path fill="currentColor" fillRule="evenodd" d="M8 12h48L32 58 8 12zm12 8 12 22 12-22H20z" />
    </svg>
  )
}
