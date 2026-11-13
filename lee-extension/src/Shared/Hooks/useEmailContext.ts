import { useCallback, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  disconnectGmail,
  getEmailContext,
  startGmailConnect,
  syncEmailContext,
  type EmailContextState,
} from "~Shared/Api";
import { useUserContext } from "~Shared/Context";
import type { Opportunity } from "~Shared/Types";
import { useIntegrations } from "./useIntegrations";

const COOLDOWN_MS = 30 * 1000;
const FEEDBACK_MS = 3000;

const cooldownKey = (id: string) => `email_context_sync_ts_${id}`;

const checkCooldown = (id: string) => {
  const ts = localStorage.getItem(cooldownKey(id));
  return ts ? Date.now() - Number(ts) < COOLDOWN_MS : false;
};

export const useEmailContext = (opportunity: Opportunity) => {
  const queryClient = useQueryClient();
  const { isIntegrationActive } = useIntegrations();
  const { isConnectedToSF, hasGmailAccess, gmailReauthRequired } = useUserContext();

  const isEmailActive = isIntegrationActive("email");
  const hasSalesforceId = Boolean(
    opportunity.salesforceOpportunityId || (opportunity as { source_id?: string }).source_id
  );
  // Contacts always come from Salesforce, so an email refresh is only possible
  // when Salesforce is connected and the opportunity is linked to Salesforce.
  const canUseEmailContext = isEmailActive && isConnectedToSF && hasSalesforceId;

  const stateQuery = useQuery<EmailContextState>({
    queryKey: ["email-context", opportunity.id],
    queryFn: () => getEmailContext(opportunity.id),
    enabled: canUseEmailContext,
  });

  const mutation = useMutation({
    mutationKey: ["email-context-sync", opportunity.id],
    mutationFn: () => syncEmailContext(opportunity.id),
    onSuccess: (nextState) => {
      localStorage.setItem(cooldownKey(opportunity.id), String(Date.now()));
      queryClient.setQueryData(["email-context", opportunity.id], nextState);
      queryClient.invalidateQueries({ queryKey: ["userInfo"] });
      setTimeout(() => mutation.reset(), FEEDBACK_MS);
    },
    onError: () => {
      setTimeout(() => mutation.reset(), FEEDBACK_MS);
    },
  });

  const sync = useCallback(() => {
    if (!canUseEmailContext) return;
    if (mutation.isPending || mutation.isSuccess) return;
    if (checkCooldown(opportunity.id)) return;
    mutation.mutate();
  }, [canUseEmailContext, mutation, opportunity.id]);

  return {
    canUseEmailContext,
    hasGmailAccess,
    gmailReauthRequired,
    state: stateQuery.data ?? null,
    isLoading: stateQuery.isLoading,
    sync,
    isPending: mutation.isPending,
    isSuccess: mutation.isSuccess,
    isError: mutation.isError,
    isOnCooldown: checkCooldown(opportunity.id),
  };
};

export const useGmailConnect = () => {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);

  const connect = useCallback(async () => {
    setError(null);
    setIsConnecting(true);
    try {
      const { url: authUrl } = await startGmailConnect(chrome.runtime.id);
      const redirectUrl = await chrome.identity.launchWebAuthFlow({
        url: authUrl,
        interactive: true,
      });
      if (!redirectUrl) {
        throw new Error("Gmail connection was cancelled.");
      }
      const status = new URL(redirectUrl).searchParams.get("status");
      if (status === "denied") {
        throw new Error("Gmail read permission was not granted.");
      }
      if (status === "mismatch") {
        throw new Error(
          "Please authorize the same Google account you use to sign in to Lee."
        );
      }
      if (status !== "connected") {
        throw new Error("Could not connect Gmail. Please try again.");
      }
      await queryClient.invalidateQueries({ queryKey: ["userInfo"] });
      await queryClient.invalidateQueries({ queryKey: ["email-context"] });
    } catch (err: any) {
      setError(err?.message ?? "Could not connect Gmail.");
    } finally {
      setIsConnecting(false);
    }
  }, [queryClient]);

  const disconnectMutation = useMutation({
    mutationFn: disconnectGmail,
    onSuccess: async () => {
      setError(null);
      await queryClient.invalidateQueries({ queryKey: ["userInfo"] });
      await queryClient.invalidateQueries({ queryKey: ["email-context"] });
    },
    onError: (err: any) => {
      setError(err?.message ?? "Could not disconnect Gmail.");
    },
  });

  return {
    connect,
    disconnect: () => disconnectMutation.mutate(),
    isConnecting,
    isDisconnecting: disconnectMutation.isPending,
    error,
  };
};

