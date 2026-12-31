import { ExternalLink, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useDismiss } from '../../hooks/useDismiss';

interface ChangelogModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface Release {
  changes: string[];
  version: string;
}

export function ChangelogModal({ isOpen, onClose }: ChangelogModalProps) {
  const { t } = useTranslation();
  const [changelog, setChangelog] = useState<Release[]>([]);
  const [loading, setLoading] = useState(true);

  useDismiss(isOpen, onClose);

  useEffect(() => {
    if (!isOpen) return;
    setLoading(true);
    // Reads changelog.json — the English release notes generated from the
    // repo's CHANGELOG.md at build time (see scripts/generate-changelog.js).
    fetch(`${import.meta.env.BASE_URL}changelog.json?t=${Date.now()}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : []))
      .then((data: Release[]) => {
        if (Array.isArray(data)) setChangelog(data);
        setLoading(false);
      })
      .catch(() => {
        setLoading(false);
      });
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[9000] flex items-center justify-center p-4">
      <div className="scrim absolute inset-0" onClick={onClose} />
      <div
        className="map-card relative w-full max-w-lg overflow-hidden flex flex-col h-[80vh] max-h-[40rem]"
        style={{ animation: 'modal-fade-in 0.2s ease-out' }}
      >
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-base-300 pr-1 pl-4">
          <h2 className="text-lg font-bold">{t('settings.changelog')}</h2>
          <button
            aria-label={t('common.close')}
            className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-base-200"
            onClick={onClose}
            type="button"
          >
            <X aria-hidden className="h-5 w-5" strokeWidth={1.75} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-base-100/50">
          {loading ? (
            <div className="flex justify-center p-8">
              <span className="loading loading-spinner" />
            </div>
          ) : changelog.length === 0 ? (
            <p className="text-center text-sm opacity-50 p-8">{t('common.noData')}</p>
          ) : (
            <div className="space-y-6">
              {changelog.map((rel) => (
                <div className="space-y-2" key={rel.version}>
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-base text-base-content/90">v{rel.version}</h3>
                  </div>
                  <ul className="space-y-1.5 text-sm text-base-content/70 leading-relaxed pl-1">
                    {rel.changes.map((c, i) => (
                      <li className="flex gap-2" key={i}>
                        <span className="shrink-0 text-quiet font-bold leading-[1.35]">·</span>
                        <span>{c.replace(/^\*\*[^*]*\*\*\s*/, '')}</span>
                      </li>
                    ))}
                    {rel.changes.length === 0 && (
                      <li className="flex gap-2">
                        <span className="shrink-0 text-base-300 font-bold leading-[1.35]">-</span>
                        <span className="italic opacity-60">No specific changes logged.</span>
                      </li>
                    )}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="p-4 border-t border-base-200 bg-base-100 shrink-0">
          <a
            className="btn btn-outline btn-sm w-full flex items-center justify-center gap-2"
            href="https://github.com/m-t-e-o/kreni-app/releases"
            rel="noopener noreferrer"
            target="_blank"
          >
            {t('settings.changelogGithub')}
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>
    </div>
  );
}
