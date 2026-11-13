import { clientV2 } from "./client.api";

export interface EmailContextState {
  source: "salesforce" | "gmail" | null;
  status:
    | "never_synced"
    | "ok"
    | "no_contact"
    | "no_emails"
    | "unavailable"
    | "reauth_required"
    | "error";
  synced_at: string | null;
  count: number;
  contact_emails: string[];
  salesforce_available: boolean;
  gmail_available: boolean;
  gmail_reauth_required: boolean;
  gmail_account: string | null;
}

export const getEmailContext = async (
  opportunityId: string
): Promise<EmailContextState> => {
  const response = await clientV2.get<EmailContextState>(
    `/v2/email-context/${opportunityId}`
  );
  return response.data;
};

export const syncEmailContext = async (
  opportunityId: string
): Promise<EmailContextState> => {
  const response = await clientV2.post<EmailContextState>(
    `/v2/email-context/sync/${opportunityId}`
  );
  return response.data;
};

export const startGmailConnect = async (
  extId: string
): Promise<{ url: string }> => {
  const response = await clientV2.post<{ url: string }>(
    "/v2/auth/google/gmail/start",
    { ext_id: extId }
  );
  return response.data;
};

export const disconnectGmail = async (): Promise<void> => {
  await clientV2.delete("/v2/auth/google/gmail");
};

