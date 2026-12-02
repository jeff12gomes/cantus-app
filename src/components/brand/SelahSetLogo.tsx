interface SelahSetLogoProps {
  variant?: "compact" | "large";
  className?: string;
}

export function SelahSetLogo({ variant = "compact", className }: SelahSetLogoProps) {
  return (
    <svg
      className={className}
      width={variant === "large" ? 280 : 176}
      height={variant === "large" ? 76 : 48}
      viewBox="0 0 236 64"
      role="img"
      aria-label="SelahSet"
      xmlns="http://www.w3.org/2000/svg"
    >
      <title>SelahSet</title>
      <rect x="2" y="5" width="54" height="54" rx="17" fill="var(--green-pale)" />
      <path d="M17 25c3-4 6-4 9 0v14c-3-4-6-4-9 0V25Zm13 0c3-4 6-4 9 0v14c-3-4-6-4-9 0V25Z" fill="none" stroke="var(--green-dark)" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M13 44h31" stroke="var(--green-dark)" strokeWidth="2.8" strokeLinecap="round" />
      <path d="m43 16 6 4-6 4" fill="none" stroke="var(--gold)" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
      <text x="69" y="43" fill="currentColor" fontFamily="Inter, ui-sans-serif, system-ui, sans-serif" fontSize="31" fontWeight="760" letterSpacing="-1.7">Selah</text>
      <text x="153" y="43" fill="var(--green-dark)" fontFamily="Inter, ui-sans-serif, system-ui, sans-serif" fontSize="31" fontWeight="760" letterSpacing="-1.7">Set</text>
    </svg>
  );
}
