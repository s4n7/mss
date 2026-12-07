// Settings page: laboratory profile, instruments, assays, reagent lots,
// session timeout, users, backup/restore, application information.
import { useEffect, useState } from 'react';
import { listInstruments, saveInstrument, listAssays, saveAssay, listReagentLots, saveReagentLot, getSetting, setSetting } from '@/services/configService';
import { listUsers, createUser, setUserActive, resetPassword } from '@/services/userService';
import { createBackup, restoreBackup, clearAllData } from '@/services/backupService';
import type { Instrument, Assay, ReagentLot, User, UserRole } from '@/types/domain';
import { Card, PageHeader, Field, Badge, ConfirmDialog } from '@/components/ui';
import { useAuth } from '@/app/auth';
import { isVaultInitialized } from '@/security/session';
import { SCHEMA_VERSION } from '@/database/db';

export function SettingsPage() {
  const { user } = useAuth();
  const actor = { id: user?.id, username: user?.username };
  const [tab, setTab] = useState<'profile' | 'instruments' | 'assays' | 'lots' | 'users' | 'session' | 'backup' | 'about'>('profile');
  const [instruments, setInstruments] = useState<Instrument[]>([]);
  const [assays, setAssays] = useState<Assay[]>([]);
  const [lots, setLots] = useState<ReagentLot[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [labProfile, setLabProfile] = useState({ name: '', code: '', contact: '' });
  const [sessionTimeoutMin, setSessionTimeoutMin] = useState(15);
  const [backupPassword, setBackupPassword] = useState('');
  const [restorePassword, setRestorePassword] = useState('');
  const [restoreText, setRestoreText] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [newUser, setNewUser] = useState({ username: '', displayName: '', role: 'technologist' as UserRole, password: '' });

  const loadAll = async () => {
    setInstruments(await listInstruments());
    setAssays(await listAssays());
    setLots(await listReagentLots());
    setUsers(await listUsers());
    setLabProfile(await getSetting('labProfile', { name: '', code: '', contact: '' }));
    setSessionTimeoutMin(await getSetting('sessionTimeoutMin', 15));
  };
  useEffect(() => { void loadAll(); }, []);

  const saveProfile = async () => { await setSetting('labProfile', labProfile); setMessage('Laboratory profile saved.'); };
  const saveTimeout = async () => { await setSetting('sessionTimeoutMin', sessionTimeoutMin); setMessage('Session timeout saved.'); };

  const doBackup = async () => {
    setError(null); setMessage(null);
    try {
      const json = await createBackup(backupPassword, actor);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `m-screen-r-backup-${new Date().toISOString().slice(0, 10)}.msrb`;
      a.click();
      URL.revokeObjectURL(url);
      setMessage('Encrypted backup downloaded.');
      setBackupPassword('');
    } catch (err) { setError((err as Error).message); }
  };

  const doRestore = async () => {
    setError(null); setMessage(null);
    try {
      const res = await restoreBackup(restoreText, restorePassword, { preventDuplicate: true }, actor);
      setMessage(`Restored: ${res.counts.patients} patients, ${res.counts.samples} samples.`);
      setRestorePassword(''); setRestoreText('');
      await loadAll();
    } catch (err) { setError((err as Error).message); }
  };

  const doCreateUser = async () => {
    setError(null);
    try {
      await createUser(newUser, actor);
      setNewUser({ username: '', displayName: '', role: 'technologist', password: '' });
      setUsers(await listUsers());
      setMessage('User created.');
    } catch (err) { setError((err as Error).message); }
  };

  const tabs: Array<[typeof tab, string]> = [
    ['profile', 'Lab profile'], ['instruments', 'Instruments'], ['assays', 'Assays'],
    ['lots', 'Reagent lots'], ['users', 'Users'], ['session', 'Session'], ['backup', 'Backup / restore'], ['about', 'About'],
  ];

  return (
    <div>
      <PageHeader title="Settings" subtitle="Laboratory configuration, users, backup, application information" />
      <div className="flex gap-2 mb-4 flex-wrap">
        {tabs.map(([t, label]) => (
          <button key={t} className={`px-3 py-1.5 rounded-md text-sm ${tab === t ? 'bg-navy-700 text-white' : 'bg-white border border-navy-200 text-navy-700'}`} onClick={() => setTab(t)}>{label}</button>
        ))}
      </div>

      {message && <div className="card p-3 mb-3 text-sm text-green-700 bg-green-50">{message}</div>}
      {error && <div className="card p-3 mb-3 text-sm text-red-700 bg-red-50">{error}</div>}

      {tab === 'profile' && (
        <Card title="Laboratory profile">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Laboratory name"><input className="input" value={labProfile.name} onChange={(e) => setLabProfile({ ...labProfile, name: e.target.value })} /></Field>
            <Field label="Laboratory code"><input className="input" value={labProfile.code} onChange={(e) => setLabProfile({ ...labProfile, code: e.target.value })} /></Field>
            <div className="col-span-2"><Field label="Contact"><input className="input" value={labProfile.contact} onChange={(e) => setLabProfile({ ...labProfile, contact: e.target.value })} /></Field></div>
          </div>
          <div className="flex justify-end mt-3"><button className="btn" onClick={saveProfile}>Save</button></div>
        </Card>
      )}

      {tab === 'instruments' && (
        <Card title="Instruments">
          <InstrumentEditor onSave={async (v) => { await saveInstrument(v); setInstruments(await listInstruments()); }} />
          <table className="table-pro mt-3"><thead><tr><th>Name</th><th>Manufacturer</th><th>Model</th><th>Active</th></tr></thead>
            <tbody>{instruments.map((i) => <tr key={i.id}><td>{i.name}</td><td>{i.manufacturer ?? '—'}</td><td>{i.model ?? '—'}</td><td>{i.active ? <Badge status="ok">Yes</Badge> : <Badge status="warn">No</Badge>}</td></tr>)}</tbody>
          </table>
        </Card>
      )}

      {tab === 'assays' && (
        <Card title="Assays">
          <AssayEditor onSave={async (v) => { await saveAssay(v); setAssays(await listAssays()); }} />
          <table className="table-pro mt-3"><thead><tr><th>Name</th><th>Method</th><th>Active</th></tr></thead>
            <tbody>{assays.map((a) => <tr key={a.id}><td>{a.name}</td><td>{a.method ?? '—'}</td><td>{a.active ? <Badge status="ok">Yes</Badge> : <Badge status="warn">No</Badge>}</td></tr>)}</tbody>
          </table>
        </Card>
      )}

      {tab === 'lots' && (
        <Card title="Reagent lots">
          <LotEditor onSave={async (v) => { await saveReagentLot(v); setLots(await listReagentLots()); }} />
          <table className="table-pro mt-3"><thead><tr><th>Lot number</th><th>Expiry</th><th>Active</th></tr></thead>
            <tbody>{lots.map((l) => <tr key={l.id}><td>{l.lotNumber}</td><td>{l.expiryDate ?? '—'}</td><td>{l.active ? <Badge status="ok">Yes</Badge> : <Badge status="warn">No</Badge>}</td></tr>)}</tbody>
          </table>
        </Card>
      )}

      {tab === 'users' && (
        <Card title="Local users">
          <p className="text-xs text-navy-500 mb-3">Local-only role controls — NOT enterprise identity management.</p>
          <div className="grid grid-cols-4 gap-2 mb-3">
            <input className="input" placeholder="username" value={newUser.username} onChange={(e) => setNewUser({ ...newUser, username: e.target.value })} />
            <input className="input" placeholder="display name" value={newUser.displayName} onChange={(e) => setNewUser({ ...newUser, displayName: e.target.value })} />
            <select className="input" value={newUser.role} onChange={(e) => setNewUser({ ...newUser, role: e.target.value as UserRole })}>
              <option value="administrator">Administrator</option><option value="technologist">Technologist</option><option value="reviewer">Reviewer</option><option value="readonly">Read-only</option>
            </select>
            <input className="input" type="password" placeholder="password" value={newUser.password} onChange={(e) => setNewUser({ ...newUser, password: e.target.value })} />
          </div>
          <button className="btn mb-3" onClick={doCreateUser}>Create user</button>
          <table className="table-pro"><thead><tr><th>Username</th><th>Display</th><th>Role</th><th>Active</th><th>Last login</th><th>Actions</th></tr></thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="font-mono">{u.username}</td>
                  <td>{u.displayName}</td>
                  <td>{u.role}</td>
                  <td>{u.active ? <Badge status="ok">Yes</Badge> : <Badge status="warn">No</Badge>}</td>
                  <td className="text-xs">{u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : '—'}</td>
                  <td className="flex gap-2">
                    <button className="text-xs text-navy-600 hover:underline" onClick={() => setUserActive(u.id, !u.active, actor).then(() => listUsers().then(setUsers))}>{u.active ? 'Disable' : 'Enable'}</button>
                    <button className="text-xs text-amber-700 hover:underline" onClick={() => { const p = prompt('New password (min 8):') || ''; if (p.length >= 8) resetPassword(u.id, p, actor).then(() => setMessage('Password reset.')); }}>{'Reset pw'}</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {tab === 'session' && (
        <Card title="Session">
          <Field label="Idle session timeout (minutes)">
            <input type="number" min={1} className="input" value={sessionTimeoutMin} onChange={(e) => setSessionTimeoutMin(parseInt(e.target.value, 10))} />
          </Field>
          <div className="flex justify-end mt-3"><button className="btn" onClick={saveTimeout}>Save</button></div>
        </Card>
      )}

      {tab === 'backup' && (
        <>
          <Card title="Encrypted backup">
            <p className="text-sm text-navy-700 mb-3">Download an AES-256-GCM encrypted backup of all local data. The backup password is independent of your login password and <strong>cannot be recovered</strong>.</p>
            <Field label="Backup password (min 8)"><input type="password" className="input" value={backupPassword} onChange={(e) => setBackupPassword(e.target.value)} /></Field>
            <div className="flex justify-end mt-3"><button className="btn" disabled={backupPassword.length < 8} onClick={doBackup}>Download backup</button></div>
          </Card>
          <Card title="Restore from backup" className="mt-4">
            <p className="text-sm text-navy-700 mb-3">Restore is refused if the database already contains records (duplicate protection). Clear data first if needed.</p>
            <Field label="Backup file contents (paste JSON)"><textarea className="input font-mono text-xs" rows={4} value={restoreText} onChange={(e) => setRestoreText(e.target.value)} /></Field>
            <Field label="Backup password"><input type="password" className="input" value={restorePassword} onChange={(e) => setRestorePassword(e.target.value)} /></Field>
            <div className="flex justify-end mt-3 gap-2">
              <button className="btn btn-danger" onClick={() => setConfirmClear(true)}>Clear all data</button>
              <button className="btn" disabled={!restoreText || restorePassword.length < 8} onClick={doRestore}>Restore</button>
            </div>
          </Card>
          <ConfirmDialog open={confirmClear} title="Clear all data" message="This permanently deletes all local records (patients, samples, results, configuration). The vault password is NOT changed. Use only to prepare a clean restore." confirmLabel="Delete everything" onConfirm={async () => { await clearAllData(); setConfirmClear(false); setMessage('All data cleared.'); await loadAll(); }} onCancel={() => setConfirmClear(false)} />
        </>
      )}

      {tab === 'about' && (
        <Card title="Application information">
          <dl className="text-sm space-y-1">
            <div className="flex justify-between"><dt className="text-navy-500">Application</dt><dd>M-Screen R</dd></div>
            <div className="flex justify-between"><dt className="text-navy-500">Version</dt><dd>1.0.0</dd></div>
            <div className="flex justify-between"><dt className="text-navy-500">Database schema</dt><dd>v{SCHEMA_VERSION}</dd></div>
            <div className="flex justify-between"><dt className="text-navy-500">Vault initialized</dt><dd>{isVaultInitialized() ? 'Yes' : 'No'}</dd></div>
            <div className="flex justify-between"><dt className="text-navy-500">Hosting</dt><dd>Static (GitHub Pages)</dd></div>
            <div className="flex justify-between"><dt className="text-navy-500">Encryption</dt><dd>AES-256-GCM + PBKDF2 (SHA-256, 200k iters)</dd></div>
          </dl>
          <p className="text-xs text-navy-500 mt-4">Local-first prenatal screening laboratory platform. Subject to independent clinical validation before clinical deployment.</p>
        </Card>
      )}
    </div>
  );
}

function InstrumentEditor({ onSave }: { onSave: (v: Omit<Instrument, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void> }) {
  const [v, setV] = useState({ name: '', manufacturer: '', model: '', serialNumber: '', active: true });
  return (
    <div className="grid grid-cols-3 gap-2">
      <input className="input" placeholder="name" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
      <input className="input" placeholder="manufacturer" value={v.manufacturer} onChange={(e) => setV({ ...v, manufacturer: e.target.value })} />
      <input className="input" placeholder="model" value={v.model} onChange={(e) => setV({ ...v, model: e.target.value })} />
      <button className="btn col-span-3" onClick={() => v.name && onSave(v).then(() => setV({ name: '', manufacturer: '', model: '', serialNumber: '', active: true }))}>Add instrument</button>
    </div>
  );
}
function AssayEditor({ onSave }: { onSave: (v: Omit<Assay, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void> }) {
  const [v, setV] = useState({ name: '', method: '', manufacturer: '', active: true });
  return (
    <div className="grid grid-cols-3 gap-2">
      <input className="input" placeholder="name" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
      <input className="input" placeholder="method" value={v.method} onChange={(e) => setV({ ...v, method: e.target.value })} />
      <input className="input" placeholder="manufacturer" value={v.manufacturer} onChange={(e) => setV({ ...v, manufacturer: e.target.value })} />
      <button className="btn col-span-3" onClick={() => v.name && onSave(v).then(() => setV({ name: '', method: '', manufacturer: '', active: true }))}>Add assay</button>
    </div>
  );
}
function LotEditor({ onSave }: { onSave: (v: Omit<ReagentLot, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void> }) {
  const [v, setV] = useState({ lotNumber: '', receivedDate: '', expiryDate: '', active: true });
  return (
    <div className="grid grid-cols-3 gap-2">
      <input className="input" placeholder="lot number" value={v.lotNumber} onChange={(e) => setV({ ...v, lotNumber: e.target.value })} />
      <input type="date" className="input" placeholder="received" value={v.receivedDate} onChange={(e) => setV({ ...v, receivedDate: e.target.value })} />
      <input type="date" className="input" placeholder="expiry" value={v.expiryDate} onChange={(e) => setV({ ...v, expiryDate: e.target.value })} />
      <button className="btn col-span-3" onClick={() => v.lotNumber && onSave(v).then(() => setV({ lotNumber: '', receivedDate: '', expiryDate: '', active: true }))}>Add lot</button>
    </div>
  );
}
