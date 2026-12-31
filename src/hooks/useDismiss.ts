import { useEffect, useEffectEvent } from 'react';

import { dismissTop, pushDismiss } from '../utils/dismissStack';

/**
 * Close a menu, sheet or editor with Escape or Android's Back button. For what
 * opens without a history entry of its own; the rest closes by going back.
 */
export function useDismiss(active: boolean, onDismiss: () => void): void {
  const dismiss = useEffectEvent(onDismiss);

  useEffect(() => {
    if (!active) return;
    return pushDismiss(() => dismiss());
  }, [active]);
}

/** One listener for the whole app; mount once. */
export function useEscapeToDismiss(): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') dismissTop();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
