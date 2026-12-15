interface BrandLogoProps {
  size?: number;
  className?: string;
}

/**
 * Minimal TestPilot AI self-learning mark representing the feedback-driven loop:
 * Learn -> Improve -> Repeat. Single terracotta stroke, transparent canvas.
 */
export function BrandLogo({ size = 24, className = "" }: BrandLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <path
        d="M17.2 7.2C15.8 5.2 13.4 4.2 10.8 4.6C6.9 5.2 4.2 8.7 4.6 12.7C5 16.6 8.5 19.5 12.5 19.2C16.1 18.9 18.9 16.2 19.3 12.7"
        stroke="#B84A24"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <path
        d="M8.6 12.1C8.8 9.6 11 7.8 13.5 8.1C15.8 8.4 17.4 10.4 17 12.8C16.6 14.9 14.7 16.2 12.5 16C10.9 15.8 9.7 14.8 9.2 13.5"
        stroke="#B84A24"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <circle cx="17.2" cy="7.2" r="1.5" fill="#B84A24" />
    </svg>
  );
}
