export function bytesToPgHex(bytes: Uint8Array): string {
  let hex = '\\x';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    hex += bytes[i]!.toString(16).padStart(2, '0');
  }
  return hex;
}

export function pgHexToBytes(value: string): Uint8Array {
  if (value.startsWith('\\x') || value.startsWith('0x')) {
    return Uint8Array.from(Buffer.from(value.slice(2), 'hex'));
  }
  return Uint8Array.from(Buffer.from(value, 'hex'));
}
