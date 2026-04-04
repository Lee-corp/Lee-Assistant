export const jwtConstants = {
  secret: 'SecretToBeImportedFromENV',
  accessTokenExpiry: '1d' as const,
  refreshTokenExpiry: '60d' as const,
};
