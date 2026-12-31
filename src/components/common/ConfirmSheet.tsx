import { useCallback, useId } from 'react';
import { useTranslation } from 'react-i18next';

import { useDismiss } from '../../hooks/useDismiss';

interface ConfirmSheetProps {
  body: string;
  /** Says what happens, not "OK". */
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: () => void;
  title: string;
}

/** Asks before something that cannot be undone. */
export function ConfirmSheet({
  body,
  confirmLabel,
  onCancel,
  onConfirm,
  title,
}: ConfirmSheetProps) {
  const { t } = useTranslation();
  const id = useId();
  useDismiss(true, onCancel);
  const open = useCallback((dialog: HTMLDialogElement | null) => {
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog
      aria-describedby={`${id}-body`}
      aria-labelledby={`${id}-title`}
      className="mx-auto mt-auto mb-0 w-full max-w-md rounded-t-[20px] border-t border-base-300 bg-base-100 text-base-content backdrop:bg-(--scrim) sm:mb-auto sm:rounded-[20px] sm:border"
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
      onClick={(e) => {
        // The content fills the sheet, so this is a tap outside it.
        if (e.target === e.currentTarget) onCancel();
      }}
      ref={open}
      style={{ animation: 'modal-fade-in 0.16s ease-out' }}
    >
      <div className="px-4 pt-6 pb-[max(1.5rem,calc(env(safe-area-inset-bottom,0px)+1rem))]">
        <h2 className="text-lg font-bold" id={`${id}-title`}>
          {title}
        </h2>
        <p className="mt-2 mb-5 text-pretty text-base text-quiet" id={`${id}-body`}>
          {body}
        </p>
        <div className="flex flex-col-reverse gap-2">
          {/* First in the page, so it has the focus when the sheet opens. */}
          <button
            className="btn h-13 border-0 bg-base-200 text-base"
            onClick={onCancel}
            type="button"
          >
            {t('common.cancel')}
          </button>
          <button className="btn btn-error h-13 text-base" onClick={onConfirm} type="button">
            {confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}
