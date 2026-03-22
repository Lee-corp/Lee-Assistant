import { client } from './client.api';

export interface Reminder {
  id: string;
  opportunityId: string;
  title: string;
  description: string;
  reminderDate: string; // ISO date string "YYYY-MM-DD"
  isDismissed: boolean;
  createdAt: string;
  updatedAt: string;
  opportunity?: {
    id: string;
    name: string;
    clientName: string;
  };
}

export const getReminders = async (): Promise<Reminder[]> => {
  const response = await client.get('/reminders');
  return response.data;
};

export const dismissReminder = async (id: string): Promise<void> => {
  await client.patch(`/reminders/${id}/dismiss`);
};

export const createReminder = async (payload: { opportunityId: string, title: string, description: string, date: string }): Promise<Reminder> => {
  const response = await client.post('/reminders', payload);
  return response.data;
};
