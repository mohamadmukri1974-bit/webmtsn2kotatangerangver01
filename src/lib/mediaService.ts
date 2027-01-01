import { useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
} from 'firebase/firestore';
import type { MediaAssetItem } from '../types/cms';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { extractMediaAssetId, generateId, isMediaAssetUri } from './utils';

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] as const;
const MAX_RAW_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB raw file limit
const MAX_ENCODED_DATA_URL_LENGTH = 700_000; // safely below rules' 750,000 & Firestore 1 MiB limit
const MAX_BINARY_SIZE_BYTES = 580_000; // safely below rules' 600,000 limit
const SAFE_DATA_IMAGE_REGEX = /^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/;

const mediaMemoryCache = new Map<string, string>();
const mediaInFlight = new Map<string, Promise<string | null>>();

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Gagal membaca file gambar dari perangkat.'));
      }
    };
    reader.onerror = () => reject(new Error('Gagal membaca file gambar dari perangkat.'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('File bukan gambar yang valid atau rusak.'));
    img.src = src;
  });
}

function estimateBase64Bytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return 0;
  const b64 = dataUrl.slice(commaIdx + 1);
  const padding = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
  return Math.max(1, Math.floor((b64.length * 3) / 4) - padding);
}

function extractMimeFromDataUrl(dataUrl: string): (typeof ALLOWED_IMAGE_TYPES)[number] | null {
  const match = dataUrl.match(/^data:(image\/(?:jpeg|png|webp|gif));base64,/);
  return match ? (match[1] as (typeof ALLOWED_IMAGE_TYPES)[number]) : null;
}

async function compressImageForFirestore(
  file: File,
  maxDimension: number,
): Promise<{
  dataUrl: string;
  mimeType: (typeof ALLOWED_IMAGE_TYPES)[number];
  sizeBytes: number;
}> {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type as (typeof ALLOWED_IMAGE_TYPES)[number])) {
    throw new Error('Format file harus berupa gambar JPG, PNG, WebP, atau GIF.');
  }
  if (file.size > MAX_RAW_UPLOAD_BYTES) {
    throw new Error('Ukuran file maksimal 5 MB. Pilih file yang lebih kecil.');
  }

  const rawDataUrl = await readFileAsDataUrl(file);

  // Preserve small animated GIFs untouched so animation keeps working.
  if (
    file.type === 'image/gif' &&
    rawDataUrl.length <= MAX_ENCODED_DATA_URL_LENGTH &&
    SAFE_DATA_IMAGE_REGEX.test(rawDataUrl)
  ) {
    const sizeBytes = estimateBase64Bytes(rawDataUrl);
    if (sizeBytes <= MAX_BINARY_SIZE_BYTES) {
      return { dataUrl: rawDataUrl, mimeType: 'image/gif', sizeBytes };
    }
  }

  const img = await loadImageElement(rawDataUrl);
  const srcWidth = img.naturalWidth || img.width;
  const srcHeight = img.naturalHeight || img.height;
  if (!srcWidth || !srcHeight) {
    throw new Error('Dimensi gambar tidak dapat dibaca.');
  }

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser tidak mendukung pemrosesan gambar.');
  }

  // Try WebP first (supports transparency & tiny size), then PNG for transparent logos or JPEG for photos.
  const preserveAlpha = file.type === 'image/png' || file.type === 'image/webp' || file.type === 'image/gif';
  const formatCandidates: Array<'image/webp' | 'image/png' | 'image/jpeg'> = preserveAlpha
    ? ['image/webp', 'image/png', 'image/jpeg']
    : ['image/webp', 'image/jpeg'];
  const qualitySteps = [0.85, 0.72, 0.6, 0.46];

  let targetMax = maxDimension;
  for (let pass = 0; pass < 4; pass++) {
    const scale = Math.min(1, targetMax / Math.max(srcWidth, srcHeight));
    const width = Math.max(1, Math.round(srcWidth * scale));
    const height = Math.max(1, Math.round(srcHeight * scale));
    canvas.width = width;
    canvas.height = height;

    for (const mime of formatCandidates) {
      const qualities = mime === 'image/png' ? [undefined] : qualitySteps;
      for (const quality of qualities) {
        ctx.clearRect(0, 0, width, height);
        if (mime === 'image/jpeg') {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, width, height);
        }
        ctx.drawImage(img, 0, 0, width, height);

        const candidate = quality === undefined ? canvas.toDataURL(mime) : canvas.toDataURL(mime, quality);
        const actualMime = extractMimeFromDataUrl(candidate);
        if (
          !actualMime ||
          !SAFE_DATA_IMAGE_REGEX.test(candidate) ||
          candidate.length > MAX_ENCODED_DATA_URL_LENGTH
        ) {
          continue;
        }
        const sizeBytes = estimateBase64Bytes(candidate);
        if (sizeBytes <= MAX_BINARY_SIZE_BYTES) {
          return { dataUrl: candidate, mimeType: actualMime, sizeBytes };
        }
      }
    }

    targetMax = Math.max(240, Math.round(targetMax * 0.72));
  }

  throw new Error(
    'Gambar terlalu kompleks untuk disimpan. Gunakan file lebih kecil atau tempel link di tab "URL / Cloud".',
  );
}

