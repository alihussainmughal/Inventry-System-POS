'use client';
import { useId, useRef, useState, type RefObject } from 'react';
import { Search } from 'lucide-react';
import { Input } from '@/components/ui';

export interface SearchOption {
  id: string;
  label: string;
  detail: string;
  searchText?: string;
  exactMatch?: string;
}
const normalize = (text: string) => text.toLocaleLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

export function SearchPicker({
  label,
  options,
  onSelect,
  loading = false,
  emptyText = 'No matches found.',
  minimumQueryLength = 0,
  inputRef,
  autoFocus = false,
}: {
  label: string;
  options: SearchOption[];
  onSelect: (id: string) => void;
  loading?: boolean;
  emptyText?: string;
  minimumQueryLength?: number;
  inputRef?: RefObject<HTMLInputElement | null>;
  autoFocus?: boolean;
}) {
  const id = useId();
  const ownInput = useRef<HTMLInputElement>(null);
  const input = inputRef || ownInput;
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const terms = query.trim().split(/\s+/).map(normalize).filter(Boolean);
  const matches = options.filter((option) =>
    terms.every((term) =>
      normalize(`${option.label} ${option.searchText || option.detail}`).includes(term),
    ),
  );
  matches.sort(
    (a, b) =>
      Number(normalize(b.exactMatch || '') === normalize(query)) -
      Number(normalize(a.exactMatch || '') === normalize(query)),
  );
  const visible = matches.slice(0, 12);
  const showResults = open && query.trim().length >= minimumQueryLength;
  const selected = Math.min(active, Math.max(visible.length - 1, 0));
  function choose(option: SearchOption) {
    onSelect(option.id);
    input.current?.focus({ preventScroll: true });
    setQuery('');
    setOpen(false);
    setActive(0);
  }
  return (
    <div
      className="search-picker"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <div className="search-input">
        <Search size={17} />
        <Input
          ref={input}
          autoFocus={autoFocus}
          aria-label={label}
          placeholder={label}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={showResults}
          aria-controls={`${id}-results`}
          aria-activedescendant={showResults && visible.length ? `${id}-${selected}` : undefined}
          value={query}
          autoComplete="off"
          onFocus={() => setOpen(true)}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
            setActive(0);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              if (showResults && visible[selected]) choose(visible[selected]);
            }
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault();
              setOpen(true);
              setActive(
                !open
                  ? 0
                  : Math.max(
                      0,
                      Math.min(visible.length - 1, selected + (event.key === 'ArrowDown' ? 1 : -1)),
                    ),
              );
            }
            if (event.key === 'Escape') {
              event.preventDefault();
              event.stopPropagation();
              setOpen(false);
            }
          }}
        />
      </div>
      {showResults && (
        <div
          className="picker-results"
          id={`${id}-results`}
          role="listbox"
          aria-label={`${label} results`}
        >
          {visible.map((option, index) => (
            <button
              key={option.id}
              id={`${id}-${index}`}
              type="button"
              role="option"
              aria-selected={index === selected}
              className={index === selected ? 'active' : ''}
              onClick={() => choose(option)}
            >
              <strong>{option.label}</strong>
              <span>{option.detail}</span>
            </button>
          ))}
          {!visible.length && <p role="status">{loading ? 'Loading…' : emptyText}</p>}
          {matches.length > visible.length && (
            <p>
              Showing {visible.length} of {matches.length}. Keep typing to narrow the list.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
