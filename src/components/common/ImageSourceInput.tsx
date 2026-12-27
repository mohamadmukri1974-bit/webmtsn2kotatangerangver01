import { useRef, useState } from 'react';
import { FolderOpen, Images, Link2, Loader2, Upload } from 'lucide-react';
import { extractFriendlyErrorMessage } from '../../lib/firebase';
import { formatBytesKb, uploadImageAsset } from '../../lib/mediaService';
import { BUILTIN_IMAGE_PRESETS, isMediaAssetUri, normalizeExternalImageUrl } from '../../lib/utils';
import { SafeImage } from './SafeImage';

type SourceTab = 'url' | 'upload' | 'preset';

interface ImageSourceInputProps {
  label: string;
  value: string;
  onChange: (nextUrl: string) => void;
  folder: 'gallery' | 'news' | 'profile';
  required?: boolean;
  disabled?: boolean;
  previewAspect?: 'aspect-[4/3]' | 'aspect-[16/9]' | 'aspect-[3/4]';
  maxDimension?: number;
}

export function ImageSourceInput({
  label,
  value,
  onChange,
  folder,
  required = false,
  disabled = false,
  previewAspect = 'aspect-[4/3]',
  maxDimension = 1280,
}: ImageSourceInputProps) {
  const [tab, setTab] = useState<SourceTab>('url');
  const [convertedNote, setConvertedNote] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function handleUrlChange(raw: string) {
    setUploadError(null);
    setUploadSuccess(null);
    const { url, convertedFrom } = normalizeExternalImageUrl(raw);
    if (convertedFrom) {
      setConvertedNote(
        `Link ${convertedFrom} otomatis dikonversi menjadi URL gambar langsung.`,
      );
      onChange(url);
    } else {
      setConvertedNote(null);
      onChange(raw);
    }
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || disabled) return;

    setUploadError(null);
    setUploadSuccess(null);
    setConvertedNote(null);
    setUploading(true);
    try {
      const result = await uploadImageAsset(file, folder, maxDimension);
      onChange(result.uri);
      setUploadSuccess(
        `Berhasil mengunggah "${file.name}" (${formatBytesKb(result.sizeBytes)}). Foto tersimpan aman di database Firebase.`,
      );
    } catch (err) {
      setUploadError(
        extractFriendlyErrorMessage(err, 'Gagal mengunggah foto dari perangkat.'),
      );
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="block text-xs font-semibold text-[#334155]">
          {label}
          {required ? ' *' : ''}
        </label>

        {!disabled && (
          <div className="inline-flex p-0.5 rounded-xl border border-[#E2E8F0] bg-[#F1F5F9] text-[11px] font-medium gap-0.5">
            <button
              type="button"
              onClick={() => setTab('url')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg transition-all duration-150 cursor-pointer whitespace-nowrap ${
                tab === 'url'
                  ? 'bg-white text-[#102B52] shadow-[0_1px_2px_rgba(16,43,82,0.08)] font-semibold'
                  : 'text-[#475569] hover:text-[#2563EB]'
              }`}
            >
              <Link2 className="h-3 w-3" />
              <span>URL / Cloud</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('upload')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg transition-all duration-150 cursor-pointer whitespace-nowrap ${
                tab === 'upload'
                  ? 'bg-white text-[#102B52] shadow-[0_1px_2px_rgba(16,43,82,0.08)] font-semibold'
                  : 'text-[#475569] hover:text-[#2563EB]'
              }`}
            >
              <Upload className="h-3 w-3" />
              <span>Dari Dokumen</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('preset')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg transition-all duration-150 cursor-pointer whitespace-nowrap ${
                tab === 'preset'
                  ? 'bg-white text-[#102B52] shadow-[0_1px_2px_rgba(16,43,82,0.08)] font-semibold'
                  : 'text-[#475569] hover:text-[#2563EB]'
              }`}
            >
              <Images className="h-3 w-3" />
              <span>Aset Bawaan</span>
            </button>
          </div>
        )}
      </div>

      {tab === 'url' && (
        <div className="space-y-1.5">
          <input
            type="text"
            required={required}
            disabled={disabled}
            maxLength={500}
            value={value}
            onChange={(e) => handleUrlChange(e.target.value)}
            placeholder="Tempel link https://..., Google Drive, Dropbox, atau /src/assets/..."
            className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] disabled:bg-[#F1F5F9] px-3.5 py-2.5 text-sm font-mono text-[#0F172A] transition-all duration-150 hover:border-[#94A3B8] focus:bg-white focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none"
          />
          <p className="text-[11px] text-[#64748B] leading-relaxed">
            Mendukung URL gambar web, link berbagi <strong>Google Drive</strong> (pastikan akses{' '}
            <em>Siapa saja yang memiliki link</em>), <strong>Dropbox</strong>, atau path lokal.
          </p>
          {convertedNote && (
            <p className="text-[11px] text-[#1D4ED8] bg-[#EFF6FF] border border-[#BFDBFE] rounded-xl px-3 py-2">
              {convertedNote}
            </p>
          )}
        </div>
      )}

      {tab === 'upload' && !disabled && (
        <div className="space-y-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            onChange={handleFileSelect}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="w-full rounded-2xl border-2 border-dashed border-[#2563EB]/30 bg-[#F8FAFC] hover:bg-[#EFF6FF]/70 hover:border-[#2563EB]/60 disabled:opacity-60 px-4 py-6 flex flex-col items-center justify-center gap-2 text-center transition-all duration-150 cursor-pointer"
          >
            {uploading ? (
              <>
                <Loader2 className="h-5 w-5 text-[#2563EB] animate-spin" />
                <span className="text-xs font-medium text-[#102B52]">
                  Mengoptimalkan & menyimpan foto ke Firebase...
                </span>
              </>
            ) : (
              <>
                <div className="h-10 w-10 rounded-xl bg-white border border-[#E2E8F0] shadow-[0_1px_2px_rgba(16,43,82,0.05)] flex items-center justify-center">
                  <FolderOpen className="h-5 w-5 text-[#2563EB]" />
                </div>
                <span className="text-xs font-semibold text-[#102B52]">
                  Pilih Foto dari Dokumen / Perangkat
                </span>
                <span className="text-[11px] text-[#64748B]">
                  JPG, PNG, WebP, atau GIF · Maksimal 5 MB (dikompresi otomatis ke Firebase)
                </span>
              </>
            )}
          </button>

          {uploadSuccess && (
            <p className="text-[11px] text-[#1D4ED8] bg-[#EFF6FF] border border-[#BFDBFE] rounded-xl px-3 py-2">
              {uploadSuccess}
            </p>
          )}

          {uploadError && (
            <p className="text-[11px] text-red-800 bg-red-50 border border-red-200 rounded-xl px-3 py-2 leading-relaxed">
              {uploadError}
            </p>
          )}
        </div>
      )}

      {tab === 'preset' && !disabled && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          {BUILTIN_IMAGE_PRESETS.map((preset) => {
            const selected = value === preset.url;
            return (
              <button
                key={preset.url}
                type="button"
                onClick={() => {
                  setConvertedNote(null);
                  setUploadError(null);
                  setUploadSuccess(null);
                  onChange(preset.url);
                }}
                className={`group text-left rounded-xl border transition-all duration-150 cursor-pointer overflow-hidden shadow-[0_1px_2px_rgba(16,43,82,0.03)] ${
                  selected
                    ? 'border-[#2563EB] ring-2 ring-[#2563EB]/20'
                    : 'border-[#E2E8F0] hover:border-[#2563EB]/60 hover:shadow-sm'
                }`}
              >
                <div className="aspect-[4/3] w-full bg-[#E2E8F0] overflow-hidden">
                  <SafeImage
                    src={preset.url}
                    alt={preset.label}
                    className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                    fallbackTitle={preset.label}
                  />
                </div>
                <p className="px-2 py-1.5 text-[10px] font-medium text-[#334155] truncate bg-white">
                  {preset.label}
                </p>
              </button>
            );
          })}
        </div>
      )}

      {value && (
        <div className="pt-1 flex items-start gap-3.5 p-3 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0]">
          <div className={`${previewAspect} w-32 sm:w-40 shrink-0 rounded-xl overflow-hidden border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(16,43,82,0.04)]`}>
            <SafeImage
              src={value}
              alt="Pratinjau foto"
              className="h-full w-full object-cover"
              fallbackTitle="Gagal memuat URL"
            />
          </div>
          <div className="min-w-0 text-[11px] text-[#64748B] space-y-1.5">
            <p className="font-semibold text-[#0F172A]">Pratinjau Foto</p>
            <p className="font-mono break-all line-clamp-3 leading-relaxed">
              {isMediaAssetUri(value) ? `Aset Firebase (${value.slice(0, 24)}...)` : value}
            </p>
            {!disabled && (
              <button
                type="button"
                onClick={() => {
                  setConvertedNote(null);
                  setUploadError(null);
                  setUploadSuccess(null);
                  onChange('');
                }}
                className="text-red-700 hover:text-red-800 hover:underline font-medium cursor-pointer"
              >
                Hapus foto
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
