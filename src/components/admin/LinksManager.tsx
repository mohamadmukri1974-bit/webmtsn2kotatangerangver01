import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Download,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { DynamicLink, IconKey, LinkLocation } from '../../types/cms';
import {
  ICON_MAP,
  ICON_OPTIONS,
  LOCATION_LABELS,
  downloadCsv,
  isValidHttpOrRelativeUrl,
  sanitizeUrl,
} from '../../lib/utils';
import { findDuplicateLink } from '../../lib/cmsService';
import { OFFICIAL_FOOTER_LINK_PRESETS } from '../../lib/seedData';
import { Pagination } from '../common/Pagination';

interface LinksManagerProps {
  links: DynamicLink[];
  canEdit: boolean;
  onSave: (link: Omit<DynamicLink, 'id'> & { id?: string }) => Promise<void>;
  onSwapOrder: (linkId: string, direction: 'up' | 'down') => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

const PAGE_SIZE = 8;

const EMPTY_FORM: Omit<DynamicLink, 'id'> = {
  label: '',
  url: 'https://',
  description: '',
  icon: 'laptop',
  location: 'service_card',
  sort_order: 1,
  open_new_tab: true,
  is_active: true,
};

export function LinksManager({
  links,
  canEdit,
  onSave,
  onSwapOrder,
  onDelete,
}: LinksManagerProps) {
  const [locationFilter, setLocationFilter] = useState<'all' | LinkLocation>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<Omit<DynamicLink, 'id'>>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  const filteredLinks = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...links]
      .filter((l) => (locationFilter === 'all' ? true : l.location === locationFilter))
      .filter((l) =>
        statusFilter === 'all' ? true : statusFilter === 'active' ? l.is_active : !l.is_active,
      )
      .filter((l) =>
        !q
          ? true
          : l.label.toLowerCase().includes(q) ||
            l.url.toLowerCase().includes(q) ||
            l.description.toLowerCase().includes(q),
      )
      .sort((a, b) => {
        if (locationFilter === 'all' && a.location !== b.location) {
          return a.location.localeCompare(b.location);
        }
        return a.sort_order - b.sort_order || a.label.localeCompare(b.label);
      });
  }, [links, locationFilter, statusFilter, query]);

  useEffect(() => {
    setPage(1);
  }, [locationFilter, statusFilter, query]);

  const paginatedLinks = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filteredLinks.slice(start, start + PAGE_SIZE);
  }, [filteredLinks, page]);

  function openCreate() {
    const targetLocation: LinkLocation =
      locationFilter === 'all' ? 'service_card' : locationFilter;
    const sameGroup = links.filter((l) => l.location === targetLocation);
    const nextOrder =
      sameGroup.length > 0 ? Math.max(...sameGroup.map((l) => l.sort_order)) + 1 : 1;
    setEditingId(null);
    setForm({ ...EMPTY_FORM, location: targetLocation, sort_order: nextOrder });
    setFormError(null);
    setModalOpen(true);
  }

  function openEdit(link: DynamicLink) {
    setEditingId(link.id);
    setForm({
      label: link.label,
      url: link.url,
      description: link.description || '',
      icon: link.icon,
      location: link.location,
      sort_order: link.sort_order,
      open_new_tab: link.open_new_tab,
      is_active: link.is_active,
    });
    setFormError(null);
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    if (!form.label.trim()) {
      setFormError('Label menu / tautan wajib diisi.');
      return;
    }
    if (!isValidHttpOrRelativeUrl(form.url)) {
      setFormError('URL tujuan harus diawali https://, http://, /, #, mailto:, atau tel:.');
      return;
    }
    if (
      findDuplicateLink(links, {
        id: editingId || undefined,
        label: form.label,
        location: form.location,
      })
    ) {
      setFormError(
        `Label "${form.label.trim()}" sudah digunakan di ${LOCATION_LABELS[form.location]}.`,
      );
      return;
    }

    setBusy(true);
    try {
      await onSave({
        ...form,
        id: editingId || undefined,
        label: form.label.trim(),
        url: form.url.trim(),
        description: form.description.trim(),
        sort_order: Math.max(1, Number(form.sort_order) || 1),
      });
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan tautan.');
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleActive(link: DynamicLink) {
    if (!canEdit || busy) return;
    setBusy(true);
    try {
      await onSave({ ...link, is_active: !link.is_active });
    } catch {
      // handled by toast in parent
    } finally {
      setBusy(false);
    }
  }

  async function handleSwap(linkId: string, direction: 'up' | 'down') {
    if (!canEdit || busy) return;
    setBusy(true);
    try {
      await onSwapOrder(linkId, direction);
    } catch {
      // handled by toast in parent
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteConfirmId) return;
    setBusy(true);
    try {
      await onDelete(deleteConfirmId);
      setDeleteConfirmId(null);
    } catch {
      // handled by toast in parent
    } finally {
      setBusy(false);
    }
  }

  const activeFooterCount = useMemo(
    () => links.filter((l) => l.location === 'footer' && l.is_active).length,
    [links],
  );

  async function handlePopulateFooterPresets() {
    if (!canEdit || busy) return;
    setBusy(true);
    try {
      let current = [...links];
      for (const preset of OFFICIAL_FOOTER_LINK_PRESETS) {
        if (!findDuplicateLink(current, { label: preset.label, location: 'footer' })) {
          await onSave(preset);
          current = [...current, { ...preset, id: `tmp-${preset.label}` }];
        }
      }
      setLocationFilter('footer');
    } catch {
      // error toast shown by parent
    } finally {
      setBusy(false);
    }
  }

  function handleExportCsv() {
    downloadCsv(
      'tautan-dinamis-mtsn2.csv',
      ['Urutan', 'Label', 'URL', 'Lokasi', 'Tab Baru', 'Status', 'Deskripsi'],
      filteredLinks.map((l) => [
        l.sort_order,
        l.label,
        l.url,
        LOCATION_LABELS[l.location],
        l.open_new_tab ? 'Ya' : 'Tidak',
        l.is_active ? 'Aktif' : 'Nonaktif',
        l.description,
      ]),
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="font-editorial text-2xl font-semibold text-[#102B52] tracking-tight">
            Kelola Menu & Tautan Dinamis
          </h2>
          <p className="text-sm text-[#475569] mt-0.5">
            Atur label, ikon, urutan tampil, target tab, dan lokasi tampil menu pada Portal Publik.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] hover:border-[#94A3B8] text-[#334155] text-xs font-semibold px-3.5 py-2.5 shadow-[0_1px_2px_rgba(16,43,82,0.04)] transition-all duration-150 cursor-pointer whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Ekspor CSV</span>
          </button>

          {canEdit && (activeFooterCount === 0 || locationFilter === 'footer') && (
            <button
              type="button"
              disabled={busy}
              onClick={handlePopulateFooterPresets}
              className="inline-flex items-center gap-2 rounded-xl border border-[#D6AE54]/60 bg-[#FEF8E8] hover:bg-[#FDEFC7] disabled:opacity-60 text-[#8F6B1A] text-xs font-semibold px-3.5 py-2.5 transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{busy ? 'Mengisi...' : 'Isi Tautan Footer Resmi'}</span>
            </button>
          )}

          {canEdit && (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] active:scale-[0.99] text-white text-sm font-medium px-4 py-2.5 shadow-[0_4px_12px_rgba(37,99,235,0.22)] transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-4 w-4 text-[#F2DFAD]" />
              <span>Tambah Tautan</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3 glass-card rounded-2xl p-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#F1F5F9] border border-[#E2E8F0]">
            {(
              [
                { key: 'all', label: 'Semua Lokasi' },
                { key: 'navbar', label: 'Navbar Dropdown' },
                { key: 'service_card', label: 'Kartu Layanan' },
                { key: 'footer', label: 'Footer' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setLocationFilter(tab.key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                  locationFilter === tab.key
                    ? 'bg-[#2563EB] text-white shadow-[0_2px_6px_rgba(37,99,235,0.24)]'
                    : 'text-[#475569] hover:text-[#102B52] hover:bg-white/80'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter status tautan"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'inactive')}
            className="rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#94A3B8] px-3 py-2 text-xs font-medium text-[#334155] transition-all duration-150 focus:bg-white focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none"
          >
            <option value="all">Semua Status</option>
            <option value="active">Aktif</option>
            <option value="inactive">Nonaktif</option>
          </select>
        </div>

        <div className="relative w-full xl:w-72">
          <Search className="h-4 w-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari label atau URL..."
            className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#94A3B8] pl-9 pr-3.5 py-2 text-sm text-[#0F172A] transition-all duration-150 focus:bg-white focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none"
          />
        </div>
      </div>

      {/* Data Table */}
      <div className="glass-panel rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[780px]">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569]">
                <th className="py-3.5 px-4 w-24 text-center">Urutan</th>
                <th className="py-3.5 px-4">Menu / Tautan</th>
                <th className="py-3.5 px-4">Lokasi Tampil</th>
                <th className="py-3.5 px-4">Target</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] text-sm">
              {paginatedLinks.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-14 text-center text-[#64748B]">
                    Belum ada tautan yang sesuai dengan filter.
                  </td>
                </tr>
              ) : (
                paginatedLinks.map((link) => {
                  const Icon = ICON_MAP[link.icon] || ICON_MAP['globe'];
                  return (
                    <tr key={link.id} className="hover:bg-[#F8FAFC] transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center justify-center gap-1.5">
                          <span className="font-mono text-xs font-semibold text-[#0F172A] w-6 text-center tabular-nums">
                            {link.sort_order}
                          </span>
                          {canEdit && (
                            <div className="flex flex-col">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleSwap(link.id, 'up')}
                                aria-label="Tukar ke atas"
                                className="p-0.5 rounded text-[#64748B] hover:text-[#2563EB] hover:bg-[#EFF6FF] disabled:opacity-30 transition-colors cursor-pointer"
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleSwap(link.id, 'down')}
                                aria-label="Tukar ke bawah"
                                className="p-0.5 rounded text-[#64748B] hover:text-[#2563EB] hover:bg-[#EFF6FF] disabled:opacity-30 transition-colors cursor-pointer"
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="flex items-start gap-3">
                          <div className="h-9 w-9 rounded-xl bg-[#EFF6FF] border border-[#DBEAFE] text-[#2563EB] flex items-center justify-center shrink-0 mt-0.5">
                            <Icon className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-[#0F172A]">{link.label}</p>
                            <a
                              href={sanitizeUrl(link.url)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-mono text-[#64748B] hover:text-[#2563EB] max-w-[280px] truncate transition-colors"
                            >
                              <span className="truncate">{link.url}</span>
                              <ArrowUpRight className="h-3 w-3 shrink-0" />
                            </a>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-xs text-[#334155]">
                        {LOCATION_LABELS[link.location]}
                      </td>

                      <td className="py-3.5 px-4 text-xs text-[#475569]">
                        {link.open_new_tab ? 'Tab Baru' : 'Tab Sama'}
                      </td>

                      <td className="py-3.5 px-4">
                        <button
                          type="button"
                          disabled={!canEdit || busy}
                          onClick={() => handleToggleActive(link)}
                          className={`inline-flex items-center gap-2.5 text-xs font-semibold ${
                            canEdit ? 'cursor-pointer' : 'cursor-default opacity-75'
                          } ${link.is_active ? 'text-[#2563EB]' : 'text-[#64748B]'}`}
                        >
                          <span
                            className={`relative inline-flex h-5 w-9 rounded-full items-center transition-colors duration-150 ${
                              link.is_active ? 'bg-[#2563EB]' : 'bg-[#CBD5E1]'
                            }`}
                          >
                            <span
                              className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow-sm transition-transform duration-150 ${
                                link.is_active ? 'translate-x-[18px]' : 'translate-x-[3px]'
                              }`}
                            />
                          </span>
                          <span>{link.is_active ? 'Aktif' : 'Nonaktif'}</span>
                        </button>
                      </td>

                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        {canEdit ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEdit(link)}
                              aria-label={`Edit ${link.label}`}
                              className="p-2 rounded-lg text-[#475569] hover:text-[#2563EB] hover:bg-[#EFF6FF] transition-colors cursor-pointer"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteConfirmId(link.id)}
                              aria-label={`Hapus ${link.label}`}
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
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <Pagination
          totalItems={filteredLinks.length}
          page={page}
          pageSize={PAGE_SIZE}
          onPageChange={setPage}
        />
      </div>

      {/* Add/Edit Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E3B]/55 backdrop-blur-[2px] p-4 overflow-y-auto"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="animate-modal-in w-full max-w-xl glass-modal rounded-[18px] max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E8F0]">
              <h3 className="font-editorial text-xl font-semibold text-[#102B52]">
                {editingId ? 'Edit Menu & Tautan' : 'Tambah Menu & Tautan Baru'}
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
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                    Label Menu *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={form.label}
                    onChange={(e) => setForm({ ...form, label: e.target.value })}
                    placeholder="Misal: PPDB Online"
                    className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#94A3B8] px-3.5 py-2.5 text-sm text-[#0F172A] transition-all duration-150 focus:bg-white focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                    Urutan Tampil
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={999}
                    value={form.sort_order}
                    onChange={(e) =>
                      setForm({ ...form, sort_order: Number(e.target.value) || 1 })
                    }
                    className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#94A3B8] px-3.5 py-2.5 text-sm text-[#0F172A] tabular-nums transition-all duration-150 focus:bg-white focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                  URL Tujuan *
                </label>
                <input
                  type="text"
                  required
                  value={form.url}
                  onChange={(e) => setForm({ ...form, url: e.target.value })}
                  placeholder="https://contoh.kemenag.go.id atau #profil"
                  className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#94A3B8] px-3.5 py-2.5 text-sm font-mono text-[#0F172A] transition-all duration-150 focus:bg-white focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                    Lokasi Tampil
                  </label>
                  <select
                    value={form.location}
                    onChange={(e) =>
                      setForm({ ...form, location: e.target.value as LinkLocation })
                    }
                    className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#94A3B8] px-3.5 py-2.5 text-sm text-[#0F172A] transition-all duration-150 focus:bg-white focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none"
                  >
                    <option value="navbar">Dropdown Navbar (Layanan)</option>
                    <option value="service_card">Kartu Layanan & Tautan Cepat</option>
                    <option value="footer">Tautan Footer</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                    Ikon Tampilan
                  </label>
                  <select
                    value={form.icon}
                    onChange={(e) => setForm({ ...form, icon: e.target.value as IconKey })}
                    className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#94A3B8] px-3.5 py-2.5 text-sm text-[#0F172A] transition-all duration-150 focus:bg-white focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none"
                  >
                    {ICON_OPTIONS.map((opt) => (
                      <option key={opt.key} value={opt.key}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                  Deskripsi Singkat
                </label>
                <textarea
                  rows={2}
                  maxLength={400}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Penjelasan singkat fungsi tautan layanan..."
                  className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#94A3B8] px-3.5 py-2.5 text-sm text-[#0F172A] transition-all duration-150 focus:bg-white focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-6 pt-2">
                <label className="inline-flex items-center gap-2.5 text-sm text-[#0F172A] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.open_new_tab}
                    onChange={(e) => setForm({ ...form, open_new_tab: e.target.checked })}
                    className="h-4 w-4 rounded accent-[#2563EB]"
                  />
                  <span>Buka di tab baru</span>
                </label>

                <label className="inline-flex items-center gap-2.5 text-sm text-[#0F172A] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.is_active}
                    onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                    className="h-4 w-4 rounded accent-[#2563EB]"
                  />
                  <span>Aktif (tampilkan di portal publik)</span>
                </label>
              </div>

              {formError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
                  {formError}
                </div>
              )}

              <div className="pt-4 border-t border-[#E2E8F0] flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl text-sm font-medium text-[#475569] hover:bg-[#F1F5F9] transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] active:scale-[0.99] disabled:opacity-60 text-white text-sm font-medium shadow-sm transition-all duration-150 cursor-pointer"
                >
                  {busy ? 'Menyimpan...' : editingId ? 'Simpan Perubahan' : 'Simpan Tautan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirmId && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E3B]/55 backdrop-blur-[2px] p-4"
          onClick={() => setDeleteConfirmId(null)}
        >
          <div
            className="animate-modal-in w-full max-w-sm bg-white border border-[#E2E8F0] rounded-[18px] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-editorial text-lg font-semibold text-[#102B52]">
              Hapus Tautan Ini?
            </h3>
            <p className="mt-2 text-sm text-[#475569] leading-relaxed">
              Tautan akan dihapus permanen dan tidak lagi tampil pada Portal Publik.
            </p>
            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteConfirmId(null)}
                className="px-4 py-2 rounded-xl text-sm font-medium text-[#475569] hover:bg-[#F1F5F9] transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-lg bg-red-700 hover:bg-red-800 active:scale-[0.99] disabled:opacity-60 text-white text-sm font-medium shadow-sm transition-all duration-150 cursor-pointer"
              >
                {busy ? 'Menghapus...' : 'Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
