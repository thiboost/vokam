import React, { useEffect, useState } from 'react';
import familyImg from '../assets/images/vokam_family_1798350721290.jpg';
import { Lock, LogOut, Plus, ShieldAlert, Trash2, UserCheck, Users } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { useAuth } from '../lib/AuthContext';
import { deleteChildProfile, fetchChildProfiles, saveChildProfile } from '../lib/vokamService';
import {
  ANGLOPHONE_CLASSES,
  FRANCOPHONE_CLASSES,
  type EducationSystem,
} from '../lib/vokamConfig';
import { formatChildSummary, hashChildPin, verifyChildPin } from '../lib/roleLogic';
import type { ChildProfile } from '../types/vokam';

interface FamilyProfilesViewProps {
  activeChild: ChildProfile | null;
  isStaffView: boolean;
  onSelectActiveChild: (child: ChildProfile) => void;
  onExitChildMode: () => void;
}

export const FamilyProfilesView: React.FC<FamilyProfilesViewProps> = ({
  activeChild,
  isStaffView,
  onSelectActiveChild,
  onExitChildMode,
}) => {
  const { t } = useLanguage();
  const { user } = useAuth();
  const [children, setChildren] = useState<ChildProfile[]>([]);
  const [firstName, setFirstName] = useState('');
  const [system, setSystem] = useState<EducationSystem>('francophone');
  const [classLevel, setClassLevel] = useState<string>(FRANCOPHONE_CLASSES[6] || '6ème');
  const [pin, setPin] = useState('');
  const [parentWhatsapp, setParentWhatsapp] = useState('+237');
  const [preferredLang, setPreferredLang] = useState<'fr' | 'en'>('fr');
  const [unlockPin, setUnlockPin] = useState('');
  const [unlockTargetId, setUnlockTargetId] = useState<string | null>(null);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    if (!user) return;
    void fetchChildProfiles(user.uid)
      .then(setChildren)
      .catch(() =>
        setMsg(
          t('Impossible de charger les profils enfants pour le moment.', 'Unable to load child profiles right now.')
        )
      );
  }, [user?.uid]);

  const classOptions = system === 'francophone' ? FRANCOPHONE_CLASSES : ANGLOPHONE_CLASSES;

  const handleAddChild = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !firstName.trim() || !/^\d{4}$/.test(pin)) {
      setMsg(t('Veuillez saisir un prénom et un code PIN à 4 chiffres.', 'Please enter a first name and a 4-digit PIN.'));
      return;
    }
    try {
      const pinHash = await hashChildPin(pin);
      const child: ChildProfile = {
        id: `chd_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        parentUid: user.uid,
        firstName: firstName.trim(),
        classLevel,
        system,
        pinHash,
        parentWhatsapp: parentWhatsapp.trim(),
        preferredLang,
        createdAtMs: Date.now(),
      };
      await saveChildProfile(child);
      setChildren((prev) => [child, ...prev]);
      setFirstName('');
      setPin('');
      setMsg(t('Profil enfant créé avec succès.', 'Child profile created successfully.'));
    } catch {
      setMsg(
        t('Impossible de créer le profil enfant pour le moment.', 'Could not create child profile right now.')
      );
    }
  };

  const handleUnlockChild = async (child: ChildProfile) => {
    if (isStaffView) {
      setMsg(
        t(
          'Passez d’abord le point de vue sur « Élève » pour activer un profil enfant.',
          'Switch "View as" to "Student" first to activate a child profile.'
        )
      );
      return;
    }
    const ok = await verifyChildPin(unlockPin, child.pinHash);
    if (ok) {
      onSelectActiveChild(child);
      setUnlockTargetId(null);
      setUnlockPin('');
      setMsg(t(`Session active : ${formatChildSummary(child)}`, `Active profile: ${formatChildSummary(child)}`));
    } else {
      setMsg(t('Code PIN incorrect.', 'Incorrect PIN.'));
    }
  };

  const handleRemove = async (id: string) => {
    try {
      await deleteChildProfile(id);
      setChildren((prev) => prev.filter((c) => c.id !== id));
      if (activeChild?.id === id) onExitChildMode();
    } catch {
      setMsg(t('Impossible de supprimer ce profil enfant.', 'Could not delete this child profile.'));
    }
  };

  return (
    <div className="space-y-7">
      <div className="rounded-3xl overflow-hidden border border-[#E3E6F0] dark:border-[#222B45] bg-white dark:bg-[#111626] grid grid-cols-1 md:grid-cols-12 items-stretch">
        <div className="md:col-span-7 p-6 sm:p-8 flex flex-col justify-center gap-2">
          <p className="text-xs font-semibold text-violet-700 dark:text-violet-400">
            {t('Espace famille', 'Family space')}
          </p>
          <h1 className="text-2xl sm:text-3xl font-extrabold font-display text-slate-900 dark:text-white tracking-tight">
            {t('Profils enfants protégés par code PIN', 'Child profiles protected by PIN')}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-xl leading-relaxed">
            {t(
              'Gérez plusieurs enfants sur le même compte parent. Une fois un enfant activé, ses cours, réservations, devoirs et examens utilisent sa classe et votre numéro WhatsApp.',
              'Manage multiple children under one parent account. Once active, their classes, bookings, homework, and exams use their level and your WhatsApp number.'
            )}
          </p>
          {activeChild && (
            <div className="pt-2 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                <UserCheck className="w-4 h-4" />
                {t(`Enfant actif : ${formatChildSummary(activeChild)}`, `Active child: ${formatChildSummary(activeChild)}`)}
              </span>
              <button
                type="button"
                onClick={() => {
                  onExitChildMode();
                  setMsg(t('Retour au compte parent.', 'Switched back to parent account.'));
                }}
                className="inline-flex items-center gap-1.5 px-3 h-8 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                {t('Revenir au compte parent', 'Back to parent account')}
              </button>
            </div>
          )}
        </div>
        <div className="md:col-span-5 aspect-[16/10] md:aspect-auto md:min-h-[180px] bg-slate-900">
          <img
            src={familyImg}
            alt={t('Espace famille Vokam', 'Vokam family space')}
            className="w-full h-full object-cover object-center"
          />
        </div>
      </div>

      {isStaffView && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-700/70 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 text-sm text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            {t(
              'Vous êtes actuellement en vue Enseignant / Admin. Pour ouvrir la session d’un enfant, basculez d’abord « Point de vue » sur « Élève » dans le menu latéral.',
              'You are currently in Teacher / Admin view. To open a child profile session, switch "View as" to "Student" in the sidebar first.'
            )}
          </span>
        </div>
      )}

      {msg && (
        <div className="rounded-xl border border-blue-200 dark:border-blue-800/60 bg-blue-50 dark:bg-blue-950/40 px-4 py-3 text-sm text-blue-800 dark:text-blue-200">
          {msg}
        </div>
      )}

      <form
        onSubmit={handleAddChild}
        className="rounded-2xl border border-[#E3E6F0] dark:border-[#222B45] bg-white dark:bg-[#111626] p-6 space-y-4"
      >
        <h2 className="text-base font-display font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Plus className="w-4 h-4 text-blue-700 dark:text-violet-400" />
          {t('Ajouter un enfant', 'Add a child')}
        </h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <input
            required
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            placeholder={t('Prénom de l’enfant', 'Child first name')}
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm"
          />
          <select
            value={system}
            onChange={(e) => {
              const next = e.target.value as EducationSystem;
              setSystem(next);
              setClassLevel(next === 'francophone' ? FRANCOPHONE_CLASSES[6] : ANGLOPHONE_CLASSES[6]);
            }}
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm"
          >
            <option value="francophone">{t('Système Francophone', 'Francophone system')}</option>
            <option value="anglophone">{t('Système Anglophone', 'Anglophone system')}</option>
          </select>
          <select
            value={classLevel}
            onChange={(e) => setClassLevel(e.target.value)}
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm"
          >
            {classOptions.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <input
            required
            type="password"
            inputMode="numeric"
            maxLength={4}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
            placeholder={t('Code PIN (4 chiffres)', '4-digit PIN')}
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm"
          />
          <input
            value={parentWhatsapp}
            onChange={(e) => setParentWhatsapp(e.target.value)}
            placeholder={t('WhatsApp parent (+237...)', 'Parent WhatsApp (+237...)')}
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm"
          />
          <select
            value={preferredLang}
            onChange={(e) => setPreferredLang(e.target.value as 'fr' | 'en')}
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm"
          >
            <option value="fr">{t('Langue du parent : Français', 'Parent language: French')}</option>
            <option value="en">{t('Langue du parent : Anglais', 'Parent language: English')}</option>
          </select>
        </div>
        <button
          type="submit"
          className="px-5 h-10 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-violet-600 dark:hover:bg-violet-500 text-white font-semibold text-xs transition-colors cursor-pointer"
        >
          {t('Créer le profil', 'Create profile')}
        </button>
      </form>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {children.length === 0 ? (
          <div className="sm:col-span-2 lg:col-span-3 rounded-2xl border border-dashed border-[#E3E6F0] dark:border-[#222B45] bg-white dark:bg-[#111626] p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            <Users className="w-7 h-7 mx-auto mb-2 opacity-40" />
            {t('Aucun profil enfant enregistré.', 'No child profiles added yet.')}
          </div>
        ) : (
          children.map((ch) => {
            const isActive = activeChild?.id === ch.id;
            return (
              <div
                key={ch.id}
                className={`rounded-2xl border p-5 space-y-3 bg-white dark:bg-[#111626] ${
                  isActive
                    ? 'border-blue-600 dark:border-violet-500'
                    : 'border-[#E3E6F0] dark:border-[#222B45]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-lg font-display font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      {ch.firstName}
                      {isActive && <UserCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />}
                    </div>
                    <div className="text-xs text-violet-700 dark:text-violet-400 font-medium mt-0.5">
                      {formatChildSummary(ch)} · {t('Langue parent', 'Parent lang')} {ch.preferredLang.toUpperCase()}
                    </div>
                  </div>
                  <button
                    onClick={() => handleRemove(ch.id)}
                    className="p-2 rounded-lg text-slate-400 hover:text-rose-600 cursor-pointer"
                    title={t('Supprimer', 'Delete')}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                {isActive ? (
                  <button
                    onClick={() => {
                      onExitChildMode();
                      setMsg(t('Retour au compte parent.', 'Switched back to parent account.'));
                    }}
                    className="w-full h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    {t('Quitter le profil enfant', 'Exit child profile')}
                  </button>
                ) : unlockTargetId === ch.id ? (
                  <div className="flex gap-2">
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      value={unlockPin}
                      onChange={(e) => setUnlockPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      placeholder="PIN"
                      className="w-24 rounded-lg border border-[#E3E6F0] dark:border-[#222B45] bg-[#F6F7FB] dark:bg-[#0E1325] px-2.5 py-1.5 text-sm text-center tabular-nums"
                    />
                    <button
                      onClick={() => handleUnlockChild(ch)}
                      className="flex-1 rounded-lg bg-blue-700 dark:bg-violet-600 text-white text-xs font-semibold cursor-pointer"
                    >
                      {t('Ouvrir', 'Unlock')}
                    </button>
                  </div>
                ) : (
                  <button
                    disabled={isStaffView}
                    onClick={() => setUnlockTargetId(ch.id)}
                    className="w-full h-10 rounded-xl bg-[#F6F7FB] dark:bg-[#182036] border border-[#E3E6F0] dark:border-[#222B45] text-slate-800 dark:text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer hover:border-blue-400 dark:hover:border-violet-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    {t('Changer vers ce profil', 'Switch to profile')}
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
