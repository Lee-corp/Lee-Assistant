import type { AuthenticationPayload, RegistrationPayload, ValidateUserPayload } from "~Shared/Types";
import { client } from "./client.api";

export const login = async ( payload: AuthenticationPayload) => {
  const response = await client.post(`/auth/login`, payload);
  return response.data
};

export const validate = async ( payload: ValidateUserPayload) => {
  const response = await client.post(`/auth/validate`, payload);
  return response.data
};
export const register = async (payload: RegistrationPayload) => {
  const response = await client.post('/auth/register', {
    ...payload,
    username: payload.email
  })

  return response.data
}

export const refresh = async (refreshToken: string) => {
  const response = await client.post('/auth/refresh', { refresh_token: refreshToken });
  return response.data;
}
