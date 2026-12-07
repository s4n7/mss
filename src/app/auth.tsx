// Auth context: holds the current local user + session lock state.
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  isVaultInitialized,
  isUnlocked,
  lock,
  onLock,
  unlock,
  initializeVault,
  checkSessionTimeout,
} from '@/security/session';
import { authenticate, type User } from '@/services/userService';
import { seedDefaults } from '@/services/seedService';

interface AuthState {
  vaultInitialized: boolean;
  unlocked: boolean;
  user: User | null;
  error: string | null;
  initVault: (password: string) => Promise<void>;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
  refresh: () => void;
}

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [vaultInitialized, setVaultInitialized] = useState(isVaultInitialized());
  const [unlocked, setUnlocked] = useState(isUnlocked());
  const [user, setUser] = useState<User | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const off = onLock(() => {
      setUnlocked(false);
      setUser(null);
    });
    // Session timeout check every 30s.
    const t = setInterval(() => {
      if (isUnlocked() && checkSessionTimeout()) {
        setUnlocked(false);
        setUser(null);
      }
    }, 30_000);
    return () => {
      off();
      clearInterval(t);
    };
  }, []);

  const initVault = async (password: string) => {
    setError(null);
    try {
      await initializeVault(password);
      await seedDefaults();
      setVaultInitialized(true);
      setUnlocked(true);
    } catch (e) {
      setError((e as Error).message);
      throw e;
    }
  };

  const login = async (username: string, password: string) => {
    setError(null);
    try {
      // First unlock the vault (data encryption key).
      await unlock(password);
      // Then authenticate the local user.
      const u = await authenticate(username, password);
      setUser(u);
      setUnlocked(true);
    } catch (e) {
      setError((e as Error).message);
      throw e;
    }
  };

  const logout = () => {
    lock();
    setUnlocked(false);
    setUser(null);
  };

  const refresh = () => {
    setVaultInitialized(isVaultInitialized());
    setUnlocked(isUnlocked());
  };

  return (
    <Ctx.Provider value={{ vaultInitialized, unlocked, user, error, initVault, login, logout, refresh }}>
      {children}
    </Ctx.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth must be used within AuthProvider');
  return v;
}
