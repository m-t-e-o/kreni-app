import type { ReactNode } from 'react';

import { ScreenHeader } from '../common/ScreenHeader';

interface SettingsScreenProps {
  /** Where the arrow leads. */
  back: string;
  children: ReactNode;
  /** Stays at the bottom while the list scrolls. */
  footer?: ReactNode;
  title: string;
}

/** Settings and the pages under it: a header with the way back, then the list. */
export function SettingsScreen({ back, children, footer, title }: SettingsScreenProps) {
  return (
    <div className="flex h-full flex-col bg-page text-base-content">
      <ScreenHeader back={back} title={title} />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div
          className={`mx-auto max-w-xl space-y-5 px-3 pt-5 ${footer ? 'pb-5' : 'pb-[calc(env(safe-area-inset-bottom,0px)+1.5rem)]'}`}
        >
          {children}
        </div>
      </div>
      {footer && (
        <div className="mx-auto w-full max-w-xl shrink-0 px-3 pt-2 pb-[max(1.5rem,calc(env(safe-area-inset-bottom,0px)+1rem))]">
          {footer}
        </div>
      )}
    </div>
  );
}
