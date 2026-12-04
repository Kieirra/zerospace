import { describe, expect, it } from 'vitest';
import { simulateBuild } from '../engine/engine.ts';
import { getCatalogWithMisc, toXolBuild, toXolContext } from '../engine/engine.wiki-fixtures.ts';
import { decodeBuildCode, encodeBuild } from '../link/link.codec.ts';
import { resolveBuildLink } from '../link/link.resolve.ts';
import { findStepOrder, removeSteps } from './build-editor.helpers.ts';
import { dropOrphanUnits, setCopyMolten, setReplicateTarget } from './build-editor.queued.ts';
import { REPLICATE_UID } from '../build-order.types.ts';
import { toDuplicatedSteps } from './build-editor.clipboard.ts';
import { hasMoltenCore, linkMolten, toMoltenPick } from './build-editor.molten.ts';

const XOL = (id: string) => `the-xol/${id}`;

// Molten button (Mazar 2026-12-02): two Xythers, a Roller step (2 Rollers), two Molten Cores (b4, b5).
const build = toXolBuild(
  [
    [XOL('building/power-core'), 0],
    [XOL('building/xyther-assembler'), 5],
    [XOL('building/gyroforge'), 5],
    [XOL('building/molten-core'), 60],
    [XOL('building/molten-core'), 120],
  ],
  [{ entityId: XOL('unit/xyther') }, { entityId: XOL('unit/xyther') }, { entityId: XOL('unit/roller') }],
);
const { catalog } = toXolContext(build);
const link = (from = build, unitUid = 'u2', coreUid = 'b5', newUid = 'u9') => linkMolten(from, unitUid, coreUid, catalog, newUid);

describe('Molten button', () => {
  it('should pick a unit that can turn molten and a Molten Core, nothing else', () => {
    expect(toMoltenPick(build, 'u1', catalog)).toEqual({ kind: 'unit', uid: 'u1' });
    expect(toMoltenPick(build, 'b4', catalog)).toEqual({ kind: 'core', uid: 'b4' });
    expect(toMoltenPick(build, 'b2', catalog)).toBeNull();
    expect(hasMoltenCore(build, catalog)).toBe(true);
    expect(hasMoltenCore({ timed: build.timed.slice(0, 3) }, catalog)).toBe(false);
  });

  it('should never pick a Replicate copy as the unit to link', () => {
    const withCopy = { ...build, queued: [...build.queued, { uid: 'u4', entityId: XOL('unit/roller'), producerUid: REPLICATE_UID, at: 200 }] };

    expect(toMoltenPick(withCopy, 'u4', catalog)).toBeNull();
  });

  it('should add a form linked to the unit and pinned on the Molten Core', () => {
    const { build: linked, addedUid } = link();

    expect(addedUid).toBe('u9');
    expect(linked.queued.at(-1)).toEqual({ uid: 'u9', entityId: XOL('upgrade/molten-xyther'), producerUid: 'b5', unitUid: 'u2' });
  });

  it('should move the form of a unit already linked to the other Molten Core, and add one per Roller of the pack', () => {
    const once = link().build;
    const moved = link(once, 'u2', 'b4', 'u10');
    const rollers = link(link(build, 'u3', 'b4', 'u9').build, 'u3', 'b4', 'u10');

    expect(moved.addedUid).toBeNull();
    expect(moved.build.queued.filter(({ unitUid }) => unitUid === 'u2')).toEqual([expect.objectContaining({ uid: 'u9', producerUid: 'b4' })]);
    expect(rollers.addedUid).toBe('u10');
  });

  it('should turn the unit it is linked to, not the oldest one, once both are ready', () => {
    const linked = link().build;
    const result = simulateBuild(linked, toXolContext(linked));
    const form = findStepOrder(result, 'u9');

    expect(form?.inputs?.[0].stepUid).toBe('u2');
    // Molten Core #2 clicked at 2:00, ready 40 s later.
    expect(form?.startAt).toBe(160);
  });

  it('should go with its unit when the unit is removed', () => {
    expect(removeSteps(link().build, ['u2']).queued.map(({ uid }) => uid)).toEqual(['u1', 'u3']);
  });

  it('should go with its unit when the unit goes with its building', () => {
    const linked = link().build;
    const pinned = { ...linked, queued: linked.queued.map((step) => (step.uid === 'u2' ? { ...step, producerUid: 'b2' } : step)) };

    expect(removeSteps(pinned, ['b2']).queued.map(({ uid }) => uid)).toEqual(['u1', 'u3']);
    expect(dropOrphanUnits(removeSteps(linked, ['b2']), catalog).queued.map(({ uid }) => uid)).toEqual(['u3']);
  });

  it('should keep the link through the share link', () => {
    const linked = link().build;
    const decoded = decodeBuildCode(encodeBuild(linked), { factionIds: ['the-xol'], mercenaryIds: [] });
    if (decoded.status !== 'ok') throw new Error('invalid link');
    const opened = resolveBuildLink(decoded.link, getCatalogWithMisc('the-xol'), null).build;
    const unitOf = (step?: { unitUid?: string }) => opened.queued.find(({ uid }) => uid === step?.unitUid)?.entityId;

    expect(unitOf(opened.queued.at(-1))).toBe(XOL('unit/xyther'));
    expect(opened.queued.at(-1)?.producerUid).toBe(opened.timed.find(({ at }) => at === 120)?.uid);
  });

  it('should link a duplicated form to the copy of its unit, else to none', () => {
    const linked = link().build;
    const both = toDuplicatedSteps(linked, ['u2', 'u9'], catalog);
    const alone = toDuplicatedSteps(linked, ['u9'], catalog);
    if (both.status !== 'ok' || alone.status !== 'ok') throw new Error('full');
    // The copy of the form: the last uid added.
    const formCopy = (result: typeof both) => result.build.queued.find(({ uid }) => uid === result.addedUids.at(-1));

    expect(formCopy(both)?.unitUid).toBe(both.addedUids[0]);
    expect(formCopy(alone)?.unitUid).toBeUndefined();
  });
});

describe('Replicate copy of a molten unit (Mazar 2026-12-02)', () => {
  const withCopy = setCopyMolten({ ...build, queued: [...build.queued, { uid: 'u4', entityId: XOL('unit/xyther'), producerUid: REPLICATE_UID, at: 200 }] }, 'u4', true);

  it('should keep the choice through the share link', () => {
    const decoded = decodeBuildCode(encodeBuild(withCopy), { factionIds: ['the-xol'], mercenaryIds: [] });
    if (decoded.status !== 'ok') throw new Error('invalid link');
    const opened = resolveBuildLink(decoded.link, getCatalogWithMisc('the-xol'), null).build;

    expect(opened.queued.at(-1)).toMatchObject({ entityId: XOL('unit/xyther'), producerUid: REPLICATE_UID, copyMolten: true });
  });

  it('should drop the choice when the copy targets another unit, and when unchecked', () => {
    expect(setReplicateTarget(withCopy, 'u4', XOL('unit/roller')).queued.at(-1)).not.toHaveProperty('copyMolten');
    expect(setCopyMolten(withCopy, 'u4', false).queued.at(-1)).not.toHaveProperty('copyMolten');
  });
});
