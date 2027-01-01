import type { PortalFontKey } from '../types/cms';

export interface PortalFontOption {
  key: PortalFontKey;
  label: string;
  category: 'Sans-Serif' | 'Serif';
  description: string;
  previewClass: string;
}

export const PORTAL_FONT_KEYS: readonly PortalFontKey[] = [
  'jakarta',
  'inter',
  'poppins',
  'montserrat',
  'nunito',
  'playfair',
  'merriweather',
  'lora',
] as const;

export const PORTAL_FONT_OPTIONS: readonly PortalFontOption[] = [
  {
    key: 'jakarta',
    label: 'Plus Jakarta Sans',
    category: 'Sans-Serif',
    description: 'Modern & bersih (bawaan)',
    previewClass: 'font-preview-jakarta',
  },
  {
    key: 'inter',
    label: 'Inter',
    category: 'Sans-Serif',
    description: 'Tajam, netral & mudah dibaca',
    previewClass: 'font-preview-inter',
  },
  {
    key: 'poppins',
    label: 'Poppins',
    category: 'Sans-Serif',
    description: 'Geometris, tegas & ramah',
    previewClass: 'font-preview-poppins',
  },
  {
    key: 'montserrat',
    label: 'Montserrat',
    category: 'Sans-Serif',
    description: 'Berwibawa & cocok untuk judul',
    previewClass: 'font-preview-montserrat',
  },
  {
    key: 'nunito',
    label: 'Nunito',
    category: 'Sans-Serif',
    description: 'Bulat, hangat & nyaman dibaca',
    previewClass: 'font-preview-nunito',
  },
  {
    key: 'playfair',
    label: 'Playfair Display',
    category: 'Serif',
    description: 'Klasik, elegan & editorial',
    previewClass: 'font-preview-playfair',
  },
  {
    key: 'merriweather',
    label: 'Merriweather',
    category: 'Serif',
    description: 'Resmi & nyaman untuk artikel',
    previewClass: 'font-preview-merriweather',
  },
  {
    key: 'lora',
    label: 'Lora',
    category: 'Serif',
    description: 'Sastra, rapi & berkarakter',
    previewClass: 'font-preview-lora',
  },
] as const;

export const HERO_TITLE_SCALES = [60, 70, 80, 90, 100, 110, 120, 130, 140, 150] as const;
export const HERO_SUBTITLE_SCALES = [75, 80, 85, 90, 95, 100, 110, 120, 130, 140] as const;
export const PORTAL_TEXT_SCALES = [85, 90, 95, 100, 105, 110, 115, 120] as const;

export const DEFAULT_HERO_FONT: PortalFontKey = 'jakarta';
export const DEFAULT_BODY_FONT: PortalFontKey = 'jakarta';
export const DEFAULT_HERO_TITLE_SCALE = 100;
export const DEFAULT_HERO_SUBTITLE_SCALE = 100;
export const DEFAULT_PORTAL_TEXT_SCALE = 100;

export function sanitizePortalFont(value: unknown, fallback: PortalFontKey = 'jakarta'): PortalFontKey {
  if (typeof value === 'string' && (PORTAL_FONT_KEYS as readonly string[]).includes(value)) {
    return value as PortalFontKey;
  }
  return fallback;
}

function snapToAllowedScale<T extends readonly number[]>(
  value: unknown,
  allowed: T,
  fallback: number,
): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  let closest = allowed[0];
  let minDiff = Math.abs(num - closest);
  for (let i = 1; i < allowed.length; i += 1) {
    const diff = Math.abs(num - allowed[i]);
    if (diff < minDiff) {
      minDiff = diff;
      closest = allowed[i];
    }
  }
  return closest;
}

export function clampHeroTitleScale(value: unknown): number {
  return snapToAllowedScale(value, HERO_TITLE_SCALES, DEFAULT_HERO_TITLE_SCALE);
}

export function clampHeroSubtitleScale(value: unknown): number {
  return snapToAllowedScale(value, HERO_SUBTITLE_SCALES, DEFAULT_HERO_SUBTITLE_SCALE);
}

export function clampPortalTextScale(value: unknown): number {
  return snapToAllowedScale(value, PORTAL_TEXT_SCALES, DEFAULT_PORTAL_TEXT_SCALE);
}

export function getPortalHeadingFontClass(key: unknown): string {
  return `portal-heading-${sanitizePortalFont(key, DEFAULT_HERO_FONT)}`;
}

export function getPortalBodyFontClass(key: unknown): string {
  return `portal-body-${sanitizePortalFont(key, DEFAULT_BODY_FONT)}`;
}

export function getFontPreviewClass(key: unknown): string {
  return `font-preview-${sanitizePortalFont(key, 'jakarta')}`;
}

export function getHeroTitleScaleClass(scale: unknown): string {
  return `hero-title-scale-${clampHeroTitleScale(scale)}`;
}

export function getHeroTaglineScaleClass(scale: unknown): string {
  return `hero-tagline-scale-${clampHeroSubtitleScale(scale)}`;
}

export function getHeroSubtitleScaleClass(scale: unknown): string {
  return `hero-sub-scale-${clampHeroSubtitleScale(scale)}`;
}

export function getPortalTextScaleClass(scale: unknown): string {
  return `portal-text-scale-${clampPortalTextScale(scale)}`;
}

export function getPortalFontLabel(key: unknown): string {
  const safeKey = sanitizePortalFont(key, 'jakarta');
  return PORTAL_FONT_OPTIONS.find((opt) => opt.key === safeKey)?.label ?? 'Plus Jakarta Sans';
}
