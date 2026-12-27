import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  FileDown,
  FileText,
  FolderOpen,
  Megaphone,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Search,
  Send,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  AdminRole,
  Announcement,
  AnnouncementPriority,
  DocumentCategory,
  DocumentItem,
  MediaAssetItem,
  SpmbBannerFit,
  SpmbBannerLayout,
  SpmbInfo,
  WebsitePage,
  WorkflowStatus,
} from '../../types/cms';
import {
  PRIORITY_CLASSES,
  PRIORITY_LABELS,
  WORKFLOW_CLASSES,
  WORKFLOW_LABELS,
  formatDateId,
  isValidHttpOrRelativeUrl,
  isValidImageRef,
  sanitizeUrl,
  slugify,
} from '../../lib/utils';
import { formatBytesKb, uploadImageAsset } from '../../lib/mediaService';
import { ImageSourceInput } from '../common/ImageSourceInput';
import { Pagination } from '../common/Pagination';
import { SafeImage } from '../common/SafeImage';
import { RichTextField, SafeRichText } from '../common/SafeRichText';

const PAGE_SIZE = 8;

function ConfirmDeleteDialog({
  title,
  message,
  busy,
  onCancel,
  onConfirm,
}: {
  title: string;
  message: string;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => Promise<void>;
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E3B]/55 backdrop-blur-sm p-4"
      onClick={onCancel}
    >
      <div
        className="animate-modal-in glass-modal w-full max-w-sm rounded-2xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="font-editorial text-lg font-semibold text-[#102B52]">{title}</h3>
        <p className="mt-2 text-sm text-[#475569] leading-relaxed">{message}</p>
        <div className="mt-6 flex justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 rounded-xl text-sm font-medium text-[#475569] hover:bg-slate-100 transition-colors cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-sm font-medium transition-colors cursor-pointer"
          >
            {busy ? 'Menghapus...' : 'Ya, Hapus'}
          </button>
        </div>
      </div>
    </div>
  );
}

// =============================================================================
// 1. ANNOUNCEMENTS MANAGER
// =============================================================================

interface AnnouncementsManagerProps {
  announcements: Announcement[];
  userRole: AdminRole;
  userId: string;
  onSave: (item: Omit<Announcement, 'id'> & { id?: string }) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onChangeWorkflow: (id: string, status: WorkflowStatus) => Promise<void>;
}

const EMPTY_ANNOUNCEMENT: Omit<Announcement, 'id'> = {
  title: '',
  summary: '',
  content: '',
  priority: 'normal',
  published_at: new Date().toISOString().slice(0, 10),
  valid_until: '',
  attachment_url: '',
  is_published: true,
  workflow_status: 'published',
};