export interface UploadedMediaResult {
  uri: string;
  sizeBytes: number;
  mimeType: string;
}

export async function uploadImageAsset(
  file: File,
  folder: 'gallery' | 'news' | 'profile',
  maxDimension = 1280,
): Promise<UploadedMediaResult> {
  if (!auth.currentUser) {
    throw new Error('Silakan login sebagai admin sebelum mengunggah foto.');
  }

  const { dataUrl, mimeType, sizeBytes } = await compressImageForFirestore(file, maxDimension);
  const id = `img-${generateId('media')}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  const safeName = (file.name || 'foto')
    .replace(/[\r\n]/g, '')
    .trim()
    .slice(0, 120) || 'foto';

  try {
    await setDoc(doc(db, 'media_assets', id), {
      data_url: dataUrl,
      mime_type: mimeType,
      folder,
      file_name: safeName,
      size_bytes: sizeBytes,
      uploaded_by: auth.currentUser.uid,
      created_at: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `media_assets/${id}`);
  }

  // Prime in-memory cache so the preview displays immediately without an extra read.
  mediaMemoryCache.set(id, dataUrl);
  return {
    uri: `media://${id}`,
    sizeBytes,
    mimeType,
  };
}

export async function resolveMediaAssetUrl(uri: string): Promise<string | null> {
  const id = extractMediaAssetId(uri);
  if (!id) return null;

  const cached = mediaMemoryCache.get(id);
  if (cached) return cached;

  const pending = mediaInFlight.get(id);
  if (pending) return pending;

  const promise = (async () => {
    try {
      const snap = await getDoc(doc(db, 'media_assets', id));
      if (!snap.exists()) return null;
      const dataUrl = snap.data()?.data_url;
      if (typeof dataUrl === 'string' && SAFE_DATA_IMAGE_REGEX.test(dataUrl)) {
        mediaMemoryCache.set(id, dataUrl);
        return dataUrl;
      }
      return null;
    } catch {
      return null;
    } finally {
      mediaInFlight.delete(id);
    }
  })();

  mediaInFlight.set(id, promise);
  return promise;
}

