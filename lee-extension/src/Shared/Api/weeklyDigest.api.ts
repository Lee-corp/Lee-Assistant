import { clientV2 } from "./client.api";

export interface WeeklyDigestSettings {
  enabled: boolean;
  recipientEmail: string | null;
  emailVerified: boolean;
  scheduleDay: string;
  scheduleHour: number;
  scheduleTimezone: string;
  lastSentAt: string | null;
  manualSendsUsed: number;
  manualSendsLimit: number;
}

export interface WeeklyDigestSendNowResult {
  status: string;
  completedCount: number;
  upcomingCount: number;
  overdueCount: number;
}

interface RawWeeklyDigestSettings {
  enabled: boolean;
  recipientEmail?: string | null;
  recipient_email?: string | null;
  emailVerified?: boolean;
  email_verified?: boolean;
  scheduleDay?: string;
  schedule_day?: string;
  scheduleHour?: number;
  schedule_hour?: number;
  scheduleTimezone?: string;
  schedule_timezone?: string;
  lastSentAt?: string | null;
  last_sent_at?: string | null;
  manualSendsUsed?: number;
  manual_sends_used?: number;
  manualSendsLimit?: number;
  manual_sends_limit?: number;
}

interface RawSendNowResult {
  status: string;
  completedCount?: number;
  completed_count?: number;
  upcomingCount?: number;
  upcoming_count?: number;
  overdueCount?: number;
  overdue_count?: number;
}

const normalizeSettings = (
  raw: RawWeeklyDigestSettings
): WeeklyDigestSettings => ({
  enabled: Boolean(raw.enabled),
  recipientEmail: raw.recipientEmail ?? raw.recipient_email ?? null,
  emailVerified: Boolean(raw.emailVerified ?? raw.email_verified ?? false),
  scheduleDay: raw.scheduleDay ?? raw.schedule_day ?? "Monday",
  scheduleHour: raw.scheduleHour ?? raw.schedule_hour ?? 8,
  scheduleTimezone:
    raw.scheduleTimezone ?? raw.schedule_timezone ?? "Europe/Paris",
  lastSentAt: raw.lastSentAt ?? raw.last_sent_at ?? null,
  manualSendsUsed: raw.manualSendsUsed ?? raw.manual_sends_used ?? 0,
  manualSendsLimit: raw.manualSendsLimit ?? raw.manual_sends_limit ?? 3,
});

export const getWeeklyDigestSettings =
  async (): Promise<WeeklyDigestSettings> => {
    const response = await clientV2.get<RawWeeklyDigestSettings>(
      "/v2/weekly-digest/settings"
    );
    return normalizeSettings(response.data);
  };

export const setWeeklyDigestEnabled = async (
  enabled: boolean
): Promise<WeeklyDigestSettings> => {
  const response = await clientV2.put<RawWeeklyDigestSettings>(
    "/v2/weekly-digest/settings",
    { enabled }
  );
  return normalizeSettings(response.data);
};

export const sendWeeklyDigestNow =
  async (): Promise<WeeklyDigestSendNowResult> => {
    const response = await clientV2.post<RawSendNowResult>(
      "/v2/weekly-digest/send-now"
    );
    return {
      status: response.data.status,
      completedCount:
        response.data.completedCount ?? response.data.completed_count ?? 0,
      upcomingCount:
        response.data.upcomingCount ?? response.data.upcoming_count ?? 0,
      overdueCount:
        response.data.overdueCount ?? response.data.overdue_count ?? 0,
    };
  };
