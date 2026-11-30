import { useState, type FormEvent } from 'react';
import { Check, LogOut, Monitor, Moon, Sun } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { getProfile, saveProfile } from '../lib/api';
import { supabase } from '../lib/supabase';
import type { Theme } from '../lib/types';
import { useLoad } from '../lib/useLoad';
import { Card, ErrorBox, Field, PageHeader } from '../components/ui';

export default function Settings() {
  const { user, signOut } = useAuth();
  const { theme, setTheme } = useTheme();
  const [themeErr, setThemeErr] = useState<string | null>(null);

  return (
    <div className="space-y-4">
      <PageHeader title="Settings" />

      <Card title="Appearance">
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Theme">
          {(
            [
              { id: 'light', label: 'Light', icon: Sun },
              { id: 'dark', label: 'Dark', icon: Moon },
              { id: 'system', label: 'System', icon: Monitor },
            ] as { id: Theme; label: string; icon: typeof Sun }[]
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              role="radio"
              aria-checked={theme === id}
              onClick={() => setTheme(id).catch((e) => setThemeErr(e instanceof Error ? e.message : 'Could not save theme'))}
              className={`flex flex-col items-center gap-1.5 rounded-xl border py-3 text-sm font-medium transition ${
                theme === id ? 'border-accent-600 bg-accent-50 text-accent-700 dark:bg-accent-700/15 dark:text-accent-500' : 'border-zinc-200 hover:border-zinc-400 dark:border-zinc-700'
              }`}
            >
              <Icon className="h-5 w-5" aria-hidden /> {label}
            </button>
          ))}
        </div>
        {themeErr && <div className="mt-2"><ErrorBox message={themeErr} /></div>}
      </Card>

      <ProfileCard email={user?.email ?? ''} />
      <PasswordCard />

      <Card title="Session">
        <p className="muted mb-3 text-sm">You stay signed in on this device until you sign out. Your data is stored in your account and syncs across devices.</p>
        <button className="btn-secondary" onClick={() => void signOut()}>
          <LogOut className="h-4 w-4" /> Sign out
        </button>
      </Card>

      <p className="muted text-center text-xs">
        Nutrition values are reference values per 100 g (mostly USDA FoodData Central). Check packaged foods against their label. This app does not give medical advice.
      </p>
      <p className="pb-2 text-center text-sm font-medium text-zinc-600 dark:text-zinc-400">
        Plate · Made by <span className="text-zinc-900 dark:text-zinc-100">Shashi Awari</span>
      </p>
    </div>
  );
}

function ProfileCard({ email }: { email: string }) {
  const profile = useLoad(getProfile, []);
  const [name, setName] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const value = name ?? profile.data?.display_name ?? '';

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    try {
      await saveProfile(value);
      setSaved(true);
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Could not save');
    }
  }

  return (
    <Card title="Profile">
      <form onSubmit={submit} className="space-y-3">
        <Field label="Email">
          <input className="input" value={email} disabled />
        </Field>
        <Field label="Display name">
          <input
            className="input"
            value={value}
            maxLength={80}
            onChange={(e) => {
              setSaved(false);
              setName(e.target.value);
            }}
          />
        </Field>
        {err && <ErrorBox message={err} />}
        <div className="flex items-center gap-3">
          <button className="btn-primary">Save</button>
          {saved && (
            <span className="flex items-center gap-1 text-sm text-accent-700 dark:text-accent-500">
              <Check className="h-4 w-4" /> Saved
            </span>
          )}
        </div>
      </form>
    </Card>
  );
}

function PasswordCard() {
  const [pw, setPw] = useState('');
  const [confirm, setConfirm] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (pw.length < 8) return setMsg({ ok: false, text: 'Use at least 8 characters.' });
    if (pw !== confirm) return setMsg({ ok: false, text: 'Passwords do not match.' });
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: pw });
    setBusy(false);
    if (error) setMsg({ ok: false, text: error.message });
    else {
      setMsg({ ok: true, text: 'Password updated.' });
      setPw('');
      setConfirm('');
    }
  }

  return (
    <Card title="Change password">
      <form onSubmit={submit} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="New password">
            <input className="input" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
          </Field>
          <Field label="Confirm new password">
            <input className="input" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </Field>
        </div>
        {msg && <p className={`text-sm ${msg.ok ? 'text-accent-700 dark:text-accent-500' : 'text-red-700 dark:text-red-400'}`}>{msg.text}</p>}
        <button className="btn-secondary" disabled={busy}>
          {busy ? 'Updating…' : 'Update password'}
        </button>
      </form>
    </Card>
  );
}