export function useResolvedMediaUrl(raw?: string): { resolvedUrl: string; resolving: boolean } {
  const trimmed = (raw || '').trim();
  const isMedia = isMediaAssetUri(trimmed);
  const initialCached = isMedia ? mediaMemoryCache.get(extractMediaAssetId(trimmed) || '') : undefined;

  const [state, setState] = useState<{ key: string; url: string; resolving: boolean }>(() => ({
    key: trimmed,
    url: isMedia ? initialCached || '' : trimmed,
    resolving: isMedia && !initialCached,
  }));

  useEffect(() => {
    if (!isMedia) {
      setState({ key: trimmed, url: trimmed, resolving: false });
      return;
    }

    const id = extractMediaAssetId(trimmed);
    if (!id) {
      setState({ key: trimmed, url: '', resolving: false });
      return;
    }

    const cached = mediaMemoryCache.get(id);
    if (cached) {
      setState({ key: trimmed, url: cached, resolving: false });
      return;
    }

    let active = true;
    setState({ key: trimmed, url: '', resolving: true });
    resolveMediaAssetUrl(trimmed).then((url) => {
      if (!active) return;
      setState({ key: trimmed, url: url || '', resolving: false });
    });

    return () => {
      active = false;
    };
  }, [trimmed, isMedia]);

  if (!isMedia) {
    return { resolvedUrl: trimmed, resolving: false };
  }
  if (state.key !== trimmed) {
    const cached = mediaMemoryCache.get(extractMediaAssetId(trimmed) || '');
    return { resolvedUrl: cached || '', resolving: !cached };
  }
  return { resolvedUrl: state.url, resolving: state.resolving };
}

export function formatBytesKb(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${Math.round(bytes / 1024)} KB`;
}

export function formatBytesHuman(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export interface MediaUsageSummary {
  totalFiles: number;
  totalBytes: number;
  largestBytes: number;
  largeFileCount: number;
  recommendedBudgetBytes: number;
  usagePct: number;
  status: 'safe' | 'warning' | 'high';
}

const RECOMMENDED_MEDIA_BUDGET_BYTES = 15 * 1024 * 1024; // 15 MB soft budget for Firestore base64 docs
const LARGE_MEDIA_THRESHOLD_BYTES = 350 * 1024; // 350 KB

export function computeMediaUsageSummary(items: MediaAssetItem[]): MediaUsageSummary {
  let totalBytes = 0;
  let largestBytes = 0;
  let largeFileCount = 0;

  for (const item of items) {
    const size = Math.max(0, Number(item.size_bytes) || 0);
    totalBytes += size;
    if (size > largestBytes) largestBytes = size;
    if (size >= LARGE_MEDIA_THRESHOLD_BYTES) largeFileCount += 1;
  }

  const usagePct = Math.min(100, Math.round((totalBytes / RECOMMENDED_MEDIA_BUDGET_BYTES) * 100));
  const status: MediaUsageSummary['status'] =
    usagePct >= 80 || items.length >= 80
      ? 'high'
      : usagePct >= 50 || largeFileCount >= 5
        ? 'warning'
        : 'safe';

  return {
    totalFiles: items.length,
    totalBytes,
    largestBytes,
    largeFileCount,
    recommendedBudgetBytes: RECOMMENDED_MEDIA_BUDGET_BYTES,
    usagePct,
    status,
  };
}

export async function listMediaAssets(maxCount = 60): Promise<MediaAssetItem[]> {
  try {
    const snap = await getDocs(query(collection(db, 'media_assets'), limit(maxCount)));
    return snap.docs
      .map((d) => {
        const raw = d.data();
        const dataUrl = typeof raw.data_url === 'string' && SAFE_DATA_IMAGE_REGEX.test(raw.data_url)
          ? raw.data_url
          : '';
        if (dataUrl) {
          mediaMemoryCache.set(d.id, dataUrl);
        }
        const createdAt =
          raw.created_at instanceof Timestamp
            ? raw.created_at.toDate().toISOString()
            : typeof raw.created_at === 'string'
              ? raw.created_at
              : '';
        return {
          id: d.id,
          data_url: dataUrl,
          mime_type: (raw.mime_type || 'image/webp') as MediaAssetItem['mime_type'],
          folder: (raw.folder || 'gallery') as MediaAssetItem['folder'],
          file_name: String(raw.file_name || d.id),
          size_bytes: Number(raw.size_bytes || 0),
          uploaded_by: String(raw.uploaded_by || ''),
          created_at: createdAt,
        };
      })
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'media_assets');
    return [];
  }
}

export async function deleteMediaAsset(id: string): Promise<void> {
  const path = `media_assets/${id}`;
  try {
    await deleteDoc(doc(db, 'media_assets', id));
    mediaMemoryCache.delete(id);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
