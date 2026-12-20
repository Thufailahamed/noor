/**
 * Saves one after another. The SQLite store runs its writes on a concurrent queue, so two saves made in the same
 * moment can land in either order and the older one can win. Starting a session makes exactly two.
 */
export interface AsyncStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

export function inOrder(storage: AsyncStorage): AsyncStorage {
  /** The newest value not yet written, by key. Null removes the key. */
  const waiting = new Map<string, string | null>();
  let running: Promise<void> | null = null;

  const drain = async () => {
    while (waiting.size) {
      const [key, value] = waiting.entries().next().value!;
      waiting.delete(key);
      try {
        await (value === null ? storage.removeItem(key) : storage.setItem(key, value));
      } catch {
        // The next change saves everything again.
      }
    }
    running = null;
  };
  const put = (key: string, value: string | null) => {
    waiting.set(key, value);
    return (running ??= drain());
  };

  return {
    getItem: async (key) => {
      await running;
      return storage.getItem(key);
    },
    setItem: put,
    removeItem: (key) => put(key, null),
  };
}
