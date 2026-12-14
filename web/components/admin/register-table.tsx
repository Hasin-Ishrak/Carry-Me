'use client';

import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { gsap } from 'gsap';

import type { ManifestColumn } from '@/components/manifest-table';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { usePrefersReducedMotion } from '@/hooks/use-prefers-reduced-motion';
import { cn } from '@/lib/utils';

interface RegisterTableProps<T extends { id: string }> {
  rows: T[];
  columns: ManifestColumn<T>[];
  renderActions?: (row: T, index: number) => ReactNode;
  caption: string;
  rowClassName?: (row: T) => string | undefined;
  minWidthClass?: string;
}

/**
 * Register table with the manifest's column contract plus a tinted row treatment
 * on both the desktop table and the mobile card list.
 * A short reveal runs when the tab mounts; reduced motion clears it entirely.
 */
export function RegisterTable<T extends { id: string }>({
  rows,
  columns,
  renderActions,
  caption,
  rowClassName,
  minWidthClass = 'min-w-[860px]',
}: RegisterTableProps<T>) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const reduced = usePrefersReducedMotion();
  const primaryColumn = columns.find((column) => column.primary) ?? columns[0];
  const mobileColumns = columns.filter(
    (column) => column !== primaryColumn && !column.hideOnMobile,
  );

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const targets = root.querySelectorAll<HTMLElement>('[data-register-row]');
    if (targets.length === 0) return;

    if (reduced) {
      gsap.set(targets, { clearProps: 'opacity,transform' });
      return;
    }

    const ctx = gsap.context(() => {
      gsap.fromTo(
        targets,
        { opacity: 0, y: 8 },
        {
          opacity: 1,
          y: 0,
          duration: 0.3,
          ease: 'power2.out',
          stagger: 0.035,
          overwrite: 'auto',
          clearProps: 'transform',
        },
      );
    }, root);

    return () => ctx.revert();
  }, [reduced]);

  return (
    <div ref={rootRef} className="border border-ink/10 bg-white shadow-desk">
      <div className="hidden md:block">
        <Table className={minWidthClass}>
          <caption className="sr-only">{caption}</caption>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="w-12 pl-4 text-[9px]">#</TableHead>
              {columns.map((column) => (
                <TableHead key={column.id} className={column.headerClassName}>
                  {column.header}
                </TableHead>
              ))}
              {renderActions && <TableHead className="pr-4 text-right">Actions</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row, index) => (
              <TableRow
                key={row.id}
                data-register-row
                className={cn('focus-within:bg-fog/70', rowClassName?.(row))}
              >
                <TableCell className="w-12 pl-4 align-top font-mono text-[10px] text-ink-muted">
                  {String(index + 1).padStart(2, '0')}
                </TableCell>
                {columns.map((column) => (
                  <TableCell key={column.id} className={column.className}>
                    {column.render(row, index)}
                  </TableCell>
                ))}
                {renderActions && (
                  <TableCell className="pr-4 text-right align-top">
                    {renderActions(row, index)}
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <ul className="divide-y divide-ink/10 md:hidden">
        {rows.map((row, index) => (
          <li
            key={row.id}
            data-register-row
            className={cn('relative', rowClassName?.(row))}
          >
            <div className="flex items-start justify-between gap-3 border-b border-dashed border-ink/10 px-4 py-3">
              <div className="flex min-w-0 items-start gap-2.5">
                <span className="mt-0.5 font-mono text-[10px] tabular-nums text-ink-muted">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <div className="min-w-0">{primaryColumn.render(row, index)}</div>
              </div>
              <span aria-hidden="true" className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-route" />
            </div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 px-4 py-3">
              {mobileColumns.map((column) => (
                <div
                  key={column.id}
                  className={cn(
                    'min-w-0',
                    (column.mobileSpan === 2 || column.id === 'receiver' || column.id === 'reason') &&
                      'col-span-2',
                  )}
                >
                  <dt className="font-mono text-[9px] uppercase tracking-[0.16em] text-ink-muted">
                    {column.mobileLabel ?? column.header}
                  </dt>
                  <dd className="mt-1 min-w-0 break-words text-sm text-ink">
                    {column.render(row, index)}
                  </dd>
                </div>
              ))}
            </dl>
            {renderActions && (
              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-ink/10 bg-fog/50 px-4 py-3">
                {renderActions(row, index)}
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