export function AnnouncementsManager({
  announcements,
  userRole,
  userId,
  onSave,
  onDelete,
  onChangeWorkflow,
}: AnnouncementsManagerProps) {
  const canEditAll = userRole === 'super_admin' || userRole === 'admin_website' || userRole === 'editor';
  const isContributor = userRole === 'kontributor';
  const isPrincipal = userRole === 'kepala_madrasah';

  const [query, setQuery] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<'all' | AnnouncementPriority>('all');
  const [page, setPage] = useState(1);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Omit<Announcement, 'id'>>(EMPTY_ANNOUNCEMENT);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return announcements
      .filter((a) => (priorityFilter === 'all' ? true : a.priority === priorityFilter))
      .filter((a) => (!q ? true : a.title.toLowerCase().includes(q) || a.summary.toLowerCase().includes(q)));
  }, [announcements, query, priorityFilter]);

  useEffect(() => {
    setPage(1);
  }, [query, priorityFilter]);

  const paginated = useMemo(
    () => filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [filtered, page],
  );

  function openCreate() {
    setEditingId(null);
    setForm({
      ...EMPTY_ANNOUNCEMENT,
      published_at: new Date().toISOString().slice(0, 10),
      is_published: !isContributor,
      workflow_status: isContributor ? 'draft' : 'published',
      author_uid: userId,
    });
    setError(null);
    setModalOpen(true);
  }

  function openEdit(item: Announcement) {
    setEditingId(item.id);
    setForm({
      title: item.title,
      summary: item.summary,
      content: item.content,
      priority: item.priority,
      published_at: item.published_at,
      valid_until: item.valid_until || '',
      attachment_url: item.attachment_url || '',
      is_published: item.is_published,
      workflow_status: item.workflow_status || (item.is_published ? 'published' : 'draft'),
      author_uid: item.author_uid,
    });
    setError(null);
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!form.title.trim() || !form.content.trim()) {
      setError('Judul dan isi pengumuman wajib diisi.');
      return;
    }
    if (form.attachment_url.trim() && !isValidHttpOrRelativeUrl(form.attachment_url)) {
      setError('URL lampiran harus diawali https://, http://, atau /.');
      return;
    }
    setBusy(true);
    try {
      const wf: WorkflowStatus = isContributor
        ? form.workflow_status === 'review'
          ? 'review'
          : 'draft'
        : form.workflow_status || (form.is_published ? 'published' : 'draft');
      await onSave({
        ...form,
        id: editingId || undefined,
        title: form.title.trim(),
        summary: form.summary.trim(),
        content: form.content.trim(),
        attachment_url: form.attachment_url.trim(),
        workflow_status: wf,
        is_published: isContributor ? false : wf === 'published',
        author_uid: form.author_uid || userId,
      });
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pengumuman.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="font-editorial text-2xl font-semibold text-[#102B52] tracking-tight">
            Pengumuman Resmi
          </h2>
          <p className="text-sm text-[#475569] mt-0.5">
            Kelola edaran resmi, jadwal penting, masa berlaku pengumuman, dan lampiran PDF / Drive.
          </p>
        </div>
        {(canEditAll || isContributor) && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] hover:from-[#1D4ED8] hover:to-[#102B52] text-white text-sm font-medium px-4 py-2.5 shadow-[0_8px_20px_rgba(37,99,235,0.28)] transition-all cursor-pointer self-start sm:self-auto"
          >
            <Plus className="h-4 w-4 text-[#F2DFAD]" />
            <span>Tambah Pengumuman</span>
          </button>
        )}
      </div>

      <div className="glass-card rounded-2xl p-3 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <select
          aria-label="Filter prioritas pengumuman"
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value as 'all' | AnnouncementPriority)}
          className="glass-input rounded-xl px-3 py-2 text-xs font-medium self-start"
        >
          <option value="all">Semua Prioritas</option>
          <option value="normal">Biasa</option>
          <option value="penting">Penting</option>
          <option value="mendesak">Mendesak</option>
        </select>

        <div className="relative w-full md:w-72">
          <Search className="h-4 w-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari pengumuman..."
            className="glass-input w-full rounded-xl pl-9 pr-3.5 py-2 text-sm"
          />
        </div>
      </div>

      <div className="glass-panel rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[740px]">
            <thead>
              <tr className="border-b border-slate-200/70 bg-white/50 text-xs font-semibold text-[#475569]">
                <th className="py-3.5 px-4">Judul Pengumuman</th>
                <th className="py-3.5 px-4">Prioritas</th>
                <th className="py-3.5 px-4">Tanggal / Berlaku</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/50 text-sm">
              {paginated.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-14 text-center text-[#64748B]">
                    Belum ada pengumuman yang tersimpan.
                  </td>
                </tr>
              ) : (
                paginated.map((item) => {
                  const wf = item.workflow_status || (item.is_published ? 'published' : 'draft');
                  const canEditRow = canEditAll || (isContributor && !item.is_published && item.author_uid === userId);
                  return (
                    <tr key={item.id} className="hover:bg-white/60 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="flex items-start gap-3">
                          <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-[#06B6D4]/15 to-[#2563EB]/15 border border-cyan-200/60 text-[#102B52] flex items-center justify-center shrink-0 mt-0.5">
                            <Megaphone className="h-4 w-4 text-[#0891B2]" />
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-[#0F172A] line-clamp-1">{item.title}</p>
                            {item.summary && (
                              <p className="text-xs text-[#64748B] line-clamp-1 mt-0.5">{item.summary}</p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className={`inline-block rounded-lg border px-2 py-0.5 text-[11px] font-semibold ${PRIORITY_CLASSES[item.priority]}`}>
                          {PRIORITY_LABELS[item.priority]}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#475569] tabular-nums whitespace-nowrap">
                        <div>{formatDateId(item.published_at)}</div>
                        {item.valid_until && (
                          <div className="text-[11px] text-[#64748B]">s.d. {formatDateId(item.valid_until)}</div>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className={`inline-block rounded-lg border px-2 py-0.5 text-[11px] font-semibold ${WORKFLOW_CLASSES[wf]}`}>
                          {WORKFLOW_LABELS[wf]}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {isPrincipal && wf === 'review' && (
                            <button
                              type="button"
                              onClick={() => onChangeWorkflow(item.id, 'approved')}
                              title="Setujui pengumuman"
                              className="inline-flex items-center gap-1 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white text-[11px] font-semibold px-2.5 py-1.5 transition-colors cursor-pointer"
                            >
                              <Check className="h-3.5 w-3.5" />
                              <span>Setujui</span>
                            </button>
                          )}
                          {canEditAll && wf === 'approved' && (
                            <button
                              type="button"
                              onClick={() => onChangeWorkflow(item.id, 'published')}
                              title="Terbitkan pengumuman"
                              className="inline-flex items-center gap-1 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[11px] font-semibold px-2.5 py-1.5 transition-colors cursor-pointer"
                            >
                              <Send className="h-3.5 w-3.5" />
                              <span>Terbitkan</span>
                            </button>
                          )}
                          {canEditRow && (
                            <button
                              type="button"
                              aria-label={`Edit ${item.title}`}
                              onClick={() => openEdit(item)}
                              className="p-2 rounded-lg text-[#475569] hover:text-[#2563EB] hover:bg-blue-50 transition-colors cursor-pointer"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                          )}
                          {canEditAll && (
                            <button
                              type="button"
                              aria-label={`Hapus ${item.title}`}
                              onClick={() => setConfirmDeleteId(item.id)}
                              className="p-2 rounded-lg text-[#475569] hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <Pagination totalItems={filtered.length} page={page} pageSize={PAGE_SIZE} onPageChange={setPage} />
      </div>

      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E3B]/55 backdrop-blur-sm p-4 overflow-y-auto"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="animate-modal-in glass-modal w-full max-w-2xl rounded-2xl max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200/80">
              <h3 className="font-editorial text-xl font-semibold text-[#102B52]">
                {editingId ? 'Edit Pengumuman' : 'Tambah Pengumuman Resmi'}
              </h3>
              <button
                type="button"
                aria-label="Tutup modal"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1.5">Judul Pengumuman *</label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1.5">Prioritas</label>
                  <select
                    value={form.priority}
                    onChange={(e) => setForm({ ...form, priority: e.target.value as AnnouncementPriority })}
                    className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                  >
                    <option value="normal">Biasa</option>
                    <option value="penting">Penting</option>
                    <option value="mendesak">Mendesak</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1.5">Tanggal Terbit</label>
                  <input
                    type="date"
                    value={form.published_at}
                    onChange={(e) => setForm({ ...form, published_at: e.target.value })}
                    className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1.5">Berlaku Sampai</label>
                  <input
                    type="date"
                    value={form.valid_until}
                    onChange={(e) => setForm({ ...form, valid_until: e.target.value })}
                    className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1.5">Ringkasan Singkat</label>
                <input
                  type="text"
                  value={form.summary}
                  onChange={(e) => setForm({ ...form, summary: e.target.value })}
                  placeholder="Satu kalimat inti pengumuman..."
                  className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>

              <RichTextField
                label="Isi Pengumuman *"
                value={form.content}
                onChange={(val) => setForm({ ...form, content: val })}
                rows={6}
                required
              />

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                  URL Lampiran (PDF / Google Drive / Tautan Resmi)
                </label>
                <input
                  type="text"
                  value={form.attachment_url}
                  onChange={(e) => setForm({ ...form, attachment_url: e.target.value })}
                  placeholder="https://drive.google.com/..."
                  className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1.5">Status Publikasi</label>
                <select
                  value={form.workflow_status || 'draft'}
                  onChange={(e) => {
                    const wf = e.target.value as WorkflowStatus;
                    setForm({ ...form, workflow_status: wf, is_published: wf === 'published' });
                  }}
                  className="glass-input w-full sm:w-64 rounded-xl px-3.5 py-2.5 text-sm"
                >
                  <option value="draft">Draf</option>
                  <option value="review">Ajukan Review</option>
                  {canEditAll && <option value="approved">Disetujui (Belum Terbit)</option>}
                  {canEditAll && <option value="published">Terbitkan di Portal Publik</option>}
                </select>
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">{error}</div>
              )}

              <div className="pt-4 border-t border-slate-200/80 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl text-sm font-medium text-[#475569] hover:bg-slate-100 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] hover:from-[#1D4ED8] hover:to-[#102B52] disabled:opacity-60 text-white text-sm font-medium shadow-sm cursor-pointer"
                >
                  {busy ? 'Menyimpan...' : 'Simpan Pengumuman'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {confirmDeleteId && (
        <ConfirmDeleteDialog
          title="Hapus Pengumuman?"
          message="Pengumuman akan dihapus permanen dari database."
          busy={busy}
          onCancel={() => setConfirmDeleteId(null)}
          onConfirm={async () => {
            setBusy(true);
            try {
              await onDelete(confirmDeleteId);
              setConfirmDeleteId(null);
            } finally {
              setBusy(false);
            }
          }}
        />
      )}
    </div>
  );
}

// =============================================================================
// 2. PAGES MANAGER (NO-CODE PAGE BUILDER)
// =============================================================================

interface PagesManagerProps {
  pages: WebsitePage[];
  userRole: AdminRole;
  userId: string;
  onSave: (page: Omit<WebsitePage, 'id'> & { id?: string }) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onChangeWorkflow: (id: string, status: WorkflowStatus) => Promise<void>;
}

const EMPTY_PAGE: Omit<WebsitePage, 'id'> = {
  title: '',
  slug: '',
  summary: '',
  content: '',
  image_url: '',
  seo_title: '',
  meta_description: '',
  sort_order: 1,
  is_published: true,
  workflow_status: 'published',
};

export function PagesManager({
  pages,
  userRole,
  userId,
  onSave,
  onDelete,
  onChangeWorkflow,
}: PagesManagerProps) {
  const canCreate = userRole === 'super_admin' || userRole === 'admin_website' || userRole === 'editor' || userRole === 'kontributor';
  const canEdit = userRole === 'super_admin' || userRole === 'admin_website' || userRole === 'editor';
  const canDelete = userRole === 'super_admin' || userRole === 'admin_website';
  const isContributor = userRole === 'kontributor';
  const isPrincipal = userRole === 'kepala_madrasah';

  const [query, setQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [previewPage, setPreviewPage] = useState<WebsitePage | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Omit<WebsitePage, 'id'>>(EMPTY_PAGE);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return pages.filter((p) =>
      !q ? true : p.title.toLowerCase().includes(q) || p.slug.toLowerCase().includes(q),
    );
  }, [pages, query]);

  function openCreate() {
    setEditingId(null);
    setForm({
      ...EMPTY_PAGE,
      sort_order: pages.length + 1,
      is_published: !isContributor,
      workflow_status: isContributor ? 'draft' : 'published',
      author_uid: userId,
    });
    setError(null);
    setModalOpen(true);
  }

  function openEdit(page: WebsitePage) {
    setEditingId(page.id);
    setForm({
      title: page.title,
      slug: page.slug,
      summary: page.summary,
      content: page.content,
      image_url: page.image_url,
      seo_title: page.seo_title,
      meta_description: page.meta_description,
      sort_order: page.sort_order,
      is_published: page.is_published,
      workflow_status: page.workflow_status || (page.is_published ? 'published' : 'draft'),
      author_uid: page.author_uid,
    });
    setError(null);
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!form.title.trim() || !form.content.trim()) {
      setError('Judul dan isi halaman wajib diisi.');
      return;
    }
    if (form.image_url.trim() && !isValidImageRef(form.image_url)) {
      setError('URL gambar sampul tidak valid.');
      return;
    }
    setBusy(true);
    try {
      const wf: WorkflowStatus = isContributor
        ? form.workflow_status === 'review'
          ? 'review'
          : 'draft'
        : form.workflow_status || (form.is_published ? 'published' : 'draft');
      await onSave({
        ...form,
        id: editingId || undefined,
        title: form.title.trim(),
        slug: slugify(form.slug || form.title),
        summary: form.summary.trim(),
        content: form.content.trim(),
        image_url: form.image_url.trim(),
        seo_title: form.seo_title.trim(),
        meta_description: form.meta_description.trim(),
        workflow_status: wf,
        is_published: isContributor ? false : wf === 'published',
        author_uid: form.author_uid || userId,
      });
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan halaman.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="font-editorial text-2xl font-semibold text-[#102B52] tracking-tight">
            Halaman Website (No-Code)
          </h2>
          <p className="text-sm text-[#475569] mt-0.5">
            Buat halaman informasi baru seperti Profil Jurusan, Ekstrakurikuler, Prestasi, atau Program Unggulan tanpa coding.
          </p>
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#6941C6] to-[#2563EB] hover:from-[#5B35B2] hover:to-[#1D4ED8] text-white text-sm font-medium px-4 py-2.5 shadow-[0_8px_20px_rgba(105,65,198,0.28)] transition-all cursor-pointer self-start sm:self-auto"
          >
            <Plus className="h-4 w-4 text-[#F2DFAD]" />
            <span>Buat Halaman Baru</span>
          </button>
        )}
      </div>

      <div className="glass-card rounded-2xl p-3">
        <div className="relative w-full md:w-80">
          <Search className="h-4 w-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari judul atau slug halaman..."
            className="glass-input w-full rounded-xl pl-9 pr-3.5 py-2 text-sm"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filtered.length === 0 ? (
          <div className="md:col-span-2 xl:col-span-3 glass-panel rounded-2xl p-12 text-center text-sm text-[#64748B]">
            Belum ada halaman dinamis. Klik <strong>Buat Halaman Baru</strong> untuk menambahkan informasi khusus di portal publik.
          </div>
        ) : (
          filtered.map((p) => {
            const wf = p.workflow_status || (p.is_published ? 'published' : 'draft');
            return (
              <div key={p.id} className="glass-card glass-card-hover rounded-2xl p-5 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className={`rounded-lg border px-2 py-0.5 text-[11px] font-semibold ${WORKFLOW_CLASSES[wf]}`}>
                      {WORKFLOW_LABELS[wf]}
                    </span>
                    <span className="font-mono text-[11px] text-[#64748B]">Urutan #{p.sort_order}</span>
                  </div>
                  <h3 className="mt-3 font-editorial text-lg font-semibold text-[#102B52] line-clamp-2">
                    {p.title}
                  </h3>
                  <p className="mt-1 font-mono text-[11px] text-[#2563EB]">/halaman/{p.slug}</p>
                  {p.summary && (
                    <p className="mt-2 text-xs text-[#475569] leading-relaxed line-clamp-3">{p.summary}</p>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-200/60 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setPreviewPage(p)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#102B52] hover:text-[#2563EB] cursor-pointer"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>Pratinjau</span>
                  </button>

                  <div className="inline-flex items-center gap-1">
                    {isPrincipal && wf === 'review' && (
                      <button
                        type="button"
                        onClick={() => onChangeWorkflow(p.id, 'approved')}
                        className="rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white text-[11px] font-semibold px-2 py-1 cursor-pointer"
                      >
                        Setujui
                      </button>
                    )}
                    {canEdit && wf === 'approved' && (
                      <button
                        type="button"
                        onClick={() => onChangeWorkflow(p.id, 'published')}
                        className="rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[11px] font-semibold px-2 py-1 cursor-pointer"
                      >
                        Terbitkan
                      </button>
                    )}
                    {canEdit && (
                      <button
                        type="button"
                        aria-label={`Edit ${p.title}`}
                        onClick={() => openEdit(p)}
                        className="p-1.5 rounded-lg text-[#475569] hover:text-[#2563EB] hover:bg-blue-50 cursor-pointer"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                    )}
                    {canDelete && (
                      <button
                        type="button"
                        aria-label={`Hapus ${p.title}`}
                        onClick={() => setConfirmDeleteId(p.id)}
                        className="p-1.5 rounded-lg text-[#475569] hover:text-red-700 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E3B]/55 backdrop-blur-sm p-4 overflow-y-auto"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="animate-modal-in glass-modal w-full max-w-3xl rounded-2xl max-h-[92vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200/80">
              <h3 className="font-editorial text-xl font-semibold text-[#102B52]">
                {editingId ? 'Sunting Halaman Website' : 'Buat Halaman Website Baru'}
              </h3>
              <button
                type="button"
                aria-label="Tutup modal"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                <div className="sm:col-span-6">
                  <label className="block text-xs font-semibold text-[#334155] mb-1.5">Judul Halaman *</label>
                  <input
                    type="text"
                    required
                    value={form.title}
                    onChange={(e) =>
                      setForm({ ...form, title: e.target.value, slug: slugify(e.target.value) })
                    }
                    placeholder="Misal: Program Tahfidz Unggulan"
                    className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label className="block text-xs font-semibold text-[#334155] mb-1.5">Slug URL</label>
                  <input
                    type="text"
                    value={form.slug}
                    onChange={(e) => setForm({ ...form, slug: slugify(e.target.value) })}
                    placeholder="program-tahfidz"
                    className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm font-mono"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#334155] mb-1.5">Urutan</label>
                  <input
                    type="number"
                    min={1}
                    max={999}
                    value={form.sort_order}
                    onChange={(e) => setForm({ ...form, sort_order: Number(e.target.value) || 1 })}
                    className="glass-input w-full rounded-xl px-3 py-2.5 text-sm tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1.5">Ringkasan Halaman</label>
                <input
                  type="text"
                  value={form.summary}
                  onChange={(e) => setForm({ ...form, summary: e.target.value })}
                  placeholder="Deskripsi singkat yang muncul pada kartu portal publik..."
                  className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>

              <ImageSourceInput
                label="Gambar Sampul (Opsional)"
                value={form.image_url}
                onChange={(url) => setForm({ ...form, image_url: url })}
                folder="news"
                previewAspect="aspect-[16/9]"
              />

              <RichTextField
                label="Konten Halaman *"
                value={form.content}
                onChange={(val) => setForm({ ...form, content: val })}
                rows={8}
                required
                placeholder="Gunakan toolbar di atas untuk subjudul, daftar, kutipan, dan tautan..."
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-200/70">
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1.5">SEO Title</label>
                  <input
                    type="text"
                    value={form.seo_title}
                    onChange={(e) => setForm({ ...form, seo_title: e.target.value })}
                    placeholder="Judul untuk mesin pencari"
                    className="glass-input w-full rounded-xl px-3.5 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1.5">Meta Description</label>
                  <input
                    type="text"
                    value={form.meta_description}
                    onChange={(e) => setForm({ ...form, meta_description: e.target.value })}
                    placeholder="Deskripsi singkat SEO (maks 320 karakter)"
                    className="glass-input w-full rounded-xl px-3.5 py-2 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1.5">Status Publikasi</label>
                <select
                  value={form.workflow_status || 'draft'}
                  onChange={(e) => {
                    const wf = e.target.value as WorkflowStatus;
                    setForm({ ...form, workflow_status: wf, is_published: wf === 'published' });
                  }}
                  className="glass-input w-full sm:w-64 rounded-xl px-3.5 py-2.5 text-sm"
                >
                  <option value="draft">Draf</option>
                  <option value="review">Ajukan Review</option>
                  {canEdit && <option value="approved">Disetujui</option>}
                  {canEdit && <option value="published">Terbitkan di Portal Publik</option>}
                </select>
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">{error}</div>
              )}

              <div className="pt-4 border-t border-slate-200/80 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl text-sm font-medium text-[#475569] hover:bg-slate-100 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#6941C6] text-white text-sm font-medium disabled:opacity-60 cursor-pointer"
                >
                  {busy ? 'Menyimpan...' : 'Simpan Halaman'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {previewPage && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E3B]/60 backdrop-blur-sm p-4 overflow-y-auto"
          onClick={() => setPreviewPage(null)}
        >
          <div
            className="animate-modal-in glass-modal w-full max-w-2xl rounded-2xl max-h-[90vh] overflow-y-auto p-6 sm:p-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#2563EB]">
                  Pratinjau Halaman Publik
                </p>
                <h3 className="mt-1 font-editorial text-2xl font-bold text-[#102B52]">
                  {previewPage.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewPage(null)}
                className="p-1.5 rounded-lg text-[#64748B] hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-5">
              <SafeRichText content={previewPage.content} />
            </div>
          </div>
        </div>
      )}

      {confirmDeleteId && (
        <ConfirmDeleteDialog
          title="Hapus Halaman Website?"
          message="Halaman ini akan dihapus permanen dari portal publik."
          busy={busy}
          onCancel={() => setConfirmDeleteId(null)}
          onConfirm={async () => {
            setBusy(true);
            try {
              await onDelete(confirmDeleteId);
              setConfirmDeleteId(null);
            } finally {
              setBusy(false);
            }
          }}
        />
      )}
    </div>
  );
}

// =============================================================================
// 3. DOCUMENTS MANAGER
// =============================================================================

interface DocumentsManagerProps {
  documents: DocumentItem[];
  canEdit: boolean;
  onSave: (item: Omit<DocumentItem, 'id'> & { id?: string }) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

const EMPTY_DOC: Omit<DocumentItem, 'id'> = {
  title: '',
  category: 'Surat Edaran',
  description: '',
  file_url: 'https://',
  file_size_label: '',
  published_at: new Date().toISOString().slice(0, 10),
  is_published: true,
};

const DOC_CATEGORIES: DocumentCategory[] = [
  'Surat Edaran',
  'Kalender Akademik',
  'Formulir',
  'Panduan',
  'Kurikulum',
  'Lainnya',
];

export function DocumentsManager({ documents, canEdit, onSave, onDelete }: DocumentsManagerProps) {
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | DocumentCategory>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Omit<DocumentItem, 'id'>>(EMPTY_DOC);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return documents
      .filter((d) => (categoryFilter === 'all' ? true : d.category === categoryFilter))
      .filter((d) => (!q ? true : d.title.toLowerCase().includes(q) || d.description.toLowerCase().includes(q)));
  }, [documents, query, categoryFilter]);

  function openCreate() {
    setEditingId(null);
    setForm({ ...EMPTY_DOC, published_at: new Date().toISOString().slice(0, 10) });
    setError(null);
    setModalOpen(true);
  }

  function openEdit(item: DocumentItem) {
    setEditingId(item.id);
    setForm({
      title: item.title,
      category: item.category,
      description: item.description,
      file_url: item.file_url,
      file_size_label: item.file_size_label,
      published_at: item.published_at,
      is_published: item.is_published,
    });
    setError(null);
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!form.title.trim()) {
      setError('Judul dokumen wajib diisi.');
      return;
    }
    if (!isValidHttpOrRelativeUrl(form.file_url)) {
      setError('URL file dokumen wajib diawali https://, http://, atau /.');
      return;
    }
    setBusy(true);
    try {
      await onSave({
        ...form,
        id: editingId || undefined,
        title: form.title.trim(),
        description: form.description.trim(),
        file_url: form.file_url.trim(),
        file_size_label: form.file_size_label.trim(),
      });
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan dokumen.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="font-editorial text-2xl font-semibold text-[#102B52] tracking-tight">
            Dokumen Download
          </h2>
          <p className="text-sm text-[#475569] mt-0.5">
            Bagikan surat edaran, kalender akademik, formulir, kurikulum, dan panduan resmi madrasah melalui tautan cloud aman (Google Drive / PDF).
          </p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#06B6D4] hover:from-[#1D4ED8] hover:to-[#0891B2] text-white text-sm font-medium px-4 py-2.5 shadow-[0_8px_20px_rgba(6,182,212,0.28)] transition-all cursor-pointer self-start sm:self-auto"
          >
            <Plus className="h-4 w-4 text-white" />
            <span>Tambah Dokumen</span>
          </button>
        )}
      </div>

      <div className="glass-card rounded-2xl p-3 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <select
          aria-label="Filter kategori dokumen"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value as 'all' | DocumentCategory)}
          className="glass-input rounded-xl px-3 py-2 text-xs font-medium self-start"
        >
          <option value="all">Semua Kategori</option>
          {DOC_CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>

        <div className="relative w-full md:w-72">
          <Search className="h-4 w-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari dokumen..."
            className="glass-input w-full rounded-xl pl-9 pr-3.5 py-2 text-sm"
          />
        </div>
      </div>

      <div className="glass-panel rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[700px]">
            <thead>
              <tr className="border-b border-slate-200/70 bg-white/50 text-xs font-semibold text-[#475569]">
                <th className="py-3.5 px-4">Dokumen</th>
                <th className="py-3.5 px-4">Kategori</th>
                <th className="py-3.5 px-4">Tanggal</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/50 text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-14 text-center text-[#64748B]">
                    Belum ada dokumen yang tersedia.
                  </td>
                </tr>
              ) : (
                filtered.map((docItem) => (
                  <tr key={docItem.id} className="hover:bg-white/60 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="flex items-start gap-3">
                        <div className="h-9 w-9 rounded-xl bg-blue-50 border border-blue-200/70 text-[#2563EB] flex items-center justify-center shrink-0">
                          <FileDown className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-[#0F172A]">{docItem.title}</p>
                          <a
                            href={sanitizeUrl(docItem.file_url)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-mono text-[#2563EB] hover:underline mt-0.5"
                          >
                            <span className="truncate max-w-[260px]">
                              {docItem.file_size_label ? `${docItem.file_size_label} · ` : ''}Buka tautan file
                            </span>
                            <ExternalLink className="h-3 w-3 shrink-0" />
                          </a>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs font-semibold text-[#102B52]">{docItem.category}</td>
                    <td className="py-3.5 px-4 text-xs text-[#475569] tabular-nums whitespace-nowrap">
                      {formatDateId(docItem.published_at)}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-semibold">
                      <span className={docItem.is_published ? 'text-[#2563EB]' : 'text-[#64748B]'}>
                        {docItem.is_published ? 'Tampil' : 'Draf'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      {canEdit ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            aria-label={`Edit ${docItem.title}`}
                            onClick={() => openEdit(docItem)}
                            className="p-2 rounded-lg text-[#475569] hover:text-[#2563EB] hover:bg-blue-50 cursor-pointer"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Hapus ${docItem.title}`}
                            onClick={() => setConfirmDeleteId(docItem.id)}
                            className="p-2 rounded-lg text-[#475569] hover:text-red-700 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-[#64748B]">Baca saja</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E3B]/55 backdrop-blur-sm p-4"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="animate-modal-in glass-modal w-full max-w-xl rounded-2xl max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200/80">
              <h3 className="font-editorial text-xl font-semibold text-[#102B52]">
                {editingId ? 'Edit Dokumen' : 'Tambah Dokumen Download'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-[#64748B] hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1.5">Judul Dokumen *</label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="Misal: Kalender Akademik 2026/2027 (PDF)"
                  className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1.5">Kategori</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value as DocumentCategory })}
                    className="glass-input w-full rounded-xl px-3 py-2.5 text-sm"
                  >
                    {DOC_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1.5">Ukuran File</label>
                  <input
                    type="text"
                    value={form.file_size_label}
                    onChange={(e) => setForm({ ...form, file_size_label: e.target.value })}
                    placeholder="PDF · 1,2 MB"
                    className="glass-input w-full rounded-xl px-3 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1.5">Tanggal</label>
                  <input
                    type="date"
                    value={form.published_at}
                    onChange={(e) => setForm({ ...form, published_at: e.target.value })}
                    className="glass-input w-full rounded-xl px-3 py-2.5 text-sm tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1.5">URL File (Drive / HTTPS) *</label>
                <input
                  type="text"
                  required
                  value={form.file_url}
                  onChange={(e) => setForm({ ...form, file_url: e.target.value })}
                  placeholder="https://drive.google.com/file/d/..."
                  className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1.5">Deskripsi</label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>

              <label className="inline-flex items-center gap-2.5 text-sm text-[#0F172A] cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.is_published}
                  onChange={(e) => setForm({ ...form, is_published: e.target.checked })}
                  className="h-4 w-4 rounded accent-[#2563EB]"
                />
                <span>Tampilkan di portal publik</span>
              </label>

              {error && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">{error}</div>
              )}

              <div className="pt-4 border-t border-slate-200/80 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl text-sm font-medium text-[#475569] hover:bg-slate-100 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-medium disabled:opacity-60 cursor-pointer"
                >
                  {busy ? 'Menyimpan...' : 'Simpan Dokumen'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {confirmDeleteId && (
        <ConfirmDeleteDialog
          title="Hapus Dokumen?"
          message="Tautan dokumen ini akan dihapus dari halaman download publik."
          busy={busy}
          onCancel={() => setConfirmDeleteId(null)}
          onConfirm={async () => {
            setBusy(true);
            try {
              await onDelete(confirmDeleteId);
              setConfirmDeleteId(null);
            } finally {
              setBusy(false);
            }
          }}
        />
      )}
    </div>
  );
}

// =============================================================================
// 4. SPMB INFO MANAGER
// =============================================================================

interface SpmbManagerProps {
  spmb: SpmbInfo;
  canEdit: boolean;
  onSave: (info: SpmbInfo) => Promise<void>;
}

export function SpmbManager({ spmb, canEdit, onSave }: SpmbManagerProps) {
  const [draft, setDraft] = useState<SpmbInfo>(spmb);
  const [reqText, setReqText] = useState((spmb.requirements || []).join('\n'));
  const [scheduleText, setScheduleText] = useState((spmb.schedule_items || []).join('\n'));
  const [flowText, setFlowText] = useState((spmb.flow_steps || []).join('\n'));
  const [busy, setBusy] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(null);

  useEffect(() => {
    setDraft(spmb);
    setReqText((spmb.requirements || []).join('\n'));
    setScheduleText((spmb.schedule_items || []).join('\n'));
    setFlowText((spmb.flow_steps || []).join('\n'));
  }, [spmb]);

  useEffect(() => {
    setNaturalSize(null);
  }, [draft.banner_url]);

  const bannerFit: SpmbBannerFit = draft.banner_fit || 'auto';
  const bannerLayout: SpmbBannerLayout = draft.banner_layout || 'balanced';
  const bannerWidthPct =
    typeof draft.banner_width_pct === 'number' ? draft.banner_width_pct : 100;
  const bannerMaxHeight =
    typeof draft.banner_max_height === 'number' ? draft.banner_max_height : 0;
  const sectionBgOpacity =
    typeof draft.section_bg_opacity === 'number' ? draft.section_bg_opacity : 100;
  const isLightPreview = sectionBgOpacity < 45;
  const previewBgAlpha = sectionBgOpacity / 100;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canEdit) return;
    setError(null);
    setSavedNotice(false);
    if (draft.registration_url.trim() && !isValidHttpOrRelativeUrl(draft.registration_url)) {
      setError('Tautan pendaftaran SPMB harus diawali https://, http://, atau /.');
      return;
    }
    if (draft.banner_url.trim() && !isValidImageRef(draft.banner_url)) {
      setError('URL banner SPMB tidak valid.');
      return;
    }
    setBusy(true);
    try {
      await onSave({
        ...draft,
        requirements: reqText.split('\n').map((s) => s.trim()).filter(Boolean),
        schedule_items: scheduleText.split('\n').map((s) => s.trim()).filter(Boolean),
        flow_steps: flowText.split('\n').map((s) => s.trim()).filter(Boolean),
      });
      setSavedNotice(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan informasi SPMB.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="font-editorial text-2xl font-semibold text-[#102B52] tracking-tight">
            Informasi SPMB / PPDB
          </h2>
          <p className="text-sm text-[#475569] mt-0.5">
            Atur banner, persyaratan, jadwal, alur pendaftaran, serta tautan ke aplikasi pendaftaran SPMB resmi.
          </p>
        </div>
        {canEdit && (
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#102B52] text-white text-sm font-semibold px-5 py-2.5 shadow-[0_8px_20px_rgba(16,43,82,0.24)] disabled:opacity-60 cursor-pointer self-start sm:self-auto"
          >
            <Save className="h-4 w-4 text-[#F2DFAD]" />
            <span>{busy ? 'Menyimpan...' : 'Simpan Info SPMB'}</span>
          </button>
        )}
      </div>

      {savedNotice && (
        <div className="glass-card rounded-xl border border-blue-200 px-4 py-3 text-xs font-medium text-[#1D4ED8] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4" />
          <span>Informasi SPMB berhasil diperbarui dan disinkronkan ke portal publik.</span>
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-800">
          {error}
        </div>
      )}

      <div className="glass-panel rounded-2xl p-6 space-y-5">
        <label className="inline-flex items-center gap-3 text-sm font-semibold text-[#102B52] cursor-pointer">
          <input
            type="checkbox"
            disabled={!canEdit}
            checked={draft.is_active}
            onChange={(e) => setDraft({ ...draft, is_active: e.target.checked })}
            className="h-4 w-4 rounded accent-[#2563EB]"
          />
          <span>Tampilkan bagian Informasi SPMB pada Portal Publik</span>
        </label>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-[#334155] mb-1.5">Judul Informasi SPMB</label>
            <input
              type="text"
              disabled={!canEdit}
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#334155] mb-1.5">Tahun Ajaran</label>
            <input
              type="text"
              disabled={!canEdit}
              value={draft.academic_year}
              onChange={(e) => setDraft({ ...draft, academic_year: e.target.value })}
              placeholder="2026/2027"
              className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#334155] mb-1.5">Subjudul Singkat</label>
          <input
            type="text"
            disabled={!canEdit}
            value={draft.subtitle}
            onChange={(e) => setDraft({ ...draft, subtitle: e.target.value })}
            className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
          />
        </div>

        <ImageSourceInput
          label="Banner SPMB (Opsional)"
          value={draft.banner_url}
          onChange={(url) => setDraft({ ...draft, banner_url: url })}
          folder="profile"
          previewAspect="aspect-[16/9]"
        />

        {/* Pengaturan Background Transparan & Ukuran Banner */}
        <div className="rounded-2xl border border-[#CBD5E1]/80 bg-white/65 p-4 sm:p-5 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#102B52]">
                Pengaturan Background Transparan &amp; Ukuran Banner
              </h3>
              <p className="text-xs text-[#64748B] mt-0.5">
                Atur transparansi latar, serta sesuaikan lebar dan tinggi banner agar gambar tidak terpotong.
              </p>
            </div>
            {canEdit && (
              <button
                type="button"
                onClick={() =>
                  setDraft({
                    ...draft,
                    banner_fit: 'auto',
                    banner_width_pct: 100,
                    banner_max_height: 0,
                    banner_layout: 'balanced',
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#102B52] hover:bg-[#F1F5F9] transition-colors cursor-pointer self-start sm:self-auto shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Sesuaikan Ukuran Asli</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Transparansi Latar & Bingkai */}
            <div className="space-y-4">
              <label className="flex items-start gap-3 text-xs sm:text-sm font-semibold text-[#102B52] cursor-pointer rounded-xl border border-[#E2E8F0] bg-white/80 p-3">
                <input
                  type="checkbox"
                  disabled={!canEdit}
                  checked={Boolean(draft.banner_transparent_bg)}
                  onChange={(e) =>
                    setDraft({ ...draft, banner_transparent_bg: e.target.checked })
                  }
                  className="mt-0.5 h-4 w-4 rounded accent-[#2563EB] shrink-0"
                />
                <span>
                  Background bingkai banner transparan
                  <span className="block text-[11px] font-normal text-[#64748B] mt-0.5">
                    Menghilangkan kotak navy, garis tepi, dan bayangan di belakang gambar banner.
                  </span>
                </span>
              </label>

              <div className="rounded-xl border border-[#E2E8F0] bg-white/80 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-[#334155]">
                    Opasitas Latar Bagian SPMB
                  </label>
                  <span className="font-mono text-xs font-bold text-[#102B52] bg-[#EFF6FF] px-2 py-0.5 rounded-md">
                    {sectionBgOpacity}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  disabled={!canEdit}
                  value={sectionBgOpacity}
                  onChange={(e) =>
                    setDraft({ ...draft, section_bg_opacity: Number(e.target.value) })
                  }
                  className="w-full accent-[#2563EB] cursor-pointer disabled:opacity-50"
                />
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { label: 'Transparan (0%)', val: 0 },
                    { label: 'Semi Kaca (65%)', val: 65 },
                    { label: 'Penuh (100%)', val: 100 },
                  ].map((preset) => (
                    <button
                      key={preset.val}
                      type="button"
                      disabled={!canEdit}
                      onClick={() => setDraft({ ...draft, section_bg_opacity: preset.val })}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold border transition-colors cursor-pointer ${
                        sectionBgOpacity === preset.val
                          ? 'bg-[#102B52] text-white border-[#102B52]'
                          : 'bg-white text-[#475569] border-[#CBD5E1] hover:border-[#2563EB]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-[#64748B]">
                  {isLightPreview
                    ? 'Mode teks gelap otomatis aktif agar tetap terbaca jelas di atas latar transparan.'
                    : 'Geser ke 0% untuk latar sepenuhnya transparan mengikuti background halaman.'}
                </p>
              </div>
            </div>

            {/* Ukuran, Mode Fit & Proporsi Kolom */}
            <div className="space-y-4">
              <div className="rounded-xl border border-[#E2E8F0] bg-white/80 p-3.5 space-y-2.5">
                <label className="block text-xs font-semibold text-[#334155]">
                  Penyesuaian Gambar Banner
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { key: 'auto', label: 'Sesuai Asli' },
                      { key: 'contain', label: 'Utuh Bingkai' },
                      { key: 'cover', label: 'Penuh / Crop' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      disabled={!canEdit}
                      onClick={() => setDraft({ ...draft, banner_fit: opt.key })}
                      className={`rounded-lg px-2 py-2 text-[11px] font-semibold border transition-colors cursor-pointer ${
                        bannerFit === opt.key
                          ? 'bg-[#2563EB] text-white border-[#2563EB]'
                          : 'bg-white text-[#475569] border-[#CBD5E1] hover:border-[#2563EB]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <label className="block text-xs font-semibold text-[#334155] pt-1">
                  Proporsi Kolom (Teks : Banner)
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { key: 'compact', label: '7 : 5' },
                      { key: 'balanced', label: '6 : 6' },
                      { key: 'wide', label: '5 : 7 Lebar' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      disabled={!canEdit}
                      onClick={() => setDraft({ ...draft, banner_layout: opt.key })}
                      className={`rounded-lg px-2 py-2 text-[11px] font-semibold border transition-colors cursor-pointer ${
                        bannerLayout === opt.key
                          ? 'bg-[#102B52] text-white border-[#102B52]'
                          : 'bg-white text-[#475569] border-[#CBD5E1] hover:border-[#2563EB]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-[#E2E8F0] bg-white/80 p-3.5 space-y-3">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="text-xs font-semibold text-[#334155]">
                      Lebar Banner
                    </label>
                    <span className="font-mono text-xs font-bold text-[#102B52]">
                      {bannerWidthPct}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={40}
                    max={100}
                    step={5}
                    disabled={!canEdit}
                    value={bannerWidthPct}
                    onChange={(e) =>
                      setDraft({ ...draft, banner_width_pct: Number(e.target.value) })
                    }
                    className="w-full accent-[#2563EB] cursor-pointer disabled:opacity-50"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="text-xs font-semibold text-[#334155]">
                      Tinggi Maksimal Banner
                    </label>
                    <span className="font-mono text-xs font-bold text-[#102B52]">
                      {bannerMaxHeight === 0 ? 'Otomatis' : `${bannerMaxHeight} px`}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={900}
                    step={20}
                    disabled={!canEdit}
                    value={bannerMaxHeight}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setDraft({
                        ...draft,
                        banner_max_height: val > 0 && val < 180 ? 180 : val,
                      });
                    }}
                    className="w-full accent-[#2563EB] cursor-pointer disabled:opacity-50"
                  />
                  <p className="text-[11px] text-[#64748B] mt-1">
                    Geser ke paling kiri (0 / Otomatis) agar tinggi menyesuaikan proporsi asli gambar.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Pratinjau Langsung */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#334155]">
                Pratinjau Tampilan SPMB
              </span>
              {naturalSize && (
                <span className="font-mono text-[11px] text-[#475569] bg-white px-2 py-0.5 rounded-md border border-[#CBD5E1]">
                  Ukuran asli gambar: {naturalSize.w} × {naturalSize.h} px
                </span>
              )}
            </div>
            <div
              className="rounded-2xl overflow-hidden border border-[#CBD5E1]"
              style={{
                backgroundImage:
                  'linear-gradient(45deg, #e2e8f0 25%, transparent 25%), linear-gradient(-45deg, #e2e8f0 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #e2e8f0 75%), linear-gradient(-45deg, transparent 75%, #e2e8f0 75%)',
                backgroundSize: '16px 16px',
                backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
                backgroundColor: '#f8fafc',
              }}
            >
              <div
                className="p-5 sm:p-6 transition-all"
                style={{
                  background:
                    sectionBgOpacity === 0
                      ? 'transparent'
                      : `linear-gradient(135deg, rgba(11, 30, 59, ${previewBgAlpha}) 0%, rgba(16, 43, 82, ${previewBgAlpha}) 50%, rgba(22, 59, 112, ${previewBgAlpha}) 100%)`,
                }}
              >
                <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
                  <div
                    className={
                      bannerLayout === 'wide'
                        ? 'md:col-span-5'
                        : bannerLayout === 'compact'
                        ? 'md:col-span-7'
                        : 'md:col-span-6'
                    }
                  >
                    <span
                      className={`inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-semibold border ${
                        isLightPreview
                          ? 'border-[#102B52]/20 bg-[#102B52]/10 text-[#102B52]'
                          : 'border-[#D6AE54]/40 bg-[#D6AE54]/15 text-[#F2DFAD]'
                      }`}
                    >
                      SPMB / PPDB {draft.academic_year || '2026/2027'}
                    </span>
                    <p
                      className={`mt-2 font-editorial text-lg font-bold leading-snug ${
                        isLightPreview ? 'text-[#102B52]' : 'text-white'
                      }`}
                    >
                      {draft.title || 'Informasi SPMB / PPDB MTsN 2 Kota Tangerang'}
                    </p>
                    <p
                      className={`mt-1 text-xs line-clamp-2 ${
                        isLightPreview ? 'text-[#334155]' : 'text-[#BAE6FD]'
                      }`}
                    >
                      {draft.subtitle || 'Panduan lengkap syarat, jadwal, dan tautan pendaftaran.'}
                    </p>
                    <span className="mt-3 inline-flex rounded-lg bg-[#D6AE54] px-3 py-1.5 text-[11px] font-bold text-[#0B1E3B]">
                      Daftar Sekarang
                    </span>
                  </div>
                  <div
                    className={
                      bannerLayout === 'wide'
                        ? 'md:col-span-7'
                        : bannerLayout === 'compact'
                        ? 'md:col-span-5'
                        : 'md:col-span-6'
                    }
                  >
                    {draft.banner_url ? (
                      <div
                        className={`mx-auto md:ml-auto overflow-hidden rounded-xl transition-all ${
                          draft.banner_transparent_bg
                            ? 'bg-transparent border-0 shadow-none'
                            : isLightPreview
                            ? 'bg-white border border-[#CBD5E1] shadow-md'
                            : 'bg-[#0B1E3B] border border-white/20 shadow-xl'
                        } ${bannerFit === 'cover' || bannerFit === 'contain' ? 'aspect-[16/10]' : ''}`}
                        style={{
                          width: `${bannerWidthPct}%`,
                          ...(bannerMaxHeight > 0 && (bannerFit === 'cover' || bannerFit === 'contain')
                            ? { height: `${Math.min(bannerMaxHeight, 320)}px`, aspectRatio: 'auto' }
                            : {}),
                        }}
                      >
                        <SafeImage
                          src={draft.banner_url}
                          alt={draft.title || 'Pratinjau banner SPMB'}
                          onLoad={(e) => {
                            const img = e.currentTarget;
                            if (img.naturalWidth && img.naturalHeight) {
                              setNaturalSize({ w: img.naturalWidth, h: img.naturalHeight });
                            }
                          }}
                          className={`w-full block ${
                            bannerFit === 'cover'
                              ? 'h-full object-cover'
                              : bannerFit === 'contain'
                              ? 'h-full object-contain'
                              : 'h-auto object-contain'
                          }`}
                          style={
                            bannerFit === 'auto' && bannerMaxHeight > 0
                              ? { maxHeight: `${Math.min(bannerMaxHeight, 320)}px` }
                              : undefined
                          }
                          fallbackTitle={draft.title || 'Banner SPMB'}
                        />
                      </div>
                    ) : (
                      <div
                        className={`mx-auto rounded-xl border border-dashed p-6 text-center text-xs ${
                          isLightPreview
                            ? 'border-[#94A3B8] text-[#475569]'
                            : 'border-white/30 text-white/70'
                        }`}
                      >
                        Pilih atau unggah gambar banner di atas untuk melihat pratinjau.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#334155] mb-1.5">Penjelasan Umum</label>
          <textarea
            rows={3}
            disabled={!canEdit}
            value={draft.overview}
            onChange={(e) => setDraft({ ...draft, overview: e.target.value })}
            className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#334155] mb-1.5">
              Persyaratan (1 baris per poin)
            </label>
            <textarea
              rows={6}
              disabled={!canEdit}
              value={reqText}
              onChange={(e) => setReqText(e.target.value)}
              placeholder={'Fotokopi akta kelahiran\nPas foto 3x4 (2 lembar)\nRapor kelas 5–6'}
              className="glass-input w-full rounded-xl px-3.5 py-2.5 text-xs leading-relaxed"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#334155] mb-1.5">
              Jadwal Pelaksanaan (1 baris per tahap)
            </label>
            <textarea
              rows={6}
              disabled={!canEdit}
              value={scheduleText}
              onChange={(e) => setScheduleText(e.target.value)}
              placeholder={'Pendaftaran: 1–15 Mei\nVerifikasi: 16–20 Mei\nPengumuman: 25 Mei'}
              className="glass-input w-full rounded-xl px-3.5 py-2.5 text-xs leading-relaxed"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#334155] mb-1.5">
              Alur Pendaftaran (1 baris per langkah)
            </label>
            <textarea
              rows={6}
              disabled={!canEdit}
              value={flowText}
              onChange={(e) => setFlowText(e.target.value)}
              placeholder={'Buka link pendaftaran\nIsi formulir biodata\nUnggah dokumen & cetak bukti'}
              className="glass-input w-full rounded-xl px-3.5 py-2.5 text-xs leading-relaxed"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#334155] mb-1.5">
              Tautan Sistem Pendaftaran SPMB Eksternal
            </label>
            <input
              type="text"
              disabled={!canEdit}
              value={draft.registration_url}
              onChange={(e) => setDraft({ ...draft, registration_url: e.target.value })}
              placeholder="https://spmb.mtsn2kotatangerang.sch.id"
              className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#334155] mb-1.5">
              Kontak Panitia SPMB
            </label>
            <input
              type="text"
              disabled={!canEdit}
              value={draft.contact_info}
              onChange={(e) => setDraft({ ...draft, contact_info: e.target.value })}
              placeholder="Panitia SPMB · 0812-xxxx-xxxx"
              className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#334155] mb-1.5">Catatan / Pengumuman SPMB</label>
          <textarea
            rows={2}
            disabled={!canEdit}
            value={draft.announcement_note}
            onChange={(e) => setDraft({ ...draft, announcement_note: e.target.value })}
            className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
          />
        </div>
      </div>
    </form>
  );
}

// =============================================================================
// 5. MEDIA LIBRARY MANAGER (REAL FIRESTORE media_assets)
// =============================================================================

interface MediaLibraryManagerProps {
  assets: MediaAssetItem[];
  canUpload: boolean;
  canDelete: boolean;
  onRefresh: () => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export function MediaLibraryManager({
  assets,
  canUpload,
  canDelete,
  onRefresh,
  onDelete,
}: MediaLibraryManagerProps) {
  const [folder, setFolder] = useState<'all' | 'gallery' | 'news' | 'profile'>('all');
  const [query, setQuery] = useState('');
  const [uploadFolder, setUploadFolder] = useState<'gallery' | 'news' | 'profile'>('gallery');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return assets
      .filter((a) => (folder === 'all' ? true : a.folder === folder))
      .filter((a) => (!q ? true : a.file_name.toLowerCase().includes(q) || a.id.toLowerCase().includes(q)));
  }, [assets, folder, query]);

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      await uploadImageAsset(file, uploadFolder, 1280);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengunggah gambar.');
    } finally {
      setUploading(false);
    }
  }

  function handleCopyUri(id: string) {
    const uri = `media://${id}`;
    navigator.clipboard?.writeText(uri).catch(() => {});
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="font-editorial text-2xl font-semibold text-[#102B52] tracking-tight">
            Media Library
          </h2>
          <p className="text-sm text-[#475569] mt-0.5">
            Kelola seluruh gambar yang telah diunggah ke Firestore. Salin kode <code className="font-mono text-xs bg-white/80 px-1.5 py-0.5 rounded">media://...</code> untuk dipakai ulang di berita, halaman, atau profil.
          </p>
        </div>

        {canUpload && (
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <select
              aria-label="Folder tujuan unggahan"
              value={uploadFolder}
              onChange={(e) => setUploadFolder(e.target.value as 'gallery' | 'news' | 'profile')}
              className="glass-input rounded-xl px-3 py-2 text-xs font-medium"
            >
              <option value="gallery">Folder Galeri</option>
              <option value="news">Folder Berita</option>
              <option value="profile">Folder Profil</option>
            </select>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={handleUpload}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#6941C6] text-white text-sm font-medium px-4 py-2.5 shadow-[0_8px_20px_rgba(37,99,235,0.24)] disabled:opacity-60 cursor-pointer"
            >
              <Upload className="h-4 w-4 text-[#F2DFAD]" />
              <span>{uploading ? 'Mengunggah...' : 'Unggah Gambar'}</span>
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-800">{error}</div>
      )}

      <div className="glass-card rounded-2xl p-3 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['all', 'gallery', 'news', 'profile'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFolder(f)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                folder === f
                  ? 'bg-[#102B52] text-white shadow-sm'
                  : 'text-[#475569] hover:bg-white/70 hover:text-[#102B52]'
              }`}
            >
              <FolderOpen className="h-3.5 w-3.5" />
              <span>{f === 'all' ? 'Semua' : f === 'gallery' ? 'Galeri' : f === 'news' ? 'Berita' : 'Profil'}</span>
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="h-4 w-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari nama file..."
            className="glass-input w-full rounded-xl pl-9 pr-3.5 py-2 text-sm"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="glass-panel rounded-2xl p-12 text-center text-sm text-[#64748B]">
          Belum ada aset gambar pada folder ini.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filtered.map((asset) => (
            <div key={asset.id} className="glass-card glass-card-hover rounded-2xl overflow-hidden flex flex-col">
              <div className="aspect-[16/10] bg-slate-100/80 overflow-hidden relative">
                {asset.data_url ? (
                  <img
                    src={asset.data_url}
                    alt={asset.file_name}
                    className="h-full w-full object-cover"
                    loading="lazy"
                  />
                ) : (
                  <div className="h-full w-full flex items-center justify-center text-xs text-[#64748B]">
                    <FileText className="h-6 w-6" />
                  </div>
                )}
              </div>
              <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-[#102B52] truncate" title={asset.file_name}>
                    {asset.file_name}
                  </p>
                  <p className="text-[11px] text-[#64748B] mt-0.5 tabular-nums">
                    {asset.folder} · {formatBytesKb(asset.size_bytes)}
                  </p>
                </div>
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/60">
                  <button
                    type="button"
                    onClick={() => handleCopyUri(asset.id)}
                    className="inline-flex items-center gap-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-[#2563EB] text-[11px] font-semibold px-2.5 py-1.5 transition-colors cursor-pointer"
                  >
                    {copiedId === asset.id ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    <span>{copiedId === asset.id ? 'Disalin' : 'Salin URI'}</span>
                  </button>
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(asset.id)}
                      aria-label={`Hapus ${asset.file_name}`}
                      className="p-1.5 rounded-lg text-[#64748B] hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {confirmDeleteId && (
        <ConfirmDeleteDialog
          title="Hapus Aset Media?"
          message="Pastikan gambar ini tidak sedang digunakan oleh berita, galeri, atau profil madrasah."
          busy={busy}
          onCancel={() => setConfirmDeleteId(null)}
          onConfirm={async () => {
            setBusy(true);
            try {
              await onDelete(confirmDeleteId);
              setConfirmDeleteId(null);
            } finally {
              setBusy(false);
            }
          }}
        />
      )}
    </div>
  );
}
