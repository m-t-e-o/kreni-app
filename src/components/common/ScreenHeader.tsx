import { ArrowLeft } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

interface ScreenHeaderProps {
  /** Where the arrow leads. */
  back: string;
  /** Go there instead of adding another step to the browser's history. */
  replace?: boolean;
  title: string;
}

/** The top of every page without a map: the way back, then the page's name. */
export function ScreenHeader({ back, replace, title }: ScreenHeaderProps) {
  const { t } = useTranslation();
  return (
    <header className="shrink-0 border-b border-base-300 bg-base-100 pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex h-14 max-w-xl items-center gap-1 px-1">
        <Link
          aria-label={t('common.back')}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-base-200 focus-visible:outline-2 focus-visible:outline-primary"
          replace={replace}
          to={back}
        >
          <ArrowLeft aria-hidden className="h-5 w-5" strokeWidth={1.75} />
        </Link>
        <h1 className="truncate text-lg font-bold">{title}</h1>
      </div>
    </header>
  );
}
