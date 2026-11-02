import { House, HouseMember, HouseMembership } from '@/types/house';
import { auth } from '@/config/firebase';
import { api, newRequestId, requireUser } from './api';
const houseDate = (h: House): House => ({ ...h, createdAt: new Date(h.createdAt) });
export async function createHouse(
  uid: string,
  name: string,
  requestId = newRequestId(),
): Promise<House> {
  requireUser(uid);
  return houseDate(await api('createHouse', { name, requestId }));
}
export async function joinHouseByCode(
  uid: string,
  code: string,
  requestId = newRequestId(),
): Promise<House> {
  requireUser(uid);
  return houseDate(await api('joinHouse', { code, requestId }));
}
export async function getUserHouse(uid: string): Promise<House | null> {
  requireUser(uid);
  const h = await api<House | null>('myHouse');
  return h ? houseDate(h) : null;
}
export async function getHouseMembers(houseId: string, uid: string): Promise<HouseMember[]> {
  requireUser(uid);
  return (await api<HouseMember[]>('members', { houseId })).map((m) => ({
    ...m,
    joinedAt: new Date(m.joinedAt),
  }));
}
export async function getHouseById(houseId: string, uid: string): Promise<House | null> {
  requireUser(uid);
  return houseDate(await api('house', { houseId }));
}
export async function updateHouseName(houseId: string, name: string, uid: string): Promise<House> {
  requireUser(uid);
  return houseDate(await api('updateHouse', { houseId, name }));
}
export async function getUserMembership(uid: string): Promise<HouseMembership | null> {
  const h = await getUserHouse(uid);
  if (!h) return null;
  return (await getHouseMembers(h.id, uid)).find((m) => m.userId === uid) || null;
}
export async function verifyMembership(uid: string, houseId: string): Promise<boolean> {
  if (!auth.currentUser) return false;
  return (await getHouseMembers(houseId, auth.currentUser.uid)).some((m) => m.userId === uid);
}
export async function leaveHouse(houseId: string, uid: string): Promise<void> {
  requireUser(uid);
  await api('leaveHouse', { houseId });
}
export async function voteDeleteHouse(
  houseId: string,
  uid: string,
  approve = true,
): Promise<{ deleted: boolean; deleteApprovals: string[] }> {
  requireUser(uid);
  return api<{ deleted: boolean; deleteApprovals: string[] }>('voteDeleteHouse', {
    houseId,
    approve,
  });
}
