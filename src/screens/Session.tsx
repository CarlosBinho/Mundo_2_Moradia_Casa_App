import { createContext, useContext } from 'react';
import { House, HouseMember } from '@/types/house';
export const Session = createContext<{
  house: House;
  members: HouseMember[];
  refresh: () => Promise<void>;
} | null>(null);
export function useSession() {
  const value = useContext(Session);
  if (!value) throw new Error('Casa não carregada.');
  return value;
}
