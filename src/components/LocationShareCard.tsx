import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Crosshair,
  ExternalLink,
  Loader2,
  MapPin,
  MapPinOff,
  ShieldCheck,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import {
  fetchMyUserLocation,
  removeMyUserLocation,
  requestBrowserGeolocation,
  saveMyUserLocation,
} from '../lib/locationService';
import {
  CITY_PRESETS,
  buildGoogleMapsUrl,
  formatAccuracyLabel,
  formatCoordinates,
  formatLocationLabel,
  formatRelativeLocationTime,
} from '../lib/locationUtils';
import { getReadableError } from '../lib/validation';
import type { UserLocation, UserRole } from '../types';

interface LocationShareCardProps {
  userId: string;
  displayName: string;
  /** Real stored account role (users/{uid}.role) so Firestore rules always match. */
  accountRole: UserRole;
  compact?: boolean;
  onLocationChanged?: (next: UserLocation | null) => void;
  onOpenLocationsTab?: () => void;
  showDirectoryButton?: boolean;
}

function getFriendlyLocationError(err: unknown, lang: 'fr' | 'en'): string {
  const raw = getReadableError(err);
  if (/permission|insufficient/i.test(raw)) {
    return lang === 'en'
      ? 'Permission denied by Firestore rules. Publish the updated rules for userLocations in Firebase Console.'
      : 'Accès refusé par les règles Firestore. Publiez les règles mises à jour pour la collection userLocations dans la console Firebase.';
  }
  return raw;
}

