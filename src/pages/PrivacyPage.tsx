import { ExternalLink } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { SettingsScreen } from '../components/Settings/SettingsScreen';

export function PrivacyPage() {
  const { t } = useTranslation();

  return (
    <div className="h-svh">
      <SettingsScreen back="/settings" title={t('privacyPage.title')}>
        <div className="space-y-5 rounded-2xl border border-base-300 bg-base-100 p-4 text-[15px] leading-relaxed text-quiet">
          <p>{t('privacyPage.summary')}</p>

          <section>
            <h3 className="mb-1 text-base font-semibold text-base-content">
              {t('privacyPage.disclaimerTitle')}
            </h3>
            <p>{t('privacyPage.disclaimerBody')}</p>
          </section>

          <section>
            <h3 className="mb-1 text-base font-semibold text-base-content">
              {t('privacyPage.privacyTitle')}
            </h3>
            <p>{t('privacyPage.privacyBody')}</p>
          </section>

          <section>
            <h3 className="mb-1 text-base font-semibold text-base-content">
              {t('privacyPage.analyticsTitle')}
            </h3>
            <p>{t('privacyPage.analyticsBody')}</p>
          </section>

          <section>
            <h3 className="mb-1 text-base font-semibold text-base-content">
              {t('privacyPage.mapAttributionTitle')}
            </h3>
            <a
              className="link inline-flex items-center gap-1"
              href="https://www.openstreetmap.org/copyright"
              rel="noopener noreferrer"
              target="_blank"
            >
              {t('privacyPage.mapAttributionLink')}
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </section>

          <section>
            <h3 className="mb-1 text-base font-semibold text-base-content">
              {t('privacyPage.placesTitle')}
            </h3>
            <p>{t('privacyPage.placesBody')}</p>
            <a
              className="link inline-flex items-center gap-1"
              href="https://data.zagreb.hr/organization/grad-zagreb"
              rel="noopener noreferrer"
              target="_blank"
            >
              data.zagreb.hr
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </section>

          <section>
            <h3 className="mb-1 text-base font-semibold text-base-content">
              {t('privacyPage.licenseTitle')}
            </h3>
            <p>{t('privacyPage.licenseBody')}</p>
          </section>
        </div>
      </SettingsScreen>
    </div>
  );
}
