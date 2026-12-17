export interface BrandMarkProps {
  title: string;
  subtitle?: string;
  size?: 'sm' | 'md' | 'lg';
  inverted?: boolean;
  logoDataUrl?: string;
  clientLogoDataUrl?: string;
}

export function BrandMark({
  title,
  subtitle,
  size = 'md',
  inverted = false,
  logoDataUrl,
  clientLogoDataUrl,
}: BrandMarkProps) {
  const fontSizes = {
    sm: '1.12rem',
    md: '1.42rem',
    lg: '1.95rem',
  };

  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
      {logoDataUrl && (
        <img
          src={logoDataUrl}
          alt={title}
          style={{
            height: size === 'sm' ? 22 : size === 'md' ? 28 : 34,
            width: 'auto',
            objectFit: 'contain',
            borderRadius: 4,
          }}
        />
      )}
      <div style={{ display: 'inline-flex', flexDirection: 'column' }}>
        <span
          style={{
            fontFamily: "var(--anvaya-font-display, 'EB Garamond', Georgia, serif)",
            fontSize: fontSizes[size],
            fontWeight: 600,
            letterSpacing: '0.14em',
            textTransform: 'uppercase',
            lineHeight: 1.05,
            color: inverted ? 'var(--rail-ink, #FAF8F3)' : 'var(--anvaya-ink, #1C1E21)',
            display: 'inline-flex',
            alignItems: 'baseline',
          }}
        >
          {title}
          <span
            aria-hidden="true"
            style={{
              color: 'var(--anvaya-accent, #D8522B)',
              fontWeight: 700,
              marginLeft: '1px',
            }}
          >
            .
          </span>
        </span>
        {subtitle && (
          <span
            style={{
              fontFamily: "var(--anvaya-font-mono, 'Space Mono', monospace)",
              fontSize: '0.64rem',
              letterSpacing: '0.06em',
              textTransform: 'uppercase',
              color: inverted ? 'rgba(250,248,243,0.78)' : 'var(--anvaya-ink-muted, #5C4033)',
              marginTop: '2px',
            }}
          >
            {subtitle}
          </span>
        )}
      </div>
      {clientLogoDataUrl && (
        <img
          src={clientLogoDataUrl}
          alt="Client mark"
          style={{
            height: size === 'sm' ? 20 : 26,
            width: 'auto',
            objectFit: 'contain',
            borderLeft: '1px solid rgba(150,150,150,0.35)',
            paddingLeft: 8,
          }}
        />
      )}
    </div>
  );
}
