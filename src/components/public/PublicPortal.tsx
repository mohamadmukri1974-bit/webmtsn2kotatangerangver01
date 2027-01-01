import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  Award,
  Bell,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FileText,
  GraduationCap,
  Layers,
  Lock,
  Mail,
  MapPin,
  Megaphone,
  Menu,
  Phone,
  Play,
  Send,
  Users,
  X,
} from 'lucide-react';
import type {
  AgendaEvent,
  Announcement,
  CmsData,
  ContactMessage,
  DocumentCategory,
  DocumentItem,
  DynamicLink,
  GalleryCategory,
  GalleryItem,
  NewsCategory,
  NewsPost,
  TestimonialMessage,
  WebsitePage,
} from '../../types/cms';
import {
  ICON_MAP,
  PRIORITY_CLASSES,
  PRIORITY_LABELS,
  extractYouTubeEmbedUrl,
  formatDateId,
  formatDateParts,
  readingMinutes,
  sanitizeUrl,
} from '../../lib/utils';
import { PROFILE_COPY_DEFAULTS } from '../../lib/seedData';
import {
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
  getPortalHeadingFontClass,
  getPortalTextScaleClass,
  sanitizeHeroBoolean,
  sanitizeHeroLayout,
  sanitizePortalHeadingAlign,
} from '../../lib/typography';
import { BrandEmblem } from '../common/BrandEmblem';
import { SafeImage } from '../common/SafeImage';
import { SafeRichText } from '../common/SafeRichText';
import { TestimonialsShowcase } from './TestimonialsShowcase';

function textOr(value: string | undefined, fallback: string): string {
  return value && value.trim() ? value.trim() : fallback;
}

const SECTION_IDS = ['beranda', 'layanan', 'spmb', 'profil', 'halaman', 'pengumuman', 'berita', 'agenda', 'dokumen', 'galeri', 'testimoni', 'kontak'] as const;

