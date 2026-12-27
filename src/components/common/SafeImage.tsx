import { useEffect, useState, type CSSProperties, type ReactEventHandler } from 'react';
import { Image as ImageIcon } from 'lucide-react';
import { useResolvedMediaUrl } from '../../lib/mediaService';
import { isMediaAssetUri, normalizeExternalImageUrl, sanitizeUrl } from '../../lib/utils';

interface SafeImageProps {
  src?: string;
  alt: string;
  className?: string;
  style?: CSSProperties;
  fallbackTitle?: string;
  onLoad?: ReactEventHandler<HTMLImageElement>;
}

export function SafeImage({
  src,
  alt,
  className = '',
  style,
  fallbackTitle,
  onLoad,
}: SafeImageProps) {
  const [failed, setFailed] = useState(false);

  const normalized = src ? normalizeExternalImageUrl(src).url : '';
  const isMedia = isMediaAssetUri(normalized);
  const { resolvedUrl, resolving } = useResolvedMediaUrl(isMedia ? normalized : undefined);

  // Reset error state whenever the image URL changes (e.g., inside CMS live preview).
  useEffect(() => {
    setFailed(false);
  }, [normalized, resolvedUrl]);

  const safeSrc = isMedia ? resolvedUrl : normalized ? sanitizeUrl(normalized) : '#';

  if (isMedia && resolving) {
    return (
      <div
        className={`bg-[#E2E8F0] animate-pulse ${className}`}
        style={style}
        role="img"
        aria-label={alt}
      />
    );
  }

  const showFallback = !normalized || !safeSrc || safeSrc === '#' || failed;

  if (showFallback) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#102B52] to-[#0B1E3B] text-[#D6AE54] p-6 text-center ${className}`}
        style={style}
        role="img"
        aria-label={alt}
      >
        <ImageIcon className="h-7 w-7 opacity-75 mb-2" />
        <span className="text-xs font-medium text-white/85 max-w-[180px] line-clamp-2">
          {fallbackTitle || alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={safeSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      onLoad={onLoad}
      className={className}
      style={style}
      loading="lazy"
    />
  );
}
