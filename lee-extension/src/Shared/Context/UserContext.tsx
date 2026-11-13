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
    return data?.isConnectedToSF ?? false;
  }, [data]);

  const SFInstanceUrl = useMemo(() => {
    return data?.SFInstanceUrl ?? null;
  }, [data]);

  const orgId = useMemo(() => {
    return data?.orgId ?? null;
  }, [data]);

  const integrations: IntegrationInfo[] = useMemo(() => {
    const raw = data?.integrations ?? [];
    return raw.map(normalizeIntegration);
  }, [data]);

  const hasCompletedOnboarding = useMemo(() => {
    // Until the v2 payload arrives, avoid funneling the user through onboarding.
    if (!data) return true;
    return data.hasCompletedOnboarding ?? true;
  }, [data]);

  return {
    user: data,
    isConnectedToSF,
    SFInstanceUrl,
    orgId,
    integrations,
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
