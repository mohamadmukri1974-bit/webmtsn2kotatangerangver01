import { useRef, useState, type ReactNode } from 'react';
import {
  Bold,
  Eye,
  Heading2,
  Italic,
  Link as LinkIcon,
  List,
  ListOrdered,
  PenLine,
  Quote,
} from 'lucide-react';
import { sanitizeUrl } from '../../lib/utils';

/**
 * Renders inline formatting (**bold**, *italic*, [label](safeUrl)) as pure React elements.
 * Never uses dangerouslySetInnerHTML, preventing XSS from CMS content.
 */
function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const tokens: ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\([^)]+\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }
    const raw = match[0];
    const key = `${keyPrefix}-${idx++}`;

    if (raw.startsWith('**') && raw.endsWith('**')) {
      tokens.push(
        <strong key={key} className="font-semibold text-[#102B52]">
          {raw.slice(2, -2)}
        </strong>,
      );
    } else if (raw.startsWith('*') && raw.endsWith('*')) {
      tokens.push(
        <em key={key} className="italic">
          {raw.slice(1, -1)}
        </em>,
      );
    } else if (raw.startsWith('[')) {
      const linkMatch = raw.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (linkMatch) {
        const href = sanitizeUrl(linkMatch[2]);
        const isExternal = href.startsWith('http://') || href.startsWith('https://');
        tokens.push(
          <a
            key={key}
            href={href}
            target={isExternal ? '_blank' : undefined}
            rel={isExternal ? 'noopener noreferrer' : undefined}
            className="text-[#2563EB] underline underline-offset-2 hover:text-[#102B52] transition-colors"
          >
            {linkMatch[1]}
          </a>,
        );
      } else {
        tokens.push(raw);
      }
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }
  return tokens;
}

interface SafeRichTextProps {
  content: string;
  className?: string;
}

export function SafeRichText({ content, className = '' }: SafeRichTextProps) {
  const lines = (content || '').replace(/\r\n/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i].trimEnd();
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    if (trimmed.startsWith('### ')) {
      blocks.push(
        <h4 key={`b-${i}`} className="font-editorial text-base font-semibold text-[#102B52] mt-5 mb-2">
          {renderInline(trimmed.slice(4), `h4-${i}`)}
        </h4>,
      );
      i++;
      continue;
    }

    if (trimmed.startsWith('## ')) {
      blocks.push(
        <h3 key={`b-${i}`} className="font-editorial text-lg font-semibold text-[#102B52] mt-6 mb-2.5">
          {renderInline(trimmed.slice(3), `h3-${i}`)}
        </h3>,
      );
      i++;
      continue;
    }

    if (trimmed.startsWith('> ')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('> ')) {
        quoteLines.push(lines[i].trim().slice(2));
        i++;
      }
      blocks.push(
        <blockquote
          key={`q-${i}`}
          className="my-4 border-l-4 border-[#D6AE54] bg-[#FEF8E8]/60 rounded-r-xl px-4 py-3 text-sm text-[#102B52] italic leading-relaxed"
        >
          {quoteLines.map((ql, qi) => (
            <p key={qi}>{renderInline(ql, `ql-${i}-${qi}`)}</p>
          ))}
        </blockquote>,
      );
      continue;
    }

    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*]\s+/, ''));
        i++;
      }
      blocks.push(
        <ul key={`ul-${i}`} className="my-3 list-disc pl-5 space-y-1.5 text-sm leading-relaxed text-[#334155]">
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item, `li-${i}-${idx}`)}</li>
          ))}
        </ul>,
      );
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i++;
      }
      blocks.push(
        <ol key={`ol-${i}`} className="my-3 list-decimal pl-5 space-y-1.5 text-sm leading-relaxed text-[#334155]">
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item, `oli-${i}-${idx}`)}</li>
          ))}
        </ol>,
      );
      continue;
    }

    const paraLines: string[] = [trimmed];
    i++;
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].trim().startsWith('## ') &&
      !lines[i].trim().startsWith('### ') &&
      !lines[i].trim().startsWith('> ') &&
      !/^[-*]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }
    blocks.push(
      <p key={`p-${i}`} className="text-sm sm:text-[15px] leading-relaxed text-[#334155]">
        {renderInline(paraLines.join(' '), `p-${i}`)}
      </p>,
    );
  }

  return <div className={`space-y-3 ${className}`}>{blocks}</div>;
}

interface RichTextFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  rows?: number;
  required?: boolean;
  placeholder?: string;
}

