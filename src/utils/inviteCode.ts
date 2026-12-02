const INVITE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function createChurchInviteCode(): string {
  const randomValues = crypto.getRandomValues(new Uint8Array(4));
  const code = [...randomValues]
    .map((value) => INVITE_ALPHABET[value % INVITE_ALPHABET.length])
    .join("");
  return `SELAH-${code}`;
}

export function isValidChurchInviteCode(value: string): boolean {
  return /^(?:SELAH|CANTUS)-[A-Z0-9]{4}$/i.test(value.trim());
}
