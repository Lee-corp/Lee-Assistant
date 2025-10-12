import { client } from "./client.api";

export const getUserInfo = async () => {
  const response = await client.get("/users/info");
  return response.data;
}

export const connectToSF = async (accessToken: string, instanceUrl: string) => {
  const response = await client.post(
    "/users/connect",
    {
      token: accessToken,
      instanceUrl,
    }
  );
  return response.data;
}
