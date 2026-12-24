import { readItem, removeItem, writeItem } from '../depolama/safeStorage';

const storageKey = (userId: string) => `tuval:anahtar:${userId}`;

export function getApiKey(userId: string): string | null {
  return readItem(storageKey(userId));
}

export function setApiKey(userId: string, key: string): boolean {
  return writeItem(storageKey(userId), key);
}

export function clearApiKey(userId: string): boolean {
  return removeItem(storageKey(userId));
}
