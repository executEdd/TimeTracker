// Un valor compartido entre componentes, fuera de React.
import { useSyncExternalStore } from 'react';

export function createStore<T>(value: T) {
  const listeners = new Set<() => void>();
  const get = () => value;
  return {
    get,
    set(next: T) {
      value = next;
      for (const listener of listeners) listener();
    },
    use: () =>
      useSyncExternalStore(
        (listener) => {
          listeners.add(listener);
          return () => listeners.delete(listener);
        },
        get,
        get,
      ),
  };
}
