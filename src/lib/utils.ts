import {
  Award,
  BookOpen,
  Calendar,
  ClipboardCheck,
  Compass,
  ExternalLink,
  FileText,
  Globe,
  GraduationCap,
  Landmark,
  Laptop,
  Library,
  Mail,
  ShieldCheck,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { IconKey, LinkLocation } from '../types/cms';

export const ICON_OPTIONS: { key: IconKey; label: string; Icon: LucideIcon }[] = [
  { key: 'laptop', label: 'Laptop / E-Learning', Icon: Laptop },
  { key: 'graduation-cap', label: 'Toga / Akademik', Icon: GraduationCap },
  { key: 'clipboard-check', label: 'Verifikasi / Kelulusan', Icon: ClipboardCheck },
  { key: 'library', label: 'Perpustakaan', Icon: Library },
  { key: 'book-open', label: 'Buku / Kurikulum', Icon: BookOpen },
  { key: 'file-text', label: 'Dokumen / Formulir', Icon: FileText },
  { key: 'globe', label: 'Portal Web', Icon: Globe },
  { key: 'landmark', label: 'Instansi / Kemenag', Icon: Landmark },
  { key: 'shield-check', label: 'Keamanan / Resmi', Icon: ShieldCheck },
  { key: 'award', label: 'Prestasi / Penghargaan', Icon: Award },
  { key: 'users', label: 'Komunitas / GTK', Icon: Users },
  { key: 'compass', label: 'Arah / Panduan', Icon: Compass },
  { key: 'calendar', label: 'Kalender / Jadwal', Icon: Calendar },
  { key: 'mail', label: 'Surat / Layanan', Icon: Mail },
  { key: 'external-link', label: 'Tautan Eksternal', Icon: ExternalLink },
];

export const ICON_MAP: Record<IconKey, LucideIcon> = ICON_OPTIONS.reduce(
  (acc, item) => {
    acc[item.key] = item.Icon;
    return acc;
  },
  {} as Record<IconKey, LucideIcon>,
);

export const LOCATION_LABELS: Record<LinkLocation, string> = {
  navbar: 'Dropdown Navbar (Layanan)',
  service_card: 'Kartu Layanan & Tautan Cepat',
  footer: 'Tautan Footer',
};

/**
 * Validates user-supplied URLs to prevent unsafe schemes like javascript: or data:.
 * Returns a safe URL string or '#' when invalid.
 */
export function sanitizeUrl(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '#';

  // Relative paths and in-page anchors are permitted.
  if (trimmed.startsWith('/') || trimmed.startsWith('#')) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    const allowed = ['http:', 'https:', 'mailto:', 'tel:'];
    if (allowed.includes(parsed.protocol)) {
      return parsed.toString();
    }
    return '#';
  } catch {
    return '#';
  }
}

export function isValidHttpOrRelativeUrl(raw: string): boolean {
  const trimmed = (raw || '').trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/') || trimmed.startsWith('#')) return true;
  try {
    const parsed = new URL(trimmed);
    return ['http:', 'https:', 'mailto:', 'tel:'].includes(parsed.protocol);
  } catch {
    return false;
  }
}

export function isMediaAssetUri(raw: string): boolean {
  const trimmed = (raw || '').trim();
  return trimmed.length >= 11 && trimmed.length <= 100 && /^media:\/\/[a-zA-Z0-9_-]+$/.test(trimmed);
}

export function extractMediaAssetId(raw: string): string | null {
  const trimmed = (raw || '').trim();
  if (!isMediaAssetUri(trimmed)) return null;
  return trimmed.slice('media://'.length);
}

export function isValidImageRef(raw: string): boolean {
  return isValidHttpOrRelativeUrl(raw) || isMediaAssetUri(raw);
}

/**
 * Converts common cloud sharing URLs (Google Drive, Dropbox) into direct
 * embeddable image URLs suitable for <img> tags and Firestore storage.
 */
export function normalizeExternalImageUrl(raw: string): {
  url: string;
  convertedFrom?: 'Google Drive' | 'Dropbox';
} {
  const trimmed = (raw || '').trim();
  if (!trimmed) return { url: '' };

  // Google Drive: /file/d/{ID}/view, /open?id={ID}, /uc?id={ID}
  const driveFileMatch = trimmed.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (driveFileMatch?.[1]) {
    return {
      url: `https://lh3.googleusercontent.com/d/${driveFileMatch[1]}=w1600`,
      convertedFrom: 'Google Drive',
    };
  }
  const driveIdMatch = trimmed.match(/drive\.google\.com\/(?:open|uc|thumbnail)\?[^#]*\bid=([a-zA-Z0-9_-]+)/);
  if (driveIdMatch?.[1]) {
    return {
      url: `https://lh3.googleusercontent.com/d/${driveIdMatch[1]}=w1600`,
      convertedFrom: 'Google Drive',
    };
  }

  // Dropbox: convert ?dl=0 (or missing raw=1) on dropbox.com share links
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.hostname === 'www.dropbox.com' ||
      parsed.hostname === 'dropbox.com'
    ) {
      if (parsed.searchParams.get('raw') !== '1') {
        parsed.searchParams.delete('dl');
        parsed.searchParams.set('raw', '1');
        return { url: parsed.toString(), convertedFrom: 'Dropbox' };
      }
    }
  } catch {
    // not an absolute URL; leave as-is
  }

  return { url: trimmed };
}

