import { Search, X } from 'lucide-react';
import { type RefObject } from 'react';
import { useTranslation } from 'react-i18next';

interface SearchFieldProps {
  inputRef: RefObject<HTMLInputElement | null>;
  onBlur?: () => void;
  onChange: (value: string) => void;
  onFocus?: () => void;
  placeholder: string;
  value: string;
}

/** The text field of the search and trip-planning modals. */
export function SearchField({
  inputRef,
  onBlur,
  onChange,
  onFocus,
  placeholder,
  value,
}: SearchFieldProps) {
  const { t } = useTranslation();
  return (
    <label className="flex h-12 cursor-text items-center rounded-full border border-transparent bg-base-200 pl-4 pr-0.5 transition-colors focus-within:border-base-content/40">
      <Search aria-hidden className="h-5 w-5 shrink-0 text-base-content/50" />
      <input
        aria-label={placeholder}
        autoComplete="off"
        className="h-full min-w-0 flex-1 bg-transparent px-3 text-base outline-none placeholder:text-base-content/50"
        enterKeyHint="search"
        onBlur={onBlur}
        onChange={(e) => onChange(e.target.value)}
        onFocus={onFocus}
        placeholder={placeholder}
        ref={inputRef}
        type="text"
        value={value}
      />
      {value && (
        <button
          aria-label={t('search.clearQuery')}
          className="flex h-11 w-11 shrink-0 items-center justify-center text-base-content/60 hover:text-base-content"
          onClick={() => {
            onChange('');
            inputRef.current?.focus();
          }}
          // Keeps the focus, and the keyboard, in the field.
          onMouseDown={(e) => e.preventDefault()}
          type="button"
        >
          <X aria-hidden className="h-4 w-4" />
        </button>
      )}
    </label>
  );
}
