import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Crosshair,
  ExternalLink,
  MapPin,
  RefreshCw,
  Search,
  Shield,
  Users,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { useTheme } from '../lib/ThemeContext';
import { fetchVisibleUserLocations } from '../lib/locationService';
import {
  buildGoogleMapsUrl,
  buildOpenStreetMapUrl,
  filterUserLocations,
  formatAccuracyLabel,
  formatCoordinates,
  formatLocationLabel,
  formatRelativeLocationTime,
  getMapDefaultCenter,
} from '../lib/locationUtils';
import { getInitials, getReadableError } from '../lib/validation';
import { LocationShareCard } from './LocationShareCard';
import type { LocationSource, UserLocation, UserRole } from '../types';

interface UserLocationsViewProps {
  userId: string;
  displayName: string;
  accountRole: UserRole;
  isAdmin: boolean;
  isTeacher: boolean;
}

function createPinIcon(role: UserRole, isSelected: boolean): L.DivIcon {
  const fill = role === 'teacher' ? '#6D28D9' : '#1D4ED8';
  const size = isSelected ? 34 : 26;
  const ring = isSelected ? '#FFFFFF' : '#F8FAFC';
  const strokeWidth = isSelected ? 3 : 2;
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="12" r="9" fill="${fill}" stroke="${ring}" stroke-width="${strokeWidth}"/>
      <circle cx="12" cy="12" r="3" fill="#FFFFFF"/>
    </svg>
  `;
  return L.divIcon({
    html: svg,
    className: 'vokam-map-pin',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -(size / 2)],
  });
}

function buildSafePopupNode(loc: UserLocation, lang: 'fr' | 'en', nowMs: number): HTMLElement {
  const root = document.createElement('div');
  root.className = 'space-y-1 min-w-[180px]';

  const title = document.createElement('div');
  title.className = 'font-bold text-slate-900 text-sm';
  title.textContent = loc.displayName;
  root.appendChild(title);

  const roleLine = document.createElement('div');
  roleLine.className = 'text-xs text-slate-600';
  roleLine.textContent =
    loc.role === 'teacher'
      ? lang === 'en' ? 'Teacher' : 'Enseignant'
      : lang === 'en' ? 'Student' : 'Élève';
  root.appendChild(roleLine);

  const placeLine = document.createElement('div');
  placeLine.className = 'text-xs font-medium text-slate-800';
  placeLine.textContent = formatLocationLabel(loc);
  root.appendChild(placeLine);

  const metaLine = document.createElement('div');
  metaLine.className = 'text-[11px] text-slate-500';
  metaLine.textContent = `${formatAccuracyLabel(loc.accuracyMeters, loc.source, lang)} · ${formatRelativeLocationTime(loc.updatedAt, nowMs, lang)}`;
  root.appendChild(metaLine);

  const gmUrl = buildGoogleMapsUrl(loc.lat, loc.lng);
  if (gmUrl) {
    const link = document.createElement('a');
    link.href = gmUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.className = 'inline-block pt-1 text-xs font-semibold text-blue-700 underline';
    link.textContent = lang === 'en' ? 'Open in Google Maps' : 'Ouvrir dans Google Maps';
    root.appendChild(link);
  }

  return root;
}

export function UserLocationsView({
  userId,
  displayName,
  accountRole,
  isAdmin,
  isTeacher,
}: UserLocationsViewProps) {
  const { lang, t } = useLanguage();
  const { theme } = useTheme();
  const [locations, setLocations] = useState<UserLocation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | LocationSource>('all');
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [showSharePanel, setShowSharePanel] = useState(false);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersRef = useRef<Map<string, L.Marker>>(new Map());
  const tileLayerRef = useRef<L.TileLayer | null>(null);

  const loadLocations = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchVisibleUserLocations(isAdmin, isTeacher);
      setLocations(list);
    } catch (err) {
      const raw = getReadableError(err);
      if (/permission|insufficient/i.test(raw)) {
        setError(
          t(
            'Accès refusé par Firestore. Publiez les règles mises à jour (collection userLocations) dans la console Firebase pour afficher la carte.',
            'Access denied by Firestore. Publish the updated rules (userLocations collection) in Firebase Console to view the map.'
          )
        );
      } else {
        setError(raw);
      }
    } finally {
      setLoading(false);
    }
  }, [isAdmin, isTeacher, t]);

  useEffect(() => {
    void loadLocations();
  }, [loadLocations]);

  const filtered = useMemo(
    () =>
      filterUserLocations(locations, {
        search,
        roleFilter: isAdmin ? roleFilter : 'student',
        sourceFilter,
      }),
    [locations, search, roleFilter, sourceFilter, isAdmin]
  );

  const stats = useMemo(() => {
    const gpsCount = filtered.filter((l) => l.source === 'gps').length;
    const cities = new Set(
      filtered.map((l) => l.city.trim().toLowerCase()).filter(Boolean)
    );
    const teachersCount = filtered.filter((l) => l.role === 'teacher').length;
    const studentsCount = filtered.filter((l) => l.role === 'student').length;
    return { total: filtered.length, gpsCount, citiesCount: cities.size, teachersCount, studentsCount };
  }, [filtered]);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;
    const initial = getMapDefaultCenter([]);
    const map = L.map(mapContainerRef.current, {
      center: [initial.lat, initial.lng],
      zoom: initial.zoom,
      scrollWheelZoom: true,
    });
    const layer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);
    tileLayerRef.current = layer;
    mapInstanceRef.current = map;

    return () => {
      markersRef.current.clear();
      map.remove();
      mapInstanceRef.current = null;
      tileLayerRef.current = null;
    };
  }, []);

  // Refresh markers whenever filtered locations or selection changes
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    markersRef.current.forEach((marker) => marker.remove());
    markersRef.current.clear();

    const nowMs = Date.now();
    const bounds: Array<[number, number]> = [];

    for (const loc of filtered) {
      const marker = L.marker([loc.lat, loc.lng], {
        icon: createPinIcon(loc.role, loc.uid === selectedUid),
        title: loc.displayName,
      });
      marker.bindPopup(buildSafePopupNode(loc, lang, nowMs));
      marker.on('click', () => setSelectedUid(loc.uid));
      marker.addTo(map);
      markersRef.current.set(loc.uid, marker);
      bounds.push([loc.lat, loc.lng]);
    }

    if (bounds.length === 1) {
      map.setView(bounds[0], 13, { animate: true });
    } else if (bounds.length > 1) {
      map.fitBounds(bounds, { padding: [40, 40], maxZoom: 14 });
    }
  }, [filtered, selectedUid, lang]);

  const handleFocusUser = (loc: UserLocation) => {
    setSelectedUid(loc.uid);
    const map = mapInstanceRef.current;
    const marker = markersRef.current.get(loc.uid);
    if (map) {
      map.setView([loc.lat, loc.lng], 14, { animate: true });
      if (marker) {
        marker.openPopup();
      }
    }
  };

  const handleRecenterAll = () => {
    const map = mapInstanceRef.current;
    if (!map) return;
    if (filtered.length === 0) {
      const d = getMapDefaultCenter([]);
      map.setView([d.lat, d.lng], d.zoom, { animate: true });
      return;
    }
    if (filtered.length === 1) {
      map.setView([filtered[0].lat, filtered[0].lng], 13, { animate: true });
      return;
    }
    map.fitBounds(
      filtered.map((l) => [l.lat, l.lng] as [number, number]),
      { padding: [40, 40], maxZoom: 14 }
    );
  };

  const nowMs = Date.now();

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 dark:text-violet-400">
            <Shield className="w-3.5 h-3.5" />
            {isAdmin
              ? t('Vue Administrateur · Tous les utilisateurs', 'Administrator View · All users')
              : t('Vue Enseignant · Élèves uniquement', 'Teacher View · Students only')}
          </div>
          <h1 className="font-display font-bold text-2xl text-slate-900 dark:text-white">
            {t('Localisation des utilisateurs', 'User locations')}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {t(
              'Positions partagées volontairement (opt-in) par vos apprenants et enseignants.',
              'Locations voluntarily shared (opt-in) by learners and teachers.'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowSharePanel((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3.5 h-10 rounded-xl border border-[#E3E6F0] dark:border-[#222B45] bg-white dark:bg-[#111626] hover:border-blue-500 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <Crosshair className="w-3.5 h-3.5" />
            {t('Ma localisation', 'My location')}
          </button>
          <button
            type="button"
            onClick={() => void loadLocations()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-4 h-10 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-violet-600 dark:hover:bg-violet-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            {t('Actualiser', 'Refresh')}
          </button>
        </div>
      </div>

      {showSharePanel && (
        <LocationShareCard
          userId={userId}
          displayName={displayName}
          accountRole={accountRole}
          compact
          onLocationChanged={() => void loadLocations()}
        />
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatTile label={t('Positions partagées', 'Shared locations')} value={String(stats.total)} Icon={MapPin} />
        <StatTile label={t('Élèves localisés', 'Located students')} value={String(stats.studentsCount)} Icon={Users} />
        <StatTile label={t('Signaux GPS', 'GPS signals')} value={String(stats.gpsCount)} Icon={Crosshair} />
        <StatTile label={t('Villes couvertes', 'Cities covered')} value={String(stats.citiesCount)} Icon={Shield} />
      </div>

      {error && (
        <div className="rounded-2xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-800 dark:text-red-200">
          {error}
        </div>
      )}

      {/* Main split: Map + Directory */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Interactive Map */}
        <section className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#111626] border border-[#E3E6F0] dark:border-[#222B45] overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E3E6F0] dark:border-[#222B45] flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-700" aria-hidden="true" />
                {t('Élèves', 'Students')}
              </span>
              {isAdmin && (
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <span className="w-2.5 h-2.5 rounded-full bg-violet-700" aria-hidden="true" />
                  {t('Enseignants', 'Teachers')}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={handleRecenterAll}
              className="text-xs font-semibold text-blue-700 dark:text-violet-400 hover:underline cursor-pointer"
            >
              {t('Recentrer', 'Recenter')}
            </button>
          </div>
          <div className="relative h-[360px] sm:h-[460px] w-full">
            <div
              ref={mapContainerRef}
              data-testid="user-locations-map"
              className={`h-full w-full z-0 ${
                theme === 'dark' ? 'brightness-90 contrast-95 invert hue-rotate-180' : ''
              }`}
            />
            {!loading && filtered.length === 0 && (
              <div className="absolute inset-0 z-10 pointer-events-none flex items-center justify-center p-6">
                <div className="pointer-events-auto max-w-sm rounded-2xl bg-white/95 dark:bg-[#111626]/95 backdrop-blur-sm border border-[#E3E6F0] dark:border-[#222B45] p-5 text-center space-y-2 shadow-lg">
                  <MapPin className="w-6 h-6 text-blue-700 dark:text-violet-400 mx-auto" />
                  <p className="font-display font-bold text-sm text-slate-900 dark:text-white">
                    {t('Aucune position partagée', 'No shared locations yet')}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {t(
                      'Dès qu’un utilisateur active « Ma localisation » depuis son tableau de bord ou ses paramètres, son repère apparaît ici.',
                      'As soon as a user turns on “My location” from their dashboard or settings, their marker appears here.'
                    )}
                  </p>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Filterable Directory */}
        <section className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#111626] border border-[#E3E6F0] dark:border-[#222B45] overflow-hidden flex flex-col max-h-[540px]">
          <div className="p-4 border-b border-[#E3E6F0] dark:border-[#222B45] space-y-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('Rechercher un nom, ville, quartier…', 'Search name, city, neighborhood…')}
                aria-label={t('Rechercher une localisation', 'Search user locations')}
                className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F6F7FB] dark:bg-[#0E1324] text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              {isAdmin && (
                <select
                  aria-label={t('Filtrer par rôle', 'Filter by role')}
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value as 'all' | UserRole)}
                  className="h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E1324] px-2.5 text-xs text-slate-700 dark:text-slate-200"
                >
                  <option value="all">{t('Tous les rôles', 'All roles')}</option>
                  <option value="student">{t('Élèves', 'Students')}</option>
                  <option value="teacher">{t('Enseignants', 'Teachers')}</option>
                </select>
              )}
              <select
                aria-label={t('Filtrer par source', 'Filter by source')}
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value as 'all' | LocationSource)}
                className="h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E1324] px-2.5 text-xs text-slate-700 dark:text-slate-200"
              >
                <option value="all">{t('GPS + Ville manuelle', 'GPS + Manual city')}</option>
                <option value="gps">{t('GPS uniquement', 'GPS only')}</option>
                <option value="manual">{t('Ville manuelle', 'Manual city')}</option>
              </select>
            </div>
          </div>

          <div className="divide-y divide-[#E3E6F0] dark:divide-[#222B45] overflow-y-auto flex-1">
            {loading ? (
              <p className="p-5 text-xs text-slate-500 dark:text-slate-400">
                {t('Chargement des positions…', 'Loading locations…')}
              </p>
            ) : filtered.length === 0 ? (
              <p className="p-5 text-sm text-slate-500 dark:text-slate-400">
                {t('Aucun utilisateur ne correspond à ce filtre.', 'No users match this filter.')}
              </p>
            ) : (
              filtered.map((loc) => {
                const gmUrl = buildGoogleMapsUrl(loc.lat, loc.lng);
                const osmUrl = buildOpenStreetMapUrl(loc.lat, loc.lng);
                const active = selectedUid === loc.uid;
                return (
                  <div
                    key={loc.uid}
                    className={`p-4 space-y-2 transition-colors ${
                      active
                        ? 'bg-blue-50/70 dark:bg-violet-950/40'
                        : 'hover:bg-[#FAFBFD] dark:hover:bg-[#151C30]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleFocusUser(loc)}
                      className="w-full text-left flex items-start gap-3 cursor-pointer"
                    >
                      <div
                        className={`w-9 h-9 rounded-lg flex items-center justify-center text-xs font-bold text-white shrink-0 ${
                          loc.role === 'teacher'
                            ? 'bg-violet-700'
                            : 'bg-blue-700'
                        }`}
                      >
                        {getInitials(loc.displayName)}
                      </div>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-display font-semibold text-sm text-slate-900 dark:text-white truncate">
                            {loc.displayName}
                          </p>
                          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 shrink-0">
                            {formatRelativeLocationTime(loc.updatedAt, nowMs, lang)}
                          </span>
                        </div>
                        <p className="text-xs font-medium text-slate-700 dark:text-slate-300 truncate">
                          {formatLocationLabel(loc)}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                          {formatCoordinates(loc.lat, loc.lng)} ·{' '}
                          {formatAccuracyLabel(loc.accuracyMeters, loc.source, lang)}
                        </p>
                      </div>
                    </button>

                    <div className="pl-12 flex flex-wrap items-center gap-3 text-[11px] font-semibold">
                      <span className={loc.role === 'teacher' ? 'text-violet-700 dark:text-violet-400' : 'text-blue-700 dark:text-blue-400'}>
                        {loc.role === 'teacher' ? t('Enseignant', 'Teacher') : t('Élève', 'Student')}
                      </span>
                      {gmUrl && (
                        <a
                          href={gmUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-violet-400"
                        >
                          Google Maps
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      {osmUrl && (
                        <a
                          href={osmUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-violet-400"
                        >
                          OpenStreetMap
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

function StatTile({
  label,
  value,
  Icon,
}: {
  label: string;
  value: string;
  Icon: React.FC<{ className?: string }>;
}) {
  return (
    <div className="rounded-2xl bg-white dark:bg-[#111626] border border-[#E3E6F0] dark:border-[#222B45] p-4 space-y-1">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
          {label}
        </span>
        <Icon className="w-4 h-4 text-blue-700 dark:text-violet-400 shrink-0" />
      </div>
      <p className="font-display font-bold text-xl text-slate-900 dark:text-white tabular-nums">
        {value}
      </p>
    </div>
  );
}
