export interface House {
  id: string;
  name: string;
  inviteCode: string;
  createdBy: string;
  createdAt: Date;
  deleteApprovals?: string[];
  /** Número de moradores (casas criadas antes do contador não têm este campo). */
  memberCount?: number;
}

export interface HouseMember {
  houseId: string;
  userId: string;
  joinedAt: Date;
  displayName: string;
  phone: string | null;
  activeAccount?: boolean;
}

export interface HouseMembership {
  houseId: string;
  userId: string;
  joinedAt: Date;
}
