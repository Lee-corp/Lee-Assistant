import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { getUserInfo, normalizeIntegration } from '~Shared/Api';
import { useQuery } from '@tanstack/react-query';
import { useAuthContext } from './AuthContext';
import type { IntegrationInfo, User } from '~Shared/Types';

export const useUserInfoState = () => {
  const { isAuthenticated } = useAuthContext();

  const { data, isLoading, isFetching, error } = useQuery({
    queryKey: ['userInfo'],
    queryFn: getUserInfo,
    enabled: isAuthenticated,
    retry: false,
  });

  const isConnectedToSF = useMemo(() => {
    return data?.isConnectedToSF ?? data?.is_connected_to_sf ?? false;
  }, [data]);

  const SFInstanceUrl = useMemo(() => {
    return data?.SFInstanceUrl ?? data?.sf_instance_url ?? null;
  }, [data]);

  const orgId = useMemo(() => {
    return data?.orgId ?? data?.org_id ?? null;
  }, [data]);

  const integrations: IntegrationInfo[] = useMemo(() => {
    const raw = data?.integrations ?? [];
    return raw.map(normalizeIntegration);
  }, [data]);

  const hasGoogleAccount = useMemo(() => {
    return data?.hasGoogleAccount ?? data?.has_google_account ?? false;
  }, [data]);

  const hasGmailAccess = useMemo(() => {
    return data?.hasGmailAccess ?? data?.has_gmail_access ?? false;
  }, [data]);

  const gmailReauthRequired = useMemo(() => {
    return data?.gmailReauthRequired ?? data?.gmail_reauth_required ?? false;
  }, [data]);

  const gmailAccount = useMemo(() => {
    return data?.gmailAccount ?? data?.gmail_account ?? null;
  }, [data]);

  const hasCompletedOnboarding = useMemo(() => {
    // Not loaded yet, or the field is absent (older backend / transient error):
    // treat the user as already onboarded so they aren't funneled through the
    // setup step. A real `false` from the backend still routes new users in.
    if (!data) return true;
    return data?.hasCompletedOnboarding ?? data?.has_completed_onboarding ?? true;
  }, [data]);

  return {
    user: data,
    isConnectedToSF,
    SFInstanceUrl,
    orgId,
    integrations,
    hasGoogleAccount,
    hasGmailAccess,
    gmailReauthRequired,
    gmailAccount,
    hasCompletedOnboarding,
    isLoading,
    isFetching,
    error,
  };
};

type UserContextData = {
  user: User | null;
  isConnectedToSF: boolean;
  SFInstanceUrl: string | null;
  orgId: string | null;
  integrations: IntegrationInfo[];
  hasGoogleAccount: boolean;
  hasGmailAccess: boolean;
  gmailReauthRequired: boolean;
  gmailAccount: string | null;
  hasCompletedOnboarding: boolean;
  isLoading: boolean;
  isFetching: boolean;
  error: Error | null;
};

const defaultUserContext: UserContextData = {
  user: null,
  isConnectedToSF: false,
  SFInstanceUrl: null,
  orgId: null,
  integrations: [],
  hasGoogleAccount: false,
  hasGmailAccess: false,
  gmailReauthRequired: false,
  gmailAccount: null,
  hasCompletedOnboarding: false,
  isLoading: false,
  isFetching: false,
  error: null,
};

const UserContext = createContext<UserContextData>(defaultUserContext);
export const useUserContext = () => useContext(UserContext);

export const UserProvider = ({ children }: { children: ReactNode }) => {
  const state = useUserInfoState();

  return (
    <UserContext.Provider value={state}>
      {children}
    </UserContext.Provider>
  );
};

export default UserContext;
