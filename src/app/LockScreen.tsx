// Lock screen: shown when vault not initialized or session locked.
import { useState } from 'react';
import { useAuth } from './auth';

export function LockScreen() {
  const { vaultInitialized, initVault, login, error } = useAuth();
  const [mode, setMode] = useState<'init' | 'login'>(vaultInitialized ? 'login' : 'init');
  const [vaultPassword, setVaultPassword] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const effectiveError = localError ?? error;

  const handleInit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    try {
      await initVault(vaultPassword);
    } catch (err) {
      setLocalError((err as Error).message);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    try {
      await login(username, password);
    } catch (err) {
      setLocalError((err as Error).message);
    }
  };

  return (
    <div className="min-h-full flex items-center justify-center bg-navy-800 px-4">
      <div className="card max-w-md w-full">
        <div className="card-header flex items-center gap-2">
          <span className="text-xl">🛡</span>
          <span>M-Screen R</span>
        </div>
        <div className="p-6">
          {!vaultInitialized || mode === 'init' ? (
            <form onSubmit={handleInit} className="space-y-4">
              <p className="text-sm text-navy-600">
                First-time setup. Choose a master password. This password protects the
                encrypted local database. <strong>It cannot be recovered if lost.</strong>
              </p>
              <div>
                <label className="label">Master password (min 8 chars)</label>
                <input
                  type="password"
                  className="input"
                  value={vaultPassword}
                  onChange={(e) => setVaultPassword(e.target.value)}
                  autoFocus
                  minLength={8}
                  required
                />
              </div>
              {effectiveError && <p className="text-sm text-red-600">{effectiveError}</p>}
              <button type="submit" className="btn w-full justify-center">Initialize vault</button>
              {vaultInitialized && (
                <button
                  type="button"
                  className="text-xs text-navy-500 underline w-full"
                  onClick={() => setMode('login')}
                >
                  Already initialized? Sign in
                </button>
              )}
            </form>
          ) : (
            <form onSubmit={handleLogin} className="space-y-4">
              <p className="text-sm text-navy-600">
                Sign in with your local user credentials. All data stays on this device.
              </p>
              <div>
                <label className="label">Username</label>
                <input
                  className="input"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  autoFocus
                  required
                />
              </div>
              <div>
                <label className="label">Password</label>
                <input
                  type="password"
                  className="input"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
              {effectiveError && <p className="text-sm text-red-600">{effectiveError}</p>}
              <button type="submit" className="btn w-full justify-center">Unlock</button>
            </form>
          )}
          <p className="text-xs text-navy-400 mt-4 leading-relaxed">
            Local-first application. No data is transmitted off this device. Browser-local
            storage does not protect against a compromised device — see Security docs.
          </p>
        </div>
      </div>
    </div>
  );
}
