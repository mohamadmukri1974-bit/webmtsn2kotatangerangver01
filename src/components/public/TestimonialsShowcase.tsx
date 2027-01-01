import { useEffect, useMemo, useRef, useState, type FormEvent, type TouchEvent } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Images,
  MessageSquarePlus,
  Send,
  Star,
  X,
} from 'lucide-react';
import type { TestimonialMessage } from '../../types/cms';
import { isValidImageRef } from '../../lib/utils';
import { SafeImage } from '../common/SafeImage';

interface TestimonialsShowcaseProps {
  items: TestimonialMessage[];
  onSubmitPublicTestimonial: (
    payload: Omit<TestimonialMessage, 'id' | 'is_published' | 'sort_order' | 'created_at' | 'updated_at'>,
  ) => Promise<void>;
}

const AVATAR_TINTS = [
  'bg-[#FEF3C7] text-[#B45309] border-[#FCD34D]/60',
  'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]',
  'bg-[#ECFEFF] text-[#0E7490] border-[#A5F3FC]',
  'bg-[#F3E8FF] text-[#6D28D9] border-[#DDD6FE]',
  'bg-[#DCFCE7] text-[#15803D] border-[#BBF7D0]',
];

function getInitial(name: string): string {
  const clean = name.trim();
  return clean ? clean.charAt(0).toUpperCase() : '?';
}

function getTintClass(name: string): string {
  const code = name.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  return AVATAR_TINTS[code % AVATAR_TINTS.length];
}

function StarRow({ rating, size = 'sm' }: { rating: number; size?: 'sm' | 'md' }) {
  const clamped = Math.min(5, Math.max(1, Math.round(rating || 5)));
  const iconCls = size === 'md' ? 'h-4.5 w-4.5' : 'h-3.5 w-3.5 sm:h-4 sm:w-4';
  return (
    <div className="inline-flex items-center gap-0.5 shrink-0" aria-label={`Rating ${clamped} dari 5 bintang`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          className={`${iconCls} ${
            star <= clamped ? 'text-[#F5B301] fill-[#F5B301]' : 'text-[#E2E8F0] fill-[#E2E8F0]'
          }`}
        />
      ))}
    </div>
  );
}

