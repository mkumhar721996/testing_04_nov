import { describe, expect, it } from 'vitest';
import { resolveParagraphComponent } from './paragraph-mapping';

const Stub = () => null;

describe('resolveParagraphComponent', () => {
  it('returns the component registered under the type', () => {
    expect(resolveParagraphComponent('hero', { hero: Stub })).toBe(Stub);
  });

  it('returns nothing for an unregistered type', () => {
    expect(resolveParagraphComponent('card', { hero: Stub })).toBeUndefined();
  });

  it('never resolves an inherited key', () => {
    expect(resolveParagraphComponent('constructor', {})).toBeUndefined();
    expect(resolveParagraphComponent('__proto__', {})).toBeUndefined();
  });
});
