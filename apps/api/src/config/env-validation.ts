export function isValidProductionAccessTokenSecret(secret: string): boolean {
  const decoded = Buffer.from(secret, 'base64url');

  return decoded.length === 32 && decoded.toString('base64url') === secret;
}

export function isValidBase64EncryptionKey(value: string): boolean {
  const decoded = Buffer.from(value, 'base64');

  return decoded.length === 32 && decoded.toString('base64') === value;
}
