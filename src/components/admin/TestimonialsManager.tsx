import { useMemo, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Images,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type { TestimonialMessage } from '../../types/cms';
import { isValidImageRef } from '../../lib/utils';
import { ImageSourceInput } from '../common/ImageSourceInput';
import { SafeImage } from '../common/SafeImage';

interface TestimonialsManagerProps {
  items: TestimonialMessage[];
  canEdit: boolean;
  onSave: (item: Omit<TestimonialMessage, 'created_at' | 'updated_at'>) => Promise<void>;
  onTogglePublish: (id: string, isPublished: boolean) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

type DraftTestimonial = Omit<TestimonialMessage, 'created_at' | 'updated_at'>;

const EMPTY_DRAFT: DraftTestimonial = {
  id: '',
  sender_name: '',
  sender_role: '',
  group_label: 'Alumni',
  rating: 5,
  message: '',
  avatar_url: '',
  attachment_urls: [],
  is_published: true,
  sort_order: 1,
};

export function TestimonialsManager({
  items,
  canEdit,
  onSave,
  onTogglePublish,
  onDelete,
}: TestimonialsManagerProps) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'pending'>('all');
  const [editing, setEditing] = useState<DraftTestimonial | null>(null);
  const [newAttachmentUrl, setNewAttachmentUrl] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const stats = useMemo(() => {
    const published = items.filter((i) => i.is_published).length;
    return {
      total: items.length,
      published,
      pending: items.length - published,
    };
  }, [items]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items
      .filter((item) => {
        if (statusFilter === 'published') return item.is_published;
        if (statusFilter === 'pending') return !item.is_published;
        return true;
      })
      .filter((item) => {
        if (!q) return true;
        return (
          item.sender_name.toLowerCase().includes(q) ||
          item.sender_role.toLowerCase().includes(q) ||
          item.group_label.toLowerCase().includes(q) ||
          item.message.toLowerCase().includes(q)
        );
      });
  }, [items, query, statusFilter]);

  function openNew() {
    setError(null);
    setNewAttachmentUrl('');
    setEditing({
      ...EMPTY_DRAFT,
      sort_order: items.length + 1,
    });
  }

  function openEdit(item: TestimonialMessage) {
    setError(null);
    setNewAttachmentUrl('');
    setEditing({
      id: item.id,
      sender_name: item.sender_name,
      sender_role: item.sender_role,
      group_label: item.group_label,
      rating: item.rating,
      message: item.message,
      avatar_url: item.avatar_url,
      attachment_urls: [...(item.attachment_urls || [])],
      is_published: item.is_published,
      sort_order: item.sort_order,
    });
  }

  function handleAddAttachment() {
    if (!editing) return;
    const url = newAttachmentUrl.trim();
    if (!url) return;
    if (!isValidImageRef(url)) {
      setError('URL/kode media lampiran karya tidak valid.');
      return;
    }
    if (editing.attachment_urls.length >= 6) {
      setError('Maksimal 6 gambar lampiran karya per kartu.');
      return;
    }
    setError(null);
    setEditing({
      ...editing,
      attachment_urls: [...editing.attachment_urls, url],
    });
    setNewAttachmentUrl('');
  }

  function handleRemoveAttachment(idx: number) {
    if (!editing) return;
    setEditing({
      ...editing,
      attachment_urls: editing.attachment_urls.filter((_, i) => i !== idx),
    });
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!editing || !canEdit) return;
    setError(null);
    if (!editing.sender_name.trim() || !editing.message.trim()) {
      setError('Nama pengirim dan isi pesan wajib diisi.');
      return;
    }
    if (editing.avatar_url.trim() && !isValidImageRef(editing.avatar_url.trim())) {
      setError('URL/kode media avatar tidak valid.');
      return;
    }

    setBusy(true);
    try {
      await onSave({
        ...editing,
        sender_name: editing.sender_name.trim(),
        sender_role: editing.sender_role.trim(),
        group_label: editing.group_label.trim() || 'Alumni',
        message: editing.message.trim(),
        avatar_url: editing.avatar_url.trim(),
      });
      setEditing(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pesan.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="font-editorial text-2xl font-semibold text-[#102B52] tracking-tight">
            Pesan, Testimoni &amp; Karya
          </h2>
          <p className="text-sm text-[#475569] mt-0.5">
            Kelola kartu pesan alumni, siswa, atau orang tua lengkap dengan foto profil, rating, dan galeri lampiran karya.
          </p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#102B52] text-white text-sm font-semibold px-4 py-2.5 shadow-[0_8px_20px_rgba(16,43,82,0.22)] cursor-pointer self-start sm:self-auto"
          >
            <Plus className="h-4 w-4 text-[#F2DFAD]" />
            <span>Tambah Pesan</span>
          </button>
        )}
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-3 gap-3 sm:gap-4">
        <div className="glass-card rounded-2xl p-4">
          <p className="text-xs font-medium text-[#64748B]">Total Pesan</p>
          <p className="mt-1 text-2xl font-bold text-[#102B52] tabular-nums">{stats.total}</p>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <p className="text-xs font-medium text-[#64748B]">Tayang Publik</p>
          <p className="mt-1 text-2xl font-bold text-emerald-700 tabular-nums">{stats.published}</p>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <p className="text-xs font-medium text-[#64748B]">Menunggu Moderasi</p>
          <p className="mt-1 text-2xl font-bold text-amber-600 tabular-nums">{stats.pending}</p>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="glass-panel rounded-2xl p-4 flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { key: 'all', label: 'Semua' },
              { key: 'published', label: 'Tayang' },
              { key: 'pending', label: `Menunggu (${stats.pending})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                statusFilter === tab.key
                  ? 'bg-[#102B52] text-white'
                  : 'bg-white/75 text-[#475569] border border-[#E2E8F0] hover:border-[#2563EB]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="h-4 w-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari nama, angkatan, isi..."
            className="glass-input w-full rounded-xl pl-9 pr-3 py-2 text-xs"
          />
        </div>
      </div>

      {/* Cards Grid */}
      {filtered.length === 0 ? (
        <div className="glass-panel rounded-2xl p-10 text-center">
          <Images className="h-8 w-8 text-[#94A3B8] mx-auto mb-2" />
          <p className="text-sm font-semibold text-[#102B52]">Belum ada data pesan / testimoni.</p>
          <p className="text-xs text-[#64748B] mt-1">
            Klik &ldquo;Tambah Pesan&rdquo; untuk membuat kartu pertama, atau tunggu kiriman dari pengunjung portal publik.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((item) => (
            <div key={item.id} className="glass-card rounded-2xl p-5 flex flex-col gap-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {item.avatar_url ? (
                    <div className="h-11 w-11 rounded-full overflow-hidden border border-[#D6AE54]/60 shrink-0 bg-[#E2E8F0]">
                      <SafeImage
                        src={item.avatar_url}
                        alt={item.sender_name}
                        className="h-full w-full object-cover object-top"
                        fallbackTitle={item.sender_name}
                      />
                    </div>
                  ) : (
                    <div className="h-11 w-11 rounded-full bg-[#FEF3C7] text-[#B45309] border border-[#FCD34D]/60 flex items-center justify-center font-editorial font-bold shrink-0">
                      {(item.sender_name || '?').charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <h3 className="font-bold text-sm text-[#102B52] truncate">{item.sender_name}</h3>
                    <p className="text-xs text-[#64748B] truncate">
                      {item.sender_role || '-'} · <span className="font-semibold text-[#102B52]">{item.group_label}</span>
                    </p>
                  </div>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                    item.is_published
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-amber-50 text-amber-700 border border-amber-200'
                  }`}
                >
                  {item.is_published ? 'Tayang' : 'Menunggu'}
                </span>
              </div>

              <div className="flex items-center gap-0.5">
                {[1, 2, 3, 4, 5].map((s) => (
                  <Star
                    key={s}
                    className={`h-3.5 w-3.5 ${
                      s <= item.rating ? 'text-[#F5B301] fill-[#F5B301]' : 'text-[#E2E8F0]'
                    }`}
                  />
                ))}
                <span className="ml-2 text-[11px] font-mono text-[#64748B]">
                  Urutan #{item.sort_order}
                </span>
              </div>

              <p className="text-xs text-[#334155] leading-relaxed line-clamp-3">
                “{item.message}”
              </p>

              {item.attachment_urls.length > 0 && (
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  {item.attachment_urls.slice(0, 4).map((url, idx) => (
                    <div
                      key={idx}
                      className="h-12 w-16 rounded-lg overflow-hidden border border-[#E2E8F0] bg-[#F1F5F9] shrink-0"
                    >
                      <SafeImage
                        src={url}
                        alt={`Lampiran ${idx + 1}`}
                        className="h-full w-full object-cover"
                        fallbackTitle={`#${idx + 1}`}
                      />
                    </div>
                  ))}
                  {item.attachment_urls.length > 4 && (
                    <span className="text-[11px] font-semibold text-[#64748B]">
                      +{item.attachment_urls.length - 4}
                    </span>
                  )}
                </div>
              )}

              {canEdit && (
                <div className="mt-auto pt-3 border-t border-[#E2E8F0]/70 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        await onTogglePublish(item.id, !item.is_published);
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold border cursor-pointer transition-colors ${
                      item.is_published
                        ? 'bg-white text-[#475569] border-[#CBD5E1] hover:bg-[#F1F5F9]'
                        : 'bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700'
                    }`}
                  >
                    {item.is_published ? (
                      <>
                        <EyeOff className="h-3.5 w-3.5" />
                        <span>Sembunyikan</span>
                      </>
                    ) : (
                      <>
                        <Eye className="h-3.5 w-3.5" />
                        <span>Setujui &amp; Tayangkan</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(item)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-[#CBD5E1] px-2.5 py-1.5 text-[11px] font-semibold text-[#102B52] hover:bg-[#F1F5F9] cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(item.id)}
                    className="ml-auto inline-flex items-center gap-1 rounded-lg bg-red-50 border border-red-200 px-2.5 py-1.5 text-[11px] font-semibold text-red-700 hover:bg-red-100 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Hapus</span>
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit Modal */}
      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E3B]/60 backdrop-blur-sm p-4"
          onClick={() => !busy && setEditing(null)}
        >
          <form
            onSubmit={handleSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl bg-white border border-[#E2E8F0] shadow-2xl p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-editorial text-xl font-bold text-[#102B52]">
                {editing.id ? 'Edit Pesan & Karya' : 'Tambah Pesan & Karya Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="h-8 w-8 rounded-lg hover:bg-[#F1F5F9] flex items-center justify-center cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Nama Pengirim *
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={editing.sender_name}
                  onChange={(e) => setEditing({ ...editing, sender_name: e.target.value })}
                  className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Peran / Jabatan
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={editing.sender_role}
                  onChange={(e) => setEditing({ ...editing, sender_role: e.target.value })}
                  placeholder="Alumni 2024 / Orang Tua / Admin"
                  className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Kelompok / Batch *
                </label>
                <input
                  type="text"
                  required
                  maxLength={40}
                  value={editing.group_label}
                  onChange={(e) => setEditing({ ...editing, group_label: e.target.value })}
                  placeholder="Angkatan 2025"
                  className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Rating Bintang
                </label>
                <div className="flex items-center gap-1 h-[42px]">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setEditing({ ...editing, rating: s })}
                      className="p-0.5 cursor-pointer"
                    >
                      <Star
                        className={`h-5 w-5 ${
                          s <= editing.rating
                            ? 'text-[#F5B301] fill-[#F5B301]'
                            : 'text-[#CBD5E1]'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Urutan Tampil
                </label>
                <input
                  type="number"
                  min={0}
                  max={10000}
                  value={editing.sort_order}
                  onChange={(e) =>
                    setEditing({ ...editing, sort_order: Number(e.target.value) || 0 })
                  }
                  className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                Isi Pesan / Testimoni *
              </label>
              <textarea
                rows={3}
                required
                maxLength={1500}
                value={editing.message}
                onChange={(e) => setEditing({ ...editing, message: e.target.value })}
                className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
              />
            </div>

            <ImageSourceInput
              label="Foto Profil / Avatar (Opsional)"
              value={editing.avatar_url}
              onChange={(url) => setEditing({ ...editing, avatar_url: url })}
              folder="profile"
              previewAspect="aspect-[3/4]"
            />

            {/* Multi-image Karya Attachments */}
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-[#102B52]">
                  Lampiran Hasil Karya ({editing.attachment_urls.length}/6)
                </p>
              </div>

              {editing.attachment_urls.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {editing.attachment_urls.map((url, idx) => (
                    <div
                      key={`${url}-${idx}`}
                      className="relative aspect-[16/10] rounded-xl overflow-hidden border border-[#CBD5E1] bg-white"
                    >
                      <SafeImage
                        src={url}
                        alt={`Karya #${idx + 1}`}
                        className="h-full w-full object-cover"
                        fallbackTitle={`Karya #${idx + 1}`}
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveAttachment(idx)}
                        aria-label="Hapus gambar karya"
                        className="absolute top-1.5 right-1.5 h-6 w-6 rounded-full bg-red-600 text-white flex items-center justify-center shadow cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {editing.attachment_urls.length < 6 && (
                <div className="space-y-2">
                  <ImageSourceInput
                    label="Tambah Gambar Karya (Unggah / Media Library / URL)"
                    value={newAttachmentUrl}
                    onChange={(url) => setNewAttachmentUrl(url)}
                    folder="gallery"
                    previewAspect="aspect-[16/9]"
                  />
                  <button
                    type="button"
                    onClick={handleAddAttachment}
                    disabled={!newAttachmentUrl.trim()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#102B52] text-white text-xs font-semibold px-3.5 py-2 disabled:opacity-50 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Masukkan ke Daftar Karya</span>
                  </button>
                </div>
              )}
            </div>

            <label className="inline-flex items-center gap-2.5 text-sm font-semibold text-[#102B52] cursor-pointer">
              <input
                type="checkbox"
                checked={editing.is_published}
                onChange={(e) => setEditing({ ...editing, is_published: e.target.checked })}
                className="h-4 w-4 rounded accent-[#2563EB]"
              />
              <span>Tayangkan di Portal Publik</span>
            </label>

            <div className="pt-3 border-t border-[#E2E8F0] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-semibold text-[#475569] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#102B52] text-white text-xs font-semibold px-5 py-2 shadow-md disabled:opacity-60 cursor-pointer"
              >
                <CheckCircle2 className="h-4 w-4 text-[#F2DFAD]" />
                <span>{busy ? 'Menyimpan...' : 'Simpan'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirm Delete */}
      {confirmDeleteId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E3B]/60 backdrop-blur-sm p-4"
          onClick={() => setConfirmDeleteId(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white border border-[#E2E8F0] p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-editorial text-lg font-bold text-[#102B52]">Hapus Pesan?</h3>
            <p className="text-xs text-[#64748B]">
              Pesan dan daftar lampiran karyanya akan dihapus permanen dari Firestore.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="rounded-xl border border-[#CBD5E1] px-4 py-2 text-xs font-semibold text-[#475569] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await onDelete(confirmDeleteId);
                    setConfirmDeleteId(null);
                  } finally {
                    setBusy(false);
                  }
                }}
                className="rounded-xl bg-red-600 hover:bg-red-700 text-white px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                Hapus
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
