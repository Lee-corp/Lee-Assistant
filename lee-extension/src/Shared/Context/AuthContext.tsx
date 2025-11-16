import { createContext, useContext, type ReactNode, useState, useEffect, useRef, type SetStateAction, type Dispatch } from 'react';
import { useStorage } from "@plasmohq/storage/hook";
import { storage } from '~Shared/Config';
import { TOKEN_KEY, REFRESH_TOKEN_KEY } from '~Shared/Constants';
import { type AuthenticationPayload } from '~Shared/Types';
import { BASE_URL, login, register, validate } from '~Shared/Api';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouting } from './RoutingContext';

export interface AuthContextData {
  token: string | undefined;
  refreshToken: string | undefined;
  authenticate: (payload: AuthenticationPayload) => void;
  register: (payload: AuthenticationPayload) => void;
  logout: () => Promise<void>;
  authError: Error | null;
  isAuthenticated: boolean;
  isValidating: boolean;
  setIsAuthenticated: Dispatch<SetStateAction<boolean>>; 
  isLoading: boolean;
}

interface AccessToken {
  access_token: string,
  refresh_token: string,
}

export const useAuthState = (): AuthContextData => {
  const queryClient = useQueryClient();
  const [token, setToken, { isLoading: isTokenLoading}] = useStorage<string>(TOKEN_KEY);
  const [refreshToken, setRefreshToken, { isLoading: isRefreshTokenLoading}] = useStorage<string>(REFRESH_TOKEN_KEY);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isValidating, setIsValidating] = useState(true)
    const {navigate} = useRouting();

  const handleLoginSuccess = async (authData: AccessToken) => {
    await setToken(authData.access_token);
    await setRefreshToken(authData.refresh_token);
    setIsAuthenticated(true);
  }

  const { isPending: isValidationPending, isError } = useQuery({
    queryKey: ['validateUser'],
    queryFn: () => token && validate({ token }),
    enabled: !isTokenLoading,
    retry: false
  });

  const loginQuery = useMutation({
    mutationKey: ['login'],
    mutationFn: login,
    onSuccess: handleLoginSuccess,
  }) 

  const registerQuery = useMutation({
    mutationKey: ['register'],
    mutationFn: register,
    onSuccess: handleLoginSuccess,
  }) 

  const logout = async () => {
    loginQuery.reset();
    setIsAuthenticated(false);
    await storage.remove(TOKEN_KEY);
    await storage.remove(REFRESH_TOKEN_KEY);
    queryClient.removeQueries();
  };

  useEffect(() => {
    if(!isTokenLoading && !isValidationPending && !isError){
      setIsAuthenticated(true);
      setIsValidating(false);
    } else if(isError) {
      setIsAuthenticated(false);
      setIsValidating(false);
      navigate('/');
    }
  },[isTokenLoading, isValidationPending, isError])


  const authError = loginQuery.error ?? registerQuery.error ?? null;

  return {
    token,
    refreshToken,
    authenticate: loginQuery.mutate,
    register: registerQuery.mutate,
    logout,
    authError,
    isAuthenticated,
    setIsAuthenticated,
    isValidating,
    isLoading: loginQuery.isPending,
  };
};

const defaultAuthContext: AuthContextData = {
  token: undefined,
  refreshToken: undefined,
  authenticate: () => {},
  register: () => {},
  logout: () => Promise.resolve(),
  authError: null,
  isAuthenticated: false,
  isValidating: true,
  setIsAuthenticated: () => {},
  isLoading: false,
};

const AuthContext = createContext<AuthContextData>(defaultAuthContext);
export const useAuthContext = () => {
  const context = useContext(AuthContext);

  if (!context) {
    throw "Auth context can only be used within the 'AuthProvider'."
  }

  return context;
}

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const state = useAuthState();
  
  return (
    <AuthContext.Provider value={state}>
      {children}
    </AuthContext.Provider>
  );
};

export default AuthContext;
