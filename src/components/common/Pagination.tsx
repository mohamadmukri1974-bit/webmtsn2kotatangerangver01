import { ChevronLeft, ChevronRight } from 'lucide-react';

interface PaginationProps {
  totalItems: number;
  page: number;
  pageSize: number;
  onPageChange: (page: number) => void;
}

export function Pagination({ totalItems, page, pageSize, onPageChange }: PaginationProps) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const end = Math.min(totalItems, safePage * pageSize);

  if (totalItems <= pageSize) {
    return (
      <div className="px-5 py-3 border-t border-[#E2E8F0] bg-[#F8FAFC] text-xs text-[#64748B] tabular-nums rounded-b-2xl">
        Menampilkan {totalItems} data
      </div>
    );
  }

  return (
    <div className="px-5 py-3 border-t border-[#E2E8F0] bg-[#F8FAFC] rounded-b-2xl flex flex-wrap items-center justify-between gap-3 text-xs text-[#475569]">
      <span className="tabular-nums">
        Menampilkan <strong className="text-[#0F172A]">{start}–{end}</strong> dari <strong className="text-[#0F172A]">{totalItems}</strong> data
      </span>

      <div className="inline-flex items-center gap-1.5">
        <button
          type="button"
          disabled={safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
          aria-label="Halaman sebelumnya"
          className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[34px] rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#EFF6FF] hover:border-[#2563EB]/40 hover:text-[#102B52] font-medium transition-all duration-150 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-white disabled:hover:border-[#CBD5E1] cursor-pointer shadow-[0_1px_2px_rgba(16,43,82,0.04)]"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Sebelumnya</span>
        </button>

        <span className="px-3 py-1.5 font-mono tabular-nums font-medium text-[#0F172A]">
          {safePage} / {totalPages}
        </span>

        <button
          type="button"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(safePage + 1)}
          aria-label="Halaman berikutnya"
          className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[34px] rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#EFF6FF] hover:border-[#2563EB]/40 hover:text-[#102B52] font-medium transition-all duration-150 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-white disabled:hover:border-[#CBD5E1] cursor-pointer shadow-[0_1px_2px_rgba(16,43,82,0.04)]"
        >
          <span className="hidden sm:inline">Berikutnya</span>
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
