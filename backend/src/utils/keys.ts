import { randomInt } from 'node:crypto';

const KEY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateMockKey(): string {
  const groups: string[] = [];
  for (let group = 0; group < 4; group += 1) {
    let segment = '';
    for (let index = 0; index < 4; index += 1) {
      segment += KEY_ALPHABET.charAt(randomInt(KEY_ALPHABET.length));
    }
    groups.push(segment);
  }
  return groups.join('-');
}
