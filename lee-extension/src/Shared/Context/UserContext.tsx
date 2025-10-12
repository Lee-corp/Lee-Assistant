import { createContext, useContext, type ReactNode } from 'react';
import { getUserInfo } from '~Shared/Api';
import { useQuery } from '@tanstack/react-query';
import { useAuthContext } from './AuthContext';
import type { User } from '~Shared/Types';

export const useUserInfoState = () => {
  const { isAuthenticated } = useAuthContext();

  const { data, isLoading, isFetching, error } = useQuery({
    queryKey: ['userInfo'],
    queryFn: getUserInfo,
    enabled: isAuthenticated,
    retry: false,
  });

  return {
    user : data,
    isLoading,
    isFetching,
    error,
  };
};

type UserContextData = {
  user: User | null;
  isLoading: boolean;
  isFetching: boolean;
  error: Error | null;
};

const defaultUserContext: UserContextData = {
  user: null,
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
