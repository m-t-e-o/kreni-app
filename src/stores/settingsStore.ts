import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import type { MapPlaceFavourite } from '../types/mapPlaceFavourite';
import type { DepartureReminder } from '../types/reminder';

import { makeMapPlaceFavouriteId } from '../utils/mapPlaceFavouriteKey';

type MapTileProvider = 'dark-matter' | 'positron';

interface RecentItem {
  id: string;
  timestamp: number;
}

type Theme = 'dark' | 'light';

const MAX_RECENTS = 10;
const MAX_RECENT_TRIP_POINTS = 5;

export const MAX_MAP_PLACE_FAVOURITES = 28;

type MapPlaceFavouriteToggleResult = 'added' | 'at_cap' | 'removed';

interface SettingsState {
  addRecentRoute: (id: string) => void;
  addRecentStop: (id: string) => void;
  addRecentTripPoint: (id: string) => void;
  /** Add a recurring departure reminder; returns the created reminder. */
  addReminder: (input: Omit<DepartureReminder, 'id' | 'slot'>) => DepartureReminder;
  clearRecents: () => void;

  /** User dismissed the GPS-vs-timetable info tip in stop view */
  dismissedGpsTip: boolean;

  /** Favourite route IDs */
  favouriteRouteIds: string[];
  /** Favourite stop IDs */
  favouriteStopIds: string[];
  globalOnboardingCompleted: boolean;
  /** Persisted map state across navigations */
  mapCenter: [number, number];
  /** Starred Bajs stations, under the name the former cycling map saved them. */
  mapPlaceFavouritesCycling: MapPlaceFavourite[];
  mapTileProvider: MapTileProvider;
  mapZoom: number;
  onboardingCompleted: Record<string, boolean>;
  onboardingStep: number;
  /** Recently viewed routes (newest first, max 10) */
  recentRoutes: RecentItem[];
  /** Recently viewed stops (newest first, max 10) */
  recentStops: RecentItem[];
  /** Stops, neighbourhoods and places last picked for a trip (newest first) */
  recentTripPoints: string[];
  /** Recurring departure reminders (native local notifications) */
  reminders: DepartureReminder[];
  /** Remove specific route IDs from recents */
  removeRecentRoutes: (ids: string[]) => void;
  removeRecentStops: (ids: string[]) => void;
  removeReminder: (id: string) => void;
  sandboxVisible: boolean;
  /** Opt-in to service-alert push (native only). Off by default — pushes are
   *  unsolicited, and the FCM topic subscription is what this flag drives. */
  serviceAlertPush: boolean;
  setDismissedGpsTip: (dismissed: boolean) => void;
  setGlobalOnboardingCompleted: (completed: boolean) => void;
  setMapTileProvider: (provider: MapTileProvider) => void;
  setMapViewport: (center: [number, number], zoom: number) => void;
  setOnboardingCompleted: (mode: string, completed: boolean) => void;

  setOnboardingStep: (step: number) => void;
  setSandboxVisible: (visible: boolean) => void;
  setServiceAlertPush: (enabled: boolean) => void;
  setShowBikesOnTransitMap: (show: boolean) => void;
  setShowCongestionHeatmap: (show: boolean) => void;

