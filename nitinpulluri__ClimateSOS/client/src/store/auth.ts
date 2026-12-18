import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { UserDTO } from '@shared/types';

interface AuthState {
  token: string | null;
  user: UserDTO | null;
  setAuth: (token: string, user: UserDTO) => void;
  setUser: (user: UserDTO) => void;
  logout: () => void;
}

export const useAuth = create<AuthState>()(
  persist(
    (set) => ({
      token: null,
      user: null,
      setAuth: (token, user) => set({ token, user }),
      setUser: (user) => set({ user }),
      logout: () => set({ token: null, user: null }),
    }),
    { name: 'climatesos-auth' },
  ),
);

/** Where each role lands after signing in. */
export function homeFor(user: UserDTO | null): string {
  if (!user) return '/login';
  if (user.role === 'ADMIN') return '/admin';
  if (user.role === 'VOLUNTEER') return user.volunteerProfileId ? '/volunteer' : '/volunteer/setup';
  return '/citizen';
}
