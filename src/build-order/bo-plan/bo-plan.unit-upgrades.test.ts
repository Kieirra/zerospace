import { describe, expect, it } from 'vitest';
import { getCatalog, toBuild as toTestBuild, toRealContext, toXolBuild, toXolContext } from '../engine/engine.wiki-fixtures.ts';
import { simulateBuild } from '../engine/engine.ts';
import { decodeBuildCode, encodeBuild } from '../link/link.codec.ts';
import { resolveBuildLink } from '../link/link.resolve.ts';
import { toBoPlan } from './bo-plan.export.ts';
import { toBuild } from './bo-plan.import.ts';
import { printBoPlan } from './bo-plan.print.ts';
import type { Build, SideCatalog } from '../build-order.types.ts';
import type { SimulationContext } from '../engine/engine.types.ts';

// Turrets and molten forms (Mazar 2026-11-21) in the link and in Copy as BO.
const LEGION = getCatalog('the-legion');
const XOL = getCatalog('the-xol');

const BASE = toTestBuild('the-legion', null, [
  ['the-legion/building/barracks', 0],
  ['the-legion/building/citadel', 40],
  ['the-legion/building/terror-tower', 90],
  ['the-legion/building/terror-tank', 150],
  ['the-legion/building/terror-tank', 150],
]);
const LEGION_BUILD: Build = {
  ...BASE,
  timed: [
    ...BASE.timed,
    { uid: 'b6', entityId: 'the-legion/upgrade/flame-turret', at: 240, producerUid: 'b5' },
    { uid: 'b7', entityId: 'the-legion/upgrade/gatling-gun', at: 240 },
  ],
};

const XOL_BUILD = toXolBuild(
  [
    ['the-xol/building/power-core', 0],
    ['the-xol/building/xyther-assembler', 5],
    ['the-xol/building/molten-core', 55],
  ],
  [{ entityId: 'the-xol/unit/xyther' }, { entityId: 'the-xol/upgrade/molten-xyther' }],
);

const reopenLink = (build: Build, catalog: SideCatalog) => {
  const decoded = decodeBuildCode(encodeBuild(build), { factionIds: [build.factionId], mercenaryIds: [] });
  if (decoded.status !== 'ok') throw new Error('invalid link');
  return resolveBuildLink(decoded.link, catalog, null).build;
};

const reopenText = (build: Build, catalog: SideCatalog, context: SimulationContext) => {
  const catalogs = { faction: catalog, mercenary: null };
  const plan = toBoPlan(build, simulateBuild(build, context), catalogs);
  return { printed: printBoPlan(plan, catalogs), build: toBuild(plan, catalogs) };
};

describe('Turrets and molten forms: link and Copy as BO', () => {
  it('should keep a turret pinned on its Terror Tank in the link, and an Auto one in Auto', () => {
    const reopened = reopenLink(LEGION_BUILD, LEGION);
    const turrets = reopened.timed.filter(({ entityId }) => entityId.includes('/upgrade/'));
    const pinnedTank = reopened.timed.filter(({ entityId }) => entityId.endsWith('terror-tank'))[1];

    expect(turrets.map(({ entityId, producerUid }) => [entityId, producerUid])).toEqual([
      ['the-legion/upgrade/flame-turret', pinnedTank?.uid],
      ['the-legion/upgrade/gatling-gun', undefined],
    ]);
  });

  it('should keep a molten form in the link', () => {
    expect(reopenLink(XOL_BUILD, XOL).queued.map(({ entityId }) => entityId)).toEqual(XOL_BUILD.queued.map(({ entityId }) => entityId));
  });

  it('should keep a molten form pinned on its Molten Core in the link, and an Auto one in Auto', () => {
    const build = toXolBuild(
      [
        ['the-xol/building/power-core', 0],
        ['the-xol/building/xyther-assembler', 5],
        ['the-xol/building/molten-core', 55],
        ['the-xol/building/molten-core', 60],
      ],
      [
        { entityId: 'the-xol/unit/xyther' },
        { entityId: 'the-xol/upgrade/molten-xyther', producerUid: 'b4' },
        { entityId: 'the-xol/upgrade/molten-xyther' },
      ],
    );
    const reopened = reopenLink(build, XOL);
    const secondCore = reopened.timed.filter(({ entityId }) => entityId.endsWith('molten-core'))[1];

    expect(reopened.queued.slice(1).map(({ producerUid }) => producerUid)).toEqual([secondCore?.uid, undefined]);
  });

  it('should write a turret and a molten form by their name, read back', () => {
    const legion = reopenText(LEGION_BUILD, LEGION, toRealContext(LEGION_BUILD));
    const xol = reopenText(XOL_BUILD, XOL, toXolContext(XOL_BUILD));

    expect(legion.printed).toContain('Flame Turret');
    expect(legion.build.timed.map(({ entityId }) => entityId)).toEqual(expect.arrayContaining(['the-legion/upgrade/flame-turret', 'the-legion/upgrade/gatling-gun']));
    expect(xol.printed).toContain('Molten Xyther');
    expect(xol.build.queued.map(({ entityId }) => entityId)).toContain('the-xol/upgrade/molten-xyther');
  });
});
