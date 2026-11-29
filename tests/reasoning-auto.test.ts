import { describe, expect, it } from 'vitest';
import { AUTO_LEVEL, autoThinks, effortHint, effortInWords } from '../src/shared/reasoning';

describe('Auto thinking (27.11)', () => {
  it('thinks for pictures, long messages, code, arithmetic and words that ask for reasoning', () => {
    expect(autoThinks('ce e asta?', 1)).toBe(true);
    expect(autoThinks('x'.repeat(281))).toBe(true);
    expect(autoThinks('```ts\nconst a = 1;\n```')).toBe(true);
    expect(autoThinks('410000 * 5.2777')).toBe(true);
    expect(autoThinks('calculează impozitul pe profit')).toBe(true);
    expect(autoThinks('De ce nu pornește aplicația?')).toBe(true);
    expect(autoThinks('explain the difference')).toBe(true);
    expect(autoThinks('compară cele două oferte')).toBe(true);
  });

  it('answers a short instruction or a chat line without thinking', () => {
    expect(autoThinks('mulțumesc')).toBe(false);
    expect(autoThinks('deschide folderul de facturi')).toBe(false);
    expect(autoThinks('taxele 16% impozit pe profit')).toBe(false);
    expect(autoThinks('the planet is blue')).toBe(false);
    expect(autoThinks('my computer is slow')).toBe(false);
  });
});

describe('the level in words, where only on or off reaches the server', () => {
  it('asks for the level in the instructions on a switch or a silent server, and says nothing where the level travels', () => {
    expect(effortInWords('high', 'switch')).toMatch(/step by step/);
    expect(effortInWords('low', 'nothing')).toMatch(/a few lines/);
    expect(effortInWords('auto', 'switch')).toMatch(/think briefly/);
    expect(effortInWords('high', 'level')).toBe('');
    expect(effortInWords('off', 'switch')).toBe('');
    expect(AUTO_LEVEL).toBe('medium');
    expect(effortHint('switch')).toBe('On or off reaches this model; the level is asked of it in words');
  });
});
