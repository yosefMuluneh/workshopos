import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { retryDelaySeconds } from './retry.js';

describe('outbox retry schedule', () => {
  it('starts with a short delay and doubles for each attempt', () => {
    assert.deepEqual(
      [1, 2, 3, 4, 5].map(retryDelaySeconds),
      [15, 30, 60, 120, 240],
    );
  });

  it('caps long retry delays at one hour', () => {
    assert.equal(retryDelaySeconds(20), 3_600);
  });

  it('rejects invalid attempt numbers', () => {
    assert.throws(() => retryDelaySeconds(0), RangeError);
    assert.throws(() => retryDelaySeconds(1.5), RangeError);
  });
});
