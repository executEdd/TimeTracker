import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mockLogin } from '../api/mock';
import { type Session, setSession } from '../auth/session';
import { useMemoryStorage } from '../test/memory-storage';
import { ACCENTS, changePreferences, loadPreferences } from './preferences';

const setProperty = vi.fn();
const accent = () => setProperty.mock.lastCall?.[1];
const enter = (user: string) => {
  setSession(mockLogin(user) as Session);
  loadPreferences();
};

beforeEach(() => {
  useMemoryStorage();
  vi.stubGlobal('document', { documentElement: { style: { setProperty } } });
});

describe('preferencias', () => {
  it('cada usuario conserva las suyas en el mismo equipo', () => {
    enter('contador1');
    changePreferences({ accent: ACCENTS[1].color });
    enter('contador2');
    expect(accent()).toBe(ACCENTS[0].color);
    enter('contador1');
    expect(accent()).toBe(ACCENTS[1].color);
  });

  it('un color que no está en la lista vuelve al de fábrica', () => {
    enter('contador1');
    changePreferences({ accent: 'red' });
    enter('contador1');
    expect(accent()).toBe(ACCENTS[0].color);
  });
});
