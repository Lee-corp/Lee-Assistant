import { clientV2 } from './client.api';

export interface Reminder {
  id: string;
  opportunityId: string;
  title: string;
  description: string;
  reminderDate: string; // ISO date string
  isDismissed: boolean;
  createdAt: string;
  updatedAt: string;
  opportunity?: {
    id: string;
    name: string;
    clientName: string;
  };
}

// Map snake_case API response to camelCase
function mapReminder(raw: any): Reminder {
  return {
    id: raw.id,
    opportunityId: raw.opportunity_id,
    title: raw.title,
    description: raw.description,
    reminderDate: raw.reminder_date,
    isDismissed: raw.is_dismissed,
    createdAt: raw.created_at,
    updatedAt: raw.updated_at,
    opportunity: raw.opportunity
      ? {
          id: raw.opportunity.id,
          name: raw.opportunity.name,
          clientName: raw.opportunity.client_name,
        }
      : undefined,
  };
}

export const getReminders = async (): Promise<Reminder[]> => {
  const response = await clientV2.get('/v2/reminders');
  return (response.data as any[]).map(mapReminder);
};

export const dismissReminder = async (id: string): Promise<void> => {
  await clientV2.patch(`/v2/reminders/${id}/dismiss`);
};

export const createReminder = async (payload: {
  opportunityId: string;
  title: string;
  description: string;
  date: string;
}): Promise<Reminder> => {
  const response = await clientV2.post('/v2/reminders', {
    opportunity_id: payload.opportunityId,
    title: payload.title,
    description: payload.description,
    date: payload.date,
  });
  return mapReminder(response.data);
};
