// Local user management.
// Passwords are NEVER stored in plaintext. We store a PBKDF2 verifier (salt +
// derived bits) used only to check password correctness on login.
// IMPORTANT: this is NOT enterprise identity management. See docs/SECURITY.md.
import { getDB } from '@/database/db';
import { uid, nowISO } from '@/utils/id';
import { audit } from './auditService';
import { deriveVerifier, randomBytes, toHex, constantTimeEqual, PBKDF2_ITERATIONS } from '@/security/crypto';
import type { User, UserRole } from '@/types/domain';

export type { User, UserRole };

export interface NewUserInput {
  username: string;
  displayName: string;
  role: UserRole;
  password: string;
}

export async function createUser(input: NewUserInput, actor?: { id?: string; username?: string }): Promise<User> {
  if (!input.username || input.username.trim().length < 3) {
    throw new Error('Username must be at least 3 characters.');
  }
  if (input.password.length < 8) {
    throw new Error('Password must be at least 8 characters.');
  }
  const existing = await getDB().users.where('username').equals(input.username).first();
  if (existing) throw new Error('Username already exists.');
  const salt = randomBytes(16);
  const verifier = await deriveVerifier(input.password, salt, PBKDF2_ITERATIONS);
  const now = nowISO();
  const user: User = {
    id: uid('usr'),
    username: input.username.trim(),
    displayName: input.displayName,
    role: input.role,
    passwordSalt: toHex(salt),
    passwordVerifier: verifier,
    active: true,
    createdAt: now,
    updatedAt: now,
  };
  await getDB().users.put(user);
  await audit('user', 'create', `Created user ${user.username} (${user.role})`, {
    actorId: actor?.id,
    actorUsername: actor?.username,
    entityType: 'user',
    entityId: user.id,
  });
  return user;
}

export async function listUsers(): Promise<User[]> {
  return (await getDB().users.toArray()).sort((a, b) => (a.username < b.username ? -1 : 1));
}

export async function getUserByUsername(username: string): Promise<User | undefined> {
  return getDB().users.where('username').equals(username).first();
}

export async function authenticate(username: string, password: string): Promise<User> {
  const user = await getUserByUsername(username);
  if (!user || !user.active) throw new Error('Invalid credentials.');
  const salt = new Uint8Array(user.passwordSalt.length / 2);
  for (let i = 0; i < salt.length; i++) salt[i] = parseInt(user.passwordSalt.substr(i * 2, 2), 16);
  const verifier = await deriveVerifier(password, salt, PBKDF2_ITERATIONS);
  if (!constantTimeEqual(verifier, user.passwordVerifier)) {
    throw new Error('Invalid credentials.');
  }
  user.lastLoginAt = nowISO();
  await getDB().users.put(user);
  return user;
}

export async function setUserActive(id: string, active: boolean, actor?: { id?: string; username?: string }): Promise<void> {
  const u = await getDB().users.get(id);
  if (!u) throw new Error('User not found.');
  u.active = active;
  u.updatedAt = nowISO();
  await getDB().users.put(u);
  await audit('user', 'set_active', `User ${u.username} active=${active}`, {
    actorId: actor?.id,
    actorUsername: actor?.username,
    entityType: 'user',
    entityId: id,
  });
}

export async function resetPassword(id: string, newPassword: string, actor?: { id?: string; username?: string }): Promise<void> {
  if (newPassword.length < 8) throw new Error('Password must be at least 8 characters.');
  const u = await getDB().users.get(id);
  if (!u) throw new Error('User not found.');
  const salt = randomBytes(16);
  const verifier = await deriveVerifier(newPassword, salt, PBKDF2_ITERATIONS);
  u.passwordSalt = toHex(salt);
  u.passwordVerifier = verifier;
  u.updatedAt = nowISO();
  await getDB().users.put(u);
  await audit('user', 'reset_password', `Reset password for ${u.username}`, {
    actorId: actor?.id,
    actorUsername: actor?.username,
    entityType: 'user',
    entityId: id,
  });
}
