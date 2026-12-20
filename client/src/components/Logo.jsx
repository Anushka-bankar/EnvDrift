export default function Logo({ className = 'h-7 w-7' }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect width="32" height="32" rx="8" fill="#4f46e5" />
      <path d="M9 11h9M9 16h14M9 21h7" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="23" cy="11" r="2.4" fill="#a5b4fc" />
    </svg>
  )
}
