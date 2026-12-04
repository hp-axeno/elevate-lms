import { describe, expect, it } from 'vitest';
import { pushEnabled } from '../../src/lib/push-flag';

describe('pushEnabled', () => {
  it('is off unless the setting is exactly "true"', () => {
    expect(pushEnabled(undefined)).toBe(false);
    expect(pushEnabled('')).toBe(false);
    expect(pushEnabled('false')).toBe(false);
    expect(pushEnabled('TRUE')).toBe(false);
    expect(pushEnabled('1')).toBe(false);
    expect(pushEnabled('true')).toBe(true);
  });
});
