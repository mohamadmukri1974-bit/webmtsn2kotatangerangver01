import type {
  HeroContentWidthKey,
  HeroLayoutKey,
  HeroLetterSpacingKey,
  HeroLineHeightKey,
  HeroTextAlignKey,
  PortalFontKey,
  PortalHeadingAlignKey,
} from '../types/cms';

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

export const HERO_LAYOUT_KEYS: readonly HeroLayoutKey[] = ['split', 'center', 'reversed'] as const;
export const HERO_TEXT_ALIGN_KEYS: readonly HeroTextAlignKey[] = ['left', 'center', 'right'] as const;
export const HERO_LINE_HEIGHT_KEYS: readonly HeroLineHeightKey[] = ['tight', 'normal', 'relaxed'] as const;
export const HERO_LETTER_SPACING_KEYS: readonly HeroLetterSpacingKey[] = ['tight', 'normal', 'wide'] as const;
export const HERO_CONTENT_WIDTH_KEYS: readonly HeroContentWidthKey[] = ['compact', 'normal', 'wide'] as const;
export const PORTAL_HEADING_ALIGN_KEYS: readonly PortalHeadingAlignKey[] = ['left', 'center'] as const;

export const DEFAULT_HERO_FONT: PortalFontKey = 'jakarta';
export const DEFAULT_BODY_FONT: PortalFontKey = 'jakarta';
export const DEFAULT_HERO_TITLE_SCALE = 100;
export const DEFAULT_HERO_SUBTITLE_SCALE = 100;
export const DEFAULT_PORTAL_TEXT_SCALE = 100;
export const DEFAULT_HERO_LAYOUT: HeroLayoutKey = 'split';
export const DEFAULT_HERO_TEXT_ALIGN: HeroTextAlignKey = 'left';
export const DEFAULT_HERO_LINE_HEIGHT: HeroLineHeightKey = 'normal';
export const DEFAULT_HERO_LETTER_SPACING: HeroLetterSpacingKey = 'tight';
export const DEFAULT_HERO_CONTENT_WIDTH: HeroContentWidthKey = 'normal';
export const DEFAULT_PORTAL_HEADING_ALIGN: PortalHeadingAlignKey = 'left';
export const DEFAULT_HERO_SHOW_STATS = true;
export const DEFAULT_HERO_SHOW_HIGHLIGHTS = true;

export const HERO_LAYOUT_OPTIONS: ReadonlyArray<{
  key: HeroLayoutKey;
  label: string;
  description: string;
}> = [
  { key: 'split', label: '2 Kolom Seimbang', description: 'Teks di kiri, kartu info di kanan' },
  { key: 'center', label: 'Tengah Simetris', description: 'Teks tepat di tengah, kartu rapi di bawah' },
  { key: 'reversed', label: '2 Kolom Terbalik', description: 'Kartu info di kiri, teks di kanan' },
];

export const HERO_ALIGN_OPTIONS: ReadonlyArray<{
  key: HeroTextAlignKey;
  label: string;
}> = [
  { key: 'left', label: 'Rata Kiri' },
  { key: 'center', label: 'Rata Tengah' },
  { key: 'right', label: 'Rata Kanan' },
];

export const HERO_LINE_HEIGHT_OPTIONS: ReadonlyArray<{
  key: HeroLineHeightKey;
  label: string;
}> = [
  { key: 'tight', label: 'Rapat' },
  { key: 'normal', label: 'Standar' },
  { key: 'relaxed', label: 'Longgar' },
];

export const HERO_LETTER_SPACING_OPTIONS: ReadonlyArray<{
  key: HeroLetterSpacingKey;
  label: string;
}> = [
  { key: 'tight', label: 'Rapat' },
  { key: 'normal', label: 'Normal' },
  { key: 'wide', label: 'Lebar' },
];

export const HERO_CONTENT_WIDTH_OPTIONS: ReadonlyArray<{
  key: HeroContentWidthKey;
  label: string;
}> = [
  { key: 'compact', label: 'Ramping' },
  { key: 'normal', label: 'Standar' },
  { key: 'wide', label: 'Lebar' },
];

export const PORTAL_HEADING_ALIGN_OPTIONS: ReadonlyArray<{
  key: PortalHeadingAlignKey;
  label: string;
  description: string;
}> = [
  { key: 'left', label: 'Rata Kiri', description: 'Judul bagian sejajar kiri (klasik)' },
  { key: 'center', label: 'Rata Tengah Simetris', description: 'Judul & deskripsi seimbang di tengah' },
];

function sanitizeEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  fallback: T,
): T {
  if (typeof value === 'string' && (allowed as readonly string[]).includes(value)) {
    return value as T;
  }
  return fallback;
}

export function sanitizePortalFont(value: unknown, fallback: PortalFontKey = 'jakarta'): PortalFontKey {
  return sanitizeEnum(value, PORTAL_FONT_KEYS, fallback);
}

export function sanitizeHeroLayout(value: unknown): HeroLayoutKey {
  return sanitizeEnum(value, HERO_LAYOUT_KEYS, DEFAULT_HERO_LAYOUT);
}

export function sanitizeHeroTextAlign(value: unknown): HeroTextAlignKey {
  return sanitizeEnum(value, HERO_TEXT_ALIGN_KEYS, DEFAULT_HERO_TEXT_ALIGN);
}

export function sanitizeHeroLineHeight(value: unknown): HeroLineHeightKey {
  return sanitizeEnum(value, HERO_LINE_HEIGHT_KEYS, DEFAULT_HERO_LINE_HEIGHT);
}

export function sanitizeHeroLetterSpacing(value: unknown): HeroLetterSpacingKey {
  return sanitizeEnum(value, HERO_LETTER_SPACING_KEYS, DEFAULT_HERO_LETTER_SPACING);
}

export function sanitizeHeroContentWidth(value: unknown): HeroContentWidthKey {
  return sanitizeEnum(value, HERO_CONTENT_WIDTH_KEYS, DEFAULT_HERO_CONTENT_WIDTH);
}

export function sanitizePortalHeadingAlign(value: unknown): PortalHeadingAlignKey {
  return sanitizeEnum(value, PORTAL_HEADING_ALIGN_KEYS, DEFAULT_PORTAL_HEADING_ALIGN);
}

export function sanitizeHeroBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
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

export function getHeroTextAlignClass(align: unknown): string {
  const safe = sanitizeHeroTextAlign(align);
  if (safe === 'center') return 'text-center';
  if (safe === 'right') return 'text-right';
  return 'text-left';
}

export function getHeroFlexJustifyClass(align: unknown): string {
  const safe = sanitizeHeroTextAlign(align);
  if (safe === 'center') return 'justify-center';
  if (safe === 'right') return 'justify-end';
  return 'justify-start';
}

export function getHeroSubtitleWidthClass(align: unknown, width: unknown): string {
  const safeAlign = sanitizeHeroTextAlign(align);
  const safeWidth = sanitizeHeroContentWidth(width);
  const maxW =
    safeWidth === 'compact' ? 'max-w-md' : safeWidth === 'wide' ? 'max-w-2xl' : 'max-w-lg';
  const margin =
    safeAlign === 'center' ? 'mx-auto' : safeAlign === 'right' ? 'ml-auto' : '';
  return `${maxW} ${margin}`.trim();
}

export function getHeroCenterBlockWidthClass(width: unknown): string {
  const safeWidth = sanitizeHeroContentWidth(width);
  if (safeWidth === 'compact') return 'max-w-xl mx-auto';
  if (safeWidth === 'wide') return 'max-w-4xl mx-auto';
  return 'max-w-3xl mx-auto';
}

export function getHeroTitleLeadingClass(lineHeight: unknown): string {
  const safe = sanitizeHeroLineHeight(lineHeight);
  if (safe === 'tight') return 'hero-leading-tight';
  if (safe === 'relaxed') return 'hero-leading-relaxed';
  return 'hero-leading-normal';
}

export function getHeroTitleTrackingClass(letterSpacing: unknown): string {
  const safe = sanitizeHeroLetterSpacing(letterSpacing);
  if (safe === 'normal') return 'tracking-normal';
  if (safe === 'wide') return 'tracking-wide';
  return 'tracking-tight';
}

export function getHeroBodyLeadingClass(lineHeight: unknown): string {
  const safe = sanitizeHeroLineHeight(lineHeight);
  if (safe === 'tight') return 'leading-snug';
  if (safe === 'relaxed') return 'leading-loose';
  return 'leading-relaxed';
}

export function getPortalFontLabel(key: unknown): string {
  const safeKey = sanitizePortalFont(key, 'jakarta');
  return PORTAL_FONT_OPTIONS.find((opt) => opt.key === safeKey)?.label ?? 'Plus Jakarta Sans';
}

