// Logo mark: a ledger page with a plan tick and an actual bar. Text wordmark only, no third-party logos.
export function Mark({ size = 30 }: { size?: number }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="#C9DB6A" />
      <path d="M8 10h16M8 16h11M8 22h14" stroke="#263016" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M22 13v6" stroke="#B9361E" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}
