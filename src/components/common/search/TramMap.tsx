import { useEffect, useRef } from 'react';

import { useSettingsStore } from '../../../stores/settingsStore';
import { startTramMap } from '../../../utils/tramMap';
import { TRAM_MAP } from '../../../utils/tramMapData';

interface TramMapProps {
  /** Pixels at the bottom that something else lies over; the picture fades out there. */
  bottomSpace: number;
}

/**
 * The picture on the empty search screen: the tram network as a diagram, with a
 * tram on every line. Decoration only, so it is hidden from screen readers.
 */
export function TramMap({ bottomSpace }: TramMapProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // The picture takes its colours from the page, so a new theme means a new drawing.
  const theme = useSettingsStore((s) => s.theme);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    return startTramMap(canvas, TRAM_MAP, bottomSpace);
  }, [bottomSpace, theme]);

  return (
    <canvas
      aria-hidden
      className="absolute inset-0 h-full w-full bg-base-100 text-base-content/50"
      ref={canvasRef}
    />
  );
}
