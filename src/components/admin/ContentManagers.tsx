import { useEffect, useMemo, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Award,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  Globe,
  Image as ImageIcon,
  LayoutTemplate,
  Link2,
  Mail,
  MailOpen,
  MapPin,
  Minus,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Search,
  Send,
  Sparkles,
  Trash2,
  Type,
  Users,
  X,
} from 'lucide-react';
import type {
  ActivityLog,
  AdminRole,
  AgendaCategory,
  AgendaEvent,
  AgendaEventStatus,
  ContactMessage,
  GalleryCategory,
  GalleryItem,
  GalleryMediaType,
  NewsCategory,
  NewsPost,
  SchoolProfile,
  WorkflowStatus,
} from '../../types/cms';
import {
  ROLE_LABELS,
  WORKFLOW_CLASSES,
  WORKFLOW_LABELS,
  downloadCsv,
  extractYouTubeEmbedUrl,
  formatDateId,
  isValidHttpOrRelativeUrl,
  isValidImageRef,
  slugify,
} from '../../lib/utils';
import { PROFILE_COPY_DEFAULTS } from '../../lib/seedData';
import {
  DEFAULT_BODY_FONT,
  DEFAULT_HERO_CONTENT_WIDTH,
  DEFAULT_HERO_FONT,
  DEFAULT_HERO_LAYOUT,
  DEFAULT_HERO_LETTER_SPACING,
  DEFAULT_HERO_LINE_HEIGHT,
  DEFAULT_HERO_SHOW_HIGHLIGHTS,
  DEFAULT_HERO_SHOW_STATS,
  DEFAULT_HERO_SUBTITLE_SCALE,
  DEFAULT_HERO_TEXT_ALIGN,
  DEFAULT_HERO_TITLE_SCALE,
  DEFAULT_PORTAL_HEADING_ALIGN,
  DEFAULT_PORTAL_TEXT_SCALE,
  HERO_ALIGN_OPTIONS,
  HERO_CONTENT_WIDTH_OPTIONS,
  HERO_LAYOUT_OPTIONS,
  HERO_LETTER_SPACING_OPTIONS,
  HERO_LINE_HEIGHT_OPTIONS,
  HERO_SUBTITLE_SCALES,
  HERO_TITLE_SCALES,
  PORTAL_FONT_OPTIONS,
  PORTAL_HEADING_ALIGN_OPTIONS,
  PORTAL_TEXT_SCALES,
  clampHeroSubtitleScale,
  clampHeroTitleScale,
  clampPortalTextScale,
  getFontPreviewClass,
  getHeroBodyLeadingClass,
  getHeroCenterBlockWidthClass,
  getHeroFlexJustifyClass,
  getHeroSubtitleScaleClass,
  getHeroSubtitleWidthClass,
  getHeroTaglineScaleClass,
  getHeroTextAlignClass,
  getHeroTitleLeadingClass,
  getHeroTitleScaleClass,
  getHeroTitleTrackingClass,
  getPortalBodyFontClass,
  getPortalFontLabel,
  getPortalHeadingFontClass,
  getPortalTextScaleClass,
  sanitizeHeroBoolean,
  sanitizeHeroContentWidth,
  sanitizeHeroLayout,
  sanitizeHeroLetterSpacing,
  sanitizeHeroLineHeight,
  sanitizeHeroTextAlign,
  sanitizePortalFont,
  sanitizePortalHeadingAlign,
} from '../../lib/typography';
import { BrandEmblem } from '../common/BrandEmblem';
import { SafeImage } from '../common/SafeImage';
import { ImageSourceInput } from '../common/ImageSourceInput';
import { Pagination } from '../common/Pagination';
import { RichTextField } from '../common/SafeRichText';

const TABLE_PAGE_SIZE = 8;

// =============================================================================
// 1. NEWS MANAGER
// =============================================================================

interface NewsManagerProps {
  news: NewsPost[];
  canEdit: boolean;
  userRole: AdminRole;
  userId: string;
  onSave: (post: Omit<NewsPost, 'id'> & { id?: string }) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onChangeWorkflow: (id: string, status: WorkflowStatus) => Promise<void>;
}

const EMPTY_NEWS: Omit<NewsPost, 'id'> = {
  title: '',
  slug: '',
  category: 'Prestasi',
  excerpt: '',
  content: '',
  image_url: '',
  author: 'Humas MTsN 2 Kota Tangerang',
  published_at: new Date().toISOString().slice(0, 10),
  is_featured: false,
  is_published: true,
  workflow_status: 'published',
  seo_title: '',
  meta_description: '',
  scheduled_at: '',
};

