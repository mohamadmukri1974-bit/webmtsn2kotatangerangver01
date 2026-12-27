import { useEffect, useState } from 'react';
import { useResolvedMediaUrl } from '../../lib/mediaService';
import { isMediaAssetUri, normalizeExternalImageUrl, sanitizeUrl } from '../../lib/utils';

interface BrandEmblemProps {
  className?: string;
  variant?: 'emerald' | 'gold';
  logoUrl?: string;
  alt?: string;
}

export function BrandEmblem({
  className = 'h-9 w-9',
  variant = 'emerald',
  logoUrl,
  alt = 'Logo Madrasah',
}: BrandEmblemProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const normalized = logoUrl ? normalizeExternalImageUrl(logoUrl).url : '';
  const isMedia = isMediaAssetUri(normalized);
  const { resolvedUrl } = useResolvedMediaUrl(isMedia ? normalized : undefined);

  useEffect(() => {
    setImgFailed(false);
  }, [normalized, resolvedUrl]);

  const safeSrc = isMedia ? resolvedUrl : normalized ? sanitizeUrl(normalized) : '#';

  if (normalized && safeSrc && safeSrc !== '#' && !imgFailed) {
    return (
      <img
        src={safeSrc}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${className} object-contain shrink-0 rounded-sm`}
      />
    );
  }

  const outerFill = variant === 'gold' ? '#D6AE54' : '#102B52';
  const strokeColor = variant === 'gold' ? '#102B52' : '#D6AE54';
  const bookFill = variant === 'gold' ? '#102B52' : '#F8FAFC';

  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* 8-point geometric Islamic star */}
      <rect
        x="10"
        y="10"
        width="28"
        height="28"
        rx="3"
        fill={outerFill}
        stroke={strokeColor}
        strokeWidth="1.5"
      />
      <rect
        x="10"
        y="10"
        width="28"
        height="28"
        rx="3"
        transform="rotate(45 24 24)"
        fill={outerFill}
        stroke={strokeColor}
        strokeWidth="1.5"
      />
      {/* Open book / knowledge motif */}
      <path
        d="M15.5 29.5V19.8C15.5 19.2 16 18.8 16.6 18.9C19.5 19.3 22 20.5 24 22.3C26 20.5 28.5 19.3 31.4 18.9C32 18.8 32.5 19.2 32.5 19.8V29.5C29.4 29.6 26.5 30.6 24 32.2C21.5 30.6 18.6 29.6 15.5 29.5Z"
        fill={bookFill}
      />
      <line x1="24" y1="22.3" x2="24" y2="32.2" stroke={strokeColor} strokeWidth="1.25" />
      {/* Gold star accent above book */}
      <circle cx="24" cy="15.4" r="1.8" fill={strokeColor} />
    </svg>
  );
}
