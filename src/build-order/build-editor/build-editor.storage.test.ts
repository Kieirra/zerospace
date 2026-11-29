import { describe, expect, it } from 'vitest';
import { AUTO_REQUIRES_KEY, readAutoRequires, saveAutoRequires } from './build-editor.storage.ts';

const memoryStorage = () => {
  const values = new Map<string, string>();
  return { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => void values.set(key, value), values };
};

describe('Requires box kept by the browser (US-010)', () => {
  it('should be off by default, then give back the last state saved', () => {
    const storage = memoryStorage();

    expect(readAutoRequires(storage)).toBe(false);
    saveAutoRequires(true, storage);
    expect(readAutoRequires(storage)).toBe(true);
    saveAutoRequires(false, storage);
    expect(readAutoRequires(storage)).toBe(false);
    expect([...storage.values.keys()]).toEqual([AUTO_REQUIRES_KEY]);
  });

  it('should be off without storage, and never throw when the storage refuses', () => {
    const refusing = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('quota');
      },
    };

    expect(readAutoRequires(null)).toBe(false);
    expect(readAutoRequires(refusing)).toBe(false);
    expect(() => saveAutoRequires(true, refusing)).not.toThrow();
  });
});
