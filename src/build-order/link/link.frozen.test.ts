import { describe, expect, it } from 'vitest';
import { getCatalog } from '../engine/engine.wiki-fixtures.ts';
import { decodeBuildCode, encodeBuildLink, toBuildLink } from './link.codec.ts';
import { resolveBuildLink } from './link.resolve.ts';
import type { KnownSides } from '../build-order.types.ts';

// Links made by the published tool (main 07c193b, 2026-11-21), frozen: a link shared before the turrets and the molten
// forms opens the same build and gives back the same code. Legion with a loop and a harvester on the base; Xol with a pack
// of Rollers, a merge and a Replicate copy; Protectorate with a Marran recruit at a time.
const FROZEN_CODES = {
  'the-legion': '3.WyIyNjY4MDIwMSIsInRoZS1sZWdpb24iLCIiLCIiLCJGcm96ZW4iLCJNYXphciIsW1siYi5iYXJyYWNrcyIsMjBdLFsiYi5hbHRhciIsNjBdLFsiYi5jaXRhZGVsIiw5MF1dLFtbInUubGVnaW9uLWxhYm91cmVyIiwtMV0sWyJ1LnRocmFsbCIsMCxudWxsLDFdLFsidS50aHJhbGwiLG51bGwsMTIwXV1d',
  'the-xol': '3.WyIyNjY4MDIwMSIsInRoZS14b2wiLCIiLCIiLCJGcm96ZW4iLCJNYXphciIsW1siYi5wb3dlci1jb3JlIiwwXSxbImIuZ3lyb2ZvcmdlIiwxMF0sWyJiLnh5dGhlci1hc3NlbWJsZXIiLDE1XV0sW1sidS5yb2xsZXIiLDFdLFsidS5yb2xsZXIiXSxbInUuZWNobyJdLFsidS54eXRoZXIiLDJdLFsidS54eXRoZXIiLC0yXV1d',
  protectorate: '3.WyIyNjY4MDIwMSIsInByb3RlY3RvcmF0ZSIsIm1hcnJhbiIsIiIsIkZyb3plbiIsIk1hemFyIixbWyJiLmJhcnJhY2tzIiwzMF0sWyJtYi5tYXJyYW4tYnVsd2FyayIsODBdXSxbWyJ1LmNvbW1hbmRvIiwwXSxbIm11Lm1hcnJhbi1wdWxzZS1za2ltbWVyIixudWxsLDE1MF1dXQ',
};

const SIDES: KnownSides = { factionIds: ['protectorate', 'the-legion', 'the-xol'], mercenaryIds: ['marran'] };

describe('Link v3: links of the published tool', () => {
  it.each(Object.entries(FROZEN_CODES))('should give back the same code for a %s build', (_, code) => {
    const decoded = decodeBuildCode(code, SIDES);
    if (decoded.status !== 'ok') throw new Error('invalid link');
    const { factionId, mercenaryId, dataVersion } = decoded.link;
    const { build } = resolveBuildLink(decoded.link, getCatalog(factionId), mercenaryId ? getCatalog(mercenaryId) : null);

    // A build shared again takes the current data version (Update #20 and later): only the steps are frozen.
    expect(encodeBuildLink({ ...toBuildLink(build), dataVersion })).toBe(code);
  });
});