export function TestimonialsShowcase({
  items,
  onSubmitPublicTestimonial,
}: TestimonialsShowcaseProps) {
  const publishedItems = useMemo(
    () => items.filter((item) => item.is_published),
    [items],
  );

  // Build dynamic group tabs from actual Firestore records
  const groups = useMemo(() => {
    const map = new Map<string, number>();
    publishedItems.forEach((item) => {
      const key = (item.group_label || 'Alumni').trim();
      map.set(key, (map.get(key) || 0) + 1);
    });
    return Array.from(map.entries()).map(([label, count]) => ({ label, count }));
  }, [publishedItems]);

  const [selectedGroup, setSelectedGroup] = useState<string>('ALL');
  const [activeIndex, setActiveIndex] = useState(0);
  const [detailItem, setDetailItem] = useState<TestimonialMessage | null>(null);
  const [detailImgIndex, setDetailImgIndex] = useState(0);
  const [formOpen, setFormOpen] = useState(false);

  // Touch swipe tracking for mobile carousel
  const touchStartX = useRef<number | null>(null);

  // Public submission form state
  const [senderName, setSenderName] = useState('');
  const [senderRole, setSenderRole] = useState('');
  const [groupLabel, setGroupLabel] = useState('Alumni');
  const [rating, setRating] = useState(5);
  const [message, setMessage] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [attachmentLines, setAttachmentLines] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState(false);

  // Reset selected group if it no longer exists
  useEffect(() => {
    if (selectedGroup !== 'ALL' && !groups.some((g) => g.label === selectedGroup)) {
      setSelectedGroup('ALL');
    }
  }, [groups, selectedGroup]);

  const filteredItems = useMemo(() => {
    if (selectedGroup === 'ALL') return publishedItems;
    return publishedItems.filter(
      (item) => (item.group_label || 'Alumni').trim() === selectedGroup,
    );
  }, [publishedItems, selectedGroup]);

  useEffect(() => {
    setActiveIndex(0);
  }, [selectedGroup, filteredItems.length]);

  // Close modals on Escape & arrow keys inside detail lightbox
  useEffect(() => {
    if (!detailItem && !formOpen) return;
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setDetailItem(null);
        setFormOpen(false);
      } else if (detailItem && detailItem.attachment_urls.length > 1) {
        if (e.key === 'ArrowRight') {
          setDetailImgIndex((prev) => (prev + 1) % detailItem.attachment_urls.length);
        } else if (e.key === 'ArrowLeft') {
          setDetailImgIndex(
            (prev) => (prev - 1 + detailItem.attachment_urls.length) % detailItem.attachment_urls.length,
          );
        }
      }
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [detailItem, formOpen]);

  const count = filteredItems.length;
  const goPrev = () => {
    if (count <= 1) return;
    setActiveIndex((prev) => (prev - 1 + count) % count);
  };
  const goNext = () => {
    if (count <= 1) return;
    setActiveIndex((prev) => (prev + 1) % count);
  };

  function handleTouchStart(e: TouchEvent) {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  }

  function handleTouchEnd(e: TouchEvent) {
    if (touchStartX.current === null) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const delta = endX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(delta) > 45) {
      if (delta < 0) goNext();
      else goPrev();
    }
  }

  function openDetail(item: TestimonialMessage) {
    setDetailItem(item);
    setDetailImgIndex(0);
  }

  async function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(false);

    if (!senderName.trim() || !message.trim()) {
      setFormError('Nama dan isi pesan/kesan wajib diisi.');
      return;
    }
    const cleanAvatar = avatarUrl.trim();
    if (cleanAvatar && !isValidImageRef(cleanAvatar)) {
      setFormError('URL foto profil harus diawali https://, http://, atau /.');
      return;
    }
    const parsedUrls = attachmentLines
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(0, 6);
    const badUrl = parsedUrls.find((u) => !isValidImageRef(u));
    if (badUrl) {
      setFormError(`URL lampiran karya tidak valid: ${badUrl}`);
      return;
    }

    setSubmitting(true);
    try {
      await onSubmitPublicTestimonial({
        sender_name: senderName.trim(),
        sender_role: senderRole.trim(),
        group_label: groupLabel.trim() || 'Alumni',
        rating,
        message: message.trim(),
        avatar_url: cleanAvatar,
        attachment_urls: parsedUrls,
      });
      setSenderName('');
      setSenderRole('');
      setGroupLabel('Alumni');
      setRating(5);
      setMessage('');
      setAvatarUrl('');
      setAttachmentLines('');
      setFormSuccess(true);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal mengirim pesan. Coba lagi nanti.');
    } finally {
      setSubmitting(false);
    }
  }

  // Compute circular signed offset from active index for stacked deck visuals
  function getOffset(index: number): number {
    if (count <= 1) return 0;
    let diff = index - activeIndex;
    const half = Math.floor(count / 2);
    if (diff > half) diff -= count;
    if (diff < -half) diff += count;
    return diff;
  }

  return (
    <section
      id="testimoni"
      className="relative py-16 lg:py-24 bg-[#F8FAFC] border-b border-[#E2E8F0] overflow-hidden"
    >
      <div className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 h-64 w-[700px] rounded-full bg-[#2563EB]/5 blur-3xl" aria-hidden="true" />

      <div className="relative mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
        {/* Centered Header */}
        <div className="text-center max-w-2xl mx-auto">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FEF3C7] border border-[#F5D06A]/60 px-3.5 py-1 text-[11px] font-bold tracking-wide text-[#92400E] uppercase">
            Pesan &amp; Testimoni
          </span>
          <h2 className="mt-4 font-editorial text-3xl sm:text-4xl font-bold text-[#102B52] tracking-tight">
            Apa Kata Alumni &amp; Karya Nyata Mereka
          </h2>
          <p className="mt-3 text-sm sm:text-base text-[#64748B] leading-relaxed">
            Pilih angkatan atau kategori, geser kartu untuk melihat pesan lain. Ketuk kartu untuk melihat semua gambar karyanya.
          </p>
        </div>

        {/* Group / Batch Pills */}
        {groups.length > 0 && (
          <div className="mt-7 flex items-center justify-center gap-2.5 overflow-x-auto no-scrollbar pb-1 px-1">
            {groups.length > 1 && (
              <button
                type="button"
                onClick={() => setSelectedGroup('ALL')}
                className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold border transition-all cursor-pointer shrink-0 ${
                  selectedGroup === 'ALL'
                    ? 'bg-[#102B52] text-white border-[#102B52] shadow-[0_6px_18px_rgba(16,43,82,0.22)]'
                    : 'bg-white text-[#334155] border-[#E2E8F0] hover:border-[#2563EB]'
                }`}
              >
                <span>SEMUA</span>
                <span
                  className={`inline-flex items-center justify-center min-w-[22px] h-5 px-1.5 rounded-full text-[10px] font-bold tabular-nums ${
                    selectedGroup === 'ALL'
                      ? 'bg-[#D6AE54] text-[#0B1E3B]'
                      : 'bg-[#F1F5F9] text-[#475569]'
                  }`}
                >
                  {publishedItems.length}
                </span>
              </button>
            )}
            {groups.map((grp) => {
              const active =
                selectedGroup === grp.label || (groups.length === 1 && selectedGroup === 'ALL');
              return (
                <button
                  key={grp.label}
                  type="button"
                  onClick={() => setSelectedGroup(grp.label)}
                  className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold border transition-all cursor-pointer shrink-0 ${
                    active
                      ? 'bg-[#102B52] text-white border-[#102B52] shadow-[0_6px_18px_rgba(16,43,82,0.22)]'
                      : 'bg-white text-[#334155] border-[#E2E8F0] hover:border-[#2563EB]'
                  }`}
                >
                  <span className="uppercase tracking-wide">{grp.label}</span>
                  <span
                    className={`inline-flex items-center justify-center min-w-[22px] h-5 px-1.5 rounded-full text-[10px] font-bold tabular-nums ${
                      active ? 'bg-[#D6AE54] text-[#0B1E3B]' : 'bg-[#F1F5F9] text-[#475569]'
                    }`}
                  >
                    {grp.count}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Stacked Card Carousel Deck */}
        {filteredItems.length === 0 ? (
          <div className="mt-10 mx-auto max-w-xl rounded-[24px] border border-dashed border-[#CBD5E1] bg-white/85 px-6 py-12 text-center shadow-sm">
            <Images className="h-9 w-9 text-[#94A3B8] mx-auto mb-3" />
            <h3 className="font-editorial text-lg font-bold text-[#102B52]">
              Belum Ada Pesan yang Ditayangkan
            </h3>
            <p className="mt-1.5 text-sm text-[#64748B]">
              Alumni, siswa, dan orang tua dapat mengirimkan pesan, kesan, serta tautan karya untuk ditampilkan setelah disetujui admin.
            </p>
            <button
              type="button"
              onClick={() => {
                setFormSuccess(false);
                setFormError(null);
                setFormOpen(true);
              }}
              className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#102B52] hover:bg-[#163B70] text-white text-xs sm:text-sm font-semibold px-5 py-2.5 shadow-md transition-colors cursor-pointer"
            >
              <MessageSquarePlus className="h-4 w-4 text-[#D6AE54]" />
              <span>Kirim Pesan &amp; Kesan</span>
            </button>
          </div>
        ) : (
          <div className="mt-10 sm:mt-12">
            <div
              className="relative mx-auto max-w-[1160px] min-h-[340px] sm:min-h-[370px] flex items-center justify-center select-none"
              onTouchStart={handleTouchStart}
              onTouchEnd={handleTouchEnd}
            >
              {/* Left Prev Button */}
              {count > 1 && (
                <button
                  type="button"
                  onClick={goPrev}
                  aria-label="Geser ke pesan sebelumnya"
                  className="absolute left-0 sm:left-4 lg:left-16 z-40 h-10 w-10 sm:h-11 sm:w-11 rounded-full bg-white border border-[#E2E8F0] shadow-[0_8px_24px_rgba(15,23,42,0.12)] text-[#102B52] hover:text-[#2563EB] hover:scale-105 transition-all flex items-center justify-center cursor-pointer"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
              )}

              {/* Stacked Cards */}
              <div className="relative w-full h-[350px] sm:h-[380px] flex items-center justify-center">
                {filteredItems.map((item, idx) => {
                  const offset = getOffset(idx);
                  const absOffset = Math.abs(offset);
                  if (absOffset > 2) return null;

                  const isCenter = offset === 0;
                  const translateX =
                    offset === 0
                      ? '0%'
                      : offset === -1
                      ? '-24%'
                      : offset === 1
                      ? '24%'
                      : offset === -2
                      ? '-42%'
                      : '42%';
                  const scale = offset === 0 ? 1 : absOffset === 1 ? 0.91 : 0.82;
                  const opacity = offset === 0 ? 1 : absOffset === 1 ? 0.72 : 0.42;
                  const zIndex = offset === 0 ? 30 : absOffset === 1 ? 20 : 10;
                  const previewAttachments = item.attachment_urls.slice(0, 3);
                  const extraCount = Math.max(0, item.attachment_urls.length - 3);

                  return (
                    <article
                      key={item.id}
                      onClick={() => {
                        if (isCenter) openDetail(item);
                        else setActiveIndex(idx);
                      }}
                      className={`absolute w-[calc(100%-24px)] max-w-[660px] rounded-[24px] bg-white border p-5 sm:p-7 transition-all duration-300 ease-out cursor-pointer ${
                        isCenter
                          ? 'border-[#E2E8F0] shadow-[0_24px_60px_rgba(16,43,82,0.12)]'
                          : 'border-[#E2E8F0]/80 shadow-[0_12px_30px_rgba(16,43,82,0.06)] hidden sm:block'
                      }`}
                      style={{
                        transform: `translateX(${translateX}) scale(${scale})`,
                        opacity,
                        zIndex,
                      }}
                    >
                      {/* Top Header: Avatar + Name/Role + Stars */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          {item.avatar_url ? (
                            <div className="h-12 w-12 sm:h-14 sm:w-14 rounded-full overflow-hidden border-2 border-[#D6AE54]/60 shrink-0 bg-[#F1F5F9]">
                              <SafeImage
                                src={item.avatar_url}
                                alt={item.sender_name}
                                className="h-full w-full object-cover object-top"
                                fallbackTitle={getInitial(item.sender_name)}
                              />
                            </div>
                          ) : (
                            <div
                              className={`h-12 w-12 sm:h-14 sm:w-14 rounded-full border-2 flex items-center justify-center font-editorial text-xl font-bold shrink-0 ${getTintClass(
                                item.sender_name,
                              )}`}
                            >
                              {getInitial(item.sender_name)}
                            </div>
                          )}
                          <div className="min-w-0">
                            <h3 className="font-bold text-base sm:text-lg text-[#0F172A] truncate">
                              {item.sender_name}
                            </h3>
                            <p className="text-xs sm:text-sm text-[#64748B] truncate">
                              {item.sender_role || item.group_label}
                            </p>
                          </div>
                        </div>
                        <StarRow rating={item.rating} />
                      </div>

                      {/* Quote Message */}
                      <p className="mt-4 text-sm sm:text-[15px] text-[#334155] leading-relaxed line-clamp-3">
                        “{item.message}”
                      </p>

                      {/* Showcase Attachments Strip */}
                      {previewAttachments.length > 0 && (
                        <div className="mt-4">
                          <p className="text-[10px] sm:text-[11px] font-bold tracking-wider text-[#64748B] uppercase mb-2">
                            Lampiran Hasil Karya · {item.attachment_urls.length} Gambar
                          </p>
                          <div
                            className={`grid gap-2.5 ${
                              previewAttachments.length === 1
                                ? 'grid-cols-1 max-w-[260px]'
                                : previewAttachments.length === 2
                                ? 'grid-cols-2'
                                : 'grid-cols-3'
                            }`}
                          >
                            {previewAttachments.map((url, imgIdx) => (
                              <div
                                key={`${item.id}-att-${imgIdx}`}
                                className="relative aspect-[16/10] rounded-xl overflow-hidden border border-[#E2E8F0] bg-[#F1F5F9]"
                              >
                                <SafeImage
                                  src={url}
                                  alt={`Karya ${item.sender_name} #${imgIdx + 1}`}
                                  className="h-full w-full object-cover"
                                  fallbackTitle="Karya"
                                />
                                {imgIdx === 2 && extraCount > 0 && (
                                  <span className="absolute inset-0 bg-[#0B1E3B]/60 text-white text-sm font-bold flex items-center justify-center">
                                    +{extraCount}
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Footer Row: Group Badge + Lihat Karya */}
                      <div className="mt-5 pt-3 border-t border-[#F1F5F9] flex items-center justify-between gap-3">
                        <span className="inline-flex items-center rounded-full bg-[#102B52] text-white text-[10px] font-bold tracking-wider uppercase px-3 py-1">
                          {item.group_label}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openDetail(item);
                          }}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D95B26] hover:text-[#B45309] transition-colors cursor-pointer"
                        >
                          <Images className="h-3.5 w-3.5" />
                          <span>
                            {item.attachment_urls.length > 0 ? 'Lihat karya' : 'Baca pesan'}
                          </span>
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* Right Next Button */}
              {count > 1 && (
                <button
                  type="button"
                  onClick={goNext}
                  aria-label="Geser ke pesan berikutnya"
                  className="absolute right-0 sm:right-4 lg:right-16 z-40 h-10 w-10 sm:h-11 sm:w-11 rounded-full bg-white border border-[#E2E8F0] shadow-[0_8px_24px_rgba(15,23,42,0.12)] text-[#102B52] hover:text-[#2563EB] hover:scale-105 transition-all flex items-center justify-center cursor-pointer"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              )}
            </div>

            {/* Dots + CTA */}
            <div className="mt-6 flex flex-col items-center gap-4">
              {count > 1 && (
                <div className="flex items-center justify-center gap-1.5">
                  {filteredItems.slice(0, 12).map((item, idx) => (
                    <button
                      key={item.id}
                      type="button"
                      aria-label={`Lihat pesan ke-${idx + 1}`}
                      onClick={() => setActiveIndex(idx)}
                      className={`h-2 rounded-full transition-all cursor-pointer ${
                        idx === activeIndex
                          ? 'w-7 bg-[#102B52]'
                          : 'w-2 bg-[#CBD5E1] hover:bg-[#94A3B8]'
                      }`}
                    />
                  ))}
                </div>
              )}
              <button
                type="button"
                onClick={() => {
                  setFormSuccess(false);
                  setFormError(null);
                  setFormOpen(true);
                }}
                className="inline-flex items-center gap-2 rounded-full border border-[#CBD5E1] bg-white hover:border-[#2563EB] hover:text-[#2563EB] text-[#102B52] text-xs font-semibold px-4 py-2 shadow-sm transition-colors cursor-pointer"
              >
                <MessageSquarePlus className="h-3.5 w-3.5 text-[#D6AE54]" />
                <span>Kirim Pesan &amp; Kesan Anda</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Detail & Works Lightbox Modal */}
      {detailItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E3B]/70 backdrop-blur-sm p-4"
          onClick={() => setDetailItem(null)}
        >
          <div
            className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-[24px] bg-white shadow-2xl border border-[#E2E8F0] p-5 sm:p-7"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setDetailItem(null)}
              aria-label="Tutup pratinjau"
              className="absolute top-4 right-4 h-10 w-10 rounded-full bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#334155] flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="flex items-center gap-3.5 pr-10">
              {detailItem.avatar_url ? (
                <div className="h-14 w-14 rounded-full overflow-hidden border-2 border-[#D6AE54]/60 shrink-0 bg-[#F1F5F9]">
                  <SafeImage
                    src={detailItem.avatar_url}
                    alt={detailItem.sender_name}
                    className="h-full w-full object-cover object-top"
                    fallbackTitle={getInitial(detailItem.sender_name)}
                  />
                </div>
              ) : (
                <div
                  className={`h-14 w-14 rounded-full border-2 flex items-center justify-center font-editorial text-xl font-bold shrink-0 ${getTintClass(
                    detailItem.sender_name,
                  )}`}
                >
                  {getInitial(detailItem.sender_name)}
                </div>
              )}
              <div>
                <h3 className="font-bold text-lg text-[#0F172A]">{detailItem.sender_name}</h3>
                <p className="text-xs sm:text-sm text-[#64748B]">
                  {detailItem.sender_role || detailItem.group_label}
                </p>
                <div className="mt-1 flex items-center gap-2">
                  <StarRow rating={detailItem.rating} size="md" />
                  <span className="rounded-full bg-[#102B52] text-white text-[10px] font-bold uppercase px-2.5 py-0.5">
                    {detailItem.group_label}
                  </span>
                </div>
              </div>
            </div>

            <blockquote className="mt-5 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] p-4 text-sm sm:text-base text-[#1E293B] leading-relaxed whitespace-pre-line">
              “{detailItem.message}”
            </blockquote>

            {detailItem.attachment_urls.length > 0 && (
              <div className="mt-5 space-y-3">
                <div className="flex items-center justify-between text-xs font-semibold text-[#64748B] uppercase tracking-wide">
                  <span>Lampiran Hasil Karya</span>
                  <span className="tabular-nums">
                    {detailImgIndex + 1} / {detailItem.attachment_urls.length}
                  </span>
                </div>
                <div className="relative rounded-2xl overflow-hidden border border-[#E2E8F0] bg-[#0B1E3B]/5">
                  <SafeImage
                    src={detailItem.attachment_urls[detailImgIndex]}
                    alt={`Karya ${detailItem.sender_name} #${detailImgIndex + 1}`}
                    className="w-full max-h-[380px] object-contain mx-auto block"
                    fallbackTitle="Lampiran Karya"
                  />
                  {detailItem.attachment_urls.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setDetailImgIndex(
                            (prev) =>
                              (prev - 1 + detailItem.attachment_urls.length) %
                              detailItem.attachment_urls.length,
                          )
                        }
                        aria-label="Gambar sebelumnya"
                        className="absolute left-2.5 top-1/2 -translate-y-1/2 h-9 w-9 rounded-full bg-white/90 text-[#102B52] shadow-md flex items-center justify-center cursor-pointer"
                      >
                        <ChevronLeft className="h-5 w-5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDetailImgIndex(
                            (prev) => (prev + 1) % detailItem.attachment_urls.length,
                          )
                        }
                        aria-label="Gambar berikutnya"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 h-9 w-9 rounded-full bg-white/90 text-[#102B52] shadow-md flex items-center justify-center cursor-pointer"
                      >
                        <ChevronRight className="h-5 w-5" />
                      </button>
                    </>
                  )}
                </div>

                {detailItem.attachment_urls.length > 1 && (
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {detailItem.attachment_urls.map((url, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setDetailImgIndex(idx)}
                        className={`h-14 w-20 rounded-xl overflow-hidden border-2 shrink-0 transition-all cursor-pointer ${
                          idx === detailImgIndex
                            ? 'border-[#2563EB] scale-[1.03]'
                            : 'border-[#E2E8F0] opacity-70 hover:opacity-100'
                        }`}
                      >
                        <SafeImage
                          src={url}
                          alt={`Thumbnail ${idx + 1}`}
                          className="h-full w-full object-cover"
                          fallbackTitle={`#${idx + 1}`}
                        />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Public Submit Message Modal */}
      {formOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E3B]/70 backdrop-blur-sm p-4"
          onClick={() => setFormOpen(false)}
        >
          <div
            className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-[24px] bg-white shadow-2xl border border-[#E2E8F0] p-5 sm:p-7"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              aria-label="Tutup formulir"
              className="absolute top-4 right-4 h-10 w-10 rounded-full bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#334155] flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>

            <h3 className="font-editorial text-2xl font-bold text-[#102B52] pr-10">
              Kirim Pesan &amp; Kesan
            </h3>
            <p className="mt-1 text-xs sm:text-sm text-[#64748B]">
              Pesan Anda akan ditinjau terlebih dahulu oleh admin sebelum ditayangkan di halaman ini.
            </p>

            {formSuccess ? (
              <div className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-center space-y-2">
                <CheckCircle2 className="h-8 w-8 text-emerald-600 mx-auto" />
                <p className="text-sm font-bold text-emerald-900">
                  Terima kasih! Pesan Anda berhasil dikirim.
                </p>
                <p className="text-xs text-emerald-700">
                  Tim admin madrasah akan meninjau dan menayangkan pesan Anda segera.
                </p>
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="mt-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold px-4 py-2 cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            ) : (
              <form onSubmit={handleFormSubmit} className="mt-5 space-y-4">
                {formError && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
                    {formError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-[#334155] mb-1">
                      Nama Lengkap *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={senderName}
                      onChange={(e) => setSenderName(e.target.value)}
                      placeholder="Contoh: Dony Pratama"
                      className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3.5 py-2.5 text-sm focus:bg-white focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#334155] mb-1">
                      Peran / Status
                    </label>
                    <input
                      type="text"
                      maxLength={100}
                      value={senderRole}
                      onChange={(e) => setSenderRole(e.target.value)}
                      placeholder="Alumni / Siswa / Orang Tua"
                      className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3.5 py-2.5 text-sm focus:bg-white focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-[#334155] mb-1">
                      Kelompok / Angkatan *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={40}
                      value={groupLabel}
                      onChange={(e) => setGroupLabel(e.target.value)}
                      placeholder="Alumni / Angkatan 2025"
                      className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3.5 py-2.5 text-sm focus:bg-white focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#334155] mb-1">
                      Penilaian
                    </label>
                    <div className="flex items-center gap-1 h-[42px]">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setRating(star)}
                          aria-label={`${star} bintang`}
                          className="p-1 cursor-pointer"
                        >
                          <Star
                            className={`h-6 w-6 transition-colors ${
                              star <= rating
                                ? 'text-[#F5B301] fill-[#F5B301]'
                                : 'text-[#CBD5E1] fill-[#F1F5F9]'
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Pesan / Kesan *
                  </label>
                  <textarea
                    rows={3}
                    required
                    maxLength={1500}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Bagikan pengalaman, kesan, atau prestasi Anda selama di MTsN 2 Kota Tangerang..."
                    className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3.5 py-2.5 text-sm focus:bg-white focus:border-[#2563EB] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Link Foto Profil (Opsional)
                  </label>
                  <input
                    type="text"
                    value={avatarUrl}
                    onChange={(e) => setAvatarUrl(e.target.value)}
                    placeholder="https://... (kosongkan untuk memakai inisial nama)"
                    className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3.5 py-2.5 text-xs font-mono focus:bg-white focus:border-[#2563EB] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Link Gambar Hasil Karya (Opsional, 1 baris per gambar, maks. 6)
                  </label>
                  <textarea
                    rows={2}
                    value={attachmentLines}
                    onChange={(e) => setAttachmentLines(e.target.value)}
                    placeholder={'https://contoh.com/karya-1.jpg\nhttps://contoh.com/karya-2.jpg'}
                    className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3.5 py-2.5 text-xs font-mono focus:bg-white focus:border-[#2563EB] focus:outline-none"
                  />
                </div>

                <div className="pt-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setFormOpen(false)}
                    className="rounded-xl border border-[#CBD5E1] bg-white px-4 py-2.5 text-xs font-semibold text-[#475569] cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#102B52] text-white text-xs sm:text-sm font-semibold px-5 py-2.5 shadow-md disabled:opacity-60 cursor-pointer"
                  >
                    <Send className="h-3.5 w-3.5 text-[#F2DFAD]" />
                    <span>{submitting ? 'Mengirim...' : 'Kirim Pesan'}</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