function RevealSection({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(() => {
    if (typeof window === 'undefined') return true;
    return (
      !('IntersectionObserver' in window) ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  });

  useEffect(() => {
    if (visible) return;
    const node = ref.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -36px 0px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [visible]);

  return (
    <div ref={ref} className={`reveal-section ${visible ? 'is-visible' : ''} ${className}`}>
      {children}
    </div>
  );
}

interface PublicPortalProps {
  data: CmsData;
  loading: boolean;
  loadError?: string | null;
  onRetryLoad?: () => void;
  onOpenAdmin: () => void;
  onSubmitMessage: (
    payload: Omit<ContactMessage, 'id' | 'is_read' | 'created_at'>,
  ) => Promise<void>;
  onSubmitTestimonial: (
    payload: Omit<TestimonialMessage, 'id' | 'is_published' | 'sort_order' | 'created_at' | 'updated_at'>,
  ) => Promise<void>;
}

const NEWS_FILTERS: Array<'Semua' | NewsCategory> = [
  'Semua',
  'Prestasi',
  'Pengumuman',
  'Akademik',
  'Kegiatan',
];

const GALLERY_FILTERS: Array<'Semua' | GalleryCategory> = [
  'Semua',
  'Fasilitas',
  'Kegiatan',
  'Keagamaan',
  'Prestasi',
];

export function PublicPortal({
  data,
  loading,
  loadError,
  onRetryLoad,
  onOpenAdmin,
  onSubmitMessage,
  onSubmitTestimonial,
}: PublicPortalProps) {
  const {
    profile,
    links,
    news,
    announcements = [],
    agenda,
    gallery,
    pages = [],
    documents = [],
    spmb,
    testimonials = [],
  } = data;

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [servicesOpen, setServicesOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const lightboxTouchStartXRef = useRef<number | null>(null);
  const [activeSection, setActiveSection] = useState<string>('beranda');
  const [headerScrolled, setHeaderScrolled] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [announcementDismissed, setAnnouncementDismissed] = useState(false);
  const [heroSlideIndex, setHeroSlideIndex] = useState(0);
  const [heroHovered, setHeroHovered] = useState(false);

  const [newsFilter, setNewsFilter] = useState<'Semua' | NewsCategory>('Semua');
  const [selectedNews, setSelectedNews] = useState<NewsPost | null>(null);
  const [selectedAnnouncement, setSelectedAnnouncement] = useState<Announcement | null>(null);
  const [selectedPage, setSelectedPage] = useState<WebsitePage | null>(null);
  const [documentFilter, setDocumentFilter] = useState<'Semua' | DocumentCategory>('Semua');

  const [expandedAgendaId, setExpandedAgendaId] = useState<string | null>(null);

  const [galleryFilter, setGalleryFilter] = useState<'Semua' | GalleryCategory>('Semua');
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  // Contact form state
  const [senderName, setSenderName] = useState('');
  const [senderEmail, setSenderEmail] = useState('');
  const [senderPhone, setSenderPhone] = useState('');
  const [subject, setSubject] = useState('');
  const [messageText, setMessageText] = useState('');
  const [sendingMessage, setSendingMessage] = useState(false);
  const [messageSentNotice, setMessageSentNotice] = useState<string | null>(null);
  const [messageError, setMessageError] = useState<string | null>(null);

  // Resolved Layer 1 copy with clean defaults
  const copy = useMemo(
    () => ({
      institutionLabel: textOr(profile.institution_label, PROFILE_COPY_DEFAULTS.institution_label),
      footerInstitutionLabel: textOr(
        profile.footer_institution_label,
        PROFILE_COPY_DEFAULTS.footer_institution_label,
      ),
      adminButtonLabel: textOr(profile.admin_button_label, PROFILE_COPY_DEFAULTS.admin_button_label),
      announcementText: (profile.announcement_text || '').trim(),
      announcementUrl: (profile.announcement_url || '').trim(),
      stat1Label: textOr(profile.stat_1_label, PROFILE_COPY_DEFAULTS.stat_1_label),
      stat2Label: textOr(profile.stat_2_label, PROFILE_COPY_DEFAULTS.stat_2_label),
      stat3Label: textOr(profile.stat_3_label, PROFILE_COPY_DEFAULTS.stat_3_label),
      stat4Label: textOr(profile.stat_4_label, PROFILE_COPY_DEFAULTS.stat_4_label),
      heroPrimaryCta: textOr(profile.hero_primary_cta, PROFILE_COPY_DEFAULTS.hero_primary_cta),
      heroSecondaryCta: textOr(profile.hero_secondary_cta, PROFILE_COPY_DEFAULTS.hero_secondary_cta),
      servicesEyebrow: textOr(profile.services_eyebrow, PROFILE_COPY_DEFAULTS.services_eyebrow),
      servicesTitle: textOr(profile.services_title, PROFILE_COPY_DEFAULTS.services_title),
      servicesSubtitle: textOr(profile.services_subtitle, PROFILE_COPY_DEFAULTS.services_subtitle),
      profileEyebrow: textOr(profile.profile_eyebrow, PROFILE_COPY_DEFAULTS.profile_eyebrow),
      profileHeading: textOr(profile.profile_heading, PROFILE_COPY_DEFAULTS.profile_heading),
      newsEyebrow: textOr(profile.news_eyebrow, PROFILE_COPY_DEFAULTS.news_eyebrow),
      newsTitle: textOr(profile.news_title, PROFILE_COPY_DEFAULTS.news_title),
      agendaEyebrow: textOr(profile.agenda_eyebrow, PROFILE_COPY_DEFAULTS.agenda_eyebrow),
      agendaTitle: textOr(profile.agenda_title, PROFILE_COPY_DEFAULTS.agenda_title),
      agendaSubtitle: textOr(profile.agenda_subtitle, PROFILE_COPY_DEFAULTS.agenda_subtitle),
      galleryEyebrow: textOr(profile.gallery_eyebrow, PROFILE_COPY_DEFAULTS.gallery_eyebrow),
      galleryTitle: textOr(profile.gallery_title, PROFILE_COPY_DEFAULTS.gallery_title),
      contactEyebrow: textOr(profile.contact_eyebrow, PROFILE_COPY_DEFAULTS.contact_eyebrow),
      contactTitle: textOr(profile.contact_title, PROFILE_COPY_DEFAULTS.contact_title),
      contactSubtitle: textOr(profile.contact_subtitle, PROFILE_COPY_DEFAULTS.contact_subtitle),
      contactFormTitle: textOr(profile.contact_form_title, PROFILE_COPY_DEFAULTS.contact_form_title),
      contactFormSubtitle: textOr(
        profile.contact_form_subtitle,
        PROFILE_COPY_DEFAULTS.contact_form_subtitle,
      ),
      footerNavTitle: textOr(profile.footer_nav_title, PROFILE_COPY_DEFAULTS.footer_nav_title),
      footerLinksTitle: textOr(profile.footer_links_title, PROFILE_COPY_DEFAULTS.footer_links_title),
      footerContactTitle: textOr(
        profile.footer_contact_title,
        PROFILE_COPY_DEFAULTS.footer_contact_title,
      ),
      footerSocialTitle: textOr(
        profile.footer_social_title,
        PROFILE_COPY_DEFAULTS.footer_social_title,
      ),
      footerDescription: (profile.footer_description || '').trim(),
      footerCopyright: textOr(profile.footer_copyright, PROFILE_COPY_DEFAULTS.footer_copyright),
    }),
    [profile],
  );

  // Re-show announcement bar if admin changes its message
  useEffect(() => {
    setAnnouncementDismissed(false);
  }, [copy.announcementText]);

  // Filter active dynamic links by location and sort order
  const navbarLinks = useMemo(
    () =>
      links
        .filter((l) => l.location === 'navbar' && l.is_active)
        .sort((a, b) => a.sort_order - b.sort_order),
    [links],
  );

  const serviceCards = useMemo(
    () =>
      links
        .filter((l) => l.location === 'service_card' && l.is_active)
        .sort((a, b) => a.sort_order - b.sort_order),
    [links],
  );

  const footerLinks = useMemo(
    () =>
      links
        .filter((l) => l.location === 'footer' && l.is_active)
        .sort((a, b) => a.sort_order - b.sort_order),
    [links],
  );

  const socialLinks = useMemo(() => {
    const candidates: Array<{ key: 'instagram' | 'youtube' | 'facebook' | 'tiktok' | 'whatsapp'; label: string; raw?: string }> = [
      { key: 'instagram', label: 'Instagram', raw: profile.social_instagram },
      { key: 'youtube', label: 'YouTube', raw: profile.social_youtube },
      { key: 'facebook', label: 'Facebook', raw: profile.social_facebook },
      { key: 'tiktok', label: 'TikTok', raw: profile.social_tiktok },
      { key: 'whatsapp', label: 'WhatsApp', raw: profile.social_whatsapp },
    ];
    return candidates
      .map((item) => {
        const trimmed = (item.raw || '').trim();
        if (!trimmed) return null;
        const href = sanitizeUrl(trimmed);
        if (!/^https?:\/\//i.test(href)) return null;
        return { key: item.key, label: item.label, href };
      })
      .filter((item): item is { key: 'instagram' | 'youtube' | 'facebook' | 'tiktok' | 'whatsapp'; label: string; href: string } => item !== null);
  }, [
    profile.social_instagram,
    profile.social_youtube,
    profile.social_facebook,
    profile.social_tiktok,
    profile.social_whatsapp,
  ]);

  const footerMapsHref = useMemo(() => {
    const raw = (profile.maps_url || '').trim();
    if (!raw) return null;
    const href = sanitizeUrl(raw);
    return /^https?:\/\//i.test(href) ? href : null;
  }, [profile.maps_url]);

  const footerPhoneHref = useMemo(() => {
    const raw = (profile.phone || '').trim();
    if (!raw || raw === '-') return null;
    const cleaned = raw.replace(/[^+\d]/g, '');
    return cleaned.length >= 6 ? `tel:${cleaned}` : null;
  }, [profile.phone]);

  const footerEmailHref = useMemo(() => {
    const raw = (profile.email || '').trim();
    if (!raw || raw === '-' || !raw.includes('@') || /\s/.test(raw)) return null;
    return `mailto:${raw}`;
  }, [profile.email]);

  const publishedNews = useMemo(
    () =>
      news
        .filter((item) => item.is_published)
        .sort((a, b) => b.published_at.localeCompare(a.published_at)),
    [news],
  );

  const filteredNews = useMemo(() => {
    if (newsFilter === 'Semua') return publishedNews;
    return publishedNews.filter((item) => item.category === newsFilter);
  }, [publishedNews, newsFilter]);

  const leadNews = useMemo(() => {
    if (newsFilter === 'Semua') {
      return filteredNews.find((n) => n.is_featured) || filteredNews[0] || null;
    }
    return filteredNews[0] || null;
  }, [filteredNews, newsFilter]);

  const secondaryNews = useMemo(
    () => (leadNews ? filteredNews.filter((n) => n.id !== leadNews.id) : []),
    [filteredNews, leadNews],
  );

  const publishedAgenda = useMemo<AgendaEvent[]>(
    () =>
      agenda
        .filter((ev) => ev.is_published)
        .sort((a, b) => a.event_date.localeCompare(b.event_date)),
    [agenda],
  );

  const filteredGallery = useMemo<GalleryItem[]>(() => {
    const pub = gallery
      .filter((g) => g.is_published)
      .sort((a, b) => b.taken_date.localeCompare(a.taken_date));
    if (galleryFilter === 'Semua') return pub;
    return pub.filter((g) => g.category === galleryFilter);
  }, [gallery, galleryFilter]);

  const publishedAnnouncements = useMemo<Announcement[]>(
    () =>
      announcements
        .filter((a) => a.is_published)
        .sort((a, b) => {
          const prio = { mendesak: 0, penting: 1, normal: 2 };
          const pd = (prio[a.priority] ?? 2) - (prio[b.priority] ?? 2);
          return pd !== 0 ? pd : b.published_at.localeCompare(a.published_at);
        }),
    [announcements],
  );

  const publishedPages = useMemo<WebsitePage[]>(
    () =>
      pages
        .filter((p) => p.is_published)
        .sort((a, b) => a.sort_order - b.sort_order),
    [pages],
  );

  const publishedDocuments = useMemo<DocumentItem[]>(
    () =>
      documents
        .filter((d) => d.is_published)
        .sort((a, b) => b.published_at.localeCompare(a.published_at)),
    [documents],
  );

  const documentCategories = useMemo<Array<'Semua' | DocumentCategory>>(() => {
    const cats = Array.from(new Set(publishedDocuments.map((d) => d.category)));
    return ['Semua', ...cats];
  }, [publishedDocuments]);

  const filteredDocuments = useMemo(() => {
    if (documentFilter === 'Semua') return publishedDocuments;
    return publishedDocuments.filter((d) => d.category === documentFilter);
  }, [publishedDocuments, documentFilter]);

  const heroSlides = useMemo(() => {
    const slides: Array<{ src: string; alt: string }> = [];
    const primary = (profile.hero_image_url || '').trim();
    if (primary) {
      slides.push({ src: primary, alt: `Kampus ${profile.school_name}` });
    }
    const seen = new Set(slides.map((s) => s.src));
    const galleryPhotos = gallery
      .filter((g) => g.is_published && g.media_type !== 'video' && (g.image_url || '').trim())
      .sort((a, b) => b.taken_date.localeCompare(a.taken_date));
    for (const item of galleryPhotos) {
      if (slides.length >= 3) break;
      const url = item.image_url.trim();
      if (seen.has(url)) continue;
      seen.add(url);
      slides.push({ src: url, alt: item.title || `Galeri ${profile.school_name}` });
    }
    return slides;
  }, [profile.hero_image_url, profile.school_name, gallery]);

  const principalQuoteSnippet = useMemo(() => {
    const clean = (profile.principal_greeting || '').replace(/\s+/g, ' ').trim();
    if (!clean) return '';
    const firstSentence = clean.split(/(?<=[.!?])\s+/)[0] || clean;
    if (firstSentence.length <= 92) return firstSentence;
    return `${firstSentence.slice(0, 89).replace(/\s+\S*$/, '')}...`;
  }, [profile.principal_greeting]);

  const heroDynamicCard = useMemo(() => {
    if (spmb?.is_active) {
      return {
        href: '#spmb',
        kind: 'graduation' as const,
        title: `SPMB ${spmb.academic_year}`,
        subtitle: spmb.title || 'Penerimaan peserta didik baru dibuka',
      };
    }
    if (publishedAnnouncements.length > 0) {
      return {
        href: '#pengumuman',
        kind: 'megaphone' as const,
        title: 'Pengumuman Terbaru',
        subtitle: publishedAnnouncements[0].title,
      };
    }
    if (publishedAgenda.length > 0) {
      const nextEv = publishedAgenda[0];
      return {
        href: '#agenda',
        kind: 'calendar' as const,
        title: nextEv.title,
        subtitle: nextEv.location ? `${nextEv.event_date} · ${nextEv.location}` : nextEv.event_date,
      };
    }
    return {
      href: '#layanan',
      kind: 'layers' as const,
      title: copy.servicesTitle,
      subtitle: copy.servicesSubtitle,
    };
  }, [spmb, publishedAnnouncements, publishedAgenda, copy.servicesTitle, copy.servicesSubtitle]);

  const heroIndicatorCount = heroSlides.length > 1 ? heroSlides.length : 3;
  const activeHeroIndicator = heroSlideIndex % heroIndicatorCount;

  useEffect(() => {
    if (heroSlides.length <= 1 || heroHovered) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;
    const timer = window.setInterval(() => {
      setHeroSlideIndex((prev) => (prev + 1) % heroSlides.length);
    }, 7000);
    return () => window.clearInterval(timer);
  }, [heroSlides.length, heroHovered]);

  // Close dropdown on outside click
  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setServicesOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  // Track scroll position for header elevation & back-to-top visibility
  useEffect(() => {
    function handleScroll() {
      const y = window.scrollY;
      setHeaderScrolled(y > 12);
      setShowBackToTop(y > 520);
    }
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Scroll spy for active navbar indicator
  useEffect(() => {
    if (!('IntersectionObserver' in window)) return;
    const elements = SECTION_IDS.map((id) => document.getElementById(id)).filter(
      (el): el is HTMLElement => Boolean(el),
    );
    if (elements.length === 0) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]?.target.id) {
          setActiveSection(visible[0].target.id);
        }
      },
      { rootMargin: '-25% 0px -55% 0px', threshold: [0.1, 0.25, 0.5] },
    );
    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  // Keyboard navigation for modals
  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setSelectedNews(null);
        setSelectedAnnouncement(null);
        setSelectedPage(null);
        setLightboxIndex(null);
        setServicesOpen(false);
        setMobileMenuOpen(false);
      }
      if (lightboxIndex !== null && filteredGallery.length > 0) {
        if (e.key === 'ArrowRight') {
          setLightboxIndex((prev) =>
            prev === null ? null : (prev + 1) % filteredGallery.length,
          );
        } else if (e.key === 'ArrowLeft') {
          setLightboxIndex((prev) =>
            prev === null
              ? null
              : (prev - 1 + filteredGallery.length) % filteredGallery.length,
          );
        }
      }
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [lightboxIndex, filteredGallery.length]);

  async function handleContactSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMessageError(null);
    setMessageSentNotice(null);

    if (!senderName.trim() || !senderEmail.trim() || !subject.trim() || !messageText.trim()) {
      setMessageError('Mohon lengkapi nama, email, subjek, dan isi pesan.');
      return;
    }

    setSendingMessage(true);
    try {
      await onSubmitMessage({
        sender_name: senderName.trim(),
        sender_email: senderEmail.trim(),
        sender_phone: senderPhone.trim(),
        subject: subject.trim(),
        message: messageText.trim(),
      });
      setSenderName('');
      setSenderEmail('');
      setSenderPhone('');
      setSubject('');
      setMessageText('');
      setMessageSentNotice(
        `Terima kasih. Pesan Anda telah diterima oleh Tata Usaha & Humas ${profile.school_name}.`,
      );
    } catch (err) {
      setMessageError(
        err instanceof Error ? err.message : 'Gagal mengirim pesan. Silakan coba kembali.',
      );
    } finally {
      setSendingMessage(false);
    }
  }

  function renderDynamicAnchorProps(link: DynamicLink) {
    const safeHref = sanitizeUrl(link.url);
    return link.open_new_tab
      ? { href: safeHref, target: '_blank' as const, rel: 'noopener noreferrer' }
      : { href: safeHref };
  }

  const greetingParagraphs = profile.principal_greeting
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const showAnnouncement = Boolean(copy.announcementText) && !announcementDismissed;
  const announcementIsExternal = /^https?:\/\//i.test(copy.announcementUrl);
  const navItemClass = (id: string) =>
    `py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
      activeSection === id || (id === 'beranda' && activeSection === 'layanan')
        ? 'border-[#2563EB] text-[#102B52] font-semibold'
        : 'border-transparent hover:border-[#2563EB]/60 hover:text-[#2563EB]'
    }`;

  const portalTypographyClasses = [
    'portal-scope',
    getPortalHeadingFontClass(profile.hero_font_family),
    getPortalBodyFontClass(profile.body_font_family),
    getPortalTextScaleClass(profile.portal_text_scale),
  ].join(' ');

  const heroLayout = sanitizeHeroLayout(profile.hero_layout);
  const heroShowStats = sanitizeHeroBoolean(profile.hero_show_stats, true);
  const heroShowHighlights = sanitizeHeroBoolean(profile.hero_show_highlights, true);
  const heroIsCentered = heroLayout === 'center' || !heroShowHighlights;
  const heroTextAlignCls = getHeroTextAlignClass(profile.hero_text_align);
  const heroFlexJustifyCls = getHeroFlexJustifyClass(profile.hero_text_align);
  const heroSubtitleWidthCls = getHeroSubtitleWidthClass(profile.hero_text_align, profile.hero_content_width);
  const heroCenterBlockCls = getHeroCenterBlockWidthClass(profile.hero_content_width);
  const heroTitleLeadingCls = getHeroTitleLeadingClass(profile.hero_line_height);
  const heroTitleTrackingCls = getHeroTitleTrackingClass(profile.hero_letter_spacing);
  const heroBodyLeadingCls = getHeroBodyLeadingClass(profile.hero_line_height);
  const portalHeadingCenter = sanitizePortalHeadingAlign(profile.portal_heading_align) === 'center';

  return (
    <div className={`min-h-[100dvh] flex flex-col bg-[#F1F5F9] text-[#0F172A] overflow-x-clip ${portalTypographyClasses}`}>
      {/* OPTIONAL ANNOUNCEMENT RIBBON */}
      {showAnnouncement && (
        <div className="bg-gradient-to-r from-[#0B1E3B] via-[#102B52] to-[#1D4ED8] text-[#F8FAFC] border-b border-[#D6AE54]/30">
          <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8 py-2 flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <Megaphone className="h-3.5 w-3.5 text-[#D6AE54] shrink-0" />
              {copy.announcementUrl ? (
                <a
                  href={sanitizeUrl(copy.announcementUrl)}
                  {...(announcementIsExternal
                    ? { target: '_blank', rel: 'noopener noreferrer' }
                    : {})}
                  className="truncate hover:text-[#E5C77E] transition-colors underline decoration-[#D6AE54]/50 underline-offset-2"
                >
                  {copy.announcementText}
                </a>
              ) : (
                <span className="truncate">{copy.announcementText}</span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setAnnouncementDismissed(true)}
              aria-label="Tutup pengumuman"
              className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0 -mr-1.5"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* TOP NAVIGATION BAR (3-Zone Contract) */}
      <header
        className={`sticky top-0 z-40 h-16 md:h-[76px] backdrop-blur-md border-b transition-all duration-200 ${
          headerScrolled
            ? 'bg-white/95 border-[#E2E8F0] shadow-[0_6px_24px_rgba(16,43,82,0.08)]'
            : 'bg-white/95 border-[#E2E8F0]/80'
        }`}
      >
        <div className="mx-auto flex h-full max-w-[1280px] items-center justify-between gap-3 sm:gap-6 px-3.5 sm:px-6 lg:px-8">
          {/* Zone 1: Single-line Brand Title */}
          <a
            href="#beranda"
            className="flex items-center gap-2.5 text-[#102B52] whitespace-nowrap min-w-0 shrink focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#2563EB] rounded-xl"
          >
            <BrandEmblem
              className="h-9 w-9 sm:h-10 sm:w-10 shrink-0"
              logoUrl={profile.logo_url}
              alt={profile.school_name}
            />
            <span className="font-editorial text-[15px] sm:text-lg font-bold tracking-tight text-[#102B52] truncate">
              {profile.school_name}
            </span>
          </a>

          {/* Zone 2: Single-line Navigation Links + Dynamic Layanan Dropdown */}
          <nav
            aria-label="Navigasi utama"
            className="hidden lg:flex items-center gap-7 text-sm font-medium text-[#334155]"
          >
            <a href="#beranda" className={navItemClass('beranda')}>
              Beranda
            </a>
            <a href="#profil" className={navItemClass('profil')}>
              Profil
            </a>
            <a href="#berita" className={navItemClass('berita')}>
              Berita
            </a>
            <a href="#agenda" className={navItemClass('agenda')}>
              Agenda
            </a>
            <a href="#galeri" className={navItemClass('galeri')}>
              Galeri
            </a>
            <a href="#kontak" className={navItemClass('kontak')}>
              Kontak
            </a>

            {navbarLinks.length > 0 && (
              <div className="relative" ref={dropdownRef}>
                <button
                  type="button"
                  onClick={() => setServicesOpen((prev) => !prev)}
                  aria-expanded={servicesOpen}
                  className="inline-flex items-center gap-1 py-1.5 border-b-2 border-transparent hover:border-[#2563EB]/60 hover:text-[#2563EB] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Layanan</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform duration-150 ${
                      servicesOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {servicesOpen && (
                  <div className="absolute right-0 top-full mt-3 w-80 rounded-2xl bg-white border border-[#E2E8F0] shadow-[0_18px_44px_rgba(16,43,82,0.14)] p-2 z-50">
                    {navbarLinks.map((link) => {
                      const Icon = ICON_MAP[link.icon] || ICON_MAP['globe'];
                      return (
                        <a
                          key={link.id}
                          {...renderDynamicAnchorProps(link)}
                          onClick={() => setServicesOpen(false)}
                          className="flex items-start gap-3 rounded-xl px-3 py-2.5 hover:bg-[#F1F5F9] transition-colors group"
                        >
                          <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB] group-hover:bg-[#2563EB] group-hover:text-white transition-colors shrink-0 mt-0.5">
                            <Icon className="h-4 w-4" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 text-sm font-semibold text-[#0F172A] group-hover:text-[#102B52]">
                              <span className="truncate">{link.label}</span>
                              {link.open_new_tab && (
                                <ArrowUpRight className="h-3 w-3 text-[#64748B] shrink-0" />
                              )}
                            </div>
                            {link.description && (
                              <p className="text-xs text-[#64748B] line-clamp-1 mt-0.5">
                                {link.description}
                              </p>
                            )}
                          </div>
                        </a>
                      );
                    })}
                    <div className="mt-1 pt-1 border-t border-[#E2E8F0] px-1">
                      <a
                        href="#layanan"
                        onClick={() => setServicesOpen(false)}
                        className="flex items-center justify-between rounded-xl px-2.5 py-2 text-xs font-semibold text-[#2563EB] hover:bg-[#EFF6FF] hover:text-[#1D4ED8] transition-colors"
                      >
                        <span>Lihat semua layanan cepat</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  </div>
                )}
              </div>
            )}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenAdmin}
              className="hidden sm:inline-flex items-center gap-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold px-4.5 py-2.5 shadow-[0_4px_14px_rgba(37,99,235,0.28)] hover:shadow-[0_6px_20px_rgba(37,99,235,0.36)] active:scale-[0.98] transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D6AE54]"
            >
              <Lock className="h-3.5 w-3.5 text-[#F2DFAD]" />
              <span>{copy.adminButtonLabel}</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
              aria-expanded={mobileMenuOpen}
              className="inline-flex lg:hidden items-center justify-center h-11 w-11 rounded-xl text-[#102B52] hover:bg-[#F1F5F9] transition-colors cursor-pointer"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden bg-white border-b border-[#E2E8F0] shadow-[0_14px_36px_rgba(16,43,82,0.12)] max-h-[calc(100dvh-4rem)] overflow-y-auto pb-[max(1rem,env(safe-area-inset-bottom))]">
            <nav className="flex flex-col px-4 py-3 divide-y divide-[#E2E8F0]">
              <div className="flex flex-col gap-0.5 pb-3">
                {[
                  { label: 'Beranda', href: '#beranda' },
                  { label: 'Profil Madrasah', href: '#profil' },
                  ...(spmb?.is_active
                    ? [{ label: `SPMB ${spmb.academic_year}`, href: '#spmb' }]
                    : []),
                  ...(publishedPages.length > 0
                    ? [{ label: 'Halaman & Program', href: '#halaman' }]
                    : []),
                  ...(publishedAnnouncements.length > 0
                    ? [{ label: 'Pengumuman Resmi', href: '#pengumuman' }]
                    : []),
                  { label: 'Berita & Pengumuman', href: '#berita' },
                  { label: 'Agenda', href: '#agenda' },
                  ...(publishedDocuments.length > 0
                    ? [{ label: 'Dokumen Download', href: '#dokumen' }]
                    : []),
                  { label: 'Galeri', href: '#galeri' },
                  { label: 'Kontak', href: '#kontak' },
                ].map((item) => (
                  <a
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className="rounded-xl px-3 min-h-[44px] flex items-center text-[15px] font-medium text-[#0F172A] hover:bg-[#EFF6FF] hover:text-[#2563EB] transition-colors"
                  >
                    {item.label}
                  </a>
                ))}
              </div>

              {navbarLinks.length > 0 && (
                <div className="py-3">
                  <p className="text-xs font-semibold text-[#64748B] px-3 pb-2">
                    Layanan & Tautan Cepat
                  </p>
                  <div className="flex flex-col gap-0.5">
                    {navbarLinks.map((link) => {
                      const Icon = ICON_MAP[link.icon] || ICON_MAP['globe'];
                      return (
                        <a
                          key={link.id}
                          {...renderDynamicAnchorProps(link)}
                          onClick={() => setMobileMenuOpen(false)}
                          className="flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium text-[#102B52] hover:bg-[#EFF6FF] hover:text-[#2563EB] transition-colors"
                        >
                          <span className="flex items-center gap-2.5">
                            <Icon className="h-4 w-4 text-[#D6AE54]" />
                            {link.label}
                          </span>
                          {link.open_new_tab && <ArrowUpRight className="h-3.5 w-3.5" />}
                        </a>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenAdmin();
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold py-3 px-4 shadow-sm active:scale-[0.99] transition-all cursor-pointer"
                >
                  <Lock className="h-4 w-4 text-[#F2DFAD]" />
                  <span>{copy.adminButtonLabel}</span>
                </button>
              </div>
            </nav>
          </div>
        )}
      </header>

      <main className="flex-1">
        {loadError && (
          <div className="bg-amber-50 border-b border-amber-200 text-amber-900">
            <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
              <span>
                Gagal memuat data dari database Firebase Firestore ({loadError}). Pastikan koneksi jaringan dan aturan keamanan Firestore aktif.
              </span>
              {onRetryLoad && (
                <button
                  type="button"
                  onClick={onRetryLoad}
                  className="font-semibold underline hover:text-[#2563EB] cursor-pointer whitespace-nowrap"
                >
                  Coba Muat Ulang
                </button>
              )}
            </div>
          </div>
        )}
        {/* HERO SECTION (Full-Bleed Atmospheric Campus Banner + Glass Highlight Panel) */}
        <section
          id="beranda"
          onMouseEnter={() => setHeroHovered(true)}
          onMouseLeave={() => setHeroHovered(false)}
          className="relative min-h-[520px] sm:min-h-[590px] lg:min-h-[650px] flex flex-col justify-between bg-[#0B1E3B] text-white overflow-hidden"
        >
          {/* Full-Bleed Background Media Slides */}
          {heroSlides.length > 0 ? (
            <div className="absolute inset-0" aria-hidden="true">
              {heroSlides.map((slide, idx) => {
                const isActive = idx === activeHeroIndicator % heroSlides.length;
                return (
                  <div
                    key={`${slide.src}-${idx}`}
                    className={`absolute inset-0 transition-opacity duration-700 ease-out ${
                      isActive ? 'opacity-100' : 'opacity-0'
                    }`}
                  >
                    <SafeImage
                      src={slide.src}
                      alt={slide.alt}
                      className="h-full w-full object-cover object-center scale-[1.01]"
                      fallbackTitle={profile.school_name}
                    />
                  </div>
                );
              })}
            </div>
          ) : (
            <div
              className="absolute inset-0 bg-gradient-to-br from-[#0B1E3B] via-[#102B52] to-[#163A6E]"
              aria-hidden="true"
            />
          )}

          {/* Atmospheric Navy Contrast Scrims */}
          <div
            className={`pointer-events-none absolute inset-0 ${
              heroIsCentered
                ? 'bg-gradient-to-b from-[#08172E]/82 via-[#0E274B]/72 to-[#08172E]/86'
                : 'bg-gradient-to-r from-[#08172E]/90 via-[#0E274B]/65 to-[#0B1E3B]/35'
            }`}
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#08172E]/35 via-transparent to-[#08172E]/78"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute -top-20 right-[12%] h-72 w-72 rounded-full bg-[#D6AE54]/14 blur-3xl"
            aria-hidden="true"
          />

          {/* Foreground Content Grid */}
          <div className="relative z-10 flex-1 flex items-center">
            <div className="mx-auto w-full max-w-[1280px] px-4 sm:px-6 lg:px-8 pt-12 pb-8 sm:pt-14 lg:pt-16 lg:pb-10">
              <div
                className={
                  heroIsCentered
                    ? 'space-y-10'
                    : 'grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center'
                }
              >
                {/* Hero Copy Column */}
                <div
                  className={
                    heroIsCentered
                      ? `${heroCenterBlockCls} ${heroTextAlignCls}`
                      : `lg:col-span-6 ${heroTextAlignCls} ${
                          heroLayout === 'reversed' ? 'lg:order-2 lg:pl-4' : 'lg:order-1'
                        }`
                  }
                >
                  <p className="animate-hero-up text-[11px] sm:text-xs font-semibold uppercase tracking-[0.16em] text-[#E6C575] mb-3.5">
                    {copy.institutionLabel}
                  </p>

                  <h1
                    className={`animate-hero-up font-editorial portal-hero-title ${getHeroTitleScaleClass(profile.hero_title_scale)} ${heroTitleLeadingCls} ${heroTitleTrackingCls} font-extrabold text-white [text-wrap:balance]`}
                  >
                    {profile.hero_title}
                  </h1>

                  {profile.tagline && (
                    <p
                      className={`animate-hero-up mt-2 font-editorial portal-hero-tagline ${getHeroTaglineScaleClass(profile.hero_subtitle_scale)} font-medium text-[#E6D19E]`}
                    >
                      {profile.tagline}
                    </p>
                  )}

                  <p
                    className={`animate-hero-up-delay mt-4 portal-hero-subtitle ${getHeroSubtitleScaleClass(profile.hero_subtitle_scale)} ${heroBodyLeadingCls} ${heroSubtitleWidthCls} text-[#E2E8F0]`}
                  >
                    {profile.hero_subtitle}
                  </p>

                  {/* Inline Gold KPI Row */}
                  {heroShowStats && (
                    <div
                      className={`animate-hero-up-delay mt-6 sm:mt-7 grid grid-cols-3 sm:flex sm:flex-wrap items-start gap-x-4 sm:gap-x-10 gap-y-4 ${heroFlexJustifyCls}`}
                    >
                      <div>
                        <p className="font-editorial text-xl sm:text-[1.8rem] font-bold text-[#E6C575] tabular-nums leading-none">
                          {profile.accreditation}
                        </p>
                        <p className="text-[11px] sm:text-xs text-white/80 mt-1.5 leading-snug">{copy.stat1Label}</p>
                      </div>
                      <div>
                        <p className="font-editorial text-xl sm:text-[1.8rem] font-bold text-[#E6C575] tabular-nums leading-none">
                          {profile.student_count}
                        </p>
                        <p className="text-[11px] sm:text-xs text-white/80 mt-1.5 leading-snug">{copy.stat3Label}</p>
                      </div>
                      <div>
                        <p className="font-editorial text-xl sm:text-[1.8rem] font-bold text-[#E6C575] tabular-nums leading-none">
                          {profile.teacher_count}
                        </p>
                        <p className="text-[11px] sm:text-xs text-white/80 mt-1.5 leading-snug">{copy.stat4Label}</p>
                      </div>
                    </div>
                  )}

                  {/* Primary Deep-Navy Rounded CTA + Quiet Secondary Link */}
                  <div
                    className={`animate-hero-up-delay mt-7 sm:mt-8 flex flex-wrap items-center gap-3 sm:gap-4 ${heroFlexJustifyCls}`}
                  >
                    <a
                      href="#layanan"
                      className="inline-flex items-center justify-center gap-2 rounded-full bg-[#0D284E]/95 hover:bg-[#163B70] text-white border border-white/20 text-sm font-semibold px-6 min-h-[46px] shadow-[0_12px_30px_rgba(6,18,38,0.45)] hover:-translate-y-0.5 active:translate-y-0 transition-all duration-150 whitespace-nowrap shrink-0"
                    >
                      <Calendar className="h-4 w-4 text-[#E6C575]" />
                      <span>{copy.heroPrimaryCta}</span>
                    </a>
                    <a
                      href="#profil"
                      className="inline-flex items-center gap-1.5 text-sm font-medium text-white/90 hover:text-[#E6C575] px-2 min-h-[44px] transition-colors whitespace-nowrap shrink-0"
                    >
                      <span>{copy.heroSecondaryCta}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </div>

                {/* Floating Frosted-Glass Highlight Panel */}
                {heroShowHighlights && (
                  <div
                    className={
                      heroLayout === 'center'
                        ? 'max-w-5xl mx-auto'
                        : `lg:col-span-6 ${heroLayout === 'reversed' ? 'lg:order-1 lg:pr-4' : 'lg:order-2 lg:pl-4'}`
                    }
                  >
                    <div
                      className={
                        heroLayout === 'center'
                          ? 'grid grid-cols-1 md:grid-cols-3 gap-3 rounded-[24px] border border-white/25 bg-white/12 backdrop-blur-xl p-3.5 sm:p-4 shadow-[0_24px_64px_rgba(5,15,35,0.42)]'
                          : 'rounded-[24px] sm:rounded-[28px] border border-white/25 bg-white/14 backdrop-blur-xl p-3.5 sm:p-5 shadow-[0_24px_64px_rgba(5,15,35,0.42)] space-y-2.5 sm:space-y-3'
                      }
                    >
                    {/* Card 1: Principal Spotlight */}
                    <a
                      href="#profil"
                      className={`group flex items-center gap-4 rounded-2xl border px-4 py-3.5 backdrop-blur-md transition-all duration-200 hover:bg-white/24 ${
                        heroSlides.length === 1 && activeHeroIndicator === 0
                          ? 'border-[#E6C575]/80 bg-white/24 shadow-[0_8px_24px_rgba(0,0,0,0.18)]'
                          : 'border-white/20 bg-white/16'
                      }`}
                    >
                      <div className="h-12 w-12 rounded-full shrink-0 overflow-hidden bg-[#E5C15E] border border-[#F5E0A3]/70 flex items-center justify-center shadow-sm">
                        {profile.principal_photo_url ? (
                          <SafeImage
                            src={profile.principal_photo_url}
                            alt={profile.principal_name}
                            className="h-full w-full object-cover object-top"
                            fallbackTitle={profile.principal_name}
                          />
                        ) : (
                          <Users className="h-5 w-5 text-[#102B52]" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm sm:text-[15px] font-bold text-white leading-snug truncate">
                          {profile.principal_name}
                        </p>
                        <p className="text-xs font-medium text-[#E8D5A8] truncate">
                          {profile.principal_title}
                        </p>
                        {principalQuoteSnippet && (
                          <p className="mt-1 text-xs text-white/85 italic line-clamp-1">
                            &ldquo;{principalQuoteSnippet}&rdquo;
                          </p>
                        )}
                      </div>
                    </a>

                    {/* Card 2: Identity & Accreditation */}
                    <a
                      href="#profil"
                      className={`group flex items-center gap-4 rounded-2xl border px-4 py-3.5 backdrop-blur-md transition-all duration-200 hover:bg-white/24 ${
                        heroSlides.length === 1 && activeHeroIndicator === 1
                          ? 'border-[#E6C575]/80 bg-white/24 shadow-[0_8px_24px_rgba(0,0,0,0.18)]'
                          : 'border-white/20 bg-white/16'
                      }`}
                    >
                      <div className="h-12 w-12 rounded-xl shrink-0 bg-[#D6AE54] text-[#102B52] flex items-center justify-center shadow-sm">
                        <Award className="h-6 w-6" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm sm:text-[15px] font-bold text-white leading-snug truncate">
                          Akreditasi {profile.accreditation} · Berdiri {profile.founded_year}
                        </p>
                        <p className="mt-0.5 text-xs text-white/85 line-clamp-1">
                          {profile.address || profile.school_name}
                        </p>
                      </div>
                    </a>

                    {/* Card 3: Live CMS Highlight (SPMB / Pengumuman / Agenda / Layanan) */}
                    <a
                      href={heroDynamicCard.href}
                      className={`group flex items-center gap-4 rounded-2xl border px-4 py-3.5 backdrop-blur-md transition-all duration-200 hover:bg-white/24 ${
                        heroSlides.length === 1 && activeHeroIndicator === 2
                          ? 'border-[#E6C575]/80 bg-white/24 shadow-[0_8px_24px_rgba(0,0,0,0.18)]'
                          : 'border-white/20 bg-white/16'
                      }`}
                    >
                      <div className="h-12 w-12 rounded-full shrink-0 bg-white/20 border border-white/30 text-white flex items-center justify-center">
                        {heroDynamicCard.kind === 'graduation' && (
                          <GraduationCap className="h-5 w-5 text-[#E6C575]" />
                        )}
                        {heroDynamicCard.kind === 'megaphone' && (
                          <Megaphone className="h-5 w-5 text-[#E6C575]" />
                        )}
                        {heroDynamicCard.kind === 'calendar' && (
                          <Calendar className="h-5 w-5 text-[#E6C575]" />
                        )}
                        {heroDynamicCard.kind === 'layers' && (
                          <Layers className="h-5 w-5 text-[#E6C575]" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm sm:text-[15px] font-bold text-white leading-snug truncate">
                          {heroDynamicCard.title}
                        </p>
                        <p className="mt-0.5 text-xs text-white/85 line-clamp-1">
                          {heroDynamicCard.subtitle}
                        </p>
                      </div>
                    </a>
                  </div>
                </div>
                )}
              </div>
            </div>
          </div>

          {/* Bottom Center Minimal Slide Indicator Bars */}
          <div className="relative z-10 flex items-center justify-center gap-2.5 pb-6 pt-2">
            {Array.from({ length: heroIndicatorCount }).map((_, idx) => {
              const isActive = idx === activeHeroIndicator;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setHeroSlideIndex(idx)}
                  aria-label={
                    heroSlides.length > 1
                      ? `Tampilkan slide ${idx + 1}`
                      : `Sorot kartu informasi ${idx + 1}`
                  }
                  aria-pressed={isActive}
                  className={`h-[3px] rounded-full transition-all duration-300 cursor-pointer ${
                    isActive
                      ? 'w-10 bg-[#D6AE54]'
                      : 'w-6 bg-white/35 hover:bg-white/65'
                  }`}
                />
              );
            })}
          </div>
        </section>

        {/* STATISTICS CARD STRIP */}
        <section className="relative z-10 py-6 bg-white border-b border-[#E2E8F0]">
          <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-5">
              <div className="flex items-center gap-4 rounded-2xl bg-white border border-[#E2E8F0] p-5 shadow-[0_10px_28px_rgba(16,43,82,0.08)] hover:shadow-[0_14px_34px_rgba(16,43,82,0.12)] hover:-translate-y-0.5 transition-all duration-200">
                <div className="h-12 w-12 rounded-xl bg-[#FEF8E8] text-[#B38A2E] flex items-center justify-center shrink-0">
                  <Award className="h-6 w-6" />
                </div>
                <div className="min-w-0">
                  <p className="font-editorial text-2xl font-bold text-[#102B52] tabular-nums leading-tight">
                    {profile.accreditation}
                  </p>
                  <p className="text-xs font-medium text-[#64748B] mt-0.5 truncate">
                    {copy.stat1Label}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-4 rounded-2xl bg-white border border-[#E2E8F0] p-5 shadow-[0_10px_28px_rgba(16,43,82,0.08)] hover:shadow-[0_14px_34px_rgba(16,43,82,0.12)] hover:-translate-y-0.5 transition-all duration-200">
                <div className="h-12 w-12 rounded-xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0">
                  <Calendar className="h-6 w-6" />
                </div>
                <div className="min-w-0">
                  <p className="font-editorial text-2xl font-bold text-[#102B52] tabular-nums leading-tight">
                    {profile.founded_year}
                  </p>
                  <p className="text-xs font-medium text-[#64748B] mt-0.5 truncate">
                    {copy.stat2Label}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-4 rounded-2xl bg-white border border-[#E2E8F0] p-5 shadow-[0_10px_28px_rgba(16,43,82,0.08)] hover:shadow-[0_14px_34px_rgba(16,43,82,0.12)] hover:-translate-y-0.5 transition-all duration-200">
                <div className="h-12 w-12 rounded-xl bg-[#ECFEFF] text-[#0891B2] flex items-center justify-center shrink-0">
                  <Users className="h-6 w-6" />
                </div>
                <div className="min-w-0">
                  <p className="font-editorial text-2xl font-bold text-[#102B52] tabular-nums leading-tight">
                    {profile.student_count}
                  </p>
                  <p className="text-xs font-medium text-[#64748B] mt-0.5 truncate">
                    {copy.stat3Label}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-4 rounded-2xl bg-white border border-[#E2E8F0] p-5 shadow-[0_10px_28px_rgba(16,43,82,0.08)] hover:shadow-[0_14px_34px_rgba(16,43,82,0.12)] hover:-translate-y-0.5 transition-all duration-200">
                <div className="h-12 w-12 rounded-xl bg-[#EEF2FF] text-[#102B52] flex items-center justify-center shrink-0">
                  <GraduationCap className="h-6 w-6" />
                </div>
                <div className="min-w-0">
                  <p className="font-editorial text-2xl font-bold text-[#102B52] tabular-nums leading-tight">
                    {profile.teacher_count} Orang
                  </p>
                  <p className="text-xs font-medium text-[#64748B] mt-0.5 truncate">
                    {copy.stat4Label}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* LAYANAN & TAUTAN CEPAT (DYNAMIC FROM DB) */}
        <section id="layanan" className="bg-[#F1F5F9] border-b border-[#E2E8F0] py-14 lg:py-20">
          <RevealSection className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
            <div
              className={`pb-10 ${
                portalHeadingCenter
                  ? 'text-center max-w-2xl mx-auto space-y-3'
                  : 'flex flex-col md:flex-row md:items-end md:justify-between gap-4'
              }`}
            >
              <div>
                <p className="text-xs font-bold text-[#2563EB] tracking-wide mb-2">
                  {copy.servicesEyebrow}
                </p>
                <h2 className="font-editorial text-3xl sm:text-4xl font-bold text-[#102B52] tracking-tight">
                  {copy.servicesTitle}
                </h2>
              </div>
              <p className={`text-sm sm:text-base text-[#475569] ${portalHeadingCenter ? 'max-w-xl mx-auto' : 'max-w-md'}`}>
                {copy.servicesSubtitle}
              </p>
            </div>

            {loading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <div key={n} className="h-44 rounded-2xl bg-white border border-[#E2E8F0] animate-pulse" />
                ))}
              </div>
            ) : serviceCards.length === 0 ? (
              <div className="pt-8 pb-6 text-center rounded-2xl bg-white border border-[#E2E8F0]">
                <p className="text-sm text-[#64748B]">
                  Belum ada tautan layanan aktif. Tambahkan melalui Dashboard Admin pada menu Kelola Menu & Tautan.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {serviceCards.map((link, idx) => {
                  const Icon = ICON_MAP[link.icon] || ICON_MAP['globe'];
                  const iconBgClass =
                    idx % 3 === 0
                      ? 'from-[#102B52] to-[#1D4ED8] text-white'
                      : idx % 3 === 1
                        ? 'from-[#2563EB] to-[#06B6D4] text-white'
                        : 'from-[#0B1E3B] to-[#102B52] text-[#D6AE54]';
                  return (
                    <a
                      key={link.id}
                      {...renderDynamicAnchorProps(link)}
                      className="group flex flex-col justify-between rounded-2xl bg-white border border-[#E2E8F0] hover:border-[#2563EB]/45 p-6 shadow-[0_2px_10px_rgba(16,43,82,0.04)] hover:shadow-[0_16px_34px_rgba(16,43,82,0.1)] hover:-translate-y-1 transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-4">
                          <div className={`inline-flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br ${iconBgClass} shadow-[0_6px_16px_rgba(16,43,82,0.16)] group-hover:scale-105 transition-transform shrink-0`}>
                            <Icon className="h-5 w-5" />
                          </div>
                          {link.open_new_tab ? (
                            <ArrowUpRight className="h-4 w-4 text-[#64748B] group-hover:text-[#2563EB] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all shrink-0" />
                          ) : (
                            <ArrowRight className="h-4 w-4 text-[#64748B] group-hover:text-[#2563EB] group-hover:translate-x-0.5 transition-all shrink-0" />
                          )}
                        </div>

                        <h3 className="mt-5 font-editorial text-xl font-bold text-[#102B52] group-hover:text-[#2563EB] transition-colors">
                          {link.label}
                        </h3>
                        <p className="mt-2 text-sm leading-relaxed text-[#475569]">
                          {link.description || `Akses layanan resmi ${profile.school_name}.`}
                        </p>
                      </div>

                      <div className="mt-6 pt-4 border-t border-[#F1F5F9] flex items-center justify-between text-xs font-semibold text-[#2563EB]">
                        <span>{link.open_new_tab ? 'Buka Tautan' : 'Kunjungi Halaman'}</span>
                        <span className="font-mono text-[#64748B] font-normal">
                          {String(link.sort_order).padStart(2, '0')}
                        </span>
                      </div>
                    </a>
                  );
                })}
              </div>
            )}
          </RevealSection>
        </section>

        {/* INFORMASI SPMB / PPDB (Only when activated in Firestore) */}
        {spmb?.is_active && (() => {
          const spmbBgOpacity =
            typeof spmb.section_bg_opacity === 'number'
              ? Math.min(100, Math.max(0, spmb.section_bg_opacity))
              : 100;
          const spmbAlpha = spmbBgOpacity / 100;
          const isLightSpmb = spmbBgOpacity < 45;
          const spmbBannerFit = spmb.banner_fit || 'auto';
          const spmbBannerLayout = spmb.banner_layout || 'balanced';
          const spmbBannerWidth =
            typeof spmb.banner_width_pct === 'number'
              ? Math.min(100, Math.max(40, spmb.banner_width_pct))
              : 100;
          const spmbBannerMaxH =
            typeof spmb.banner_max_height === 'number' && spmb.banner_max_height > 0
              ? Math.min(900, Math.max(180, spmb.banner_max_height))
              : 0;
          const spmbTransparentFrame = Boolean(spmb.banner_transparent_bg);
          const textColSpan =
            spmb.banner_url
              ? spmbBannerLayout === 'wide'
                ? 'lg:col-span-5'
                : spmbBannerLayout === 'compact'
                ? 'lg:col-span-7'
                : 'lg:col-span-6'
              : 'lg:col-span-12';
          const bannerColSpan =
            spmbBannerLayout === 'wide'
              ? 'lg:col-span-7'
              : spmbBannerLayout === 'compact'
              ? 'lg:col-span-5'
              : 'lg:col-span-6';

          return (
            <section
              id="spmb"
              className={`relative py-16 lg:py-24 overflow-hidden border-b ${
                isLightSpmb ? 'text-[#102B52] border-[#CBD5E1]/70' : 'text-white border-white/10'
              } ${spmbBgOpacity > 0 && spmbBgOpacity < 100 ? 'backdrop-blur-md' : ''}`}
              style={{
                background:
                  spmbBgOpacity === 0
                    ? 'transparent'
                    : `linear-gradient(135deg, rgba(11, 30, 59, ${spmbAlpha}) 0%, rgba(16, 43, 82, ${spmbAlpha}) 50%, rgba(22, 59, 112, ${spmbAlpha}) 100%)`,
              }}
            >
              {spmbBgOpacity > 25 && (
                <>
                  <div
                    className="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full bg-[#06B6D4]/20 blur-3xl"
                    style={{ opacity: spmbAlpha }}
                    aria-hidden="true"
                  />
                  <div
                    className="pointer-events-none absolute -bottom-24 -left-24 h-80 w-80 rounded-full bg-[#6941C6]/20 blur-3xl"
                    style={{ opacity: spmbAlpha }}
                    aria-hidden="true"
                  />
                </>
              )}
              <RevealSection className="relative mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
                  <div className={textColSpan}>
                    <span
                      className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1 text-xs font-semibold ${
                        isLightSpmb
                          ? 'border-[#102B52]/20 bg-[#102B52]/10 text-[#102B52]'
                          : 'border-[#D6AE54]/40 bg-[#D6AE54]/15 text-[#F2DFAD]'
                      }`}
                    >
                      <GraduationCap className="h-3.5 w-3.5" />
                      <span>SPMB / PPDB {spmb.academic_year}</span>
                    </span>
                    <h2
                      className={`mt-4 font-editorial text-3xl sm:text-4xl font-bold tracking-tight ${
                        isLightSpmb ? 'text-[#102B52]' : 'text-white'
                      }`}
                    >
                      {spmb.title}
                    </h2>
                    {spmb.subtitle && (
                      <p
                        className={`mt-2 text-base font-medium ${
                          isLightSpmb ? 'text-[#1D4ED8]' : 'text-[#BAE6FD]'
                        }`}
                      >
                        {spmb.subtitle}
                      </p>
                    )}
                    {spmb.overview && (
                      <p
                        className={`mt-4 text-sm sm:text-base leading-relaxed max-w-2xl ${
                          isLightSpmb ? 'text-[#334155]' : 'text-[#E2E8F0]'
                        }`}
                      >
                        {spmb.overview}
                      </p>
                    )}
                    <div className="mt-7 flex flex-wrap items-center gap-3">
                      {spmb.registration_url && (
                        <a
                          href={sanitizeUrl(spmb.registration_url)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 rounded-xl bg-[#D6AE54] hover:bg-[#C89E3C] text-[#0B1E3B] text-sm font-bold px-6 py-3 shadow-[0_8px_24px_rgba(214,174,84,0.3)] transition-all"
                        >
                          <span>Daftar Sekarang</span>
                          <ArrowUpRight className="h-4 w-4" />
                        </a>
                      )}
                      {spmb.contact_info && (
                        <span
                          className={`inline-flex items-center gap-2 rounded-xl border backdrop-blur-md px-4 py-3 text-xs font-medium ${
                            isLightSpmb
                              ? 'border-[#CBD5E1] bg-white/80 text-[#102B52]'
                              : 'border-white/20 bg-white/10 text-white'
                          }`}
                        >
                          <Phone className="h-3.5 w-3.5 text-[#D6AE54]" />
                          <span>{spmb.contact_info}</span>
                        </span>
                      )}
                    </div>
                  </div>
                  {spmb.banner_url && (
                    <div className={bannerColSpan}>
                      <div
                        className={`mx-auto lg:ml-auto overflow-hidden rounded-2xl transition-all ${
                          spmbTransparentFrame
                            ? 'bg-transparent border-0 shadow-none'
                            : isLightSpmb
                            ? 'border border-[#CBD5E1] shadow-xl bg-white'
                            : 'border border-white/20 shadow-2xl bg-[#0B1E3B]'
                        } ${spmbBannerFit === 'cover' || spmbBannerFit === 'contain' ? 'aspect-[16/10]' : ''}`}
                        style={{
                          width: `${spmbBannerWidth}%`,
                          ...(spmbBannerMaxH > 0 &&
                          (spmbBannerFit === 'cover' || spmbBannerFit === 'contain')
                            ? { height: `${spmbBannerMaxH}px`, aspectRatio: 'auto' }
                            : {}),
                        }}
                      >
                        <SafeImage
                          src={spmb.banner_url}
                          alt={spmb.title}
                          className={`w-full block ${
                            spmbBannerFit === 'cover'
                              ? 'h-full object-cover'
                              : spmbBannerFit === 'contain'
                              ? 'h-full object-contain'
                              : 'h-auto object-contain'
                          }`}
                          style={
                            spmbBannerFit === 'auto' && spmbBannerMaxH > 0
                              ? { maxHeight: `${spmbBannerMaxH}px` }
                              : undefined
                          }
                          fallbackTitle={spmb.title}
                        />
                      </div>
                    </div>
                  )}
                </div>

                {(spmb.requirements.length > 0 || spmb.schedule_items.length > 0 || spmb.flow_steps.length > 0) && (
                  <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-5">
                    {spmb.requirements.length > 0 && (
                      <div
                        className={`rounded-2xl border backdrop-blur-md p-6 ${
                          isLightSpmb
                            ? 'border-[#CBD5E1] bg-white/75'
                            : 'border-white/15 bg-white/10'
                        }`}
                      >
                        <h3
                          className={`font-editorial text-lg font-bold ${
                            isLightSpmb ? 'text-[#102B52]' : 'text-[#F2DFAD]'
                          }`}
                        >
                          Persyaratan
                        </h3>
                        <ul
                          className={`mt-3 space-y-2.5 text-sm ${
                            isLightSpmb ? 'text-[#334155]' : 'text-[#E2E8F0]'
                          }`}
                        >
                          {spmb.requirements.map((item, idx) => (
                            <li key={idx} className="flex items-start gap-2.5">
                              <CheckCircle2 className="h-4 w-4 text-[#06B6D4] shrink-0 mt-0.5" />
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {spmb.schedule_items.length > 0 && (
                      <div
                        className={`rounded-2xl border backdrop-blur-md p-6 ${
                          isLightSpmb
                            ? 'border-[#CBD5E1] bg-white/75'
                            : 'border-white/15 bg-white/10'
                        }`}
                      >
                        <h3
                          className={`font-editorial text-lg font-bold ${
                            isLightSpmb ? 'text-[#102B52]' : 'text-[#F2DFAD]'
                          }`}
                        >
                          Jadwal Penting
                        </h3>
                        <ul
                          className={`mt-3 space-y-2.5 text-sm ${
                            isLightSpmb ? 'text-[#334155]' : 'text-[#E2E8F0]'
                          }`}
                        >
                          {spmb.schedule_items.map((item, idx) => (
                            <li key={idx} className="flex items-start gap-2.5">
                              <Calendar className="h-4 w-4 text-[#D6AE54] shrink-0 mt-0.5" />
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {spmb.flow_steps.length > 0 && (
                      <div
                        className={`rounded-2xl border backdrop-blur-md p-6 ${
                          isLightSpmb
                            ? 'border-[#CBD5E1] bg-white/75'
                            : 'border-white/15 bg-white/10'
                        }`}
                      >
                        <h3
                          className={`font-editorial text-lg font-bold ${
                            isLightSpmb ? 'text-[#102B52]' : 'text-[#F2DFAD]'
                          }`}
                        >
                          Alur Pendaftaran
                        </h3>
                        <ol
                          className={`mt-3 space-y-2.5 text-sm ${
                            isLightSpmb ? 'text-[#334155]' : 'text-[#E2E8F0]'
                          }`}
                        >
                          {spmb.flow_steps.map((item, idx) => (
                            <li key={idx} className="flex items-start gap-2.5">
                              <span
                                className={`inline-flex h-5 w-5 items-center justify-center rounded-md font-mono text-[11px] font-bold shrink-0 mt-0.5 ${
                                  isLightSpmb
                                    ? 'bg-[#102B52]/10 text-[#102B52]'
                                    : 'bg-white/15 text-[#F2DFAD]'
                                }`}
                              >
                                {idx + 1}
                              </span>
                              <span>{item}</span>
                            </li>
                          ))}
                        </ol>
                      </div>
                    )}
                  </div>
                )}

                {spmb.announcement_note && (
                  <div
                    className={`mt-6 rounded-2xl border backdrop-blur-md px-5 py-3.5 text-xs sm:text-sm flex items-start gap-2.5 ${
                      isLightSpmb
                        ? 'border-[#D6AE54]/50 bg-[#FEF9E7]/85 text-[#78350F]'
                        : 'border-[#D6AE54]/35 bg-[#D6AE54]/10 text-[#FEF3C7]'
                    }`}
                  >
                    <Megaphone className="h-4 w-4 text-[#D6AE54] shrink-0 mt-0.5" />
                    <span>{spmb.announcement_note}</span>
                  </div>
                )}
              </RevealSection>
            </section>
          );
        })()}

        {/* PROFIL MADRASAH & SAMBUTAN KEPALA MADRASAH */}
        <section id="profil" className="py-16 lg:py-24 bg-white border-b border-[#E2E8F0]">
          <RevealSection className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
              {/* Principal Portrait Column */}
              <div className="lg:col-span-4 flex justify-center">
                <figure className="w-full max-w-[300px] sm:max-w-[320px] rounded-[18px] bg-[#F8FAFC] border border-[#E2E8F0] p-4 sm:p-5 shadow-[0_12px_32px_rgba(16,43,82,0.06)]">
                  <div className="mx-auto aspect-[3/4] w-full max-w-[260px] overflow-hidden rounded-xl bg-white border border-[#E2E8F0] shadow-sm">
                    <SafeImage
                      src={profile.principal_photo_url}
                      alt={profile.principal_name}
                      className="h-full w-full object-cover object-top"
                      fallbackTitle={profile.principal_name}
                    />
                  </div>
                  <figcaption className="mt-4 pt-3 border-t border-[#E2E8F0] flex flex-col items-center text-center">
                    <span className="font-editorial text-base sm:text-lg font-bold text-[#102B52]">
                      {profile.principal_name}
                    </span>
                    <span className="text-xs text-[#64748B] mt-0.5">
                      {profile.principal_title}
                      {profile.npsn ? ` · NPSN ${profile.npsn}` : ''}
                    </span>
                  </figcaption>
                </figure>
              </div>

              {/* Greeting Text Column */}
              <div className="lg:col-span-8 flex flex-col justify-center">
                <p className="text-xs font-bold text-[#2563EB] tracking-wide mb-2">
                  {copy.profileEyebrow}
                </p>
                <h2 className="font-editorial text-3xl sm:text-4xl font-bold text-[#102B52] tracking-tight">
                  {copy.profileHeading}
                </h2>

                <div className="mt-5 space-y-4 text-[15px] sm:text-base leading-[1.8] text-[#334155]">
                  {greetingParagraphs.map((paragraph, idx) => (
                    <p key={idx} className={idx === 0 ? 'drop-cap' : ''}>
                      {paragraph}
                    </p>
                  ))}
                </div>

                <div className="mt-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] p-5">
                    <p className="text-xs font-semibold text-[#64748B]">Motto Madrasah</p>
                    <p className="mt-1.5 font-editorial italic font-semibold text-base text-[#102B52]">
                      “{profile.tagline}”
                    </p>
                  </div>
                  <div className="rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] p-5">
                    <p className="text-xs font-semibold text-[#64748B]">Identitas Kelembagaan</p>
                    <p className="mt-1.5 text-sm font-semibold text-[#102B52] tabular-nums">
                      NSM {profile.nsm} · NPSN {profile.npsn}
                    </p>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      Berdiri sejak {profile.founded_year} · Akreditasi {profile.accreditation}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Sejarah, Visi & Misi */}
            <div className="mt-16 lg:mt-20 pt-14 border-t border-[#E2E8F0] grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10">
              <div className="lg:col-span-5 flex flex-col gap-6">
                <div className="rounded-2xl bg-gradient-to-br from-[#102B52] to-[#1D4ED8] text-white p-7 shadow-[0_12px_30px_rgba(16,43,82,0.16)]">
                  <h3 className="font-editorial text-xl font-bold text-[#F2DFAD]">
                    Visi Madrasah
                  </h3>
                  <p className="mt-3 text-base leading-[1.75] text-[#EFF6FF]">
                    {profile.vision}
                  </p>
                </div>

                <div className="rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] p-7">
                  <h3 className="font-editorial text-xl font-bold text-[#102B52]">
                    Sejarah Singkat
                  </h3>
                  <p className="mt-3 text-[15px] leading-[1.75] text-[#475569]">
                    {profile.history}
                  </p>
                </div>
              </div>

              <div className="lg:col-span-7 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] p-7">
                <h3 className="font-editorial text-xl font-bold text-[#102B52]">
                  Misi Madrasah
                </h3>
                <ol className="mt-5 divide-y divide-[#E2E8F0]">
                  {profile.missions.map((mission, idx) => (
                    <li key={idx} className="py-4 first:pt-2 last:pb-0 flex items-start gap-4">
                      <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#EFF6FF] font-mono text-xs font-bold text-[#2563EB] tabular-nums shrink-0 mt-0.5">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="text-[15px] leading-relaxed text-[#334155]">
                        {mission}
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </RevealSection>
        </section>

        {/* HALAMAN & PROGRAM UNGGULAN (Dynamic No-Code Pages from Firestore) */}
        {publishedPages.length > 0 && (
          <section id="halaman" className="glass-mesh-bg border-b border-[#E2E8F0] py-16 lg:py-20">
            <RevealSection className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
              <div className="pb-8">
                <p className="text-xs font-bold text-[#2563EB] tracking-wide mb-2">
                  Informasi & Program
                </p>
                <h2 className="font-editorial text-3xl sm:text-4xl font-bold text-[#102B52] tracking-tight">
                  Halaman & Layanan Informasi
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {publishedPages.map((pg) => (
                  <button
                    key={pg.id}
                    type="button"
                    onClick={() => setSelectedPage(pg)}
                    className="group glass-card glass-card-hover rounded-2xl overflow-hidden text-left flex flex-col cursor-pointer"
                  >
                    {pg.image_url && (
                      <div className="aspect-[16/9] w-full overflow-hidden bg-[#E2E8F0]">
                        <SafeImage
                          src={pg.image_url}
                          alt={pg.title}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                          fallbackTitle={pg.title}
                        />
                      </div>
                    )}
                    <div className="p-6 flex-1 flex flex-col">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#6941C6]">
                        <Layers className="h-3.5 w-3.5" />
                        <span>Halaman Resmi</span>
                      </span>
                      <h3 className="mt-2 font-editorial text-xl font-bold text-[#102B52] group-hover:text-[#2563EB] transition-colors line-clamp-2">
                        {pg.title}
                      </h3>
                      <p className="mt-2 text-sm text-[#475569] line-clamp-3 flex-1 leading-relaxed">
                        {pg.summary || 'Klik untuk membaca informasi lengkap.'}
                      </p>
                      <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB]">
                        <span>Baca halaman</span>
                        <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </RevealSection>
          </section>
        )}

        {/* PENGUMUMAN RESMI (Only when published announcements exist in Firestore) */}
        {publishedAnnouncements.length > 0 && (
          <section id="pengumuman" className="bg-white border-b border-[#E2E8F0] py-14 lg:py-20">
            <RevealSection className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
              <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 pb-8">
                <div>
                  <p className="text-xs font-bold text-[#2563EB] tracking-wide mb-2">
                    Pengumuman Resmi
                  </p>
                  <h2 className="font-editorial text-3xl sm:text-4xl font-bold text-[#102B52] tracking-tight">
                    Edaran & Informasi Penting
                  </h2>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {publishedAnnouncements.map((item) => (
                  <article
                    key={item.id}
                    onClick={() => setSelectedAnnouncement(item)}
                    className="group glass-card glass-card-hover rounded-2xl p-6 cursor-pointer flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-0.5 text-[11px] font-semibold ${PRIORITY_CLASSES[item.priority]}`}>
                          <Bell className="h-3 w-3" />
                          <span>{PRIORITY_LABELS[item.priority]}</span>
                        </span>
                        <span className="text-[11px] text-[#64748B] tabular-nums">
                          {formatDateId(item.published_at)}
                        </span>
                      </div>
                      <h3 className="mt-3 font-editorial text-lg font-bold text-[#102B52] group-hover:text-[#2563EB] transition-colors line-clamp-2">
                        {item.title}
                      </h3>
                      <p className="mt-2 text-sm text-[#475569] line-clamp-3 leading-relaxed">
                        {item.summary}
                      </p>
                    </div>
                    <div className="mt-5 pt-3 border-t border-slate-200/70 flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#2563EB] inline-flex items-center gap-1">
                        <span>Baca detail</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </span>
                      {item.attachment_url && (
                        <a
                          href={sanitizeUrl(item.attachment_url)}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 font-semibold text-[#102B52] hover:text-[#2563EB]"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>Lampiran</span>
                        </a>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            </RevealSection>
          </section>
        )}

        {/* BERITA & PENGUMUMAN (Featured + 3-Column Card Grid) */}
        <section id="berita" className="bg-[#F1F5F9] border-b border-[#E2E8F0] py-16 lg:py-24">
          <RevealSection className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
            <div
              className={`pb-8 ${
                portalHeadingCenter
                  ? 'flex flex-col items-center text-center gap-5'
                  : 'flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6'
              }`}
            >
              <div>
                <p className="text-xs font-bold text-[#2563EB] tracking-wide mb-2">
                  {copy.newsEyebrow}
                </p>
                <h2 className="font-editorial text-3xl sm:text-4xl font-bold text-[#102B52] tracking-tight">
                  {copy.newsTitle}
                </h2>
              </div>

              {/* Interactive Segmented Filter Controls */}
              <div
                className="flex flex-nowrap overflow-x-auto no-scrollbar max-w-full sm:flex-wrap items-center gap-1 rounded-xl p-1 bg-white border border-[#E2E8F0] shadow-[0_1px_3px_rgba(16,43,82,0.04)]"
                role="tablist"
                aria-label="Filter kategori berita"
              >
                {NEWS_FILTERS.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    role="tab"
                    aria-selected={newsFilter === cat}
                    onClick={() => setNewsFilter(cat)}
                    className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                      newsFilter === cat
                        ? 'bg-[#2563EB] text-white shadow-sm'
                        : 'text-[#475569] hover:text-[#102B52] hover:bg-[#F1F5F9]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {!leadNews ? (
              <div className="py-16 text-center rounded-2xl bg-white border border-[#E2E8F0]">
                <p className="text-sm text-[#64748B]">
                  Belum ada berita pada kategori ini.
                </p>
              </div>
            ) : (
              <div className="space-y-8">
                {/* Tier 1: Featured Lead Story Card */}
                <article
                  className="group cursor-pointer grid grid-cols-1 lg:grid-cols-12 overflow-hidden rounded-[18px] bg-white border border-[#E2E8F0] shadow-[0_8px_28px_rgba(16,43,82,0.06)] hover:shadow-[0_16px_40px_rgba(16,43,82,0.1)] transition-all duration-200"
                  onClick={() => setSelectedNews(leadNews)}
                >
                  <div className="lg:col-span-7 aspect-[16/10] lg:aspect-auto lg:min-h-[340px] w-full overflow-hidden bg-[#E2E8F0]">
                    <SafeImage
                      src={leadNews.image_url}
                      alt={leadNews.title}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      fallbackTitle={leadNews.title}
                    />
                  </div>
                  <div className="lg:col-span-5 p-6 sm:p-8 flex flex-col justify-center">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                      <span className="font-bold text-[#2563EB]">{leadNews.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{formatDateId(leadNews.published_at)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{readingMinutes(leadNews.content)} mnt baca</span>
                    </div>
                    <h3 className="mt-3 font-editorial text-2xl sm:text-[1.75rem] font-bold leading-snug text-[#102B52] group-hover:text-[#2563EB] transition-colors">
                      {leadNews.title}
                    </h3>
                    <p className="mt-3 text-sm sm:text-base leading-relaxed text-[#475569]">
                      {leadNews.excerpt}
                    </p>
                    <button
                      type="button"
                      className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-[#2563EB] group-hover:text-[#1D4ED8] self-start cursor-pointer"
                    >
                      <span>Baca selengkapnya</span>
                      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                    </button>
                  </div>
                </article>

                {/* Tier 2 & 3: 3-Column News Grid */}
                {secondaryNews.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {secondaryNews.map((post) => (
                      <article
                        key={post.id}
                        onClick={() => setSelectedNews(post)}
                        className="group cursor-pointer flex flex-col overflow-hidden rounded-2xl bg-white border border-[#E2E8F0] shadow-[0_2px_10px_rgba(16,43,82,0.04)] hover:shadow-[0_14px_32px_rgba(16,43,82,0.1)] hover:-translate-y-1 transition-all duration-200"
                      >
                        <div className="aspect-[16/10] w-full overflow-hidden bg-[#E2E8F0]">
                          <SafeImage
                            src={post.image_url}
                            alt={post.title}
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.05]"
                            fallbackTitle={post.category}
                          />
                        </div>
                        <div className="p-5 flex-1 flex flex-col">
                          <div className="flex items-center gap-1.5 text-xs text-[#64748B]">
                            <span className="font-bold text-[#2563EB]">{post.category}</span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{formatDateId(post.published_at)}</span>
                          </div>
                          <h3 className="mt-2 font-editorial text-lg font-bold leading-snug text-[#102B52] group-hover:text-[#2563EB] transition-colors line-clamp-2">
                            {post.title}
                          </h3>
                          <p className="mt-2 text-xs sm:text-sm text-[#475569] line-clamp-2 flex-1">
                            {post.excerpt}
                          </p>
                          <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] group-hover:text-[#1D4ED8]">
                            <span>Baca selengkapnya</span>
                            <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                          </span>
                        </div>
                      </article>
                    ))}
                  </div>
                ) : (
                  <p className="py-4 text-sm text-[#64748B] text-center">
                    Hanya terdapat satu publikasi pada kategori {newsFilter}.
                  </p>
                )}
              </div>
            )}
          </RevealSection>
        </section>

        {/* AGENDA MADRASAH */}
        <section id="agenda" className="bg-white border-b border-[#E2E8F0] py-16 lg:py-24">
          <RevealSection className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12">
              <div className="lg:col-span-4">
                <p className="text-xs font-bold text-[#2563EB] tracking-wide mb-2">
                  {copy.agendaEyebrow}
                </p>
                <h2 className="font-editorial text-3xl sm:text-4xl font-bold text-[#102B52] tracking-tight">
                  {copy.agendaTitle}
                </h2>
                <p className="mt-4 text-sm sm:text-base leading-relaxed text-[#475569]">
                  {copy.agendaSubtitle}
                </p>
                <div className="mt-6 pt-5 border-t border-[#E2E8F0] text-xs text-[#64748B] space-y-2.5">
                  <div className="flex items-center gap-2.5">
                    <Calendar className="h-4 w-4 text-[#2563EB]" />
                    <span>{publishedAgenda.length} kegiatan terjadwal aktif</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <Clock className="h-4 w-4 text-[#0891B2]" />
                    <span>Seluruh waktu dalam zona WIB</span>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-8">
                {publishedAgenda.length === 0 ? (
                  <p className="py-10 text-sm text-[#64748B]">Belum ada agenda terjadwal.</p>
                ) : (
                  <ul className="space-y-3">
                    {publishedAgenda.map((item) => {
                      const { day, month, year } = formatDateParts(item.event_date);
                      const isExpanded = expandedAgendaId === item.id;
                      return (
                        <li key={item.id}>
                          <button
                            type="button"
                            onClick={() => setExpandedAgendaId(isExpanded ? null : item.id)}
                            aria-expanded={isExpanded}
                            className="w-full p-4 sm:p-5 rounded-2xl bg-[#F8FAFC] hover:bg-white border border-[#E2E8F0] hover:border-[#2563EB]/35 hover:shadow-[0_10px_26px_rgba(16,43,82,0.07)] flex items-start gap-4 sm:gap-6 text-left transition-all duration-150 cursor-pointer"
                          >
                            {/* Tabular Date Column */}
                            <div className="w-16 sm:w-20 shrink-0 text-center rounded-xl bg-gradient-to-br from-[#102B52] to-[#1D4ED8] text-white py-2.5 shadow-sm">
                              <div className="font-editorial text-2xl font-bold leading-none tabular-nums">
                                {day}
                              </div>
                              <div className="mt-1 text-[11px] font-medium text-[#F2DFAD]">
                                {month} {year}
                              </div>
                            </div>

                            {/* Agenda Content */}
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#64748B]">
                                <span className="font-bold text-[#2563EB]">
                                  {item.category}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="tabular-nums">{item.time_range}</span>
                                <span aria-hidden="true">·</span>
                                <span>{item.location}</span>
                                {item.event_status === 'ongoing' && (
                                  <span className="rounded-md bg-cyan-50 border border-cyan-200 px-2 py-0.5 text-[10px] font-semibold text-cyan-700">
                                    Berlangsung
                                  </span>
                                )}
                                {item.event_status === 'done' && (
                                  <span className="rounded-md bg-slate-100 border border-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                                    Selesai
                                  </span>
                                )}
                              </div>
                              <h3 className="mt-1 font-editorial text-lg sm:text-xl font-bold text-[#102B52]">
                                {item.title}
                              </h3>
                              {isExpanded && item.description && (
                                <p className="mt-2.5 text-sm leading-relaxed text-[#475569] max-w-2xl">
                                  {item.description}
                                </p>
                              )}
                            </div>

                            <ChevronDown
                              className={`h-4 w-4 text-[#64748B] mt-2 shrink-0 transition-transform duration-150 ${
                                isExpanded ? 'rotate-180 text-[#2563EB]' : ''
                              }`}
                            />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          </RevealSection>
        </section>

        {/* PUSAT DOKUMEN & UNDUHAN (Only when published documents exist in Firestore) */}
        {publishedDocuments.length > 0 && (
          <section id="dokumen" className="glass-mesh-bg border-b border-[#E2E8F0] py-16 lg:py-20">
            <RevealSection className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
              <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6 pb-8">
                <div>
                  <p className="text-xs font-bold text-[#2563EB] tracking-wide mb-2">
                    Arsip & Unduhan Resmi
                  </p>
                  <h2 className="font-editorial text-3xl sm:text-4xl font-bold text-[#102B52] tracking-tight">
                    Dokumen Download
                  </h2>
                </div>

                <div className="flex flex-nowrap overflow-x-auto no-scrollbar max-w-full sm:flex-wrap items-center gap-1 rounded-xl p-1 glass-card">
                  {documentCategories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setDocumentFilter(cat)}
                      className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                        documentFilter === cat
                          ? 'bg-[#2563EB] text-white shadow-sm'
                          : 'text-[#475569] hover:text-[#102B52] hover:bg-white/60'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {filteredDocuments.map((docItem) => (
                  <div
                    key={docItem.id}
                    className="glass-card glass-card-hover rounded-2xl p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="flex items-start gap-3.5">
                      <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-[#102B52] to-[#2563EB] text-white shrink-0">
                        <FileText className="h-5 w-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <span className="text-[11px] font-semibold text-[#6941C6]">
                          {docItem.category}
                        </span>
                        <h3 className="mt-0.5 font-editorial text-base font-bold text-[#102B52] line-clamp-2">
                          {docItem.title}
                        </h3>
                        {docItem.description && (
                          <p className="mt-1 text-xs text-[#475569] line-clamp-2 leading-relaxed">
                            {docItem.description}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="pt-3 border-t border-slate-200/70 flex items-center justify-between gap-2 text-xs">
                      <span className="text-[#64748B] tabular-nums">
                        {formatDateId(docItem.published_at)}
                        {docItem.file_size_label ? ` · ${docItem.file_size_label}` : ''}
                      </span>
                      <a
                        href={sanitizeUrl(docItem.file_url)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold px-3 py-1.5 transition-colors shrink-0"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Unduh</span>
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </RevealSection>
          </section>
        )}

        {/* GALERI DOKUMENTASI */}
        <section id="galeri" className="bg-[#F1F5F9] border-b border-[#E2E8F0] py-16 lg:py-24">
          <RevealSection className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
            <div
              className={`pb-8 ${
                portalHeadingCenter
                  ? 'flex flex-col items-center text-center gap-5'
                  : 'flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6'
              }`}
            >
              <div>
                <p className="text-xs font-bold text-[#2563EB] tracking-wide mb-2">
                  {copy.galleryEyebrow}
                </p>
                <h2 className="font-editorial text-3xl sm:text-4xl font-bold text-[#102B52] tracking-tight">
                  {copy.galleryTitle}
                </h2>
              </div>

              <div
                className="flex flex-nowrap overflow-x-auto no-scrollbar max-w-full sm:flex-wrap items-center gap-1 rounded-xl p-1 bg-white border border-[#E2E8F0] shadow-[0_1px_3px_rgba(16,43,82,0.04)]"
                role="tablist"
                aria-label="Filter kategori galeri"
              >
                {GALLERY_FILTERS.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    role="tab"
                    aria-selected={galleryFilter === cat}
                    onClick={() => setGalleryFilter(cat)}
                    className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                      galleryFilter === cat
                        ? 'bg-[#2563EB] text-white shadow-sm'
                        : 'text-[#475569] hover:text-[#102B52] hover:bg-[#F1F5F9]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {filteredGallery.length === 0 ? (
              <p className="py-12 text-center text-sm text-[#64748B] rounded-2xl bg-white border border-[#E2E8F0]">
                Belum ada foto pada kategori galeri ini.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {filteredGallery.map((item, idx) => (
                  <figure
                    key={item.id}
                    className="group flex flex-col overflow-hidden rounded-2xl bg-white border border-[#E2E8F0] shadow-[0_2px_10px_rgba(16,43,82,0.04)] hover:shadow-[0_14px_32px_rgba(16,43,82,0.1)] hover:-translate-y-1 transition-all duration-200"
                  >
                    <button
                      type="button"
                      onClick={() => setLightboxIndex(idx)}
                      className="relative block w-full aspect-[4/3] overflow-hidden bg-[#E2E8F0] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
                    >
                      <SafeImage
                        src={item.image_url}
                        alt={item.title}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.06]"
                        fallbackTitle={item.title}
                      />
                      {item.media_type === 'video' && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-0 flex items-center justify-center bg-[#0B1E3B]/25"
                        >
                          <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-white/90 text-[#102B52] shadow-lg group-hover:scale-110 transition-transform">
                            <Play className="h-5 w-5 fill-current ml-0.5" />
                          </span>
                        </span>
                      )}
                      <span
                        aria-hidden="true"
                        className="absolute inset-0 bg-gradient-to-t from-[#0B1E3B]/75 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex items-end p-3.5"
                      >
                        <span className="text-[11px] font-semibold text-[#F2DFAD]">
                          {item.media_type === 'video' ? 'Putar video →' : 'Lihat foto penuh →'}
                        </span>
                      </span>
                    </button>
                    <figcaption className="p-4">
                      <p className="text-xs text-[#64748B]">
                        <span className="font-bold text-[#2563EB]">{item.category}</span>
                        <span className="mx-1.5" aria-hidden="true">
                          ·
                        </span>
                        <span className="tabular-nums">{formatDateId(item.taken_date)}</span>
                      </p>
                      <h3 className="mt-1 font-editorial text-base font-bold text-[#102B52] group-hover:text-[#2563EB] transition-colors leading-snug line-clamp-2">
                        {item.title}
                      </h3>
                    </figcaption>
                  </figure>
                ))}
              </div>
            )}
          </RevealSection>
        </section>

        {/* PESAN, KESAN & KARYA (STACKED CARD CAROUSEL) */}
        <TestimonialsShowcase
          items={testimonials}
          onSubmitPublicTestimonial={onSubmitTestimonial}
        />

        {/* KONTAK & FORMULIR PESAN */}
        <section id="kontak" className="bg-white py-16 lg:py-24">
          <RevealSection className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
              {/* Contact Information */}
              <div className="lg:col-span-5">
                <p className="text-xs font-bold text-[#2563EB] tracking-wide mb-2">
                  {copy.contactEyebrow}
                </p>
                <h2 className="font-editorial text-3xl sm:text-4xl font-bold text-[#102B52] tracking-tight">
                  {copy.contactTitle}
                </h2>
                <p className="mt-4 text-sm sm:text-base leading-relaxed text-[#475569]">
                  {copy.contactSubtitle}
                </p>

                <dl className="mt-8 space-y-4">
                  <div className="rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] p-4 flex items-start gap-3.5">
                    <span className="h-10 w-10 rounded-xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0">
                      <MapPin className="h-4.5 w-4.5" />
                    </span>
                    <div>
                      <dt className="text-xs font-semibold text-[#64748B]">Alamat Madrasah</dt>
                      <dd className="mt-0.5 text-sm font-medium text-[#0F172A] leading-relaxed">
                        {profile.address}
                      </dd>
                      {profile.maps_url && (
                        <a
                          href={sanitizeUrl(profile.maps_url)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:text-[#1D4ED8]"
                        >
                          <span>Buka di Google Maps</span>
                          <ArrowUpRight className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  </div>

                  <div className="rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] p-4 flex items-start gap-3.5">
                    <span className="h-10 w-10 rounded-xl bg-[#ECFEFF] text-[#0891B2] flex items-center justify-center shrink-0">
                      <Phone className="h-4.5 w-4.5" />
                    </span>
                    <div>
                      <dt className="text-xs font-semibold text-[#64748B]">Telepon Tata Usaha</dt>
                      <dd className="mt-0.5 text-sm font-medium text-[#0F172A] tabular-nums">
                        {profile.phone}
                      </dd>
                    </div>
                  </div>

                  <div className="rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] p-4 flex items-start gap-3.5">
                    <span className="h-10 w-10 rounded-xl bg-[#FEF8E8] text-[#B38A2E] flex items-center justify-center shrink-0">
                      <Mail className="h-4.5 w-4.5" />
                    </span>
                    <div>
                      <dt className="text-xs font-semibold text-[#64748B]">Email Resmi</dt>
                      <dd className="mt-0.5 text-sm font-medium text-[#0F172A]">{profile.email}</dd>
                    </div>
                  </div>

                  <div className="rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] p-4 flex items-start gap-3.5">
                    <span className="h-10 w-10 rounded-xl bg-[#EEF2FF] text-[#102B52] flex items-center justify-center shrink-0">
                      <Clock className="h-4.5 w-4.5" />
                    </span>
                    <div>
                      <dt className="text-xs font-semibold text-[#64748B]">Jam Pelayanan PTSP</dt>
                      <dd className="mt-0.5 text-sm font-medium text-[#0F172A]">{profile.service_hours}</dd>
                    </div>
                  </div>
                </dl>
              </div>

              {/* Contact Message Form */}
              <div className="lg:col-span-7 rounded-[18px] bg-white border border-[#E2E8F0] p-6 sm:p-9 shadow-[0_14px_40px_rgba(16,43,82,0.07)]">
                <h3 className="font-editorial text-2xl font-bold text-[#102B52]">
                  {copy.contactFormTitle}
                </h3>
                <p className="mt-1.5 text-sm text-[#475569]">
                  {copy.contactFormSubtitle}
                </p>

                <form onSubmit={handleContactSubmit} className="mt-6 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="contact-name"
                        className="block text-xs font-semibold text-[#334155] mb-1.5"
                      >
                        Nama Lengkap *
                      </label>
                      <input
                        id="contact-name"
                        type="text"
                        required
                        value={senderName}
                        onChange={(e) => setSenderName(e.target.value)}
                        placeholder="Contoh: Ibu Siti Aminah"
                        className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-[#0F172A] transition-all focus:bg-white focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="contact-email"
                        className="block text-xs font-semibold text-[#334155] mb-1.5"
                      >
                        Alamat Email *
                      </label>
                      <input
                        id="contact-email"
                        type="email"
                        required
                        value={senderEmail}
                        onChange={(e) => setSenderEmail(e.target.value)}
                        placeholder="nama@email.com"
                        className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-[#0F172A] transition-all focus:bg-white focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="contact-phone"
                        className="block text-xs font-semibold text-[#334155] mb-1.5"
                      >
                        Nomor Telepon / WhatsApp
                      </label>
                      <input
                        id="contact-phone"
                        type="tel"
                        value={senderPhone}
                        onChange={(e) => setSenderPhone(e.target.value)}
                        placeholder="08xx-xxxx-xxxx"
                        className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-[#0F172A] transition-all focus:bg-white focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="contact-subject"
                        className="block text-xs font-semibold text-[#334155] mb-1.5"
                      >
                        Subjek *
                      </label>
                      <input
                        id="contact-subject"
                        type="text"
                        required
                        value={subject}
                        onChange={(e) => setSubject(e.target.value)}
                        placeholder="Informasi PPDB / Legalisir / Lainnya"
                        className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-[#0F172A] transition-all focus:bg-white focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="contact-message"
                      className="block text-xs font-semibold text-[#334155] mb-1.5"
                    >
                      Isi Pesan *
                    </label>
                    <textarea
                      id="contact-message"
                      rows={4}
                      required
                      value={messageText}
                      onChange={(e) => setMessageText(e.target.value)}
                      placeholder="Tuliskan pertanyaan atau keperluan Anda secara jelas..."
                      className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-[#0F172A] transition-all focus:bg-white focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none resize-y"
                    />
                  </div>

                  {messageError && (
                    <div className="rounded-xl p-3.5 bg-red-50 border border-red-200 text-xs text-red-800">
                      {messageError}
                    </div>
                  )}

                  {messageSentNotice && (
                    <div className="rounded-xl p-3.5 bg-[#EFF6FF] border border-[#BFDBFE] text-xs text-[#1E40AF]">
                      {messageSentNotice}
                    </div>
                  )}

                  <div className="pt-1">
                    <button
                      type="submit"
                      disabled={sendingMessage}
                      className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white text-sm font-semibold px-6 py-3 shadow-[0_6px_18px_rgba(37,99,235,0.28)] hover:shadow-[0_8px_24px_rgba(37,99,235,0.36)] active:scale-[0.98] transition-all duration-150 cursor-pointer"
                    >
                      <Send className="h-4 w-4 text-[#F2DFAD]" />
                      <span>{sendingMessage ? 'Mengirim Pesan...' : 'Kirim Pesan'}</span>
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </RevealSection>
        </section>
      </main>

      {/* INSTITUTIONAL FOOTER */}
      <footer className="relative bg-gradient-to-b from-[#102B52] via-[#0D2345] to-[#08172E] text-[#E2E8F0] border-t border-[#D6AE54]/30 overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-[#2563EB]/15 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-[#06B6D4]/10 blur-3xl"
        />

        <div className="relative mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8 py-14 lg:py-16">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-10 lg:gap-8">
            {/* Col 1: Brand Identity & Social Media */}
            <div className="lg:col-span-4">
              <div className="flex items-center gap-3">
                <BrandEmblem
                  className="h-11 w-11 shrink-0"
                  variant="gold"
                  logoUrl={profile.logo_url}
                  alt={profile.school_name}
                />
                <div className="min-w-0">
                  <p className="font-editorial text-xl font-bold text-white leading-tight">
                    {profile.school_name}
                  </p>
                  <p className="text-xs text-[#D6AE54] mt-0.5">{copy.footerInstitutionLabel}</p>
                </div>
              </div>

              <p className="mt-4 text-sm leading-relaxed text-[#CBD5E1] max-w-sm">
                {copy.footerDescription || `${profile.tagline}.`}
              </p>

              {socialLinks.length > 0 && (
                <div className="mt-6">
                  <h4 className="text-xs font-bold text-[#D6AE54] tracking-wide mb-3">
                    {copy.footerSocialTitle}
                  </h4>
                  <div className="flex flex-wrap items-center gap-2.5">
                    {socialLinks.map((social) => (
                      <a
                        key={social.key}
                        href={social.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={social.label}
                        title={social.label}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 hover:bg-[#D6AE54] text-[#E2E8F0] hover:text-[#102B52] border border-white/15 hover:border-[#D6AE54] backdrop-blur-sm transition-all duration-200 hover:-translate-y-0.5"
                      >
                        {social.key === 'instagram' && (
                          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
                            <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                            <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
                          </svg>
                        )}
                        {social.key === 'youtube' && (
                          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                            <path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.5 12 3.5 12 3.5s-7.5 0-9.4.6A3 3 0 0 0 .5 6.2 31.3 31.3 0 0 0 0 12a31.3 31.3 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.6 9.4.6 9.4.6s7.5 0 9.4-.6a3 3 0 0 0 2.1-2.1c.5-1.9.5-5.8.5-5.8s0-3.9-.5-5.8ZM9.6 15.6V8.4l6.3 3.6-6.3 3.6Z" />
                          </svg>
                        )}
                        {social.key === 'facebook' && (
                          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                            <path d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.326-.043-1.557-.14-2.857-.14C11.928 2 10 3.657 10 6.7v2.8H7v4h3V22h4v-8.5Z" />
                          </svg>
                        )}
                        {social.key === 'tiktok' && (
                          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                            <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1V9.01a6.27 6.27 0 0 0-.79-.05 6.34 6.34 0 0 0-6.34 6.34 6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.33-6.34V8.69a8.18 8.18 0 0 0 4.78 1.52V6.76a4.85 4.85 0 0 1-1.01-.07Z" />
                          </svg>
                        )}
                        {social.key === 'whatsapp' && (
                          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
                          </svg>
                        )}
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Col 2: Portal Navigation */}
            <div className="lg:col-span-2">
              <h4 className="text-xs font-bold text-[#D6AE54] tracking-wide mb-4">
                {copy.footerNavTitle}
              </h4>
              <ul className="space-y-2.5 text-sm text-[#CBD5E1]">
                <li>
                  <a href="#beranda" className="hover:text-white transition-colors">
                    Beranda
                  </a>
                </li>
                <li>
                  <a href="#profil" className="hover:text-white transition-colors">
                    Profil Madrasah
                  </a>
                </li>
                <li>
                  <a href="#layanan" className="hover:text-white transition-colors">
                    {copy.servicesTitle}
                  </a>
                </li>
                {spmb?.is_active && (
                  <li>
                    <a href="#spmb" className="hover:text-white transition-colors">
                      SPMB {spmb.academic_year}
                    </a>
                  </li>
                )}
                {publishedPages.length > 0 && (
                  <li>
                    <a href="#halaman" className="hover:text-white transition-colors">
                      Halaman &amp; Program
                    </a>
                  </li>
                )}
                {publishedAnnouncements.length > 0 && (
                  <li>
                    <a href="#pengumuman" className="hover:text-white transition-colors">
                      Pengumuman Resmi
                    </a>
                  </li>
                )}
                <li>
                  <a href="#berita" className="hover:text-white transition-colors">
                    {copy.newsTitle}
                  </a>
                </li>
                <li>
                  <a href="#agenda" className="hover:text-white transition-colors">
                    {copy.agendaTitle}
                  </a>
                </li>
                {publishedDocuments.length > 0 && (
                  <li>
                    <a href="#dokumen" className="hover:text-white transition-colors">
                      Dokumen Download
                    </a>
                  </li>
                )}
                <li>
                  <a href="#galeri" className="hover:text-white transition-colors">
                    {copy.galleryTitle}
                  </a>
                </li>
                <li>
                  <a href="#kontak" className="hover:text-white transition-colors">
                    Kontak
                  </a>
                </li>
              </ul>
            </div>

            {/* Col 3: External & Agency Links (Layer 2 CMS: dynamic_links where location === 'footer') */}
            <div className="lg:col-span-3">
              <h4 className="text-xs font-bold text-[#D6AE54] tracking-wide mb-4">
                {copy.footerLinksTitle}
              </h4>
              {footerLinks.length === 0 ? (
                <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-xs leading-relaxed text-[#94A3B8]">
                  Belum ada tautan footer aktif — kelola melalui Dashboard Admin → Menu Navigasi.
                </div>
              ) : (
                <ul className="space-y-2.5 text-sm text-[#CBD5E1]">
                  {footerLinks.map((link) => (
                    <li key={link.id}>
                      <a
                        {...renderDynamicAnchorProps(link)}
                        className="group inline-flex items-center gap-1.5 hover:text-white transition-colors"
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-[#D6AE54]/70 group-hover:bg-[#D6AE54] shrink-0 transition-colors" />
                        <span>{link.label}</span>
                        {link.open_new_tab && (
                          <ArrowUpRight className="h-3.5 w-3.5 text-[#D6AE54]/80 group-hover:text-[#D6AE54] shrink-0 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                        )}
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Col 4: Contact Details & Location */}
            <div className="lg:col-span-3">
              <h4 className="text-xs font-bold text-[#D6AE54] tracking-wide mb-4">
                {copy.footerContactTitle}
              </h4>
              <ul className="space-y-3.5 text-sm text-[#CBD5E1]">
                {profile.address && (
                  <li className="flex items-start gap-3">
                    <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 border border-white/10 text-[#D6AE54]">
                      <MapPin className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="leading-relaxed">{profile.address}</p>
                      {footerMapsHref && (
                        <a
                          href={footerMapsHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-[#D6AE54] hover:text-white transition-colors"
                        >
                          <span>Buka Google Maps</span>
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>
                  </li>
                )}

                {profile.phone && profile.phone !== '-' && (
                  <li className="flex items-center gap-3">
                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 border border-white/10 text-[#D6AE54]">
                      <Phone className="h-4 w-4" />
                    </span>
                    {footerPhoneHref ? (
                      <a href={footerPhoneHref} className="hover:text-white transition-colors break-words">
                        {profile.phone}
                      </a>
                    ) : (
                      <span className="break-words">{profile.phone}</span>
                    )}
                  </li>
                )}

                {profile.email && profile.email !== '-' && (
                  <li className="flex items-center gap-3">
                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 border border-white/10 text-[#D6AE54]">
                      <Mail className="h-4 w-4" />
                    </span>
                    {footerEmailHref ? (
                      <a href={footerEmailHref} className="hover:text-white transition-colors break-all">
                        {profile.email}
                      </a>
                    ) : (
                      <span className="break-all">{profile.email}</span>
                    )}
                  </li>
                )}

                {profile.service_hours && profile.service_hours !== '-' && (
                  <li className="flex items-start gap-3">
                    <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 border border-white/10 text-[#D6AE54]">
                      <Clock className="h-4 w-4" />
                    </span>
                    <span className="leading-relaxed">{profile.service_hours}</span>
                  </li>
                )}
              </ul>
            </div>
          </div>

          <div className="mt-12 pt-6 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#94A3B8]">
            <p className="text-center sm:text-left">
              © {new Date().getFullYear()} {profile.school_name}. {copy.footerCopyright}
            </p>
            <button
              type="button"
              onClick={onOpenAdmin}
              className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-[#D6AE54] hover:text-white bg-white/5 hover:bg-white/10 border border-white/10 transition-colors cursor-pointer"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>{copy.adminButtonLabel}</span>
            </button>
          </div>
        </div>
      </footer>

      {/* BACK TO TOP BUTTON */}
      {showBackToTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="Kembali ke atas"
          className="fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] right-4 sm:right-5 z-30 h-11 w-11 inline-flex items-center justify-center rounded-xl bg-[#102B52] hover:bg-[#2563EB] text-[#D6AE54] hover:text-white border border-white/15 shadow-[0_8px_24px_rgba(16,43,82,0.3)] hover:-translate-y-0.5 active:translate-y-0 transition-all duration-150 cursor-pointer print:hidden"
        >
          <ArrowUp className="h-5 w-5" />
        </button>
      )}

      {/* NEWS ARTICLE READER MODAL */}
      {selectedNews && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={selectedNews.title}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E3B]/70 backdrop-blur-[2px] p-2.5 sm:p-6 overflow-y-auto"
          onClick={() => setSelectedNews(null)}
        >
          <div
            className="animate-modal-in relative w-full max-w-3xl max-h-[90dvh] overflow-y-auto rounded-2xl bg-white border border-[#E2E8F0] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-4 sm:px-6 py-3 sm:py-4 bg-white/95 backdrop-blur-sm border-b border-[#E2E8F0]">
              <p className="text-xs text-[#64748B] truncate">
                <span className="font-bold text-[#2563EB]">{selectedNews.category}</span>
                <span className="mx-1.5" aria-hidden="true">
                  ·
                </span>
                <span className="tabular-nums">{formatDateId(selectedNews.published_at)}</span>
              </p>
              <button
                type="button"
                onClick={() => setSelectedNews(null)}
                aria-label="Tutup artikel"
                className="inline-flex h-11 w-11 -mr-1.5 items-center justify-center rounded-xl text-[#475569] hover:bg-[#F1F5F9] hover:text-[#102B52] transition-colors cursor-pointer shrink-0"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {selectedNews.image_url && (
              <div className="aspect-[16/9] w-full overflow-hidden bg-[#E2E8F0]">
                <SafeImage
                  src={selectedNews.image_url}
                  alt={selectedNews.title}
                  className="h-full w-full object-cover"
                  fallbackTitle={selectedNews.title}
                />
              </div>
            )}

            <div className="p-6 sm:p-8">
              <h2 className="font-editorial text-2xl sm:text-3xl font-bold text-[#102B52] leading-snug">
                {selectedNews.title}
              </h2>
              <p className="mt-2 text-xs text-[#64748B]">
                Ditulis oleh {selectedNews.author} · {readingMinutes(selectedNews.content)} mnt baca
              </p>

              <div className="mt-6 pt-6 border-t border-[#E2E8F0]">
                <SafeRichText content={selectedNews.content} />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ANNOUNCEMENT READER MODAL */}
      {selectedAnnouncement && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={selectedAnnouncement.title}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E3B]/70 backdrop-blur-sm p-2.5 sm:p-6 overflow-y-auto"
          onClick={() => setSelectedAnnouncement(null)}
        >
          <div
            className="animate-modal-in glass-modal relative w-full max-w-2xl max-h-[90dvh] overflow-y-auto rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-4 sm:px-6 py-3 sm:py-4 bg-white/90 backdrop-blur-md border-b border-slate-200/80">
              <span className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-0.5 text-[11px] font-semibold ${PRIORITY_CLASSES[selectedAnnouncement.priority]}`}>
                <Bell className="h-3 w-3" />
                <span>Pengumuman {PRIORITY_LABELS[selectedAnnouncement.priority]}</span>
              </span>
              <button
                type="button"
                onClick={() => setSelectedAnnouncement(null)}
                aria-label="Tutup pengumuman"
                className="inline-flex h-11 w-11 -mr-1.5 items-center justify-center rounded-xl text-[#475569] hover:bg-[#F1F5F9] cursor-pointer shrink-0"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-6 sm:p-8">
              <h2 className="font-editorial text-2xl font-bold text-[#102B52] leading-snug">
                {selectedAnnouncement.title}
              </h2>
              <p className="mt-2 text-xs text-[#64748B] tabular-nums">
                Diterbitkan {formatDateId(selectedAnnouncement.published_at)}
                {selectedAnnouncement.valid_until
                  ? ` · Berlaku s.d. ${formatDateId(selectedAnnouncement.valid_until)}`
                  : ''}
              </p>
              <div className="mt-6 pt-5 border-t border-slate-200/70">
                <SafeRichText content={selectedAnnouncement.content || selectedAnnouncement.summary} />
              </div>
              {selectedAnnouncement.attachment_url && (
                <div className="mt-6 pt-4 border-t border-slate-200/70">
                  <a
                    href={sanitizeUrl(selectedAnnouncement.attachment_url)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold px-5 py-2.5 transition-colors"
                  >
                    <Download className="h-4 w-4" />
                    <span>Unduh Lampiran</span>
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* DYNAMIC PAGE READER MODAL */}
      {selectedPage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={selectedPage.title}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E3B]/70 backdrop-blur-sm p-2.5 sm:p-6 overflow-y-auto"
          onClick={() => setSelectedPage(null)}
        >
          <div
            className="animate-modal-in glass-modal relative w-full max-w-3xl max-h-[90dvh] overflow-y-auto rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-4 sm:px-6 py-3 sm:py-4 bg-white/90 backdrop-blur-md border-b border-slate-200/80">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6941C6]">
                <Layers className="h-3.5 w-3.5" />
                <span>Halaman Informasi</span>
              </span>
              <button
                type="button"
                onClick={() => setSelectedPage(null)}
                aria-label="Tutup halaman"
                className="inline-flex h-11 w-11 -mr-1.5 items-center justify-center rounded-xl text-[#475569] hover:bg-[#F1F5F9] cursor-pointer shrink-0"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {selectedPage.image_url && (
              <div className="aspect-[16/9] w-full overflow-hidden bg-[#E2E8F0]">
                <SafeImage
                  src={selectedPage.image_url}
                  alt={selectedPage.title}
                  className="h-full w-full object-cover"
                  fallbackTitle={selectedPage.title}
                />
              </div>
            )}
            <div className="p-6 sm:p-8">
              <h2 className="font-editorial text-2xl sm:text-3xl font-bold text-[#102B52] leading-snug">
                {selectedPage.title}
              </h2>
              {selectedPage.summary && (
                <p className="mt-2 text-sm text-[#64748B]">{selectedPage.summary}</p>
              )}
              <div className="mt-6 pt-5 border-t border-slate-200/70">
                <SafeRichText content={selectedPage.content} />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* GALLERY LIGHTBOX MODAL */}
      {lightboxIndex !== null && filteredGallery[lightboxIndex] && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={filteredGallery[lightboxIndex].title}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E3B]/92 backdrop-blur-sm p-2.5 sm:p-6"
          onClick={() => setLightboxIndex(null)}
        >
          <div
            className="animate-modal-in relative w-full max-w-4xl max-h-[92dvh] overflow-hidden rounded-2xl bg-[#102B52] border border-white/15 shadow-2xl flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 sm:px-5 py-3 border-b border-white/10 text-white shrink-0">
              <div className="min-w-0">
                <p className="text-xs text-[#D6AE54]">
                  {filteredGallery[lightboxIndex].category} ·{' '}
                  {formatDateId(filteredGallery[lightboxIndex].taken_date)}
                </p>
                <p className="font-editorial text-sm sm:text-lg font-semibold truncate">
                  {filteredGallery[lightboxIndex].title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLightboxIndex(null)}
                aria-label="Tutup galeri"
                className="inline-flex h-11 w-11 -mr-1.5 items-center justify-center rounded-xl text-white/85 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0 ml-3"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div
              className="relative bg-[#071529] flex items-center justify-center max-h-[65dvh] overflow-hidden"
              onTouchStart={(e) => {
                lightboxTouchStartXRef.current = e.touches[0]?.clientX ?? null;
              }}
              onTouchEnd={(e) => {
                const startX = lightboxTouchStartXRef.current;
                lightboxTouchStartXRef.current = null;
                if (startX === null || filteredGallery.length <= 1) return;
                const endX = e.changedTouches[0]?.clientX;
                if (typeof endX !== 'number') return;
                const delta = endX - startX;
                if (Math.abs(delta) < 48) return;
                setLightboxIndex((prev) => {
                  if (prev === null) return null;
                  return delta < 0
                    ? (prev + 1) % filteredGallery.length
                    : (prev - 1 + filteredGallery.length) % filteredGallery.length;
                });
              }}
            >
              {(() => {
                const current = filteredGallery[lightboxIndex];
                const embedUrl =
                  current.media_type === 'video' && current.video_url
                    ? extractYouTubeEmbedUrl(current.video_url)
                    : null;
                if (embedUrl) {
                  return (
                    <div className="w-full aspect-video max-h-[68vh]">
                      <iframe
                        src={embedUrl}
                        title={current.title}
                        className="w-full h-full"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                        referrerPolicy="strict-origin-when-cross-origin"
                      />
                    </div>
                  );
                }
                return (
                  <SafeImage
                    src={current.image_url}
                    alt={current.title}
                    className="max-h-[68vh] w-full object-contain"
                    fallbackTitle={current.title}
                  />
                );
              })()}

              {filteredGallery.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Foto sebelumnya"
                    onClick={() =>
                      setLightboxIndex(
                        (lightboxIndex - 1 + filteredGallery.length) % filteredGallery.length,
                      )
                    }
                    className="absolute left-3 top-1/2 -translate-y-1/2 h-11 w-11 rounded-xl flex items-center justify-center bg-[#0B1E3B]/70 hover:bg-[#2563EB] text-white backdrop-blur-sm transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Foto berikutnya"
                    onClick={() =>
                      setLightboxIndex((lightboxIndex + 1) % filteredGallery.length)
                    }
                    className="absolute right-3 top-1/2 -translate-y-1/2 h-11 w-11 rounded-xl flex items-center justify-center bg-[#0B1E3B]/70 hover:bg-[#2563EB] text-white backdrop-blur-sm transition-colors cursor-pointer"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </>
              )}
            </div>

            <div className="px-5 py-4 flex items-center justify-between gap-4 text-sm text-[#CBD5E1]">
              <p>{filteredGallery[lightboxIndex].caption}</p>
              <span className="font-mono text-xs text-[#D6AE54] shrink-0 tabular-nums">
                {lightboxIndex + 1} / {filteredGallery.length}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