export const BUILTIN_IMAGE_PRESETS: { label: string; url: string }[] = [
  {
    label: 'Kampus Madrasah',
    url: '/src/assets/images/hero_campus_madrasah_1798211310288.jpg',
  },
  {
    label: 'Olimpiade Sains',
    url: '/src/assets/images/news_olympiad_science_1798211311384.jpg',
  },
  {
    label: 'Tahfidz Al-Qur’an',
    url: '/src/assets/images/news_tahfidz_quran_1798211311366.jpg',
  },
  {
    label: 'Perpustakaan Modern',
    url: '/src/assets/images/gallery_library_modern_1798211311343.jpg',
  },
  {
    label: 'Potret Kepala Madrasah',
    url: '/src/assets/images/principal_portrait_1798211310001.jpg',
  },
];

const MONTH_NAMES_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const MONTH_SHORT_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

export function formatDateId(isoDate: string): string {
  if (!isoDate) return '-';
  const datePart = isoDate.slice(0, 10);
  const parts = datePart.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    const parsed = new Date(isoDate);
    if (Number.isNaN(parsed.getTime())) return isoDate;
    return `${parsed.getDate()} ${MONTH_NAMES_ID[parsed.getMonth()]} ${parsed.getFullYear()}`;
  }
  const [year, month, day] = parts;
  return `${day} ${MONTH_NAMES_ID[(month - 1 + 12) % 12]} ${year}`;
}

export function formatDateParts(isoDate: string): { day: string; month: string; year: string } {
  const datePart = (isoDate || '').slice(0, 10);
  const parts = datePart.split('-').map(Number);
  if (parts.length === 3 && !parts.some(Number.isNaN)) {
    const [year, month, day] = parts;
    return {
      day: String(day).padStart(2, '0'),
      month: MONTH_SHORT_ID[(month - 1 + 12) % 12],
      year: String(year),
    };
  }
  return { day: '--', month: '---', year: '----' };
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

export function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function readingMinutes(content: string): number {
  const words = content.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 180));
}

export const ROLE_LABELS: Record<
  'super_admin' | 'admin_website' | 'editor' | 'kontributor' | 'kepala_madrasah' | 'operator',
  string
> = {
  super_admin: 'Super Admin',
  admin_website: 'Admin Website',
  editor: 'Editor Konten',
  kontributor: 'Kontributor',
  kepala_madrasah: 'Kepala Madrasah',
  operator: 'Operator Layanan',
};

export const ROLE_DESCRIPTIONS: Record<
  'super_admin' | 'admin_website' | 'editor' | 'kontributor' | 'kepala_madrasah' | 'operator',
  string
> = {
  super_admin: 'Akses penuh ke seluruh modul, RBAC pengguna, backup/restore, dan log audit.',
  admin_website: 'Mengelola profil, menu navigasi, halaman, SPMB, berita, pengumuman, galeri, dokumen, dan pesan.',
  editor: 'Menulis, menyunting, dan menerbitkan berita, pengumuman, agenda, galeri, halaman, dan dokumen.',
  kontributor: 'Menulis draf berita/pengumuman/halaman miliknya dan mengirim untuk ditinjau (tidak dapat menerbitkan).',
  kepala_madrasah: 'Melihat seluruh draf/konten, log aktivitas, dan menyetujui (approve) publikasi editorial.',
  operator: 'Mengelola dan menindaklanjuti kotak masuk pesan pengunjung.',
};

export const WORKFLOW_LABELS: Record<'draft' | 'review' | 'approved' | 'published', string> = {
  draft: 'Draf',
  review: 'Menunggu Review',
  approved: 'Disetujui',
  published: 'Terbit',
};

export const WORKFLOW_CLASSES: Record<'draft' | 'review' | 'approved' | 'published', string> = {
  draft: 'bg-slate-100 text-slate-700 border-slate-200',
  review: 'bg-amber-50 text-amber-800 border-amber-200',
  approved: 'bg-cyan-50 text-cyan-800 border-cyan-200',
  published: 'bg-blue-50 text-[#2563EB] border-blue-200',
};

export const PRIORITY_LABELS: Record<'normal' | 'penting' | 'mendesak', string> = {
  normal: 'Biasa',
  penting: 'Penting',
  mendesak: 'Mendesak',
};

export const PRIORITY_CLASSES: Record<'normal' | 'penting' | 'mendesak', string> = {
  normal: 'bg-blue-50 text-[#2563EB] border-blue-200',
  penting: 'bg-amber-50 text-amber-800 border-amber-200',
  mendesak: 'bg-red-50 text-red-700 border-red-200',
};

export function extractYouTubeEmbedUrl(raw: string): string | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.replace(/^www\./, '');
    if (host === 'youtu.be') {
      const id = parsed.pathname.slice(1).split('/')[0];
      return /^[a-zA-Z0-9_-]{6,20}$/.test(id) ? `https://www.youtube.com/embed/${id}` : null;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com') {
      const v = parsed.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{6,20}$/.test(v)) {
        return `https://www.youtube.com/embed/${v}`;
      }
      const match = parsed.pathname.match(/\/(?:embed|shorts)\/([a-zA-Z0-9_-]{6,20})/);
      if (match?.[1]) return `https://www.youtube.com/embed/${match[1]}`;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Escapes CSV cell values and neutralizes spreadsheet formula injection (=, +, -, @).
 */
function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function downloadCsv(filename: string, headers: string[], rows: unknown[][]): void {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function downloadJson(filename: string, payload: unknown): void {
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
