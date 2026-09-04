import { createContext, useContext, type ReactNode, useState, useEffect, type SetStateAction, type Dispatch, useCallback } from 'react';
import { useStorage } from "@plasmohq/storage/hook";
import { storage } from '~Shared/Config';
import { TOKEN_KEY, REFRESH_TOKEN_KEY } from '~Shared/Constants';
import { type AuthenticationPayload, type RegistrationPayload, type AuthTokensResponse } from '~Shared/Types';
import { login, register, validate, verifyEmail, resendVerification, forgotPassword } from '~Shared/Api';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

export interface AuthContextData {
  token: string | undefined;
  refreshToken: string | undefined;
  authenticate: (payload: AuthenticationPayload) => Promise<AuthTokensResponse>;
  register: (payload: RegistrationPayload) => Promise<AuthTokensResponse>;
  logout: () => Promise<void>;
  authError: Error | null;
  isAuthenticated: boolean;
  isValidating: boolean;
  setIsAuthenticated: Dispatch<SetStateAction<boolean>>;
  isLoading: boolean;
  verifyEmail: (otp_code: string) => Promise<void>;
  resendVerification: () => Promise<void>;
  forgotPassword: (email: string) => Promise<void>;
}

export const useAuthState = (): AuthContextData => {
  const queryClient = useQueryClient();
  const [token, setToken, { isLoading: isTokenLoading }] = useStorage<string>(TOKEN_KEY);
  const [refreshToken, setRefreshToken] = useStorage<string>(REFRESH_TOKEN_KEY);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isValidating, setIsValidating] = useState(true)

  const handleLoginSuccess = async (authData: AuthTokensResponse) => {
    await setToken(authData.access_token);
    await setRefreshToken(authData.refresh_token);
    setIsAuthenticated(true);
    await queryClient.invalidateQueries();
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
  })

  const registerQuery = useMutation({
    mutationKey: ['register'],
    mutationFn: register,
  })

  const doAuthenticate = useCallback(async (payload: AuthenticationPayload) => {
    const result = await loginQuery.mutateAsync(payload);
    await handleLoginSuccess(result);
    return result;
  }, [loginQuery]);

  const doRegister = useCallback(async (payload: RegistrationPayload) => {
    const result = await registerQuery.mutateAsync(payload);
    await handleLoginSuccess(result);
    return result;
  }, [registerQuery]);

  const logout = async () => {
    loginQuery.reset();
    registerQuery.reset();
    setIsAuthenticated(false);
    await storage.remove(TOKEN_KEY);
    await storage.remove(REFRESH_TOKEN_KEY);
    queryClient.removeQueries();
  };

  useEffect(() => {
    if (!isTokenLoading && !isValidationPending && !isError) {
      setIsAuthenticated(true);
      setIsValidating(false);
    } else if (isError) {
      setIsAuthenticated(false);
      setIsValidating(false);
    }
  }, [isTokenLoading, isValidationPending, isError])

  const authError = loginQuery.error ?? registerQuery.error ?? null;

  return {
    token,
    refreshToken,
    authenticate: doAuthenticate,
    register: doRegister,
    logout,
    authError,
    isAuthenticated,
    setIsAuthenticated,
    isValidating,
    isLoading: loginQuery.isPending,
    verifyEmail: verifyEmail,
    resendVerification: resendVerification,
    forgotPassword: forgotPassword,
  };
};

const defaultAuthContext: AuthContextData = {
  token: undefined,
  refreshToken: undefined,
  authenticate: async () => { throw new Error("Auth provider not ready") },
  register: async () => { throw new Error("Auth provider not ready") },
  logout: () => Promise.resolve(),
  authError: null,
  isAuthenticated: false,
  isValidating: true,
  setIsAuthenticated: () => { },
  isLoading: false,
  verifyEmail: async () => {},
  resendVerification: async () => {},
  forgotPassword: async () => {},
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
