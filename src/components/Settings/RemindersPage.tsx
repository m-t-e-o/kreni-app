import { Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { DepartureReminder } from '../../types/reminder';

import { useInitialData } from '../../hooks/useInitialData';
import { useSettingsStore } from '../../stores/settingsStore';
import { formatWeekdays } from '../../utils/weekdays';
import { ListGroup } from '../common/List';
import { RouteBadge } from '../common/RouteBadge';
import { ReminderEditorModal } from './ReminderEditorModal';
import { SettingsScreen } from './SettingsScreen';

const UNDO_MS = 5000;

const pad = (n: number) => n.toString().padStart(2, '0');

/** Departure reminders. Android only: they are the system's own notifications. */
export function RemindersPage() {
  const { t } = useTranslation();
  const { routesById, stopsById } = useInitialData();
  const reminders = useSettingsStore((s) => s.reminders);
  const toggleReminder = useSettingsStore((s) => s.toggleReminder);
  const addReminder = useSettingsStore((s) => s.addReminder);

  const [editor, setEditor] = useState<'new' | DepartureReminder | null>(null);
  const [deleted, setDeleted] = useState<DepartureReminder | null>(null);

  useEffect(() => {
    if (!deleted) return;
    const timer = setTimeout(() => setDeleted(null), UNDO_MS);
    return () => clearTimeout(timer);
  }, [deleted]);

  // By time of day, so one that was brought back returns to its place.
  const sorted = [...reminders].sort((a, b) => a.hour - b.hour || a.minute - b.minute);

  const undo = () => {
    if (!deleted) return;
    const { enabled, hour, minute, routeId, stopId, weekdays } = deleted;
    addReminder({ enabled, hour, minute, routeId, stopId, weekdays });
    setDeleted(null);
  };

  return (
    <SettingsScreen
      back="/settings"
      footer={
        <>
          {deleted && (
            <div
              className="mb-3 flex items-center justify-between rounded-xl bg-neutral pl-4 text-sm text-neutral-content"
              role="status"
            >
              {t('reminders.deleted')}
              <button
                className="h-11 cursor-pointer px-4 font-semibold"
                onClick={undo}
                type="button"
              >
                {t('reminders.undo')}
              </button>
            </div>
          )}
          <button
            className="btn btn-primary h-13 w-full text-base"
            onClick={() => setEditor('new')}
            type="button"
          >
            <Plus aria-hidden className="h-5 w-5" strokeWidth={1.75} />
            {t('reminders.add')}
          </button>
        </>
      }
      title={t('reminders.title')}
    >
      {sorted.length === 0 ? (
        <p className="px-4 pt-6 text-center text-base text-quiet">{t('reminders.empty')}</p>
      ) : (
        <ListGroup>
          {sorted.map((r) => {
            const stopName = stopsById.get(r.stopId)?.name ?? r.stopId;
            const route = r.routeId ? routesById.get(r.routeId) : null;
            return (
              <div
                className="flex items-center gap-3 pr-4 not-first:shadow-[inset_0_1px_0_var(--color-base-300)]"
                key={r.id}
              >
                <button
                  className="flex min-h-16 min-w-0 flex-1 cursor-pointer items-center gap-3 py-1.5 pl-4 text-left"
                  onClick={() => setEditor(r)}
                  title={t('reminders.edit')}
                  type="button"
                >
                  {route && (
                    <RouteBadge className="min-w-12 shrink-0 justify-center" route={route} />
                  )}
                  <span className="min-w-0 leading-snug">
                    <span className="block truncate text-base font-medium">{stopName}</span>
                    <span className="block text-sm tabular-nums text-quiet">
                      {pad(r.hour)}:{pad(r.minute)},{' '}
                      {formatWeekdays(r.weekdays, (day) => t(`reminders.weekday.${day}`))}
                    </span>
                  </span>
                </button>
                <input
                  aria-label={t('reminders.toggleAria')}
                  checked={r.enabled}
                  className="switch"
                  onChange={() => toggleReminder(r.id)}
                  role="switch"
                  type="checkbox"
                />
              </div>
            );
          })}
        </ListGroup>
      )}

      {editor !== null && (
        <ReminderEditorModal
          editing={editor === 'new' ? null : editor}
          onClose={() => setEditor(null)}
          onDeleted={setDeleted}
        />
      )}
    </SettingsScreen>
  );
}
