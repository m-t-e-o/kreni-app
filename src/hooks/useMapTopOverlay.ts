import { type RefCallback, useCallback, useId } from 'react';

import { useMapOverlayStore } from '../stores/mapOverlayStore';

/**
 * A panel narrower than this share of the window is a side card (the desktop
 * layout): the middle of the map stays free beside it, so it does not push the
 * camera's aim point down.
 */
const SPANNING_WIDTH_FRACTION = 0.6;

/**
 * Tells the map that the element this ref is attached to is a panel lying over
 * its top edge, and keeps the reported height current as the panel's content
 * loads, expands or collapses.
 *
 * Measured, never estimated: these panels run from a single header row to most
 * of the screen depending on what they show, and a fixed guess put the thing
 * the camera was aiming at underneath them.
 *
 * A callback ref rather than an effect, so it follows the element itself: some
 * of these panels render nothing while closed.
 */
export function useMapTopOverlay(): RefCallback<HTMLElement> {
  const id = useId();

  return useCallback(
    (element: HTMLElement | null) => {
      if (!element) return;
      const { setTopOverlay } = useMapOverlayStore.getState();

      const measure = () => {
        // Layout box, not getBoundingClientRect: the entrance animation scales
        // and shifts the card, and the camera should aim for where it will rest.
        const spansMap = element.offsetWidth >= window.innerWidth * SPANNING_WIDTH_FRACTION;
        setTopOverlay(id, spansMap ? element.offsetTop + element.offsetHeight : 0);
      };

      measure();
      const observer = new ResizeObserver(measure);
      observer.observe(element);
      window.addEventListener('resize', measure);

      return () => {
        observer.disconnect();
        window.removeEventListener('resize', measure);
        setTopOverlay(id, null);
      };
    },
    [id]
  );
}