export function LocationShareCard({
  userId,
  displayName,
  accountRole,
  compact = false,
  onLocationChanged,
  onOpenLocationsTab,
  showDirectoryButton = false,
}: LocationShareCardProps) {
  const { lang, t } = useLanguage();
  const [current, setCurrent] = useState<UserLocation | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<'gps' | 'manual' | 'remove' | null>(null);
  const [showManual, setShowManual] = useState(false);
  const [presetId, setPresetId] = useState(CITY_PRESETS[0].id);
  const [neighborhood, setNeighborhood] = useState('');
  const [cityLabel, setCityLabel] = useState('');
  const [countryLabel, setCountryLabel] = useState('Cameroun');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    setLoading(true);
    setFeedback(null);

    fetchMyUserLocation(userId)
      .then((loc) => {
        if (cancelled) return;
        setCurrent(loc);
        if (loc) {
          setNeighborhood(loc.neighborhood || '');
          setCityLabel(loc.city || '');
          setCountryLabel(loc.country || 'Cameroun');
        }
      })
      .catch(() => {
        if (!cancelled) setCurrent(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [userId]);

  const handleShareGps = async () => {
    setBusy('gps');
    setFeedback(null);
    try {
      try {
        window.localStorage.setItem(`vokam_geo_once_${userId}`, '1');
      } catch {
        // ignore storage errors
      }
      const coords = await requestBrowserGeolocation();
      const saved = await saveMyUserLocation({
        uid: userId,
        displayName,
        role: accountRole,
        lat: coords.lat,
        lng: coords.lng,
        accuracyMeters: coords.accuracyMeters,
        city: cityLabel || current?.city || '',
        neighborhood: neighborhood || current?.neighborhood || '',
        country: countryLabel || current?.country || '',
        source: 'gps',
      });
      setCurrent(saved);
      onLocationChanged?.(saved);
      setFeedback({
        type: 'ok',
        text: t('Position enregistrée une seule fois. Vous n’aurez plus à autoriser la localisation.', 'Location saved once. You will not be prompted again.'),
      });
    } catch (err) {
      setFeedback({ type: 'err', text: getFriendlyLocationError(err, lang) });
    } finally {
      setBusy(null);
    }
  };

  const handleSaveManual = async (e: React.FormEvent) => {
    e.preventDefault();
    const preset = CITY_PRESETS.find((c) => c.id === presetId) || CITY_PRESETS[0];
    setBusy('manual');
    setFeedback(null);
    try {
      const saved = await saveMyUserLocation({
        uid: userId,
        displayName,
        role: accountRole,
        lat: preset.lat,
        lng: preset.lng,
        accuracyMeters: 0,
        city: preset.city,
        neighborhood: neighborhood.trim(),
        country: preset.country,
        source: 'manual',
      });
      setCurrent(saved);
      setCityLabel(preset.city);
      setCountryLabel(preset.country);
      setShowManual(false);
      onLocationChanged?.(saved);
      setFeedback({
        type: 'ok',
        text: t('Ville enregistrée et partagée.', 'City saved and shared.'),
      });
    } catch (err) {
      setFeedback({ type: 'err', text: getFriendlyLocationError(err, lang) });
    } finally {
      setBusy(null);
    }
  };

  const handleStopSharing = async () => {
    setBusy('remove');
    setFeedback(null);
    try {
      await removeMyUserLocation(userId);
      setCurrent(null);
      onLocationChanged?.(null);
      setFeedback({
        type: 'ok',
        text: t('Partage arrêté : votre position a été supprimée.', 'Sharing stopped: your location has been deleted.'),
      });
    } catch (err) {
      setFeedback({ type: 'err', text: getFriendlyLocationError(err, lang) });
    } finally {
      setBusy(null);
    }
  };

  const externalMapUrl = current ? buildGoogleMapsUrl(current.lat, current.lng) : null;

  return (
    <section
      className={`rounded-2xl bg-white dark:bg-[#0E2038] border border-[#BAE6FD] dark:border-[#1E3A5F] ${
        compact ? 'p-4 sm:p-5 space-y-3.5' : 'p-5 sm:p-6 space-y-4'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              current
                ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400'
                : 'bg-blue-50 dark:bg-violet-950/50 text-blue-700 dark:text-sky-300'
            }`}
          >
            <MapPin className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display font-bold text-base text-slate-900 dark:text-white">
              {t('Ma localisation', 'My location')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
              {current
                ? t(
                    'Partagée volontairement avec les enseignants et l’administrateur uniquement.',
                    'Voluntarily shared with teachers and the administrator only.'
                  )
                : t(
                    'Non partagée. Vous décidez si et quand partager votre position.',
                    'Not shared. You choose if and when to share your location.'
                  )}
            </p>
          </div>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 text-xs font-semibold shrink-0 ${
            current
              ? 'text-emerald-700 dark:text-emerald-400'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          {current ? (
            <>
              <CheckCircle2 className="w-3.5 h-3.5" />
              {t('Partage actif', 'Sharing active')}
            </>
          ) : (
            t('Désactivée', 'Off')
          )}
        </span>
      </div>

      {loading ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {t('Vérification de votre position…', 'Checking your location…')}
        </p>
      ) : current ? (
        <div className="rounded-xl bg-[#F0F9FF] dark:bg-[#152D4A] border border-[#BAE6FD] dark:border-[#1E3A5F] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="min-w-0 space-y-0.5">
            <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
              {formatLocationLabel(current)}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
              {formatCoordinates(current.lat, current.lng)} ·{' '}
              {formatAccuracyLabel(current.accuracyMeters, current.source, lang)} ·{' '}
              {formatRelativeLocationTime(current.updatedAt, Date.now(), lang)}
            </p>
          </div>
          {externalMapUrl && (
            <a
              href={externalMapUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 dark:text-sky-300 hover:underline shrink-0"
            >
              {t('Voir sur carte', 'Open map')}
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={busy !== null}
          onClick={() => void handleShareGps()}
          className="inline-flex items-center gap-2 px-3.5 h-9 rounded-xl bg-sky-600 hover:bg-sky-700 dark:bg-sky-500 dark:hover:bg-sky-400 text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
        >
          {busy === 'gps' ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Crosshair className="w-3.5 h-3.5" />
          )}
          {current
            ? t('Actualiser ma position GPS', 'Update GPS location')
            : t('Partager ma position GPS', 'Share GPS location')}
        </button>

        <button
          type="button"
          disabled={busy !== null}
          onClick={() => setShowManual((prev) => !prev)}
          className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-xl border border-[#BAE6FD] dark:border-[#1E3A5F] bg-white dark:bg-[#0E2038] hover:bg-slate-50 dark:hover:bg-[#152D4A] text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer disabled:opacity-50"
        >
          <MapPin className="w-3.5 h-3.5" />
          {t('Choisir une ville', 'Pick a city')}
        </button>

        {current && (
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => void handleStopSharing()}
            className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 hover:bg-red-100 dark:hover:bg-red-950/60 text-xs font-semibold text-red-700 dark:text-red-300 transition-colors cursor-pointer disabled:opacity-50"
          >
            {busy === 'remove' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <MapPinOff className="w-3.5 h-3.5" />
            )}
            {t('Arrêter le partage', 'Stop sharing')}
          </button>
        )}

        {showDirectoryButton && onOpenLocationsTab && (
          <button
            type="button"
            onClick={onOpenLocationsTab}
            className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-xl border border-blue-200 dark:border-violet-800 bg-blue-50 dark:bg-violet-950/40 text-xs font-semibold text-blue-700 dark:text-sky-300 hover:bg-blue-100 dark:hover:bg-violet-900/50 transition-colors cursor-pointer"
          >
            {t('Voir la carte des utilisateurs', 'Open user locations map')}
          </button>
        )}
      </div>

      {showManual && (
        <form
          onSubmit={handleSaveManual}
          className="rounded-xl bg-[#F0F9FF] dark:bg-[#152D4A] border border-[#BAE6FD] dark:border-[#1E3A5F] p-4 space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {t('Ville', 'City')}
              </span>
              <select
                value={presetId}
                onChange={(e) => setPresetId(e.target.value)}
                className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E1324] px-2.5 text-xs text-slate-900 dark:text-white"
              >
                {CITY_PRESETS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.city} ({c.country})
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {t('Quartier (optionnel)', 'Neighborhood (optional)')}
              </span>
              <input
                type="text"
                value={neighborhood}
                onChange={(e) => setNeighborhood(e.target.value)}
                maxLength={80}
                placeholder={t('Ex: Akwa, Bastos…', 'e.g. Akwa, Bastos…')}
                className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E1324] px-3 text-xs text-slate-900 dark:text-white"
              />
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="submit"
              disabled={busy !== null}
              className="px-3.5 h-8 rounded-lg bg-sky-600 hover:bg-sky-700 dark:bg-sky-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {busy === 'manual' ? t('Enregistrement…', 'Saving…') : t('Enregistrer cette ville', 'Save city')}
            </button>
            <button
              type="button"
              onClick={() => setShowManual(false)}
              className="px-3 h-8 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              {t('Annuler', 'Cancel')}
            </button>
          </div>
        </form>
      )}

      {feedback && (
        <p
          role="status"
          className={`text-xs font-medium ${
            feedback.type === 'ok'
              ? 'text-emerald-700 dark:text-emerald-400'
              : 'text-red-700 dark:text-red-400'
          }`}
        >
          {feedback.text}
        </p>
      )}

      {!compact && (
        <div className="flex items-start gap-2 text-[11px] text-slate-500 dark:text-slate-400 pt-1">
          <ShieldCheck className="w-3.5 h-3.5 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
          <span>
            {t(
              'Confidentialité : les autres élèves ne voient jamais votre localisation. Vous pouvez la supprimer définitivement à tout moment.',
              'Privacy: other students can never see your location. You can permanently delete it at any time.'
            )}
          </span>
        </div>
      )}
    </section>
  );
}
