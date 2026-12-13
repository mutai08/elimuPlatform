import { describe, expect, it } from 'vitest';
import { submissionCounts } from './overview.js';

describe('submissionCounts', () => {
  it('breaks school progress down by review state', () => {
    const rows = ['approved', 'submitted', 'draft', 'returned', null]
      .map((status) => ({ p: { status } }));

    expect(submissionCounts(rows)).toEqual({
      approved: 1,
      submitted: 1,
      draft: 1,
      returned: 1,
      notStarted: 1,
    });
  });

  it('ignores statuses that are not part of the tracker', () => {
    expect(submissionCounts([{ p: { status: 'unknown' } }])).toEqual({
      approved: 0,
      submitted: 0,
      draft: 0,
      returned: 0,
      notStarted: 0,
    });
  });
});
