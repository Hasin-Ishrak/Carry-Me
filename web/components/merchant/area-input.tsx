'use client';

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';

import { Input } from '@/components/ui/input';
import { suggestAreas } from '@/lib/areas';
import { cn } from '@/lib/utils';

const SUGGESTION_LIMIT = 10;

export interface AreaInputProps {
  value: string;
  onChange: (value: string) => void;
  zoneName: string | null | undefined;
  disabled?: boolean;
  id?: string;
  ariaInvalid?: boolean;
  placeholder?: string;
  className?: string;
}

/**
 * Keyword-only area field. Suggestions come from the selected zone, never
 * auto-fill, and the dropdown closes when the zone changes.
 */
export function AreaInput({
  value,
  onChange,
  zoneName,
  disabled,
  id,
  ariaInvalid,
  placeholder,
  className,
}: AreaInputProps) {
  const listId = useId().replace(/:/g, '');
  const rootRef = useRef<HTMLDivElement>(null);
  const previousZone = useRef(zoneName);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const suggestions = useMemo(
    () => (zoneName ? suggestAreas(zoneName, value, SUGGESTION_LIMIT) : []),
    [zoneName, value],
  );

  // A different zone means a different keyword list; drop the old suggestions.
  useEffect(() => {
    if (previousZone.current === zoneName) return;
    previousZone.current = zoneName;
    setOpen(false);
    setActiveIndex(-1);
  }, [zoneName]);

  useEffect(() => {
    setActiveIndex(-1);
  }, [zoneName, value]);

  useEffect(() => {
    if (!disabled) return;
    setOpen(false);
    setActiveIndex(-1);
  }, [disabled]);

  const visible = open && !disabled && suggestions.length > 0;
  const activeOptionId =
    visible && activeIndex >= 0 ? `${listId}-option-${activeIndex}` : undefined;

  function choose(area: string) {
    onChange(area);
    setOpen(false);
    setActiveIndex(-1);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (suggestions.length === 0) return;
      if (!visible) {
        setOpen(true);
        setActiveIndex(0);
        return;
      }
      setActiveIndex((current) => (current + 1) % suggestions.length);
      return;
    }

    if (event.key === 'ArrowUp') {
      if (!visible) return;
      event.preventDefault();
      setActiveIndex((current) =>
        current <= 0 ? suggestions.length - 1 : current - 1,
      );
      return;
    }

    if (event.key === 'Enter') {
      if (!visible || activeIndex < 0) return;
      event.preventDefault();
      const choice = suggestions[activeIndex];
      if (choice) choose(choice);
      return;
    }

    if (event.key === 'Escape') {
      if (!open) return;
      event.preventDefault();
      setOpen(false);
      setActiveIndex(-1);
    }
  }

  return (
    <div
      ref={rootRef}
      className={cn('relative', className)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setOpen(false);
        }
      }}
    >
      <Input
        id={id}
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={handleKeyDown}
        disabled={disabled}
        placeholder={placeholder}
        autoComplete="off"
        maxLength={80}
        role="combobox"
        aria-expanded={visible}
        aria-controls={visible ? listId : undefined}
        aria-autocomplete="list"
        aria-activedescendant={activeOptionId}
        aria-invalid={ariaInvalid || undefined}
      />
      {visible && (
        <ul
          id={listId}
          role="listbox"
          aria-label="Suggested delivery areas"
          className="absolute z-30 mt-1 max-h-56 w-full overflow-auto border border-ink/15 bg-white py-1 shadow-lift motion-safe:animate-[fade-up_140ms_ease-out]"
        >
          {suggestions.map((area, index) => (
            <li
              key={area}
              id={`${listId}-option-${index}`}
              role="option"
              aria-selected={index === activeIndex}
              onMouseDown={(event) => event.preventDefault()}
              onMouseEnter={() => setActiveIndex(index)}
              onClick={() => choose(area)}
              className={cn(
                'cursor-pointer px-3 py-2 text-sm leading-snug',
                index === activeIndex
                  ? 'bg-route-soft text-route-dark'
                  : 'text-ink hover:bg-fog',
              )}
            >
              {area}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
