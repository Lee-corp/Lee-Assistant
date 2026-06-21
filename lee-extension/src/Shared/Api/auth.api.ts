import type { AuthenticationPayload, RegistrationPayload, ValidateUserPayload } from "~Shared/Types";
import { client, clientV2 } from "./client.api";

export const login = async ( payload: AuthenticationPayload) => {
  const response = await clientV2.post(`/v2/auth/login`, payload);
  return response.data
};

export const validate = async ( payload: ValidateUserPayload) => {
  const response = await clientV2.post(`/v2/auth/validate`, payload);
  return response.data
};
export const register = async (payload: RegistrationPayload) => {
  const response = await clientV2.post('/v2/auth/register', payload)

  return response.data
}

export const refresh = async (refreshToken: string) => {
  const response = await clientV2.post('/v2/auth/refresh', { refresh_token: refreshToken });
  return response.data;
}

export const verifyEmail = async (otp_code: string) => {
  const response = await clientV2.post('/v2/auth/verify-email', { otp_code });
  return response.data;
}

export const resendVerification = async () => {
  const response = await clientV2.post('/v2/auth/resend-verification');
  return response.data;
}

export const forgotPassword = async (email: string) => {
  const response = await clientV2.post('/v2/auth/forgot-password', { email });
  return response.data;
}
