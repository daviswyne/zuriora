import Link from 'next/link';

// Zuriora mark: a Z folded from two page strips, joined by a gold fold.
export function LogoMark({ size = 32, className = '' }) {
  return (
    <svg viewBox="0 0 96 96" width={size} height={size} aria-hidden="true" className={className}>
      <rect width="96" height="96" rx="22" fill="#171A2E" />
      <rect x="22" y="22" width="52" height="13" fill="#FFFFFF" />
      <polygon points="46,35 74,35 50,61 22,61" fill="#F2B705" />
      <rect x="22" y="61" width="52" height="13" fill="#FFFFFF" />
    </svg>
  );
}

// Full logo: the folded Z is the first letter of the name. Files live in public/brand.
export default function Logo({ href = '/', className = '', dark = false, height = 32 }) {
  return (
    <Link href={href} aria-label="Zuriora home" className={`inline-flex items-center ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={dark ? '/brand/zuriora-logo-dark.svg' : '/brand/zuriora-logo.svg'}
        alt="Zuriora"
        height={height}
        style={{ height, width: 'auto' }}
      />
    </Link>
  );
}
