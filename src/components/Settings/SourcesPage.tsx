import { useTranslation } from 'react-i18next';

import { ListGroup, ListRow } from '../common/List';
import { SettingsScreen } from './SettingsScreen';

/** Names are the sources' own, so only what each one gives is translated. */
const SOURCES = [
  { gives: 'settings.sourceZet', href: 'https://www.zet.hr/gtfs2', name: 'ZET' },
  { gives: 'settings.sourceBikes', href: 'https://www.nextbike.hr/', name: 'Nextbike' },
  {
    gives: 'settings.sourceMap',
    href: 'https://www.openstreetmap.org/copyright',
    name: 'OpenStreetMap',
  },
  { gives: 'settings.sourceTiles', href: 'https://carto.com/attributions', name: 'CARTO' },
  {
    gives: 'settings.sourcePlaces',
    href: 'https://data.zagreb.hr/organization/grad-zagreb',
    name: 'Grad Zagreb',
  },
];

export function SourcesPage() {
  const { t } = useTranslation();
  return (
    <SettingsScreen back="/settings" title={t('settings.sources')}>
      <ListGroup>
        {SOURCES.map(({ gives, href, name }) => (
          <ListRow href={href} key={name} label={name} sub={t(gives)} />
        ))}
      </ListGroup>
    </SettingsScreen>
  );
}
