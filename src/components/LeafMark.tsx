export function LeafMark({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#f7f3ea" />
      <path d="M48 14C30 14 17 24 17 39c0 4 1 7 3 10 3-9 9-16 18-21-7 6-12 13-14 23 3 1 6 1 9 1 13 0 19-12 15-38Z" fill="#6a8f5c" />
      <path d="M20 49c3-9 9-16 18-21" stroke="#435d3a" strokeWidth="2.5" strokeLinecap="round" fill="none" />
    </svg>
  )
}
