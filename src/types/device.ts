export type DevicePlatform = 'ios' | 'android' | 'web';

export interface DeviceToken {
  userId: string;
  token: string;
  platform: DevicePlatform;
  notificationsEnabled?: boolean;
  updatedAt: Date;
}

export interface TaskReminderPayload {
  occurrenceId: string;
  taskId: string;
  houseId: string;
}
