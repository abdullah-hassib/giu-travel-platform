"use client";

import type { PageMeta } from "@/lib/api/contracts";
import { Button } from "./button";

export function Pagination({ meta, pending = false, onPageChange }: { meta: PageMeta; pending?: boolean; onPageChange: (page: number) => void }) {
  if (meta.totalPages < 1) return null;
  return <nav className="pagination" aria-label="Pagination">
    <span className="muted" aria-live="polite">Page {meta.page} of {meta.totalPages} · {meta.total} results</span>
    <div className="actions">
      <Button variant="secondary" disabled={pending || meta.page <= 1} onClick={() => onPageChange(meta.page - 1)}>Previous</Button>
      <Button variant="secondary" disabled={pending || meta.page >= meta.totalPages} onClick={() => onPageChange(meta.page + 1)}>Next</Button>
    </div>
  </nav>;
}