export function RichTextField({
  label,
  value,
  onChange,
  rows = 8,
  required,
  placeholder,
}: RichTextFieldProps) {
  const [preview, setPreview] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  function insertWrap(before: string, after: string, fallback: string) {
    const el = textareaRef.current;
    if (!el) {
      onChange(`${value}${before}${fallback}${after}`);
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = value.slice(start, end) || fallback;
    const next = `${value.slice(0, start)}${before}${selected}${after}${value.slice(end)}`;
    onChange(next);
    window.requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + before.length, start + before.length + selected.length);
    });
  }

  function insertLinePrefix(prefix: string, fallback: string) {
    const el = textareaRef.current;
    if (!el) {
      onChange(`${value}\n${prefix}${fallback}`);
      return;
    }
    const start = el.selectionStart;
    const lineStart = value.lastIndexOf('\n', start - 1) + 1;
    const before = value.slice(0, lineStart);
    const after = value.slice(lineStart);
    const next = `${before}${prefix}${after || fallback}`;
    onChange(next);
    window.requestAnimationFrame(() => {
      el.focus();
      const cursor = lineStart + prefix.length;
      el.setSelectionRange(cursor, cursor);
    });
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
        <label className="block text-xs font-semibold text-[#334155]">{label}</label>
        <div className="inline-flex items-center rounded-lg border border-slate-200/90 bg-white/70 p-0.5 text-[11px] font-medium">
          <button
            type="button"
            onClick={() => setPreview(false)}
            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 transition-colors cursor-pointer ${
              !preview ? 'bg-[#102B52] text-white' : 'text-[#475569] hover:text-[#102B52]'
            }`}
          >
            <PenLine className="h-3 w-3" />
            <span>Tulis</span>
          </button>
          <button
            type="button"
            onClick={() => setPreview(true)}
            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 transition-colors cursor-pointer ${
              preview ? 'bg-[#2563EB] text-white' : 'text-[#475569] hover:text-[#102B52]'
            }`}
          >
            <Eye className="h-3 w-3" />
            <span>Pratinjau</span>
          </button>
        </div>
      </div>

      {!preview ? (
        <div className="rounded-xl border border-slate-300/70 bg-white/80 overflow-hidden focus-within:border-[#2563EB] focus-within:ring-2 focus-within:ring-[#2563EB]/15 transition-all">
          <div className="flex flex-wrap items-center gap-1 px-2.5 py-1.5 bg-slate-50/90 border-b border-slate-200/80">
            <button
              type="button"
              onClick={() => insertWrap('**', '**', 'teks tebal')}
              title="Tebal"
              className="p-1.5 rounded-lg text-[#475569] hover:text-[#102B52] hover:bg-white transition-colors cursor-pointer"
            >
              <Bold className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => insertWrap('*', '*', 'teks miring')}
              title="Miring"
              className="p-1.5 rounded-lg text-[#475569] hover:text-[#102B52] hover:bg-white transition-colors cursor-pointer"
            >
              <Italic className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => insertLinePrefix('## ', 'Subjudul')}
              title="Subjudul"
              className="p-1.5 rounded-lg text-[#475569] hover:text-[#102B52] hover:bg-white transition-colors cursor-pointer"
            >
              <Heading2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => insertLinePrefix('- ', 'Poin daftar')}
              title="Daftar poin"
              className="p-1.5 rounded-lg text-[#475569] hover:text-[#102B52] hover:bg-white transition-colors cursor-pointer"
            >
              <List className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => insertLinePrefix('1. ', 'Langkah pertama')}
              title="Daftar bernomor"
              className="p-1.5 rounded-lg text-[#475569] hover:text-[#102B52] hover:bg-white transition-colors cursor-pointer"
            >
              <ListOrdered className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => insertLinePrefix('> ', 'Kutipan penting')}
              title="Kutipan"
              className="p-1.5 rounded-lg text-[#475569] hover:text-[#102B52] hover:bg-white transition-colors cursor-pointer"
            >
              <Quote className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => insertWrap('[', '](https://)', 'Teks Tautan')}
              title="Sisipkan tautan"
              className="p-1.5 rounded-lg text-[#475569] hover:text-[#102B52] hover:bg-white transition-colors cursor-pointer"
            >
              <LinkIcon className="h-3.5 w-3.5" />
            </button>
            <span className="ml-auto text-[10px] text-[#64748B] hidden sm:inline">
              Format aman tanpa HTML mentah
            </span>
          </div>
          <textarea
            ref={textareaRef}
            rows={rows}
            required={required}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            className="w-full bg-transparent px-3.5 py-2.5 text-sm text-[#0F172A] leading-relaxed focus:outline-none"
          />
        </div>
      ) : (
        <div className="min-h-[160px] rounded-xl border border-slate-200 bg-white/85 p-4">
          {value.trim() ? (
            <SafeRichText content={value} />
          ) : (
            <p className="text-xs text-[#64748B] italic">Belum ada konten untuk dipratinjau.</p>
          )}
        </div>
      )}
    </div>
  );
}