  setTheme: (theme: Theme) => void;
  /** Bajs stations on the transit map */
  showBikesOnTransitMap: boolean;
  /** Show tram congestion heatmap overlay */
  showCongestionHeatmap: boolean;
  theme: Theme;
  toggleFavouriteRoute: (id: string) => void;
  toggleFavouriteStop: (id: string) => void;
  toggleMapPlaceFavourite: (input: {
    lat: number;
    layerId: string;
    lng: number;
    sourceId?: string;
    title: string;
  }) => MapPlaceFavouriteToggleResult;
  toggleReminder: (id: string) => void;
  /** Patch a reminder's schedule/target fields. */
  updateReminder: (id: string, patch: Partial<Omit<DepartureReminder, 'id' | 'slot'>>) => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set, get) => {
      const initialTheme = (localStorage.getItem('theme') as Theme) || 'dark';
      // Ensure the document theme attribute matches the initial value
      try {
        document.documentElement.setAttribute('data-theme', initialTheme);
      } catch (_e) {
        // no-op (safe for environments without document)
        void _e;
      }

      return {
        addRecentRoute: (id) =>
          set((s) => {
            const filtered = s.recentRoutes.filter((r) => r.id !== id);
            return {
              recentRoutes: [{ id, timestamp: Date.now() }, ...filtered].slice(0, MAX_RECENTS),
            };
          }),
        addRecentStop: (id) =>
          set((s) => {
            const filtered = s.recentStops.filter((r) => r.id !== id);
            return {
              recentStops: [{ id, timestamp: Date.now() }, ...filtered].slice(0, MAX_RECENTS),
            };
          }),
        addRecentTripPoint: (id) =>
          set((s) => ({
            recentTripPoints: [id, ...s.recentTripPoints.filter((other) => other !== id)].slice(
              0,
              MAX_RECENT_TRIP_POINTS
            ),
          })),
        addReminder: (input) => {
          // slot: smallest unused positive int → keeps derived notification ids compact.
          const used = new Set(get().reminders.map((r) => r.slot));
          let slot = 1;
          while (used.has(slot)) slot += 1;
          const reminder: DepartureReminder = {
            ...input,
            id: `rem_${Date.now().toString(36)}_${slot}`,
            slot,
          };
          set((s) => ({ reminders: [...s.reminders, reminder] }));
          return reminder;
        },
        clearRecents: () => set({ recentRoutes: [], recentStops: [], recentTripPoints: [] }),
        dismissedGpsTip: false,

        favouriteRouteIds: [],
        favouriteStopIds: [],
        globalOnboardingCompleted: false,
        mapCenter: [45.815, 15.977],
        mapPlaceFavouritesCycling: [],
        mapTileProvider: initialTheme === 'dark' ? 'dark-matter' : 'positron',
        mapZoom: 13,
        onboardingCompleted: {},
        onboardingStep: 0,
        recentRoutes: [],
        recentStops: [],
        recentTripPoints: [],
        reminders: [],
        removeRecentRoutes: (ids) =>
          set((s) => ({
            recentRoutes: s.recentRoutes.filter((r) => !ids.includes(r.id)),
          })),
        removeRecentStops: (ids) =>
          set((s) => ({
            recentStops: s.recentStops.filter((item) => !ids.includes(item.id)),
          })),
        removeReminder: (id) => set((s) => ({ reminders: s.reminders.filter((r) => r.id !== id) })),
        sandboxVisible: false,
        serviceAlertPush: false,
        setDismissedGpsTip: (dismissed) => set({ dismissedGpsTip: dismissed }),
        setGlobalOnboardingCompleted: (completed) => set({ globalOnboardingCompleted: completed }),
        setMapTileProvider: (provider) => {
          const themeForProvider: Theme = provider === 'dark-matter' ? 'dark' : 'light';
          set({ mapTileProvider: provider, theme: themeForProvider });
          try {
            document.documentElement.setAttribute('data-theme', themeForProvider);
          } catch (_e) {
            void _e;
          }
          localStorage.setItem('theme', themeForProvider);
        },
        setMapViewport: (mapCenter, mapZoom) =>
          set((s) => {
            const [lat, lng] = mapCenter;
            const [prevLat, prevLng] = s.mapCenter;
            if (
              Math.abs(prevLat - lat) < 1e-7 &&
              Math.abs(prevLng - lng) < 1e-7 &&
              s.mapZoom === mapZoom
            ) {
              return s;
            }
            return { mapCenter, mapZoom };
          }),
        setOnboardingCompleted: (mode, completed) =>
          set((s) => ({
            onboardingCompleted: { ...s.onboardingCompleted, [mode]: completed },
          })),

        setOnboardingStep: (step) => set({ onboardingStep: step }),
        setSandboxVisible: (visible) => set({ sandboxVisible: visible }),
        setServiceAlertPush: (enabled) => set({ serviceAlertPush: enabled }),
        setShowBikesOnTransitMap: (show) => set({ showBikesOnTransitMap: show }),
        setShowCongestionHeatmap: (show) => set({ showCongestionHeatmap: show }),

        setTheme: (theme) => {
          const providerForTheme: MapTileProvider = theme === 'dark' ? 'dark-matter' : 'positron';
          set({ mapTileProvider: providerForTheme, theme });
          try {
            document.documentElement.setAttribute('data-theme', theme);
          } catch (_e) {
            void _e;
          }
          localStorage.setItem('theme', theme);
        },
        showBikesOnTransitMap: true,
        showCongestionHeatmap: false,
        theme: initialTheme,

        toggleFavouriteRoute: (id) =>
          set((s) => ({
            favouriteRouteIds: s.favouriteRouteIds.includes(id)
              ? s.favouriteRouteIds.filter((r) => r !== id)
              : [...s.favouriteRouteIds, id],
          })),
        toggleFavouriteStop: (id) =>
          set((s) => ({
            favouriteStopIds: s.favouriteStopIds.includes(id)
              ? s.favouriteStopIds.filter((r) => r !== id)
              : [...s.favouriteStopIds, id],
          })),
        toggleMapPlaceFavourite: ({ lat, layerId, lng, sourceId, title }) => {
          const id = makeMapPlaceFavouriteId('cycling', layerId, lng, lat, sourceId);
          const list = get().mapPlaceFavouritesCycling;
          if (list.some((x) => x.id === id)) {
            set({ mapPlaceFavouritesCycling: list.filter((x) => x.id !== id) });
            return 'removed';
          }
          // Other places the former cycling map saved are out of sight, so they do not count.
          if (list.filter((x) => x.layerId === layerId).length >= MAX_MAP_PLACE_FAVOURITES) {
            return 'at_cap';
          }
          const entry: MapPlaceFavourite = {
            id,
            lat,
            layerId,
            lng,
            scope: 'cycling',
            sourceId: sourceId || undefined,
            title,
          };
          set({ mapPlaceFavouritesCycling: [...list, entry] });
          return 'added';
        },
        toggleReminder: (id) =>
          set((s) => ({
            reminders: s.reminders.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r)),
          })),
        updateReminder: (id, patch) =>
          set((s) => ({
            reminders: s.reminders.map((r) => (r.id === id ? { ...r, ...patch } : r)),
          })),
      };
    },
    {
      migrate: (persisted: unknown, fromVersion: number) => {
        const state = persisted as Partial<SettingsState> & {
          favouriteNextbikeStationUids?: number[];
          pendingNextbikeUidMigration?: number[];
        };
        const next: Record<string, unknown> = { ...state };
        if (fromVersion < 3) {
          delete next.showRoadClosures;
        }
        if (fromVersion < 4) {
          // Mark existing users so they don't see the new global welcome wizard
          next.globalOnboardingCompleted = true;
        }
        if (fromVersion < 5) {
          // Removed CyclOSM lite; map legacy value to full
          const v = next.cyclosmMapVariant as string | undefined;
          if (v === 'lite') {
            next.cyclosmMapVariant = 'full';
          }
          delete next.appMode;
        }
        if (fromVersion < 7) {
          // Major map-favourites release: ensure slices exist; drop legacy Nextbike UID storage (not migrated).
          next.mapPlaceFavouritesCity = Array.isArray(next.mapPlaceFavouritesCity)
            ? next.mapPlaceFavouritesCity
            : [];
          next.mapPlaceFavouritesDriving = Array.isArray(next.mapPlaceFavouritesDriving)
            ? next.mapPlaceFavouritesDriving
            : [];
          next.mapPlaceFavouritesCycling = Array.isArray(next.mapPlaceFavouritesCycling)
            ? next.mapPlaceFavouritesCycling
            : [];
          delete next.favouriteNextbikeStationUids;
          delete next.pendingNextbikeUidMigration;
        }
        if (fromVersion < 8) {
          // Cycling: Nextbike-only defaults
          next.showBikeStations = true;
          next.showBikeParkings = false;
          next.showBikePaths = false;
          // City: turn on curated defaults when not already active
          if (!next.showCulturalInstitutions) next.showCulturalInstitutions = true;
          if (!next.showPublicGardens) next.showPublicGardens = true;
          if (!next.showPlaygrounds) next.showPlaygrounds = true;
          // Driving: parking zones + road closures overlay
          if (!next.showParkingZones) next.showParkingZones = true;
          if (!next.showRoadClosures) next.showRoadClosures = true;
        }
        if (fromVersion < 9) {
          // Removed the transit bottom-tools FAB (menu); drop its persisted state.
          delete next.transitBottomToolsOpen;
        }
        if (fromVersion < 10) {
          // Departure reminders (native local notifications) — ensure the slice exists.
          next.reminders = Array.isArray(next.reminders) ? next.reminders : [];
        }
        if (fromVersion < 12) {
          // New default: the light basemap. Applied to existing users too.
          // onRehydrateStorage syncs theme to the DOM + localStorage so this takes
          // visual effect on the next load.
          next.theme = 'light';
          next.mapTileProvider = 'positron';
        }
        if (fromVersion < 13) {
          // Removed the detailed (OSM HOT) basemap: the theme alone picks the
          // tiles now, so drop the flag and the 'osm' provider id it left behind.
          delete next.detailedMap;
          next.mapTileProvider = next.theme === 'dark' ? 'dark-matter' : 'positron';
        }
        return next as Partial<SettingsState>;
      },
      name: 'kreni-settings',
      // Theme lives both in this persisted store and in a mirrored
      // localStorage['theme'] applied to <html data-theme>. Those are set
      // imperatively (store init + setTheme), so a migrate() that changes
      // `theme` wouldn't reach the DOM on its own. Re-apply the rehydrated theme
      // here so migrations (and any drift) take visual effect.
      onRehydrateStorage: () => (state) => {
        if (!state) return;
        try {
          document.documentElement.setAttribute('data-theme', state.theme);
          localStorage.setItem('theme', state.theme);
        } catch (_e) {
          void _e; // no-op in environments without document/localStorage
        }
      },
      // Bump version here whenever a default value changes and you want
      // existing users' stored value to be overridden with the new default.
      // migrate() receives the persisted state and should return the corrected state.
      version: 13,
    }
  )
);