export function NewsManager({
  news,
  canEdit,
  userRole,
  userId,
  onSave,
  onDelete,
  onChangeWorkflow,
}: NewsManagerProps) {
  const canEditAll = userRole === 'super_admin' || userRole === 'admin_website' || userRole === 'editor';
  const isContributor = userRole === 'kontributor';
  const isPrincipal = userRole === 'kepala_madrasah';
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | NewsCategory>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft'>('all');
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Omit<NewsPost, 'id'>>(EMPTY_NEWS);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return news
      .filter((n) => (categoryFilter === 'all' ? true : n.category === categoryFilter))
      .filter((n) =>
        statusFilter === 'all'
          ? true
          : statusFilter === 'published'
            ? n.is_published
            : !n.is_published,
      )
      .filter((n) =>
        !q
          ? true
          : n.title.toLowerCase().includes(q) ||
            n.author.toLowerCase().includes(q) ||
            n.excerpt.toLowerCase().includes(q),
      );
  }, [news, query, categoryFilter, statusFilter]);

  useEffect(() => {
    setPage(1);
  }, [query, categoryFilter, statusFilter]);

  const paginated = useMemo(
    () => filtered.slice((page - 1) * TABLE_PAGE_SIZE, page * TABLE_PAGE_SIZE),
    [filtered, page],
  );

  function openCreate() {
    setEditingId(null);
    setForm({
      ...EMPTY_NEWS,
      published_at: new Date().toISOString().slice(0, 10),
      is_published: !isContributor,
      workflow_status: isContributor ? 'draft' : 'published',
      author_uid: userId,
    });
    setError(null);
    setModalOpen(true);
  }

  function openEdit(post: NewsPost) {
    setEditingId(post.id);
    setForm({
      title: post.title,
      slug: post.slug,
      category: post.category,
      excerpt: post.excerpt,
      content: post.content,
      image_url: post.image_url,
      author: post.author,
      published_at: post.published_at,
      is_featured: post.is_featured,
      is_published: post.is_published,
      workflow_status: post.workflow_status || (post.is_published ? 'published' : 'draft'),
      seo_title: post.seo_title || '',
      meta_description: post.meta_description || '',
      scheduled_at: post.scheduled_at || '',
      author_uid: post.author_uid,
    });
    setError(null);
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!form.title.trim() || !form.excerpt.trim() || !form.content.trim()) {
      setError('Judul, ringkasan, dan isi berita wajib diisi.');
      return;
    }
    if (form.image_url.trim() && !isValidImageRef(form.image_url)) {
      setError('URL gambar thumbnail tidak valid.');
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
        slug: form.slug.trim() || `${slugify(form.title)}-${Date.now().toString().slice(-4)}`,
        excerpt: form.excerpt.trim(),
        content: form.content.trim(),
        image_url: form.image_url.trim(),
        author: form.author.trim() || 'Humas MTsN 2 Kota Tangerang',
        workflow_status: wf,
        is_published: isContributor ? false : wf === 'published',
        seo_title: (form.seo_title || '').trim(),
        meta_description: (form.meta_description || '').trim(),
        scheduled_at: (form.scheduled_at || '').trim(),
        author_uid: form.author_uid || userId,
      });
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan berita.');
    } finally {
      setBusy(false);
    }
  }

  function handleExportCsv() {
    downloadCsv(
      'berita-mtsn2.csv',
      ['Judul', 'Kategori', 'Penulis', 'Tanggal', 'Utama', 'Status'],
      filtered.map((n) => [
        n.title,
        n.category,
        n.author,
        n.published_at,
        n.is_featured ? 'Ya' : 'Tidak',
        n.is_published ? 'Terbit' : 'Draf',
      ]),
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="font-editorial text-2xl font-semibold text-[#102B52] tracking-tight">
            Berita & Pengumuman
          </h2>
          <p className="text-sm text-[#475569] mt-0.5">
            Publikasikan artikel kegiatan, prestasi siswa, dan pengumuman resmi madrasah.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] hover:border-[#94A3B8] text-[#334155] text-xs font-semibold px-3.5 py-2.5 shadow-[0_1px_2px_rgba(16,43,82,0.04)] transition-all duration-150 cursor-pointer whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Ekspor CSV</span>
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] active:scale-[0.99] text-white text-sm font-medium px-4 py-2.5 shadow-[0_2px_6px_rgba(37,99,235,0.18)] transition-all duration-150 cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-4 w-4 text-[#F2DFAD]" />
              <span>Tambah Berita</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 glass-card rounded-2xl p-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter kategori berita"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'all' | NewsCategory)}
            className="glass-input rounded-xl px-3 py-2 text-xs font-medium"
          >
            <option value="all">Semua Kategori</option>
            <option value="Prestasi">Prestasi</option>
            <option value="Pengumuman">Pengumuman</option>
            <option value="Akademik">Akademik</option>
            <option value="Kegiatan">Kegiatan</option>
          </select>

          <select
            aria-label="Filter status berita"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'published' | 'draft')}
            className="glass-input rounded-xl px-3 py-2 text-xs font-medium"
          >
            <option value="all">Semua Status</option>
            <option value="published">Terbit</option>
            <option value="draft">Draf / Review</option>
          </select>
        </div>

        <div className="relative w-full md:w-72">
          <Search className="h-4 w-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari judul atau penulis..."
            className="glass-input w-full rounded-xl pl-9 pr-3.5 py-2 text-sm"
          />
        </div>
      </div>

      <div className="glass-panel rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[720px]">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569]">
                <th className="py-3.5 px-4">Artikel</th>
                <th className="py-3.5 px-4">Kategori</th>
                <th className="py-3.5 px-4">Tanggal</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] text-sm">
              {paginated.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-14 text-center text-[#64748B]">
                    Tidak ada berita yang cocok dengan filter.
                  </td>
                </tr>
              ) : (
                paginated.map((post) => (
                  <tr key={post.id} className="hover:bg-[#F8FAFC] transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3.5">
                        <div className="h-12 w-16 rounded-lg shrink-0 overflow-hidden bg-[#E2E8F0] border border-[#E2E8F0]">
                          <SafeImage
                            src={post.image_url}
                            alt={post.title}
                            className="h-full w-full object-cover"
                            fallbackTitle={post.category}
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-[#0F172A] line-clamp-1">{post.title}</p>
                          <p className="text-xs text-[#64748B] mt-0.5">
                            {post.author}
                            {post.is_featured ? ' · Berita Utama' : ''}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs font-semibold text-[#8F6B1A]">
                      {post.category}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#475569] tabular-nums whitespace-nowrap">
                      {formatDateId(post.published_at)}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-semibold">
                      {(() => {
                        const wf = post.workflow_status || (post.is_published ? 'published' : 'draft');
                        return (
                          <span className={`inline-block rounded-lg border px-2 py-0.5 text-[11px] font-semibold ${WORKFLOW_CLASSES[wf]}`}>
                            {WORKFLOW_LABELS[wf]}
                          </span>
                        );
                      })()}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      {(() => {
                        const wf = post.workflow_status || (post.is_published ? 'published' : 'draft');
                        const canEditRow = canEditAll || (isContributor && !post.is_published && post.author_uid === userId);
                        return (
                          <div className="inline-flex items-center gap-1">
                            {isPrincipal && wf === 'review' && (
                              <button
                                type="button"
                                onClick={() => onChangeWorkflow(post.id, 'approved')}
                                className="inline-flex items-center gap-1 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white text-[11px] font-semibold px-2 py-1 cursor-pointer"
                              >
                                <Check className="h-3 w-3" />
                                <span>Setujui</span>
                              </button>
                            )}
                            {canEditAll && wf === 'approved' && (
                              <button
                                type="button"
                                onClick={() => onChangeWorkflow(post.id, 'published')}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[11px] font-semibold px-2 py-1 cursor-pointer"
                              >
                                <Send className="h-3 w-3" />
                                <span>Terbit</span>
                              </button>
                            )}
                            {canEditRow && (
                              <button
                                type="button"
                                aria-label={`Edit ${post.title}`}
                                onClick={() => openEdit(post)}
                                className="p-2 rounded-lg text-[#475569] hover:text-[#102B52] hover:bg-[#EFF6FF] transition-colors cursor-pointer"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                            )}
                            {(canEditAll || (isContributor && !post.is_published && post.author_uid === userId)) && (
                              <button
                                type="button"
                                aria-label={`Hapus ${post.title}`}
                                onClick={() => setConfirmDeleteId(post.id)}
                                className="p-2 rounded-lg text-[#475569] hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                            {!canEditRow && !isPrincipal && (
                              <span className="text-xs text-[#64748B]">Baca saja</span>
                            )}
                          </div>
                        );
                      })()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pagination
          totalItems={filtered.length}
          page={page}
          pageSize={TABLE_PAGE_SIZE}
          onPageChange={setPage}
        />
      </div>

      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E3B]/55 backdrop-blur-[2px] p-4 overflow-y-auto"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="animate-modal-in w-full max-w-2xl bg-white border border-[#E2E8F0] rounded-2xl shadow-2xl max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E8F0]">
              <h3 className="font-editorial text-xl font-semibold text-[#102B52]">
                {editingId ? 'Edit Berita' : 'Tambah Berita / Pengumuman'}
              </h3>
              <button
                type="button"
                aria-label="Tutup modal"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] transition-colors cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                  Judul Berita *
                </label>
                <input
                  type="text"
                  required
                  maxLength={220}
                  value={form.title}
                  onChange={(e) =>
                    setForm({ ...form, title: e.target.value, slug: slugify(e.target.value) })
                  }
                  className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#94A3B8] px-3.5 py-2.5 text-sm text-[#0F172A] transition-all duration-150 focus:bg-white focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                    Kategori
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) =>
                      setForm({ ...form, category: e.target.value as NewsCategory })
                    }
                    className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#94A3B8] px-3.5 py-2.5 text-sm text-[#0F172A] transition-all duration-150 focus:bg-white focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none"
                  >
                    <option value="Prestasi">Prestasi</option>
                    <option value="Pengumuman">Pengumuman</option>
                    <option value="Akademik">Akademik</option>
                    <option value="Kegiatan">Kegiatan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                    Tanggal Publikasi
                  </label>
                  <input
                    type="date"
                    value={form.published_at}
                    onChange={(e) => setForm({ ...form, published_at: e.target.value })}
                    className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#94A3B8] px-3.5 py-2.5 text-sm text-[#0F172A] tabular-nums transition-all duration-150 focus:bg-white focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                    Penulis / Unit
                  </label>
                  <input
                    type="text"
                    value={form.author}
                    onChange={(e) => setForm({ ...form, author: e.target.value })}
                    className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#94A3B8] px-3.5 py-2.5 text-sm text-[#0F172A] transition-all duration-150 focus:bg-white focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none"
                  />
                </div>
              </div>

              <ImageSourceInput
                label="Foto / Thumbnail Berita"
                value={form.image_url}
                onChange={(nextUrl) => setForm({ ...form, image_url: nextUrl })}
                folder="news"
                previewAspect="aspect-[16/9]"
              />

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                  Ringkasan Singkat *
                </label>
                <textarea
                  rows={2}
                  required
                  value={form.excerpt}
                  onChange={(e) => setForm({ ...form, excerpt: e.target.value })}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#94A3B8] px-3.5 py-2.5 text-sm text-[#0F172A] transition-all duration-150 focus:bg-white focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none"
                />
              </div>

              <RichTextField
                label="Isi Berita Lengkap *"
                value={form.content}
                onChange={(val) => setForm({ ...form, content: val })}
                rows={6}
                required
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-200/70">
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1.5">SEO Title (Opsional)</label>
                  <input
                    type="text"
                    value={form.seo_title || ''}
                    onChange={(e) => setForm({ ...form, seo_title: e.target.value })}
                    placeholder="Judul untuk mesin pencari"
                    className="glass-input w-full rounded-xl px-3.5 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1.5">Meta Description (Opsional)</label>
                  <input
                    type="text"
                    value={form.meta_description || ''}
                    onChange={(e) => setForm({ ...form, meta_description: e.target.value })}
                    placeholder="Ringkasan SEO untuk hasil pencarian"
                    className="glass-input w-full rounded-xl px-3.5 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-6">
                <label className="inline-flex items-center gap-2.5 text-sm text-[#0F172A] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.is_featured}
                    onChange={(e) => setForm({ ...form, is_featured: e.target.checked })}
                    className="h-4 w-4 rounded accent-[#2563EB]"
                  />
                  <span>Jadikan Berita Utama</span>
                </label>

                <div className="flex items-center gap-2">
                  <label className="text-xs font-semibold text-[#334155]">Status Workflow:</label>
                  <select
                    value={form.workflow_status || (form.is_published ? 'published' : 'draft')}
                    onChange={(e) => {
                      const wf = e.target.value as WorkflowStatus;
                      setForm({ ...form, workflow_status: wf, is_published: wf === 'published' });
                    }}
                    className="glass-input rounded-xl px-3 py-1.5 text-xs font-medium"
                  >
                    <option value="draft">Draf</option>
                    <option value="review">Ajukan Review</option>
                    {canEditAll && <option value="approved">Disetujui</option>}
                    {canEditAll && <option value="published">Terbitkan Sekarang</option>}
                  </select>
                </div>
              </div>

              {error && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                  {error}
                </div>
              )}

              <div className="pt-4 border-t border-[#E2E8F0] flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2.5 rounded-lg text-sm font-medium text-[#475569] hover:bg-[#F1F5F9] transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] active:scale-[0.99] disabled:opacity-60 text-white text-sm font-medium shadow-sm transition-all duration-150 cursor-pointer"
                >
                  {busy ? 'Menyimpan...' : 'Simpan Berita'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {confirmDeleteId && (
        <ConfirmDeleteModal
          title="Hapus Berita Ini?"
          message="Artikel yang dihapus tidak dapat dikembalikan lagi."
          busy={busy}
          onCancel={() => setConfirmDeleteId(null)}
          onConfirm={async () => {
            setBusy(true);
            try {
              await onDelete(confirmDeleteId);
              setConfirmDeleteId(null);
            } catch {
              // error shown via toast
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
// 2. AGENDA MANAGER
// =============================================================================

interface AgendaManagerProps {
  agenda: AgendaEvent[];
  canEdit: boolean;
  onSave: (ev: Omit<AgendaEvent, 'id'> & { id?: string }) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

const EMPTY_AGENDA: Omit<AgendaEvent, 'id'> = {
  title: '',
  event_date: new Date().toISOString().slice(0, 10),
  time_range: '08.00 – 12.00 WIB',
  location: '',
  category: 'Akademik',
  description: '',
  is_published: true,
  event_status: 'upcoming',
};

export function AgendaManager({ agenda, canEdit, onSave, onDelete }: AgendaManagerProps) {
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | AgendaCategory>('all');
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Omit<AgendaEvent, 'id'>>(EMPTY_AGENDA);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return agenda
      .filter((a) => (categoryFilter === 'all' ? true : a.category === categoryFilter))
      .filter((a) =>
        !q
          ? true
          : a.title.toLowerCase().includes(q) || a.location.toLowerCase().includes(q),
      );
  }, [agenda, query, categoryFilter]);

  useEffect(() => {
    setPage(1);
  }, [query, categoryFilter]);

  const paginated = useMemo(
    () => filtered.slice((page - 1) * TABLE_PAGE_SIZE, page * TABLE_PAGE_SIZE),
    [filtered, page],
  );

  function openCreate() {
    setEditingId(null);
    setForm(EMPTY_AGENDA);
    setError(null);
    setModalOpen(true);
  }

  function openEdit(ev: AgendaEvent) {
    setEditingId(ev.id);
    setForm({
      title: ev.title,
      event_date: ev.event_date,
      time_range: ev.time_range,
      location: ev.location,
      category: ev.category,
      description: ev.description,
      is_published: ev.is_published,
      event_status: ev.event_status || 'upcoming',
    });
    setError(null);
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!form.title.trim() || !form.location.trim()) {
      setError('Judul kegiatan dan lokasi wajib diisi.');
      return;
    }
    setBusy(true);
    try {
      await onSave({
        ...form,
        id: editingId || undefined,
        title: form.title.trim(),
        location: form.location.trim(),
        time_range: form.time_range.trim(),
        description: form.description.trim(),
      });
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan agenda.');
    } finally {
      setBusy(false);
    }
  }

  function handleExportCsv() {
    downloadCsv(
      'agenda-mtsn2.csv',
      ['Tanggal', 'Waktu', 'Kegiatan', 'Kategori', 'Lokasi', 'Status'],
      filtered.map((a) => [
        a.event_date,
        a.time_range,
        a.title,
        a.category,
        a.location,
        a.is_published ? 'Tampil' : 'Draf',
      ]),
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="font-editorial text-2xl font-semibold text-[#102B52] tracking-tight">Agenda Sekolah</h2>
          <p className="text-sm text-[#475569] mt-0.5">
            Kelola kalender kegiatan akademik, keagamaan, kesiswaan, dan rapat dinas.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] hover:border-[#94A3B8] text-[#334155] text-xs font-semibold px-3.5 py-2.5 shadow-[0_1px_2px_rgba(16,43,82,0.04)] transition-all duration-150 cursor-pointer whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Ekspor CSV</span>
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] active:scale-[0.99] text-white text-sm font-medium px-4 py-2.5 shadow-[0_2px_6px_rgba(37,99,235,0.18)] transition-all duration-150 cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-4 w-4 text-[#F2DFAD]" />
              <span>Tambah Agenda</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 glass-card rounded-2xl p-3">
        <select
          aria-label="Filter kategori agenda"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value as 'all' | AgendaCategory)}
          className="glass-input rounded-xl px-3 py-2 text-xs font-medium self-start"
        >
          <option value="all">Semua Kategori</option>
          <option value="Akademik">Akademik</option>
          <option value="Keagamaan">Keagamaan</option>
          <option value="Kesiswaan">Kesiswaan</option>
          <option value="Rapat & Dinas">Rapat & Dinas</option>
        </select>

        <div className="relative w-full md:w-72">
          <Search className="h-4 w-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari kegiatan atau lokasi..."
            className="glass-input w-full rounded-xl pl-9 pr-3.5 py-2 text-sm"
          />
        </div>
      </div>

      <div className="glass-panel rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[700px]">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569]">
                <th className="py-3.5 px-4">Tanggal</th>
                <th className="py-3.5 px-4">Nama Kegiatan</th>
                <th className="py-3.5 px-4">Kategori</th>
                <th className="py-3.5 px-4">Lokasi</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] text-sm">
              {paginated.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-14 text-center text-[#64748B]">
                    Tidak ada agenda yang sesuai filter.
                  </td>
                </tr>
              ) : (
                paginated.map((ev) => (
                  <tr key={ev.id} className="hover:bg-[#F8FAFC] transition-colors">
                    <td className="py-3.5 px-4 whitespace-nowrap tabular-nums">
                      <div className="font-semibold text-[#0F172A] text-xs">
                        {formatDateId(ev.event_date)}
                      </div>
                      <div className="text-xs text-[#64748B] mt-0.5">{ev.time_range}</div>
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-[#0F172A]">{ev.title}</td>
                    <td className="py-3.5 px-4 text-xs text-[#8F6B1A] font-semibold">
                      {ev.category}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#475569]">{ev.location}</td>
                    <td className="py-3.5 px-4 text-xs font-semibold">
                      <span className={ev.is_published ? 'text-[#2563EB]' : 'text-[#64748B]'}>
                        {ev.is_published ? 'Tampil' : 'Draf'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      {canEdit ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            aria-label={`Edit ${ev.title}`}
                            onClick={() => openEdit(ev)}
                            className="p-2 rounded-lg text-[#475569] hover:text-[#102B52] hover:bg-[#EFF6FF] transition-colors cursor-pointer"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Hapus ${ev.title}`}
                            onClick={() => setConfirmDeleteId(ev.id)}
                            className="p-2 rounded-lg text-[#475569] hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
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
        <Pagination
          totalItems={filtered.length}
          page={page}
          pageSize={TABLE_PAGE_SIZE}
          onPageChange={setPage}
        />
      </div>

      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E3B]/55 backdrop-blur-[2px] p-4 overflow-y-auto"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="animate-modal-in w-full max-w-lg bg-white border border-[#E2E8F0] rounded-2xl shadow-2xl max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E8F0]">
              <h3 className="font-editorial text-xl font-semibold text-[#102B52]">
                {editingId ? 'Edit Agenda' : 'Tambah Agenda Baru'}
              </h3>
              <button
                type="button"
                aria-label="Tutup modal"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] transition-colors cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                  Judul Kegiatan *
                </label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#94A3B8] px-3.5 py-2.5 text-sm text-[#0F172A] transition-all duration-150 focus:bg-white focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                    Tanggal *
                  </label>
                  <input
                    type="date"
                    required
                    value={form.event_date}
                    onChange={(e) => setForm({ ...form, event_date: e.target.value })}
                    className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#94A3B8] px-3.5 py-2.5 text-sm text-[#0F172A] tabular-nums transition-all duration-150 focus:bg-white focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                    Waktu *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.time_range}
                    onChange={(e) => setForm({ ...form, time_range: e.target.value })}
                    placeholder="08.00 – 11.00 WIB"
                    className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#94A3B8] px-3.5 py-2.5 text-sm text-[#0F172A] transition-all duration-150 focus:bg-white focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                    Kategori
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) =>
                      setForm({ ...form, category: e.target.value as AgendaCategory })
                    }
                    className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#94A3B8] px-3.5 py-2.5 text-sm text-[#0F172A] transition-all duration-150 focus:bg-white focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none"
                  >
                    <option value="Akademik">Akademik</option>
                    <option value="Keagamaan">Keagamaan</option>
                    <option value="Kesiswaan">Kesiswaan</option>
                    <option value="Rapat & Dinas">Rapat & Dinas</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                    Lokasi *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.location}
                    onChange={(e) => setForm({ ...form, location: e.target.value })}
                    className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#94A3B8] px-3.5 py-2.5 text-sm text-[#0F172A] transition-all duration-150 focus:bg-white focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                  Deskripsi Kegiatan
                </label>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#94A3B8] px-3.5 py-2.5 text-sm text-[#0F172A] transition-all duration-150 focus:bg-white focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4">
                <label className="inline-flex items-center gap-2.5 text-sm text-[#0F172A] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.is_published}
                    onChange={(e) => setForm({ ...form, is_published: e.target.checked })}
                    className="h-4 w-4 rounded accent-[#2563EB]"
                  />
                  <span>Tampilkan di portal publik</span>
                </label>

                <div className="flex items-center gap-2">
                  <label className="text-xs font-semibold text-[#334155]">Status:</label>
                  <select
                    value={form.event_status || 'upcoming'}
                    onChange={(e) =>
                      setForm({ ...form, event_status: e.target.value as AgendaEventStatus })
                    }
                    className="glass-input rounded-xl px-3 py-1.5 text-xs font-medium"
                  >
                    <option value="upcoming">Akan Datang</option>
                    <option value="ongoing">Berlangsung</option>
                    <option value="done">Selesai</option>
                  </select>
                </div>
              </div>

              {error && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                  {error}
                </div>
              )}

              <div className="pt-4 border-t border-[#E2E8F0] flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2.5 rounded-lg text-sm font-medium text-[#475569] hover:bg-[#F1F5F9] transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] active:scale-[0.99] disabled:opacity-60 text-white text-sm font-medium shadow-sm transition-all duration-150 cursor-pointer"
                >
                  {busy ? 'Menyimpan...' : 'Simpan Agenda'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {confirmDeleteId && (
        <ConfirmDeleteModal
          title="Hapus Agenda Ini?"
          message="Jadwal kegiatan akan dihapus dari portal."
          busy={busy}
          onCancel={() => setConfirmDeleteId(null)}
          onConfirm={async () => {
            setBusy(true);
            try {
              await onDelete(confirmDeleteId);
              setConfirmDeleteId(null);
            } catch {
              // error shown via toast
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
// 3. GALLERY MANAGER
// =============================================================================

interface GalleryManagerProps {
  gallery: GalleryItem[];
  canEdit: boolean;
  onSave: (item: Omit<GalleryItem, 'id'> & { id?: string }) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

const EMPTY_GALLERY: Omit<GalleryItem, 'id'> = {
  title: '',
  category: 'Kegiatan',
  image_url: '',
  caption: '',
  taken_date: new Date().toISOString().slice(0, 10),
  is_published: true,
  media_type: 'image',
  video_url: '',
  album: '',
};

const GALLERY_PAGE_SIZE = 6;

export function GalleryManager({ gallery, canEdit, onSave, onDelete }: GalleryManagerProps) {
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | GalleryCategory>('all');
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Omit<GalleryItem, 'id'>>(EMPTY_GALLERY);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return gallery
      .filter((g) => (categoryFilter === 'all' ? true : g.category === categoryFilter))
      .filter((g) =>
        !q ? true : g.title.toLowerCase().includes(q) || g.caption.toLowerCase().includes(q),
      );
  }, [gallery, query, categoryFilter]);

  useEffect(() => {
    setPage(1);
  }, [query, categoryFilter]);

  const paginated = useMemo(
    () => filtered.slice((page - 1) * GALLERY_PAGE_SIZE, page * GALLERY_PAGE_SIZE),
    [filtered, page],
  );

  function openCreate() {
    setEditingId(null);
    setForm(EMPTY_GALLERY);
    setError(null);
    setModalOpen(true);
  }

  function openEdit(item: GalleryItem) {
    setEditingId(item.id);
    setForm({
      title: item.title,
      category: item.category,
      image_url: item.image_url,
      caption: item.caption,
      taken_date: item.taken_date,
      is_published: item.is_published,
      media_type: item.media_type || 'image',
      video_url: item.video_url || '',
      album: item.album || '',
    });
    setError(null);
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const mediaType: GalleryMediaType = form.media_type || 'image';
    if (mediaType === 'video') {
      if (!form.video_url?.trim() || !extractYouTubeEmbedUrl(form.video_url)) {
        setError('Untuk item Video, masukkan URL YouTube yang valid (mis. https://www.youtube.com/watch?v=...).');
        return;
      }
      if (form.image_url.trim() && !isValidImageRef(form.image_url)) {
        setError('URL thumbnail video tidak valid.');
        return;
      }
    } else {
      if (!form.image_url.trim()) {
        setError('Sumber foto wajib diisi (tempel URL/link cloud, unggah dari dokumen, atau pilih aset bawaan).');
        return;
      }
      if (!isValidImageRef(form.image_url)) {
        setError('URL foto tidak valid.');
        return;
      }
    }
    setBusy(true);
    try {
      await onSave({
        ...form,
        id: editingId || undefined,
        title: form.title.trim(),
        image_url: form.image_url.trim(),
        caption: form.caption.trim(),
        media_type: mediaType,
        video_url: mediaType === 'video' ? (form.video_url || '').trim() : '',
        album: (form.album || '').trim(),
      });
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan media galeri.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="font-editorial text-2xl font-semibold text-[#102B52] tracking-tight">Galeri Foto</h2>
          <p className="text-sm text-[#475569] mt-0.5">
            Tambahkan dokumentasi melalui URL web, link Google Drive / Dropbox, unggah file dari dokumen, atau aset bawaan.
          </p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] active:scale-[0.99] text-white text-sm font-medium px-4 py-2.5 shadow-[0_2px_6px_rgba(37,99,235,0.18)] transition-all duration-150 cursor-pointer self-start sm:self-auto whitespace-nowrap"
          >
            <Plus className="h-4 w-4 text-[#F2DFAD]" />
            <span>Tambah Foto</span>
          </button>
        )}
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 glass-card rounded-2xl p-3">
        <select
          aria-label="Filter kategori galeri"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value as 'all' | GalleryCategory)}
          className="glass-input rounded-xl px-3 py-2 text-xs font-medium self-start"
        >
          <option value="all">Semua Kategori</option>
          <option value="Fasilitas">Fasilitas</option>
          <option value="Kegiatan">Kegiatan</option>
          <option value="Keagamaan">Keagamaan</option>
          <option value="Prestasi">Prestasi</option>
        </select>

        <div className="relative w-full md:w-72">
          <Search className="h-4 w-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari judul foto / video..."
            className="glass-input w-full rounded-xl pl-9 pr-3.5 py-2 text-sm"
          />
        </div>
      </div>

      {paginated.length === 0 ? (
        <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(16,43,82,0.04)] py-14 text-center text-sm text-[#64748B]">
          Tidak ada foto yang cocok dengan filter.
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {paginated.map((item) => (
              <div
                key={item.id}
                className="group bg-white border border-[#E2E8F0] hover:border-[#2563EB]/35 rounded-xl shadow-[0_1px_3px_rgba(16,43,82,0.04)] hover:shadow-[0_10px_24px_rgba(16,43,82,0.07)] transition-all duration-200 flex flex-col justify-between overflow-hidden"
              >
                <div>
                  <div className="relative aspect-[4/3] w-full bg-[#E2E8F0] overflow-hidden">
                    <SafeImage
                      src={item.image_url}
                      alt={item.title}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      fallbackTitle={item.title}
                    />
                    {item.media_type === 'video' && (
                      <span className="absolute top-2.5 right-2.5 rounded-lg bg-[#102B52]/85 backdrop-blur-sm text-white text-[10px] font-semibold px-2 py-0.5">
                        Video
                      </span>
                    )}
                  </div>
                  <div className="p-4">
                    <p className="text-xs text-[#64748B]">
                      <span className="font-semibold text-[#8F6B1A]">{item.category}</span>
                      <span className="mx-1.5">·</span>
                      <span className="tabular-nums">{formatDateId(item.taken_date)}</span>
                    </p>
                    <h3 className="mt-1 font-editorial text-base font-semibold text-[#0F172A] line-clamp-1">
                      {item.title}
                    </h3>
                    <p className="mt-1 text-xs text-[#475569] line-clamp-2 leading-relaxed">{item.caption}</p>
                  </div>
                </div>

                <div className="px-4 py-2.5 border-t border-[#F1F5F9] flex items-center justify-between text-xs bg-[#F8FAFC]">
                  <span
                    className={
                      item.is_published ? 'text-[#2563EB] font-semibold' : 'text-[#64748B]'
                    }
                  >
                    {item.is_published ? 'Publik' : 'Tersembunyi'}
                  </span>
                  {canEdit ? (
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        aria-label={`Edit ${item.title}`}
                        onClick={() => openEdit(item)}
                        className="p-1.5 rounded-lg text-[#475569] hover:text-[#102B52] hover:bg-[#EFF6FF] transition-colors cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Hapus ${item.title}`}
                        onClick={() => setConfirmDeleteId(item.id)}
                        className="p-1.5 rounded-lg text-[#475569] hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <span className="text-[#64748B]">Baca saja</span>
                  )}
                </div>
              </div>
            ))}
          </div>
          <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_2px_rgba(16,43,82,0.03)] overflow-hidden">
            <Pagination
              totalItems={filtered.length}
              page={page}
              pageSize={GALLERY_PAGE_SIZE}
              onPageChange={setPage}
            />
          </div>
        </div>
      )}

      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E3B]/55 backdrop-blur-[2px] p-4 overflow-y-auto"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="animate-modal-in w-full max-w-xl bg-white border border-[#E2E8F0] rounded-2xl shadow-2xl max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E8F0]">
              <h3 className="font-editorial text-xl font-semibold text-[#102B52]">
                {editingId ? 'Edit Foto Galeri' : 'Tambah Foto Galeri'}
              </h3>
              <button
                type="button"
                aria-label="Tutup modal"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] transition-colors cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                  Judul Foto *
                </label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#94A3B8] px-3.5 py-2.5 text-sm text-[#0F172A] transition-all duration-150 focus:bg-white focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                    Kategori
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) =>
                      setForm({ ...form, category: e.target.value as GalleryCategory })
                    }
                    className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#94A3B8] px-3.5 py-2.5 text-sm text-[#0F172A] transition-all duration-150 focus:bg-white focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none"
                  >
                    <option value="Fasilitas">Fasilitas</option>
                    <option value="Kegiatan">Kegiatan</option>
                    <option value="Keagamaan">Keagamaan</option>
                    <option value="Prestasi">Prestasi</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                    Tanggal Foto
                  </label>
                  <input
                    type="date"
                    value={form.taken_date}
                    onChange={(e) => setForm({ ...form, taken_date: e.target.value })}
                    className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#94A3B8] px-3.5 py-2.5 text-sm text-[#0F172A] tabular-nums transition-all duration-150 focus:bg-white focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                    Jenis Media
                  </label>
                  <select
                    value={form.media_type || 'image'}
                    onChange={(e) =>
                      setForm({ ...form, media_type: e.target.value as GalleryMediaType })
                    }
                    className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                  >
                    <option value="image">Foto / Gambar</option>
                    <option value="video">Video YouTube</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                    Nama Album (Opsional)
                  </label>
                  <input
                    type="text"
                    value={form.album || ''}
                    onChange={(e) => setForm({ ...form, album: e.target.value })}
                    placeholder="Mis: Matsama 2026"
                    className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>

              {form.media_type === 'video' && (
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                    URL Video YouTube *
                  </label>
                  <input
                    type="url"
                    required
                    value={form.video_url || ''}
                    onChange={(e) => setForm({ ...form, video_url: e.target.value })}
                    placeholder="https://www.youtube.com/watch?v=..."
                    className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                  <p className="mt-1 text-[11px] text-[#64748B]">
                    Mendukung link youtube.com/watch?v=..., youtu.be/..., atau youtube.com/embed/...
                  </p>
                </div>
              )}

              <ImageSourceInput
                label={form.media_type === 'video' ? 'Thumbnail Video (Opsional)' : 'Sumber Foto'}
                value={form.image_url}
                onChange={(nextUrl) => setForm({ ...form, image_url: nextUrl })}
                folder="gallery"
                required={form.media_type !== 'video'}
                previewAspect="aspect-[4/3]"
              />

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                  Keterangan Foto
                </label>
                <textarea
                  rows={2}
                  value={form.caption}
                  onChange={(e) => setForm({ ...form, caption: e.target.value })}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#94A3B8] px-3.5 py-2.5 text-sm text-[#0F172A] transition-all duration-150 focus:bg-white focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none"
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
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                  {error}
                </div>
              )}

              <div className="pt-4 border-t border-[#E2E8F0] flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2.5 rounded-lg text-sm font-medium text-[#475569] hover:bg-[#F1F5F9] transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] active:scale-[0.99] disabled:opacity-60 text-white text-sm font-medium shadow-sm transition-all duration-150 cursor-pointer"
                >
                  {busy ? 'Menyimpan...' : 'Simpan Foto'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {confirmDeleteId && (
        <ConfirmDeleteModal
          title="Hapus Foto Ini?"
          message="Foto akan dihapus dari galeri madrasah."
          busy={busy}
          onCancel={() => setConfirmDeleteId(null)}
          onConfirm={async () => {
            setBusy(true);
            try {
              await onDelete(confirmDeleteId);
              setConfirmDeleteId(null);
            } catch {
              // error shown via toast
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
// 4. PROFILE MANAGER
// =============================================================================

interface ProfileManagerProps {
  profile: SchoolProfile;
  canEdit: boolean;
  footerLinksCount?: number;
  onManageFooterLinks?: () => void;
  onSave: (profile: SchoolProfile) => Promise<void>;
}

type ProfileTab = 'brand' | 'copy' | 'story' | 'contact' | 'footer';

export function ProfileManager({
  profile,
  canEdit,
  footerLinksCount = 0,
  onManageFooterLinks,
  onSave,
}: ProfileManagerProps) {
  const [form, setForm] = useState<SchoolProfile>(() => ({
    ...PROFILE_COPY_DEFAULTS,
    ...profile,
  }));
  const [activeTab, setActiveTab] = useState<ProfileTab>('brand');
  const [newMission, setNewMission] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Sync local form whenever parent profile data changes (e.g. backup restore or reset).
  useEffect(() => {
    setForm({ ...PROFILE_COPY_DEFAULTS, ...profile });
  }, [profile]);

  const fieldCls =
    'w-full rounded-lg border border-[#CBD5E1] disabled:bg-[#F1F5F9] bg-[#F8FAFC] hover:border-[#94A3B8] px-3.5 py-2.5 text-sm text-[#0F172A] transition-all duration-150 focus:bg-white focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none';
  const labelCls = 'block text-xs font-semibold text-[#334155] mb-1.5';

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canEdit) return;
    setSaveError(null);

    if (!form.school_name.trim()) {
      setActiveTab('brand');
      setSaveError('Nama madrasah wajib diisi.');
      return;
    }
    if (!form.hero_title.trim()) {
      setActiveTab('copy');
      setSaveError('Judul hero beranda wajib diisi.');
      return;
    }
    if (!form.email.includes('@')) {
      setActiveTab('contact');
      setSaveError('Alamat email resmi yang valid wajib diisi.');
      return;
    }
    if (form.logo_url?.trim() && !isValidImageRef(form.logo_url)) {
      setActiveTab('brand');
      setSaveError('URL logo madrasah tidak valid.');
      return;
    }
    if (form.announcement_url?.trim() && !isValidHttpOrRelativeUrl(form.announcement_url)) {
      setActiveTab('brand');
      setSaveError('URL tautan pengumuman tidak valid.');
      return;
    }
    if (form.hero_image_url.trim() && !isValidImageRef(form.hero_image_url)) {
      setActiveTab('copy');
      setSaveError('URL foto latar hero tidak valid.');
      return;
    }
    if (form.principal_photo_url.trim() && !isValidImageRef(form.principal_photo_url)) {
      setActiveTab('story');
      setSaveError('URL foto kepala madrasah tidak valid.');
      return;
    }
    if (form.maps_url.trim() && !isValidHttpOrRelativeUrl(form.maps_url)) {
      setActiveTab('contact');
      setSaveError('URL Google Maps tidak valid.');
      return;
    }
    const socialChecks: Array<{ label: string; value?: string }> = [
      { label: 'Instagram', value: form.social_instagram },
      { label: 'YouTube', value: form.social_youtube },
      { label: 'Facebook', value: form.social_facebook },
      { label: 'TikTok', value: form.social_tiktok },
      { label: 'WhatsApp', value: form.social_whatsapp },
    ];
    for (const s of socialChecks) {
      if (s.value?.trim() && !isValidHttpOrRelativeUrl(s.value)) {
        setActiveTab('footer');
        setSaveError(`URL media sosial ${s.label} tidak valid (gunakan https://...).`);
        return;
      }
    }

    setSaving(true);
    try {
      await onSave(form);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Gagal menyimpan profil madrasah.');
    } finally {
      setSaving(false);
    }
  }

  function addMission() {
    if (!newMission.trim() || form.missions.length >= 20) return;
    setForm({ ...form, missions: [...form.missions, newMission.trim()] });
    setNewMission('');
  }

  function resetSectionCopyDefaults() {
    setForm((prev) => ({
      ...prev,
      institution_label: PROFILE_COPY_DEFAULTS.institution_label,
      footer_institution_label: PROFILE_COPY_DEFAULTS.footer_institution_label,
      admin_button_label: PROFILE_COPY_DEFAULTS.admin_button_label,
      stat_1_label: PROFILE_COPY_DEFAULTS.stat_1_label,
      stat_2_label: PROFILE_COPY_DEFAULTS.stat_2_label,
      stat_3_label: PROFILE_COPY_DEFAULTS.stat_3_label,
      stat_4_label: PROFILE_COPY_DEFAULTS.stat_4_label,
      hero_primary_cta: PROFILE_COPY_DEFAULTS.hero_primary_cta,
      hero_secondary_cta: PROFILE_COPY_DEFAULTS.hero_secondary_cta,
      services_eyebrow: PROFILE_COPY_DEFAULTS.services_eyebrow,
      services_title: PROFILE_COPY_DEFAULTS.services_title,
      services_subtitle: PROFILE_COPY_DEFAULTS.services_subtitle,
      profile_eyebrow: PROFILE_COPY_DEFAULTS.profile_eyebrow,
      profile_heading: PROFILE_COPY_DEFAULTS.profile_heading,
      news_eyebrow: PROFILE_COPY_DEFAULTS.news_eyebrow,
      news_title: PROFILE_COPY_DEFAULTS.news_title,
      agenda_eyebrow: PROFILE_COPY_DEFAULTS.agenda_eyebrow,
      agenda_title: PROFILE_COPY_DEFAULTS.agenda_title,
      agenda_subtitle: PROFILE_COPY_DEFAULTS.agenda_subtitle,
      gallery_eyebrow: PROFILE_COPY_DEFAULTS.gallery_eyebrow,
      gallery_title: PROFILE_COPY_DEFAULTS.gallery_title,
      contact_eyebrow: PROFILE_COPY_DEFAULTS.contact_eyebrow,
      contact_title: PROFILE_COPY_DEFAULTS.contact_title,
      contact_subtitle: PROFILE_COPY_DEFAULTS.contact_subtitle,
      contact_form_title: PROFILE_COPY_DEFAULTS.contact_form_title,
      contact_form_subtitle: PROFILE_COPY_DEFAULTS.contact_form_subtitle,
      footer_nav_title: PROFILE_COPY_DEFAULTS.footer_nav_title,
      footer_links_title: PROFILE_COPY_DEFAULTS.footer_links_title,
      footer_contact_title: PROFILE_COPY_DEFAULTS.footer_contact_title,
      footer_social_title: PROFILE_COPY_DEFAULTS.footer_social_title,
      footer_copyright: PROFILE_COPY_DEFAULTS.footer_copyright,
      hero_font_family: DEFAULT_HERO_FONT,
      body_font_family: DEFAULT_BODY_FONT,
      hero_title_scale: DEFAULT_HERO_TITLE_SCALE,
      hero_subtitle_scale: DEFAULT_HERO_SUBTITLE_SCALE,
      portal_text_scale: DEFAULT_PORTAL_TEXT_SCALE,
      hero_layout: DEFAULT_HERO_LAYOUT,
      hero_text_align: DEFAULT_HERO_TEXT_ALIGN,
      hero_line_height: DEFAULT_HERO_LINE_HEIGHT,
      hero_letter_spacing: DEFAULT_HERO_LETTER_SPACING,
      hero_content_width: DEFAULT_HERO_CONTENT_WIDTH,
      portal_heading_align: DEFAULT_PORTAL_HEADING_ALIGN,
      hero_show_stats: DEFAULT_HERO_SHOW_STATS,
      hero_show_highlights: DEFAULT_HERO_SHOW_HIGHLIGHTS,
    }));
  }

  function resetTypographyDefaults() {
    setForm((prev) => ({
      ...prev,
      hero_font_family: DEFAULT_HERO_FONT,
      body_font_family: DEFAULT_BODY_FONT,
      hero_title_scale: DEFAULT_HERO_TITLE_SCALE,
      hero_subtitle_scale: DEFAULT_HERO_SUBTITLE_SCALE,
      portal_text_scale: DEFAULT_PORTAL_TEXT_SCALE,
      hero_layout: DEFAULT_HERO_LAYOUT,
      hero_text_align: DEFAULT_HERO_TEXT_ALIGN,
      hero_line_height: DEFAULT_HERO_LINE_HEIGHT,
      hero_letter_spacing: DEFAULT_HERO_LETTER_SPACING,
      hero_content_width: DEFAULT_HERO_CONTENT_WIDTH,
      portal_heading_align: DEFAULT_PORTAL_HEADING_ALIGN,
      hero_show_stats: DEFAULT_HERO_SHOW_STATS,
      hero_show_highlights: DEFAULT_HERO_SHOW_HIGHLIGHTS,
    }));
  }

  function stepDiscreteScale(
    scales: readonly number[],
    current: number,
    direction: -1 | 1,
  ): number {
    const idx = scales.indexOf(current);
    if (idx === -1) return scales[Math.floor(scales.length / 2)];
    const nextIdx = Math.max(0, Math.min(scales.length - 1, idx + direction));
    return scales[nextIdx];
  }

  const tabs: Array<{ key: ProfileTab; label: string; Icon: typeof ImageIcon }> = [
    { key: 'brand', label: 'Logo & Identitas', Icon: ImageIcon },
    { key: 'copy', label: 'Hero & Teks Portal', Icon: LayoutTemplate },
    { key: 'story', label: 'Sambutan, Visi & Misi', Icon: BookOpen },
    { key: 'contact', label: 'Kontak & Alamat', Icon: MapPin },
    { key: 'footer', label: 'Footer & Media Sosial', Icon: Globe },
  ];

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="font-editorial text-2xl font-semibold text-[#102B52] tracking-tight">
            Profil & Tampilan Portal
          </h2>
          <p className="text-sm text-[#475569] mt-0.5">
            Atur logo, nama, pengumuman atas, seluruh judul/tulisan portal publik (Layer 1), sambutan, visi-misi, dan kontak resmi.
          </p>
        </div>
        {canEdit && (
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] active:scale-[0.99] disabled:opacity-60 text-white text-sm font-medium px-5 py-2.5 shadow-[0_2px_6px_rgba(37,99,235,0.18)] transition-all duration-150 cursor-pointer self-start sm:self-auto whitespace-nowrap"
          >
            <Save className="h-4 w-4 text-[#F2DFAD]" />
            <span>{saving ? 'Menyimpan...' : 'Simpan Pengaturan'}</span>
          </button>
        )}
      </div>

      {saveError && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
          {saveError}
        </div>
      )}

      {/* Navigation Tabs */}
      <div
        className="flex flex-wrap gap-1 bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_2px_rgba(16,43,82,0.03)] p-1.5"
        role="tablist"
        aria-label="Bagian pengaturan profil dan tampilan"
      >
        {tabs.map(({ key, label, Icon }) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={activeTab === key}
            onClick={() => setActiveTab(key)}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all duration-150 cursor-pointer whitespace-nowrap ${
              activeTab === key
                ? 'bg-[#2563EB] text-white shadow-[0_1px_3px_rgba(16,43,82,0.16)]'
                : 'text-[#475569] hover:bg-[#F1F5F9] hover:text-[#102B52]'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* TAB 1: LOGO, IDENTITAS, PENGUMUMAN & STATISTIK */}
      {activeTab === 'brand' && (
        <div className="space-y-6">
          {/* Live Brand Header Preview */}
          <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl shadow-[0_1px_2px_rgba(16,43,82,0.03)] p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="h-12 w-12 rounded-xl bg-white border border-[#E2E8F0] shadow-[0_1px_2px_rgba(16,43,82,0.04)] flex items-center justify-center p-1.5 shrink-0">
                <BrandEmblem
                  className="h-9 w-9"
                  logoUrl={form.logo_url}
                  alt={form.school_name}
                />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[#8F6B1A] tracking-wide">
                  Pratinjau Header Portal Publik
                </p>
                <p className="font-editorial text-lg font-semibold text-[#102B52] truncate">
                  {form.school_name || 'Nama Madrasah'}
                </p>
                <p className="text-xs text-[#64748B] truncate">
                  {form.institution_label || PROFILE_COPY_DEFAULTS.institution_label}
                </p>
              </div>
            </div>
            <div className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] text-white text-xs font-medium px-4 py-2 shrink-0 self-start sm:self-auto shadow-sm">
              <span>{form.admin_button_label || PROFILE_COPY_DEFAULTS.admin_button_label}</span>
            </div>
          </div>

          <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(16,43,82,0.04)] p-6 space-y-5">
            <h3 className="font-editorial text-lg font-semibold text-[#0F172A] pb-3 border-b border-[#E2E8F0]">
              Logo & Identitas Lembaga
            </h3>
            <ImageSourceInput
              label="Logo Madrasah (opsional — kosongkan untuk memakai lambang bawaan)"
              value={form.logo_url || ''}
              onChange={(nextUrl) => setForm({ ...form, logo_url: nextUrl })}
              folder="profile"
              disabled={!canEdit}
              previewAspect="aspect-[4/3]"
              maxDimension={512}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
              <div>
                <label className={labelCls}>Nama Madrasah *</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={form.school_name}
                  onChange={(e) => setForm({ ...form, school_name: e.target.value })}
                  className={fieldCls}
                />
              </div>
              <div>
                <label className={labelCls}>Nama Singkat</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={form.short_name}
                  onChange={(e) => setForm({ ...form, short_name: e.target.value })}
                  className={fieldCls}
                />
              </div>
              <div>
                <label className={labelCls}>Teks Tombol Admin</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={form.admin_button_label || ''}
                  onChange={(e) => setForm({ ...form, admin_button_label: e.target.value })}
                  placeholder={PROFILE_COPY_DEFAULTS.admin_button_label}
                  className={fieldCls}
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <label className={labelCls}>Motto / Tagline</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={form.tagline}
                  onChange={(e) => setForm({ ...form, tagline: e.target.value })}
                  className={fieldCls}
                />
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls}>Label Instansi di Atas Judul Hero</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={form.institution_label || ''}
                  onChange={(e) => setForm({ ...form, institution_label: e.target.value })}
                  placeholder={PROFILE_COPY_DEFAULTS.institution_label}
                  className={fieldCls}
                />
              </div>
              <div>
                <label className={labelCls}>Label Instansi di Footer</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={form.footer_institution_label || ''}
                  onChange={(e) => setForm({ ...form, footer_institution_label: e.target.value })}
                  placeholder={PROFILE_COPY_DEFAULTS.footer_institution_label}
                  className={fieldCls}
                />
              </div>
            </div>
          </div>

          <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(16,43,82,0.04)] p-6 space-y-4">
            <h3 className="font-editorial text-lg font-semibold text-[#0F172A] pb-3 border-b border-[#E2E8F0]">
              Pita Pengumuman Atas (Opsional)
            </h3>
            <p className="text-xs text-[#64748B]">
              Kosongkan teks pengumuman jika tidak ingin menampilkan pita pengumuman di bagian paling atas portal publik.
            </p>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="lg:col-span-2">
                <label className={labelCls}>Teks Pengumuman</label>
                <input
                  type="text"
                  maxLength={240}
                  disabled={!canEdit}
                  value={form.announcement_text || ''}
                  onChange={(e) => setForm({ ...form, announcement_text: e.target.value })}
                  placeholder="Contoh: Pendaftaran Peserta Didik Baru (PPDB) Tahun Ajaran 2026/2027 telah dibuka."
                  className={fieldCls}
                />
              </div>
              <div>
                <label className={labelCls}>Tautan Tujuan (Opsional)</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={form.announcement_url || ''}
                  onChange={(e) => setForm({ ...form, announcement_url: e.target.value })}
                  placeholder="#layanan atau https://..."
                  className={`${fieldCls} font-mono`}
                />
              </div>
            </div>
          </div>

          <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(16,43,82,0.04)] p-6 space-y-5">
            <h3 className="font-editorial text-lg font-semibold text-[#0F172A] pb-3 border-b border-[#E2E8F0]">
              Data Pokok & Label Statistik Hero
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className={labelCls}>NPSN</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={form.npsn}
                  onChange={(e) => setForm({ ...form, npsn: e.target.value })}
                  className={`${fieldCls} tabular-nums`}
                />
              </div>
              <div>
                <label className={labelCls}>NSM</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={form.nsm}
                  onChange={(e) => setForm({ ...form, nsm: e.target.value })}
                  className={`${fieldCls} tabular-nums`}
                />
              </div>
              <div>
                <label className={labelCls}>Akreditasi (Nilai 1)</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={form.accreditation}
                  onChange={(e) => setForm({ ...form, accreditation: e.target.value })}
                  className={fieldCls}
                />
              </div>
              <div>
                <label className={labelCls}>Tahun Berdiri (Nilai 2)</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={form.founded_year}
                  onChange={(e) => setForm({ ...form, founded_year: e.target.value })}
                  className={`${fieldCls} tabular-nums`}
                />
              </div>
              <div>
                <label className={labelCls}>Jumlah Peserta Didik (Nilai 3)</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={form.student_count}
                  onChange={(e) => setForm({ ...form, student_count: e.target.value })}
                  className={`${fieldCls} tabular-nums`}
                />
              </div>
              <div>
                <label className={labelCls}>Jumlah Pendidik & GTK (Nilai 4)</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={form.teacher_count}
                  onChange={(e) => setForm({ ...form, teacher_count: e.target.value })}
                  className={`${fieldCls} tabular-nums`}
                />
              </div>
            </div>

            <div className="pt-4 border-t border-[#E2E8F0] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className={labelCls}>Label Statistik 1</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={form.stat_1_label || ''}
                  onChange={(e) => setForm({ ...form, stat_1_label: e.target.value })}
                  placeholder={PROFILE_COPY_DEFAULTS.stat_1_label}
                  className={fieldCls}
                />
              </div>
              <div>
                <label className={labelCls}>Label Statistik 2</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={form.stat_2_label || ''}
                  onChange={(e) => setForm({ ...form, stat_2_label: e.target.value })}
                  placeholder={PROFILE_COPY_DEFAULTS.stat_2_label}
                  className={fieldCls}
                />
              </div>
              <div>
                <label className={labelCls}>Label Statistik 3</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={form.stat_3_label || ''}
                  onChange={(e) => setForm({ ...form, stat_3_label: e.target.value })}
                  placeholder={PROFILE_COPY_DEFAULTS.stat_3_label}
                  className={fieldCls}
                />
              </div>
              <div>
                <label className={labelCls}>Label Statistik 4</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={form.stat_4_label || ''}
                  onChange={(e) => setForm({ ...form, stat_4_label: e.target.value })}
                  placeholder={PROFILE_COPY_DEFAULTS.stat_4_label}
                  className={fieldCls}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: HERO & SEMUA TULISAN LAYER 1 */}
      {activeTab === 'copy' && (
        <div className="space-y-6">
          <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(16,43,82,0.04)] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E2E8F0]">
              <h3 className="font-editorial text-lg font-semibold text-[#0F172A]">
                Bagian Utama (Hero Beranda)
              </h3>
              {canEdit && (
                <button
                  type="button"
                  onClick={resetSectionCopyDefaults}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2563EB] hover:text-[#1D4ED8] cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Kembalikan Teks Bawaan</span>
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={labelCls}>Label Kecil Atas Hero</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={form.institution_label || ''}
                  onChange={(e) => setForm({ ...form, institution_label: e.target.value })}
                  placeholder={PROFILE_COPY_DEFAULTS.institution_label}
                  className={fieldCls}
                />
              </div>
              <div>
                <label className={labelCls}>Tagline / Baris Kedua Hero</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={form.tagline}
                  onChange={(e) => setForm({ ...form, tagline: e.target.value })}
                  placeholder="Portal Resmi Madrasah"
                  className={fieldCls}
                />
              </div>
            </div>
            <div>
              <label className={labelCls}>Judul Hero Beranda *</label>
              <input
                type="text"
                disabled={!canEdit}
                value={form.hero_title}
                onChange={(e) => setForm({ ...form, hero_title: e.target.value })}
                className={fieldCls}
              />
            </div>
            <div>
              <label className={labelCls}>Subjudul Hero Beranda</label>
              <textarea
                rows={2}
                disabled={!canEdit}
                value={form.hero_subtitle}
                onChange={(e) => setForm({ ...form, hero_subtitle: e.target.value })}
                className={fieldCls}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className={labelCls}>Label Statistik Hero 1 ({form.accreditation || 'A'})</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={form.stat_1_label || ''}
                  onChange={(e) => setForm({ ...form, stat_1_label: e.target.value })}
                  placeholder={PROFILE_COPY_DEFAULTS.stat_1_label}
                  className={fieldCls}
                />
              </div>
              <div>
                <label className={labelCls}>Label Statistik Hero 2 ({form.student_count || '0'})</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={form.stat_3_label || ''}
                  onChange={(e) => setForm({ ...form, stat_3_label: e.target.value })}
                  placeholder={PROFILE_COPY_DEFAULTS.stat_3_label}
                  className={fieldCls}
                />
              </div>
              <div>
                <label className={labelCls}>Label Statistik Hero 3 ({form.teacher_count || '0'})</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={form.stat_4_label || ''}
                  onChange={(e) => setForm({ ...form, stat_4_label: e.target.value })}
                  placeholder={PROFILE_COPY_DEFAULTS.stat_4_label}
                  className={fieldCls}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={labelCls}>Teks Tombol Utama Hero</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={form.hero_primary_cta || ''}
                  onChange={(e) => setForm({ ...form, hero_primary_cta: e.target.value })}
                  placeholder={PROFILE_COPY_DEFAULTS.hero_primary_cta}
                  className={fieldCls}
                />
              </div>
              <div>
                <label className={labelCls}>Teks Tombol Sekunder Hero</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={form.hero_secondary_cta || ''}
                  onChange={(e) => setForm({ ...form, hero_secondary_cta: e.target.value })}
                  placeholder={PROFILE_COPY_DEFAULTS.hero_secondary_cta}
                  className={fieldCls}
                />
              </div>
            </div>
            <ImageSourceInput
              label="Foto Latar Hero Beranda"
              value={form.hero_image_url}
              onChange={(nextUrl) => setForm({ ...form, hero_image_url: nextUrl })}
              folder="profile"
              disabled={!canEdit}
              previewAspect="aspect-[16/9]"
            />
          </div>

          {/* TIPOGRAFI, TATA LETAK & SIMETRI TULISAN PORTAL */}
          {(() => {
            const heroFont = sanitizePortalFont(form.hero_font_family, DEFAULT_HERO_FONT);
            const bodyFont = sanitizePortalFont(form.body_font_family, DEFAULT_BODY_FONT);
            const titleScale = clampHeroTitleScale(form.hero_title_scale);
            const subScale = clampHeroSubtitleScale(form.hero_subtitle_scale);
            const portalScale = clampPortalTextScale(form.portal_text_scale);
            const heroLayout = sanitizeHeroLayout(form.hero_layout);
            const heroAlign = sanitizeHeroTextAlign(form.hero_text_align);
            const heroLineHeight = sanitizeHeroLineHeight(form.hero_line_height);
            const heroLetterSpacing = sanitizeHeroLetterSpacing(form.hero_letter_spacing);
            const heroContentWidth = sanitizeHeroContentWidth(form.hero_content_width);
            const portalHeadingAlign = sanitizePortalHeadingAlign(form.portal_heading_align);
            const heroShowStats = sanitizeHeroBoolean(form.hero_show_stats, DEFAULT_HERO_SHOW_STATS);
            const heroShowHighlights = sanitizeHeroBoolean(
              form.hero_show_highlights,
              DEFAULT_HERO_SHOW_HIGHLIGHTS,
            );
            const titleIdx = Math.max(0, HERO_TITLE_SCALES.indexOf(titleScale as (typeof HERO_TITLE_SCALES)[number]));
            const subIdx = Math.max(0, HERO_SUBTITLE_SCALES.indexOf(subScale as (typeof HERO_SUBTITLE_SCALES)[number]));
            const portalIdx = Math.max(0, PORTAL_TEXT_SCALES.indexOf(portalScale as (typeof PORTAL_TEXT_SCALES)[number]));

            const previewTextAlignCls = getHeroTextAlignClass(heroAlign);
            const previewFlexJustifyCls = getHeroFlexJustifyClass(heroAlign);
            const previewSubtitleWidthCls = getHeroSubtitleWidthClass(heroAlign, heroContentWidth);
            const previewCenterBlockCls = getHeroCenterBlockWidthClass(heroContentWidth);
            const previewTitleLeadingCls = getHeroTitleLeadingClass(heroLineHeight);
            const previewTitleTrackingCls = getHeroTitleTrackingClass(heroLetterSpacing);
            const previewBodyLeadingCls = getHeroBodyLeadingClass(heroLineHeight);

            const applySymmetryPreset = (preset: 'balanced' | 'center' | 'minimal') => {
              if (!canEdit) return;
              if (preset === 'balanced') {
                setForm({
                  ...form,
                  hero_layout: 'split',
                  hero_text_align: 'left',
                  hero_line_height: 'normal',
                  hero_letter_spacing: 'tight',
                  hero_content_width: 'normal',
                  portal_heading_align: 'left',
                  hero_show_stats: true,
                  hero_show_highlights: true,
                });
              } else if (preset === 'center') {
                setForm({
                  ...form,
                  hero_layout: 'center',
                  hero_text_align: 'center',
                  hero_line_height: 'normal',
                  hero_letter_spacing: 'normal',
                  hero_content_width: 'wide',
                  portal_heading_align: 'center',
                  hero_show_stats: true,
                  hero_show_highlights: true,
                });
              } else {
                setForm({
                  ...form,
                  hero_layout: 'center',
                  hero_text_align: 'center',
                  hero_line_height: 'relaxed',
                  hero_letter_spacing: 'normal',
                  hero_content_width: 'normal',
                  portal_heading_align: 'center',
                  hero_show_stats: true,
                  hero_show_highlights: false,
                });
              }
            };

            return (
              <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(16,43,82,0.04)] p-6 space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E2E8F0]">
                  <div className="flex items-center gap-2.5">
                    <span className="h-9 w-9 rounded-lg bg-[#EFF6FF] border border-[#DBEAFE] text-[#2563EB] flex items-center justify-center shrink-0">
                      <Type className="h-4 w-4" />
                    </span>
                    <div>
                      <h3 className="font-editorial text-lg font-semibold text-[#0F172A]">
                        Tata Letak Simetri, Jenis Font & Ukuran Tulisan Portal
                      </h3>
                      <p className="text-xs text-[#64748B]">
                        Atur keseimbangan posisi, perataan teks, jarak baris/huruf, elemen Hero, jenis font, dan ukuran tulisan portal publik (Layer 1).
                      </p>
                    </div>
                  </div>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={resetTypographyDefaults}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2563EB] hover:text-[#1D4ED8] cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Reset Semua Tampilan</span>
                    </button>
                  )}
                </div>

                {/* Preset Cepat Simetris */}
                <div className="rounded-xl border border-[#DBEAFE] bg-[#EFF6FF]/60 p-4 space-y-3">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-[#2563EB]" />
                    <p className="text-xs font-semibold text-[#102B52]">
                      Preset Cepat Simetris (1 Klik)
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <button
                      type="button"
                      disabled={!canEdit}
                      onClick={() => applySymmetryPreset('balanced')}
                      className={`text-left rounded-lg border px-3.5 py-2.5 transition-all cursor-pointer disabled:cursor-not-allowed ${
                        heroLayout === 'split' && heroAlign === 'left' && heroShowHighlights && portalHeadingAlign === 'left'
                          ? 'bg-white border-[#2563EB] ring-2 ring-[#2563EB]/20'
                          : 'bg-white/90 border-[#CBD5E1] hover:border-[#2563EB]'
                      }`}
                    >
                      <p className="text-xs font-bold text-[#102B52]">2 Kolom Seimbang</p>
                      <p className="text-[11px] text-[#64748B] mt-0.5">Kiri teks · kanan 3 kartu info</p>
                    </button>
                    <button
                      type="button"
                      disabled={!canEdit}
                      onClick={() => applySymmetryPreset('center')}
                      className={`text-left rounded-lg border px-3.5 py-2.5 transition-all cursor-pointer disabled:cursor-not-allowed ${
                        heroLayout === 'center' && heroAlign === 'center' && heroShowHighlights && portalHeadingAlign === 'center'
                          ? 'bg-white border-[#2563EB] ring-2 ring-[#2563EB]/20'
                          : 'bg-white/90 border-[#CBD5E1] hover:border-[#2563EB]'
                      }`}
                    >
                      <p className="text-xs font-bold text-[#102B52]">Tengah Simetris</p>
                      <p className="text-[11px] text-[#64748B] mt-0.5">Teks tengah · 3 kartu sejajar bawah</p>
                    </button>
                    <button
                      type="button"
                      disabled={!canEdit}
                      onClick={() => applySymmetryPreset('minimal')}
                      className={`text-left rounded-lg border px-3.5 py-2.5 transition-all cursor-pointer disabled:cursor-not-allowed ${
                        heroLayout === 'center' && heroAlign === 'center' && !heroShowHighlights
                          ? 'bg-white border-[#2563EB] ring-2 ring-[#2563EB]/20'
                          : 'bg-white/90 border-[#CBD5E1] hover:border-[#2563EB]'
                      }`}
                    >
                      <p className="text-xs font-bold text-[#102B52]">Minimalis Fokus Judul</p>
                      <p className="text-[11px] text-[#64748B] mt-0.5">Bersih di tengah tanpa kartu sorotan</p>
                    </button>
                  </div>
                </div>

                {/* Live Preview */}
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[#334155] uppercase tracking-wider">
                      Pratinjau Langsung
                    </p>
                    <p className="text-[11px] text-[#64748B]">
                      Judul: <strong className="text-[#102B52]">{getPortalFontLabel(heroFont)}</strong> · Isi:{' '}
                      <strong className="text-[#102B52]">{getPortalFontLabel(bodyFont)}</strong>
                    </p>
                  </div>

                  <div
                    className={`rounded-xl overflow-hidden border border-[#CBD5E1] ${getPortalHeadingFontClass(heroFont)} ${getPortalBodyFontClass(bodyFont)}`}
                  >
                    <div className="bg-gradient-to-br from-[#08172E] via-[#102B52] to-[#163B70] px-5 py-6 text-white">
                      <div
                        className={
                          heroLayout === 'center' || !heroShowHighlights
                            ? 'space-y-5'
                            : 'grid grid-cols-1 lg:grid-cols-12 gap-5 items-center'
                        }
                      >
                        <div
                          className={
                            heroLayout === 'center' || !heroShowHighlights
                              ? `${previewCenterBlockCls} ${previewTextAlignCls}`
                              : `lg:col-span-7 ${previewTextAlignCls} ${
                                  heroLayout === 'reversed' ? 'lg:order-2' : 'lg:order-1'
                                }`
                          }
                        >
                          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#E6C575] mb-2">
                            {form.institution_label || PROFILE_COPY_DEFAULTS.institution_label}
                          </p>
                          <p
                            className={`portal-preview-heading portal-preview-hero-title font-extrabold text-white [text-wrap:balance] ${getHeroTitleScaleClass(titleScale)} ${previewTitleLeadingCls} ${previewTitleTrackingCls}`}
                          >
                            {form.hero_title || 'MTsN 2 Kota Tangerang'}
                          </p>
                          {form.tagline && (
                            <p
                              className={`portal-preview-heading portal-preview-hero-tagline mt-1.5 font-medium text-[#E6D19E] ${getHeroTaglineScaleClass(subScale)}`}
                            >
                              {form.tagline}
                            </p>
                          )}
                          <p
                            className={`portal-preview-body portal-preview-hero-subtitle mt-2.5 text-[#E2E8F0] ${previewBodyLeadingCls} ${previewSubtitleWidthCls} ${getHeroSubtitleScaleClass(subScale)}`}
                          >
                            {form.hero_subtitle || 'Contoh paragraf subjudul hero madrasah yang dapat disesuaikan ukurannya.'}
                          </p>
                          {heroShowStats && (
                            <div className={`mt-4 flex flex-wrap gap-x-6 gap-y-2 ${previewFlexJustifyCls}`}>
                              <div>
                                <p className="portal-preview-heading text-sm font-bold text-[#E6C575] leading-none tabular-nums">
                                  {form.accreditation || 'A'}
                                </p>
                                <p className="text-[10px] text-white/75 mt-1">
                                  {form.stat_1_label || PROFILE_COPY_DEFAULTS.stat_1_label}
                                </p>
                              </div>
                              <div>
                                <p className="portal-preview-heading text-sm font-bold text-[#E6C575] leading-none tabular-nums">
                                  {form.student_count || '0'}
                                </p>
                                <p className="text-[10px] text-white/75 mt-1">
                                  {form.stat_3_label || PROFILE_COPY_DEFAULTS.stat_3_label}
                                </p>
                              </div>
                              <div>
                                <p className="portal-preview-heading text-sm font-bold text-[#E6C575] leading-none tabular-nums">
                                  {form.teacher_count || '0'}
                                </p>
                                <p className="text-[10px] text-white/75 mt-1">
                                  {form.stat_4_label || PROFILE_COPY_DEFAULTS.stat_4_label}
                                </p>
                              </div>
                            </div>
                          )}
                          <div className={`mt-4 flex flex-wrap items-center gap-2.5 ${previewFlexJustifyCls}`}>
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0D284E] border border-white/25 px-3.5 py-1.5 text-[11px] font-semibold text-white">
                              <Calendar className="h-3 w-3 text-[#E6C575]" />
                              {form.hero_primary_cta || PROFILE_COPY_DEFAULTS.hero_primary_cta}
                            </span>
                            <span className="text-[11px] font-medium text-white/85">
                              {form.hero_secondary_cta || PROFILE_COPY_DEFAULTS.hero_secondary_cta} →
                            </span>
                          </div>
                        </div>

                        {heroShowHighlights && (
                          <div
                            className={
                              heroLayout === 'center'
                                ? 'grid grid-cols-1 sm:grid-cols-3 gap-2.5'
                                : `lg:col-span-5 rounded-2xl border border-white/20 bg-white/12 p-2.5 space-y-2 ${
                                    heroLayout === 'reversed' ? 'lg:order-1' : 'lg:order-2'
                                  }`
                            }
                          >
                            <div className="rounded-xl border border-white/15 bg-white/14 px-3 py-2 flex items-center gap-2.5">
                              <span className="h-7 w-7 rounded-full bg-[#E5C15E] text-[#102B52] flex items-center justify-center shrink-0">
                                <Users className="h-3.5 w-3.5" />
                              </span>
                              <div className="min-w-0">
                                <p className="text-[11px] font-bold text-white truncate">
                                  {form.principal_name || 'Kepala Madrasah'}
                                </p>
                                <p className="text-[10px] text-[#E8D5A8] truncate">
                                  {form.principal_title || 'Kepala MTsN 2'}
                                </p>
                              </div>
                            </div>
                            <div className="rounded-xl border border-white/15 bg-white/14 px-3 py-2 flex items-center gap-2.5">
                              <span className="h-7 w-7 rounded-lg bg-[#D6AE54] text-[#102B52] flex items-center justify-center shrink-0">
                                <Award className="h-3.5 w-3.5" />
                              </span>
                              <div className="min-w-0">
                                <p className="text-[11px] font-bold text-white truncate">
                                  Akreditasi {form.accreditation || 'A'}
                                </p>
                                <p className="text-[10px] text-white/80 truncate">
                                  Berdiri {form.founded_year || '-'}
                                </p>
                              </div>
                            </div>
                            <div className="rounded-xl border border-white/15 bg-white/14 px-3 py-2 flex items-center gap-2.5">
                              <span className="h-7 w-7 rounded-full bg-white/20 text-[#E6C575] flex items-center justify-center shrink-0">
                                <Calendar className="h-3.5 w-3.5" />
                              </span>
                              <div className="min-w-0">
                                <p className="text-[11px] font-bold text-white truncate">
                                  {form.services_title || PROFILE_COPY_DEFAULTS.services_title}
                                </p>
                                <p className="text-[10px] text-white/80 truncate">
                                  Sorotan informasi aktif
                                </p>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                    <div
                      className={`bg-[#F8FAFC] px-5 py-4 border-t border-[#E2E8F0] portal-preview-body ${getPortalTextScaleClass(portalScale)} ${
                        portalHeadingAlign === 'center' ? 'text-center' : 'text-left'
                      }`}
                    >
                      <p className="text-[10px] font-bold text-[#2563EB] tracking-wide mb-1">
                        {form.services_eyebrow || PROFILE_COPY_DEFAULTS.services_eyebrow}
                      </p>
                      <p className="portal-preview-heading text-base font-semibold text-[#102B52]">
                        {form.services_title || PROFILE_COPY_DEFAULTS.services_title}
                      </p>
                      <p
                        className={`text-sm text-[#475569] mt-1 leading-relaxed max-w-xl ${
                          portalHeadingAlign === 'center' ? 'mx-auto' : ''
                        }`}
                      >
                        {form.services_subtitle || PROFILE_COPY_DEFAULTS.services_subtitle}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Layout, Symmetry & Alignment Controls */}
                <div className="space-y-4 pt-2 border-t border-[#E2E8F0]">
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {/* Hero Layout */}
                    <div>
                      <p className={labelCls}>Tata Letak Kolom Hero</p>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {HERO_LAYOUT_OPTIONS.map((opt) => {
                          const selected = heroLayout === opt.key;
                          return (
                            <button
                              key={`layout-${opt.key}`}
                              type="button"
                              disabled={!canEdit}
                              onClick={() => setForm({ ...form, hero_layout: opt.key })}
                              className={`rounded-lg border px-3 py-2.5 text-left transition-all cursor-pointer disabled:cursor-not-allowed ${
                                selected
                                  ? 'border-[#2563EB] bg-[#EFF6FF] ring-2 ring-[#2563EB]/20'
                                  : 'border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#94A3B8]'
                              }`}
                            >
                              <p className="text-xs font-semibold text-[#0F172A]">{opt.label}</p>
                              <p className="text-[10px] text-[#64748B] mt-0.5 leading-snug">{opt.description}</p>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Hero Text Alignment */}
                    <div>
                      <p className={labelCls}>Perataan Teks Hero</p>
                      <div className="grid grid-cols-3 gap-2">
                        {HERO_ALIGN_OPTIONS.map((opt) => {
                          const selected = heroAlign === opt.key;
                          const Icon =
                            opt.key === 'center'
                              ? AlignCenter
                              : opt.key === 'right'
                              ? AlignRight
                              : AlignLeft;
                          return (
                            <button
                              key={`align-${opt.key}`}
                              type="button"
                              disabled={!canEdit}
                              onClick={() => setForm({ ...form, hero_text_align: opt.key })}
                              className={`rounded-lg border px-3 py-2.5 flex flex-col items-center justify-center gap-1 transition-all cursor-pointer disabled:cursor-not-allowed ${
                                selected
                                  ? 'border-[#2563EB] bg-[#EFF6FF] text-[#2563EB] ring-2 ring-[#2563EB]/20'
                                  : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:border-[#94A3B8]'
                              }`}
                            >
                              <Icon className="h-4 w-4" />
                              <span className="text-xs font-semibold">{opt.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Line-height, Letter-spacing, Content Width */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <p className={labelCls}>Jarak Baris (Line-Height) Hero</p>
                      <div className="grid grid-cols-3 gap-1.5">
                        {HERO_LINE_HEIGHT_OPTIONS.map((opt) => (
                          <button
                            key={`lh-${opt.key}`}
                            type="button"
                            disabled={!canEdit}
                            onClick={() => setForm({ ...form, hero_line_height: opt.key })}
                            className={`rounded-lg border py-2 text-xs font-semibold transition-all cursor-pointer disabled:cursor-not-allowed ${
                              heroLineHeight === opt.key
                                ? 'border-[#2563EB] bg-[#EFF6FF] text-[#2563EB]'
                                : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:border-[#94A3B8]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <p className={labelCls}>Jarak Antar Huruf Judul Hero</p>
                      <div className="grid grid-cols-3 gap-1.5">
                        {HERO_LETTER_SPACING_OPTIONS.map((opt) => (
                          <button
                            key={`ls-${opt.key}`}
                            type="button"
                            disabled={!canEdit}
                            onClick={() => setForm({ ...form, hero_letter_spacing: opt.key })}
                            className={`rounded-lg border py-2 text-xs font-semibold transition-all cursor-pointer disabled:cursor-not-allowed ${
                              heroLetterSpacing === opt.key
                                ? 'border-[#2563EB] bg-[#EFF6FF] text-[#2563EB]'
                                : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:border-[#94A3B8]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <p className={labelCls}>Lebar Blok Teks Hero</p>
                      <div className="grid grid-cols-3 gap-1.5">
                        {HERO_CONTENT_WIDTH_OPTIONS.map((opt) => (
                          <button
                            key={`cw-${opt.key}`}
                            type="button"
                            disabled={!canEdit}
                            onClick={() => setForm({ ...form, hero_content_width: opt.key })}
                            className={`rounded-lg border py-2 text-xs font-semibold transition-all cursor-pointer disabled:cursor-not-allowed ${
                              heroContentWidth === opt.key
                                ? 'border-[#2563EB] bg-[#EFF6FF] text-[#2563EB]'
                                : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:border-[#94A3B8]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Section Heading Alignment & Element Visibility */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <div>
                      <p className={labelCls}>Perataan Judul Bagian Portal (Layanan, Berita, Galeri)</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {PORTAL_HEADING_ALIGN_OPTIONS.map((opt) => {
                          const selected = portalHeadingAlign === opt.key;
                          return (
                            <button
                              key={`portal-align-${opt.key}`}
                              type="button"
                              disabled={!canEdit}
                              onClick={() => setForm({ ...form, portal_heading_align: opt.key })}
                              className={`rounded-lg border px-3 py-2.5 text-left transition-all cursor-pointer disabled:cursor-not-allowed ${
                                selected
                                  ? 'border-[#2563EB] bg-[#EFF6FF] ring-2 ring-[#2563EB]/20'
                                  : 'border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#94A3B8]'
                              }`}
                            >
                              <p className="text-xs font-semibold text-[#0F172A]">{opt.label}</p>
                              <p className="text-[10px] text-[#64748B] mt-0.5">{opt.description}</p>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <p className={labelCls}>Tampilkan / Sembunyikan Elemen Hero</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={!canEdit}
                          onClick={() => setForm({ ...form, hero_show_stats: !heroShowStats })}
                          className={`rounded-lg border px-3 py-2.5 flex items-center justify-between gap-2 transition-all cursor-pointer disabled:cursor-not-allowed ${
                            heroShowStats
                              ? 'border-[#2563EB] bg-[#EFF6FF] text-[#102B52]'
                              : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]'
                          }`}
                        >
                          <span className="text-xs font-semibold">Baris Statistik Emas</span>
                          {heroShowStats ? (
                            <Eye className="h-4 w-4 text-[#2563EB] shrink-0" />
                          ) : (
                            <EyeOff className="h-4 w-4 shrink-0" />
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={!canEdit}
                          onClick={() => setForm({ ...form, hero_show_highlights: !heroShowHighlights })}
                          className={`rounded-lg border px-3 py-2.5 flex items-center justify-between gap-2 transition-all cursor-pointer disabled:cursor-not-allowed ${
                            heroShowHighlights
                              ? 'border-[#2563EB] bg-[#EFF6FF] text-[#102B52]'
                              : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]'
                          }`}
                        >
                          <span className="text-xs font-semibold">Panel 3 Kartu Sorotan</span>
                          {heroShowHighlights ? (
                            <Eye className="h-4 w-4 text-[#2563EB] shrink-0" />
                          ) : (
                            <EyeOff className="h-4 w-4 shrink-0" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Size Controls */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-[#E2E8F0]">
                  {/* Hero Title Scale */}
                  <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="hero-title-scale" className="text-xs font-semibold text-[#0F172A]">
                        Ukuran Judul Hero
                      </label>
                      <span className="text-xs font-bold text-[#2563EB] bg-[#EFF6FF] border border-[#DBEAFE] px-2 py-0.5 rounded-md tabular-nums">
                        {titleScale}%
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={!canEdit || titleIdx <= 0}
                        onClick={() =>
                          setForm({
                            ...form,
                            hero_title_scale: stepDiscreteScale(HERO_TITLE_SCALES, titleScale, -1),
                          })
                        }
                        aria-label="Perkecil ukuran judul hero"
                        className="h-9 w-9 rounded-lg border border-[#CBD5E1] bg-white text-[#102B52] flex items-center justify-center hover:bg-[#EFF6FF] hover:border-[#2563EB] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0 transition-colors"
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <input
                        id="hero-title-scale"
                        type="range"
                        disabled={!canEdit}
                        min={0}
                        max={HERO_TITLE_SCALES.length - 1}
                        step={1}
                        value={titleIdx}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            hero_title_scale: HERO_TITLE_SCALES[Number(e.target.value)] ?? DEFAULT_HERO_TITLE_SCALE,
                          })
                        }
                        className="w-full accent-[#2563EB] cursor-pointer disabled:cursor-not-allowed"
                      />
                      <button
                        type="button"
                        disabled={!canEdit || titleIdx >= HERO_TITLE_SCALES.length - 1}
                        onClick={() =>
                          setForm({
                            ...form,
                            hero_title_scale: stepDiscreteScale(HERO_TITLE_SCALES, titleScale, 1),
                          })
                        }
                        aria-label="Perbesar ukuran judul hero"
                        className="h-9 w-9 rounded-lg border border-[#CBD5E1] bg-white text-[#102B52] flex items-center justify-center hover:bg-[#EFF6FF] hover:border-[#2563EB] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0 transition-colors"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="flex justify-between text-[10px] text-[#64748B]">
                      <span>Kecil (60%)</span>
                      <span>Standar (100%)</span>
                      <span>Besar (150%)</span>
                    </div>
                  </div>

                  {/* Hero Subtitle Scale */}
                  <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="hero-sub-scale" className="text-xs font-semibold text-[#0F172A]">
                        Tagline & Subjudul Hero
                      </label>
                      <span className="text-xs font-bold text-[#2563EB] bg-[#EFF6FF] border border-[#DBEAFE] px-2 py-0.5 rounded-md tabular-nums">
                        {subScale}%
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={!canEdit || subIdx <= 0}
                        onClick={() =>
                          setForm({
                            ...form,
                            hero_subtitle_scale: stepDiscreteScale(HERO_SUBTITLE_SCALES, subScale, -1),
                          })
                        }
                        aria-label="Perkecil ukuran subjudul hero"
                        className="h-9 w-9 rounded-lg border border-[#CBD5E1] bg-white text-[#102B52] flex items-center justify-center hover:bg-[#EFF6FF] hover:border-[#2563EB] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0 transition-colors"
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <input
                        id="hero-sub-scale"
                        type="range"
                        disabled={!canEdit}
                        min={0}
                        max={HERO_SUBTITLE_SCALES.length - 1}
                        step={1}
                        value={subIdx}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            hero_subtitle_scale:
                              HERO_SUBTITLE_SCALES[Number(e.target.value)] ?? DEFAULT_HERO_SUBTITLE_SCALE,
                          })
                        }
                        className="w-full accent-[#2563EB] cursor-pointer disabled:cursor-not-allowed"
                      />
                      <button
                        type="button"
                        disabled={!canEdit || subIdx >= HERO_SUBTITLE_SCALES.length - 1}
                        onClick={() =>
                          setForm({
                            ...form,
                            hero_subtitle_scale: stepDiscreteScale(HERO_SUBTITLE_SCALES, subScale, 1),
                          })
                        }
                        aria-label="Perbesar ukuran subjudul hero"
                        className="h-9 w-9 rounded-lg border border-[#CBD5E1] bg-white text-[#102B52] flex items-center justify-center hover:bg-[#EFF6FF] hover:border-[#2563EB] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0 transition-colors"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="flex justify-between text-[10px] text-[#64748B]">
                      <span>Kecil (75%)</span>
                      <span>Standar (100%)</span>
                      <span>Besar (140%)</span>
                    </div>
                  </div>

                  {/* Global Portal Text Scale */}
                  <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="portal-text-scale" className="text-xs font-semibold text-[#0F172A]">
                        Skala Teks Portal Umum
                      </label>
                      <span className="text-xs font-bold text-[#2563EB] bg-[#EFF6FF] border border-[#DBEAFE] px-2 py-0.5 rounded-md tabular-nums">
                        {portalScale}%
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={!canEdit || portalIdx <= 0}
                        onClick={() =>
                          setForm({
                            ...form,
                            portal_text_scale: stepDiscreteScale(PORTAL_TEXT_SCALES, portalScale, -1),
                          })
                        }
                        aria-label="Perkecil skala teks portal"
                        className="h-9 w-9 rounded-lg border border-[#CBD5E1] bg-white text-[#102B52] flex items-center justify-center hover:bg-[#EFF6FF] hover:border-[#2563EB] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0 transition-colors"
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <input
                        id="portal-text-scale"
                        type="range"
                        disabled={!canEdit}
                        min={0}
                        max={PORTAL_TEXT_SCALES.length - 1}
                        step={1}
                        value={portalIdx}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            portal_text_scale: PORTAL_TEXT_SCALES[Number(e.target.value)] ?? DEFAULT_PORTAL_TEXT_SCALE,
                          })
                        }
                        className="w-full accent-[#2563EB] cursor-pointer disabled:cursor-not-allowed"
                      />
                      <button
                        type="button"
                        disabled={!canEdit || portalIdx >= PORTAL_TEXT_SCALES.length - 1}
                        onClick={() =>
                          setForm({
                            ...form,
                            portal_text_scale: stepDiscreteScale(PORTAL_TEXT_SCALES, portalScale, 1),
                          })
                        }
                        aria-label="Perbesar skala teks portal"
                        className="h-9 w-9 rounded-lg border border-[#CBD5E1] bg-white text-[#102B52] flex items-center justify-center hover:bg-[#EFF6FF] hover:border-[#2563EB] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0 transition-colors"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="flex justify-between text-[10px] text-[#64748B]">
                      <span>Kecil (85%)</span>
                      <span>Standar (100%)</span>
                      <span>Besar (120%)</span>
                    </div>
                  </div>
                </div>

                {/* Font Pickers */}
                <div className="space-y-5">
                  <div>
                    <p className={labelCls}>Jenis Font Judul & Hero</p>
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                      {PORTAL_FONT_OPTIONS.map((opt) => {
                        const selected = heroFont === opt.key;
                        return (
                          <button
                            key={`hero-font-${opt.key}`}
                            type="button"
                            disabled={!canEdit}
                            onClick={() => setForm({ ...form, hero_font_family: opt.key })}
                            className={`text-left rounded-xl border p-3 transition-all cursor-pointer disabled:cursor-not-allowed ${
                              selected
                                ? 'border-[#2563EB] bg-[#EFF6FF] ring-2 ring-[#2563EB]/20'
                                : 'border-[#E2E8F0] bg-white hover:border-[#94A3B8] hover:bg-[#F8FAFC]'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span
                                className={`text-2xl font-bold leading-none text-[#102B52] ${getFontPreviewClass(opt.key)}`}
                              >
                                Aa
                              </span>
                              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-white border border-[#E2E8F0] text-[#64748B]">
                                {opt.category}
                              </span>
                            </div>
                            <p className={`mt-2 text-xs font-semibold text-[#0F172A] truncate ${opt.previewClass}`}>
                              {opt.label}
                            </p>
                            <p className="text-[11px] text-[#64748B] truncate mt-0.5">
                              {opt.description}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <p className={labelCls}>Jenis Font Isi & Paragraf Portal</p>
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                      {PORTAL_FONT_OPTIONS.map((opt) => {
                        const selected = bodyFont === opt.key;
                        return (
                          <button
                            key={`body-font-${opt.key}`}
                            type="button"
                            disabled={!canEdit}
                            onClick={() => setForm({ ...form, body_font_family: opt.key })}
                            className={`text-left rounded-xl border p-3 transition-all cursor-pointer disabled:cursor-not-allowed ${
                              selected
                                ? 'border-[#2563EB] bg-[#EFF6FF] ring-2 ring-[#2563EB]/20'
                                : 'border-[#E2E8F0] bg-white hover:border-[#94A3B8] hover:bg-[#F8FAFC]'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span
                                className={`text-xl font-medium leading-none text-[#102B52] ${getFontPreviewClass(opt.key)}`}
                              >
                                Abc
                              </span>
                              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-white border border-[#E2E8F0] text-[#64748B]">
                                {opt.category}
                              </span>
                            </div>
                            <p className={`mt-2 text-xs font-semibold text-[#0F172A] truncate ${opt.previewClass}`}>
                              {opt.label}
                            </p>
                            <p className="text-[11px] text-[#64748B] truncate mt-0.5">
                              {opt.description}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <p className="text-xs text-[#64748B] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3.5 py-2.5">
                  Tip: Klik tombol <strong className="text-[#102B52]">Simpan Perubahan</strong> di bagian atas kanan agar perubahan font dan ukuran langsung tampil di portal publik tanpa perlu deploy ulang.
                </p>
              </div>
            );
          })()}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Layanan */}
            <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(16,43,82,0.04)] p-6 space-y-3.5">
              <h3 className="font-editorial text-lg font-semibold text-[#0F172A] pb-2 border-b border-[#E2E8F0]">
                Bagian Layanan & Tautan Cepat
              </h3>
              <div>
                <label className={labelCls}>Label Kecil Atas</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={form.services_eyebrow || ''}
                  onChange={(e) => setForm({ ...form, services_eyebrow: e.target.value })}
                  className={fieldCls}
                />
              </div>
              <div>
                <label className={labelCls}>Judul Bagian</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={form.services_title || ''}
                  onChange={(e) => setForm({ ...form, services_title: e.target.value })}
                  className={fieldCls}
                />
              </div>
              <div>
                <label className={labelCls}>Deskripsi Singkat</label>
                <textarea
                  rows={2}
                  disabled={!canEdit}
                  value={form.services_subtitle || ''}
                  onChange={(e) => setForm({ ...form, services_subtitle: e.target.value })}
                  className={fieldCls}
                />
              </div>
            </div>

            {/* Profil */}
            <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(16,43,82,0.04)] p-6 space-y-3.5">
              <h3 className="font-editorial text-lg font-semibold text-[#0F172A] pb-2 border-b border-[#E2E8F0]">
                Bagian Profil & Sambutan
              </h3>
              <div>
                <label className={labelCls}>Label Kecil Atas</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={form.profile_eyebrow || ''}
                  onChange={(e) => setForm({ ...form, profile_eyebrow: e.target.value })}
                  className={fieldCls}
                />
              </div>
              <div>
                <label className={labelCls}>Judul Utama Sambutan</label>
                <textarea
                  rows={2}
                  disabled={!canEdit}
                  value={form.profile_heading || ''}
                  onChange={(e) => setForm({ ...form, profile_heading: e.target.value })}
                  className={fieldCls}
                />
              </div>
            </div>

            {/* Berita & Galeri */}
            <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(16,43,82,0.04)] p-6 space-y-3.5">
              <h3 className="font-editorial text-lg font-semibold text-[#0F172A] pb-2 border-b border-[#E2E8F0]">
                Bagian Berita & Galeri
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Label Atas Berita</label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={form.news_eyebrow || ''}
                    onChange={(e) => setForm({ ...form, news_eyebrow: e.target.value })}
                    className={fieldCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Judul Berita</label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={form.news_title || ''}
                    onChange={(e) => setForm({ ...form, news_title: e.target.value })}
                    className={fieldCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Label Atas Galeri</label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={form.gallery_eyebrow || ''}
                    onChange={(e) => setForm({ ...form, gallery_eyebrow: e.target.value })}
                    className={fieldCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Judul Galeri</label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={form.gallery_title || ''}
                    onChange={(e) => setForm({ ...form, gallery_title: e.target.value })}
                    className={fieldCls}
                  />
                </div>
              </div>
            </div>

            {/* Agenda */}
            <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(16,43,82,0.04)] p-6 space-y-3.5">
              <h3 className="font-editorial text-lg font-semibold text-[#0F172A] pb-2 border-b border-[#E2E8F0]">
                Bagian Agenda Madrasah
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Label Kecil Atas</label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={form.agenda_eyebrow || ''}
                    onChange={(e) => setForm({ ...form, agenda_eyebrow: e.target.value })}
                    className={fieldCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Judul Bagian</label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={form.agenda_title || ''}
                    onChange={(e) => setForm({ ...form, agenda_title: e.target.value })}
                    className={fieldCls}
                  />
                </div>
              </div>
              <div>
                <label className={labelCls}>Deskripsi Singkat</label>
                <textarea
                  rows={2}
                  disabled={!canEdit}
                  value={form.agenda_subtitle || ''}
                  onChange={(e) => setForm({ ...form, agenda_subtitle: e.target.value })}
                  className={fieldCls}
                />
              </div>
            </div>

            {/* Kontak & Formulir */}
            <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(16,43,82,0.04)] p-6 space-y-3.5">
              <h3 className="font-editorial text-lg font-semibold text-[#0F172A] pb-2 border-b border-[#E2E8F0]">
                Bagian Kontak & Formulir Pesan
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Label Atas Kontak</label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={form.contact_eyebrow || ''}
                    onChange={(e) => setForm({ ...form, contact_eyebrow: e.target.value })}
                    className={fieldCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Judul Kontak</label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={form.contact_title || ''}
                    onChange={(e) => setForm({ ...form, contact_title: e.target.value })}
                    className={fieldCls}
                  />
                </div>
              </div>
              <div>
                <label className={labelCls}>Deskripsi Kontak</label>
                <textarea
                  rows={2}
                  disabled={!canEdit}
                  value={form.contact_subtitle || ''}
                  onChange={(e) => setForm({ ...form, contact_subtitle: e.target.value })}
                  className={fieldCls}
                />
              </div>
              <div>
                <label className={labelCls}>Judul Formulir Pesan</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={form.contact_form_title || ''}
                  onChange={(e) => setForm({ ...form, contact_form_title: e.target.value })}
                  className={fieldCls}
                />
              </div>
              <div>
                <label className={labelCls}>Subjudul Formulir Pesan</label>
                <textarea
                  rows={2}
                  disabled={!canEdit}
                  value={form.contact_form_subtitle || ''}
                  onChange={(e) => setForm({ ...form, contact_form_subtitle: e.target.value })}
                  className={fieldCls}
                />
              </div>
            </div>

            {/* Footer */}
            <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(16,43,82,0.04)] p-6 space-y-3.5">
              <h3 className="font-editorial text-lg font-semibold text-[#0F172A] pb-2 border-b border-[#E2E8F0]">
                Bagian Footer Portal
              </h3>
              <div>
                <label className={labelCls}>Judul Kolom Navigasi</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={form.footer_nav_title || ''}
                  onChange={(e) => setForm({ ...form, footer_nav_title: e.target.value })}
                  className={fieldCls}
                />
              </div>
              <div>
                <label className={labelCls}>Judul Kolom Tautan Instansi</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={form.footer_links_title || ''}
                  onChange={(e) => setForm({ ...form, footer_links_title: e.target.value })}
                  className={fieldCls}
                />
              </div>
              <div>
                <label className={labelCls}>Teks Hak Cipta Footer</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={form.footer_copyright || ''}
                  onChange={(e) => setForm({ ...form, footer_copyright: e.target.value })}
                  placeholder={PROFILE_COPY_DEFAULTS.footer_copyright}
                  className={fieldCls}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: SAMBUTAN, VISI, MISI & SEJARAH */}
      {activeTab === 'story' && (
        <div className="space-y-6">
          <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(16,43,82,0.04)] p-6 space-y-4">
            <h3 className="font-editorial text-lg font-semibold text-[#0F172A] pb-3 border-b border-[#E2E8F0]">
              Sambutan Kepala Madrasah
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={labelCls}>Nama Kepala Madrasah</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={form.principal_name}
                  onChange={(e) => setForm({ ...form, principal_name: e.target.value })}
                  className={fieldCls}
                />
              </div>
              <div>
                <label className={labelCls}>Jabatan Kepala Madrasah</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={form.principal_title}
                  onChange={(e) => setForm({ ...form, principal_title: e.target.value })}
                  className={fieldCls}
                />
              </div>
            </div>
            <ImageSourceInput
              label="Foto Kepala Madrasah"
              value={form.principal_photo_url}
              onChange={(nextUrl) => setForm({ ...form, principal_photo_url: nextUrl })}
              folder="profile"
              disabled={!canEdit}
              previewAspect="aspect-[3/4]"
            />
            <div>
              <label className={labelCls}>Teks Sambutan</label>
              <textarea
                rows={6}
                disabled={!canEdit}
                value={form.principal_greeting}
                onChange={(e) => setForm({ ...form, principal_greeting: e.target.value })}
                className={`${fieldCls} leading-relaxed`}
              />
            </div>
          </div>

          <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(16,43,82,0.04)] p-6 space-y-5">
            <h3 className="font-editorial text-lg font-semibold text-[#0F172A] pb-3 border-b border-[#E2E8F0]">
              Visi, Misi & Sejarah
            </h3>
            <div>
              <label className={labelCls}>Visi</label>
              <textarea
                rows={3}
                disabled={!canEdit}
                value={form.vision}
                onChange={(e) => setForm({ ...form, vision: e.target.value })}
                className={fieldCls}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-2">
                Daftar Misi ({form.missions.length}/20)
              </label>
              <div className="space-y-2">
                {form.missions.map((m, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <span className="font-mono text-xs text-[#8F6B1A] w-6 tabular-nums">
                      {idx + 1}.
                    </span>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={m}
                      onChange={(e) => {
                        const next = [...form.missions];
                        next[idx] = e.target.value;
                        setForm({ ...form, missions: next });
                      }}
                      className="flex-1 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#94A3B8] disabled:bg-[#F1F5F9] px-3.5 py-2 text-sm text-[#0F172A] transition-all duration-150 focus:bg-white focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none"
                    />
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() =>
                          setForm({
                            ...form,
                            missions: form.missions.filter((_, i) => i !== idx),
                          })
                        }
                        aria-label="Hapus misi"
                        className="p-2 rounded-lg text-[#64748B] hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {canEdit && (
                <div className="mt-3 flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={newMission}
                    onChange={(e) => setNewMission(e.target.value)}
                    placeholder="Tambah poin misi baru..."
                    className="flex-1 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#94A3B8] px-3.5 py-2.5 text-sm text-[#0F172A] transition-all duration-150 focus:bg-white focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={form.missions.length >= 20}
                    onClick={addMission}
                    className="px-4 py-2.5 rounded-lg border border-[#2563EB]/40 bg-white text-[#2563EB] hover:bg-[#EFF6FF] hover:border-[#2563EB] disabled:opacity-50 text-sm font-medium transition-all duration-150 cursor-pointer whitespace-nowrap"
                  >
                    Tambah Misi
                  </button>
                </div>
              )}
            </div>

            <div>
              <label className={labelCls}>Sejarah</label>
              <textarea
                rows={4}
                disabled={!canEdit}
                value={form.history}
                onChange={(e) => setForm({ ...form, history: e.target.value })}
                className={`${fieldCls} leading-relaxed`}
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: INFORMASI KONTAK */}
      {activeTab === 'contact' && (
        <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(16,43,82,0.04)] p-6 space-y-4">
          <h3 className="font-editorial text-lg font-semibold text-[#0F172A] pb-3 border-b border-[#E2E8F0]">
            Informasi Kontak & Layanan
          </h3>
          <div>
            <label className={labelCls}>Alamat Lengkap</label>
            <textarea
              rows={2}
              disabled={!canEdit}
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className={fieldCls}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>Telepon</label>
              <input
                type="text"
                disabled={!canEdit}
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className={`${fieldCls} tabular-nums`}
              />
            </div>
            <div>
              <label className={labelCls}>Email Resmi *</label>
              <input
                type="email"
                disabled={!canEdit}
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className={fieldCls}
              />
            </div>
            <div>
              <label className={labelCls}>Jam Pelayanan</label>
              <input
                type="text"
                disabled={!canEdit}
                value={form.service_hours}
                onChange={(e) => setForm({ ...form, service_hours: e.target.value })}
                className={fieldCls}
              />
            </div>
            <div>
              <label className={labelCls}>Tautan Google Maps</label>
              <input
                type="url"
                disabled={!canEdit}
                value={form.maps_url}
                onChange={(e) => setForm({ ...form, maps_url: e.target.value })}
                className={`${fieldCls} font-mono`}
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: FOOTER & MEDIA SOSIAL */}
      {activeTab === 'footer' && (
        <div className="space-y-6">
          {/* Live Footer Preview */}
          <div className="rounded-2xl bg-gradient-to-b from-[#102B52] to-[#0B1E3B] border border-[#D6AE54]/30 text-[#E2E8F0] p-6 shadow-lg">
            <p className="text-[11px] font-semibold text-[#D6AE54] mb-4">
              Pratinjau Langsung Footer Portal Publik (Layer 1)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 text-xs">
              <div>
                <p className="font-editorial text-sm font-bold text-white">{form.school_name}</p>
                <p className="text-[11px] text-[#D6AE54]">
                  {form.footer_institution_label || PROFILE_COPY_DEFAULTS.footer_institution_label}
                </p>
                <p className="mt-2 text-[#CBD5E1] leading-relaxed line-clamp-3">
                  {form.footer_description?.trim() || `${form.tagline}. ${form.address}`}
                </p>
                <p className="mt-2 text-[11px] text-[#94A3B8]">
                  Media sosial aktif:{' '}
                  {[
                    form.social_instagram?.trim() && 'IG',
                    form.social_youtube?.trim() && 'YT',
                    form.social_facebook?.trim() && 'FB',
                    form.social_tiktok?.trim() && 'TT',
                    form.social_whatsapp?.trim() && 'WA',
                  ]
                    .filter(Boolean)
                    .join(', ') || 'Belum ada'}
                </p>
              </div>
              <div>
                <p className="font-bold text-[#D6AE54] mb-2">
                  {form.footer_nav_title || PROFILE_COPY_DEFAULTS.footer_nav_title}
                </p>
                <p className="text-[#CBD5E1]">Beranda · Profil · Berita · Agenda · Galeri · Kontak</p>
              </div>
              <div>
                <p className="font-bold text-[#D6AE54] mb-2">
                  {form.footer_links_title || PROFILE_COPY_DEFAULTS.footer_links_title}
                </p>
                <p className="text-[#CBD5E1]">{footerLinksCount} tautan footer aktif</p>
              </div>
              <div>
                <p className="font-bold text-[#D6AE54] mb-2">
                  {form.footer_contact_title || PROFILE_COPY_DEFAULTS.footer_contact_title}
                </p>
                <p className="text-[#CBD5E1] truncate">{form.phone || '-'}</p>
                <p className="text-[#CBD5E1] truncate">{form.email || '-'}</p>
              </div>
            </div>
          </div>

          {/* Shortcut to External Footer Links */}
          <div className="glass-card rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-start gap-3">
              <span className="h-10 w-10 rounded-xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0">
                <Link2 className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-sm font-bold text-[#102B52]">
                  Tautan Eksternal & Instansi ({footerLinksCount} aktif)
                </h3>
                <p className="text-xs text-[#475569] mt-0.5">
                  Daftar link seperti Kemenag RI, EMIS, RDM, dan E-Learning diatur di menu <strong>Menu Navigasi</strong> dengan lokasi <strong>Tautan Footer</strong>.
                </p>
              </div>
            </div>
            {onManageFooterLinks && (
              <button
                type="button"
                onClick={onManageFooterLinks}
                className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold px-4 py-2.5 shadow-sm transition-colors cursor-pointer whitespace-nowrap self-start sm:self-auto"
              >
                <Link2 className="h-3.5 w-3.5" />
                <span>Kelola Tautan Footer</span>
              </button>
            )}
          </div>

          {/* Footer Titles & Copy */}
          <div className="glass-panel rounded-2xl p-6 space-y-4">
            <h3 className="font-editorial text-lg font-semibold text-[#0F172A] pb-3 border-b border-[#E2E8F0]">
              Judul & Teks Bagian Footer
            </h3>
            <div>
              <label className={labelCls}>Deskripsi Singkat Footer (Opsional)</label>
              <textarea
                rows={2}
                maxLength={320}
                disabled={!canEdit}
                value={form.footer_description || ''}
                onChange={(e) => setForm({ ...form, footer_description: e.target.value })}
                placeholder="Kosongkan untuk otomatis memakai motto & alamat madrasah."
                className={fieldCls}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className={labelCls}>Judul Kolom Navigasi</label>
                <input
                  type="text"
                  maxLength={80}
                  disabled={!canEdit}
                  value={form.footer_nav_title || ''}
                  onChange={(e) => setForm({ ...form, footer_nav_title: e.target.value })}
                  placeholder={PROFILE_COPY_DEFAULTS.footer_nav_title}
                  className={fieldCls}
                />
              </div>
              <div>
                <label className={labelCls}>Judul Kolom Tautan Instansi</label>
                <input
                  type="text"
                  maxLength={80}
                  disabled={!canEdit}
                  value={form.footer_links_title || ''}
                  onChange={(e) => setForm({ ...form, footer_links_title: e.target.value })}
                  placeholder={PROFILE_COPY_DEFAULTS.footer_links_title}
                  className={fieldCls}
                />
              </div>
              <div>
                <label className={labelCls}>Judul Kolom Kontak Footer</label>
                <input
                  type="text"
                  maxLength={80}
                  disabled={!canEdit}
                  value={form.footer_contact_title || ''}
                  onChange={(e) => setForm({ ...form, footer_contact_title: e.target.value })}
                  placeholder={PROFILE_COPY_DEFAULTS.footer_contact_title}
                  className={fieldCls}
                />
              </div>
              <div>
                <label className={labelCls}>Label Media Sosial</label>
                <input
                  type="text"
                  maxLength={80}
                  disabled={!canEdit}
                  value={form.footer_social_title || ''}
                  onChange={(e) => setForm({ ...form, footer_social_title: e.target.value })}
                  placeholder={PROFILE_COPY_DEFAULTS.footer_social_title}
                  className={fieldCls}
                />
              </div>
            </div>
            <div>
              <label className={labelCls}>Teks Hak Cipta Footer</label>
              <input
                type="text"
                maxLength={120}
                disabled={!canEdit}
                value={form.footer_copyright || ''}
                onChange={(e) => setForm({ ...form, footer_copyright: e.target.value })}
                placeholder={PROFILE_COPY_DEFAULTS.footer_copyright}
                className={fieldCls}
              />
            </div>
          </div>

          {/* Official Social Media Links */}
          <div className="glass-panel rounded-2xl p-6 space-y-4">
            <div className="pb-3 border-b border-[#E2E8F0]">
              <h3 className="font-editorial text-lg font-semibold text-[#0F172A]">
                Media Sosial Resmi Madrasah
              </h3>
              <p className="text-xs text-[#64748B] mt-0.5">
                Ikon media sosial di footer publik hanya akan tampil untuk tautan yang diisi dengan URL valid (diawali https://).
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className={labelCls}>Instagram</label>
                <input
                  type="url"
                  disabled={!canEdit}
                  value={form.social_instagram || ''}
                  onChange={(e) => setForm({ ...form, social_instagram: e.target.value })}
                  placeholder="https://instagram.com/mtsn2kotatangerang"
                  className={`${fieldCls} font-mono text-xs`}
                />
              </div>
              <div>
                <label className={labelCls}>YouTube</label>
                <input
                  type="url"
                  disabled={!canEdit}
                  value={form.social_youtube || ''}
                  onChange={(e) => setForm({ ...form, social_youtube: e.target.value })}
                  placeholder="https://youtube.com/@mtsn2kotatangerang"
                  className={`${fieldCls} font-mono text-xs`}
                />
              </div>
              <div>
                <label className={labelCls}>Facebook</label>
                <input
                  type="url"
                  disabled={!canEdit}
                  value={form.social_facebook || ''}
                  onChange={(e) => setForm({ ...form, social_facebook: e.target.value })}
                  placeholder="https://facebook.com/mtsn2kotatangerang"
                  className={`${fieldCls} font-mono text-xs`}
                />
              </div>
              <div>
                <label className={labelCls}>TikTok</label>
                <input
                  type="url"
                  disabled={!canEdit}
                  value={form.social_tiktok || ''}
                  onChange={(e) => setForm({ ...form, social_tiktok: e.target.value })}
                  placeholder="https://tiktok.com/@mtsn2kotatangerang"
                  className={`${fieldCls} font-mono text-xs`}
                />
              </div>
              <div className="md:col-span-2">
                <label className={labelCls}>WhatsApp Resmi / Humas (Gunakan format wa.me)</label>
                <input
                  type="url"
                  disabled={!canEdit}
                  value={form.social_whatsapp || ''}
                  onChange={(e) => setForm({ ...form, social_whatsapp: e.target.value })}
                  placeholder="https://wa.me/6281234567890"
                  className={`${fieldCls} font-mono text-xs`}
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </form>
  );
}

// =============================================================================
// 5. MESSAGES MANAGER (INBOX)
// =============================================================================

interface MessagesManagerProps {
  messages: ContactMessage[];
  canManage: boolean;
  onToggleRead: (id: string, isRead: boolean) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export function MessagesManager({
  messages,
  canManage,
  onToggleRead,
  onDelete,
}: MessagesManagerProps) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unread' | 'read'>('all');
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(messages[0]?.id || null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return messages
      .filter((m) =>
        statusFilter === 'all' ? true : statusFilter === 'unread' ? !m.is_read : m.is_read,
      )
      .filter((m) =>
        !q
          ? true
          : m.sender_name.toLowerCase().includes(q) ||
            m.sender_email.toLowerCase().includes(q) ||
            m.subject.toLowerCase().includes(q) ||
            m.message.toLowerCase().includes(q),
      );
  }, [messages, query, statusFilter]);

  useEffect(() => {
    setPage(1);
  }, [query, statusFilter]);

  const paginated = useMemo(
    () => filtered.slice((page - 1) * TABLE_PAGE_SIZE, page * TABLE_PAGE_SIZE),
    [filtered, page],
  );

  const active = filtered.find((m) => m.id === selectedId) || paginated[0] || null;

  function handleExportCsv() {
    downloadCsv(
      'pesan-masuk-mtsn2.csv',
      ['Tanggal', 'Pengirim', 'Email', 'Telepon', 'Subjek', 'Status', 'Pesan'],
      filtered.map((m) => [
        formatDateId(m.created_at),
        m.sender_name,
        m.sender_email,
        m.sender_phone,
        m.subject,
        m.is_read ? 'Sudah Dibaca' : 'Baru',
        m.message,
      ]),
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="font-editorial text-2xl font-semibold text-[#102B52] tracking-tight">Pesan Masuk</h2>
          <p className="text-sm text-[#475569] mt-0.5">
            Daftar pesan dan pertanyaan yang dikirim melalui formulir kontak Portal Publik.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] hover:border-[#94A3B8] text-[#334155] text-xs font-semibold px-3.5 py-2.5 shadow-[0_1px_2px_rgba(16,43,82,0.04)] transition-all duration-150 cursor-pointer self-start sm:self-auto whitespace-nowrap"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Ekspor CSV</span>
        </button>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_2px_rgba(16,43,82,0.03)] p-3">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#F1F5F9] border border-[#E2E8F0]">
          {(
            [
              { key: 'all', label: 'Semua Pesan' },
              { key: 'unread', label: 'Belum Dibaca' },
              { key: 'read', label: 'Sudah Dibaca' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all duration-150 cursor-pointer whitespace-nowrap ${
                statusFilter === tab.key
                  ? 'bg-[#2563EB] text-white shadow-[0_1px_2px_rgba(16,43,82,0.16)]'
                  : 'text-[#475569] hover:text-[#102B52] hover:bg-white/70'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="h-4 w-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari pengirim atau subjek..."
            className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#94A3B8] pl-9 pr-3.5 py-2 text-sm text-[#0F172A] transition-all duration-150 focus:bg-white focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(16,43,82,0.04)] py-16 text-center text-sm text-[#64748B]">
          Tidak ada pesan yang cocok dengan filter.
        </div>
      ) : (
        <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(16,43,82,0.04)] overflow-hidden">
          <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[420px]">
            {/* Message List */}
            <div className="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-[#E2E8F0] divide-y divide-[#F1F5F9]">
              {paginated.map((msg) => (
                <button
                  key={msg.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(msg.id);
                    if (canManage && !msg.is_read) {
                      onToggleRead(msg.id, true).catch(() => {});
                    }
                  }}
                  className={`w-full text-left px-4 py-4 transition-colors cursor-pointer ${
                    active?.id === msg.id ? 'bg-[#EFF6FF]' : 'hover:bg-[#F8FAFC]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#0F172A] truncate">
                      {msg.is_read ? (
                        <MailOpen className="h-3.5 w-3.5 text-[#64748B] shrink-0" />
                      ) : (
                        <Mail className="h-3.5 w-3.5 text-[#2563EB] shrink-0" />
                      )}
                      <span className="truncate">{msg.sender_name}</span>
                    </span>
                    <span className="text-xs text-[#64748B] shrink-0 tabular-nums">
                      {formatDateId(msg.created_at)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs font-medium text-[#334155] truncate">{msg.subject}</p>
                  <p className="mt-0.5 text-xs text-[#64748B] line-clamp-1">{msg.message}</p>
                </button>
              ))}
            </div>

            {/* Reader Panel */}
            <div className="lg:col-span-7 p-6 sm:p-7 flex flex-col justify-between bg-white">
              {active ? (
                <>
                  <div>
                    <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#E2E8F0]">
                      <div>
                        <h3 className="font-editorial text-xl font-semibold text-[#102B52]">
                          {active.subject}
                        </h3>
                        <p className="mt-1 text-xs text-[#475569]">
                          Dari <strong className="text-[#0F172A]">{active.sender_name}</strong> · {active.sender_email}
                          {active.sender_phone ? ` · ${active.sender_phone}` : ''}
                        </p>
                        <p className="mt-0.5 text-xs text-[#64748B] tabular-nums">
                          Diterima {formatDateId(active.created_at)}
                        </p>
                      </div>
                    </div>
                    <p className="mt-5 text-sm leading-relaxed text-[#334155] whitespace-pre-line">
                      {active.message}
                    </p>
                  </div>

                  {canManage && (
                    <div className="mt-8 pt-4 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => onToggleRead(active.id, !active.is_read).catch(() => {})}
                        className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 -ml-2 text-xs font-semibold text-[#2563EB] hover:bg-[#EFF6FF] hover:text-[#1D4ED8] transition-colors cursor-pointer"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        <span>
                          {active.is_read ? 'Tandai Belum Dibaca' : 'Tandai Sudah Dibaca'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(active.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 hover:text-red-800 transition-colors cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                        <span>Hapus Pesan</span>
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <p className="text-sm text-[#64748B] my-auto text-center">
                  Pilih pesan di sebelah kiri untuk membaca isi lengkapnya.
                </p>
              )}
            </div>
          </div>

          <Pagination
            totalItems={filtered.length}
            page={page}
            pageSize={TABLE_PAGE_SIZE}
            onPageChange={setPage}
          />
        </div>
      )}

      {confirmDeleteId && (
        <ConfirmDeleteModal
          title="Hapus Pesan Ini?"
          message="Pesan masuk akan dihapus secara permanen."
          busy={busy}
          onCancel={() => setConfirmDeleteId(null)}
          onConfirm={async () => {
            setBusy(true);
            try {
              await onDelete(confirmDeleteId);
              if (selectedId === confirmDeleteId) setSelectedId(null);
              setConfirmDeleteId(null);
            } catch {
              // handled by toast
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
// 6. ACTIVITY AUDIT LOG VIEW
// =============================================================================

export function ActivityLogView({ logs }: { logs: ActivityLog[] }) {
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return logs.filter(
      (l) =>
        !q ||
        l.summary.toLowerCase().includes(q) ||
        l.actor_email.toLowerCase().includes(q) ||
        l.action.toLowerCase().includes(q) ||
        l.entity.toLowerCase().includes(q),
    );
  }, [logs, query]);

  useEffect(() => {
    setPage(1);
  }, [query]);

  const paginated = useMemo(
    () => filtered.slice((page - 1) * TABLE_PAGE_SIZE, page * TABLE_PAGE_SIZE),
    [filtered, page],
  );

  function handleExportCsv() {
    downloadCsv(
      'log-aktivitas-mtsn2.csv',
      ['Waktu', 'Aktor', 'Peran', 'Aksi', 'Entitas', 'Ringkasan'],
      filtered.map((l) => [
        l.created_at,
        l.actor_email,
        ROLE_LABELS[l.actor_role],
        l.action,
        l.entity,
        l.summary,
      ]),
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="font-editorial text-2xl font-semibold text-[#102B52] tracking-tight">
            Log Aktivitas Pengguna
          </h2>
          <p className="text-sm text-[#475569] mt-0.5">
            Catatan audit otomatis untuk login, perubahan konten, backup, dan konfigurasi sistem.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] hover:border-[#94A3B8] text-[#334155] text-xs font-semibold px-3.5 py-2 shadow-[0_1px_2px_rgba(16,43,82,0.04)] transition-all duration-150 cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Cetak</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] hover:border-[#94A3B8] text-[#334155] text-xs font-semibold px-3.5 py-2 shadow-[0_1px_2px_rgba(16,43,82,0.04)] transition-all duration-150 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Ekspor CSV</span>
          </button>
        </div>
      </div>

      <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_2px_rgba(16,43,82,0.03)] p-3">
        <div className="relative w-full md:w-80">
          <Search className="h-4 w-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari email, aksi, atau ringkasan..."
            className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#94A3B8] pl-9 pr-3.5 py-2 text-sm text-[#0F172A] transition-all duration-150 focus:bg-white focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none"
          />
        </div>
      </div>

      <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(16,43,82,0.04)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[720px]">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569]">
                <th className="py-3.5 px-4">Waktu</th>
                <th className="py-3.5 px-4">Pengguna</th>
                <th className="py-3.5 px-4">Aksi</th>
                <th className="py-3.5 px-4">Aktivitas</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] text-sm">
              {paginated.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-14 text-center text-[#64748B]">
                    Belum ada catatan aktivitas.
                  </td>
                </tr>
              ) : (
                paginated.map((log) => (
                  <tr key={log.id} className="hover:bg-[#F8FAFC] transition-colors">
                    <td className="py-3.5 px-4 text-xs text-[#64748B] tabular-nums whitespace-nowrap">
                      {formatDateId(log.created_at)}
                    </td>
                    <td className="py-3.5 px-4 text-xs">
                      <p className="font-semibold text-[#0F172A]">{log.actor_email}</p>
                      <p className="text-[#8F6B1A] mt-0.5">{ROLE_LABELS[log.actor_role]}</p>
                    </td>
                    <td className="py-3.5 px-4 text-xs font-mono font-semibold text-[#102B52]">
                      {log.action}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#334155]">{log.summary}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pagination
          totalItems={filtered.length}
          page={page}
          pageSize={TABLE_PAGE_SIZE}
          onPageChange={setPage}
        />
      </div>
    </div>
  );
}

// =============================================================================
// Shared Confirm Modal
// =============================================================================

function ConfirmDeleteModal({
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E3B]/55 backdrop-blur-[2px] p-4"
      onClick={onCancel}
    >
      <div
        className="animate-modal-in w-full max-w-sm bg-white border border-[#E2E8F0] rounded-2xl p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="font-editorial text-lg font-semibold text-[#0F172A]">{title}</h3>
        <p className="mt-2 text-sm text-[#475569] leading-relaxed">{message}</p>
        <div className="mt-6 flex justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 rounded-lg text-sm font-medium text-[#475569] hover:bg-[#F1F5F9] transition-colors cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className="px-4 py-2 rounded-lg bg-red-700 hover:bg-red-800 active:scale-[0.99] disabled:opacity-60 text-white text-sm font-medium shadow-sm transition-all duration-150 cursor-pointer"
          >
            {busy ? 'Menghapus...' : 'Hapus'}
          </button>
        </div>
      </div>
    </div>
  );
}
