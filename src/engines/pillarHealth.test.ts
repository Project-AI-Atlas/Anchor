import { describe, expect, it } from 'vitest';
import {
  applyPillarRipple,
  createBlankDeal,
  evaluateFreezeReadiness,
} from './pillarHealth';

describe('Anchor Pillar Health & Freeze Gate', () => {
  it('ripples Network changes into MDC and Commercials when already locked', () => {
    const deal = createBlankDeal({
      clientName: 'Ministry of DoNER',
      dealName: 'Guwahati Sovereign AI',
      archetype: 'public_psu_ministry',
      siteCity: 'Guwahati',
      ownerEmail: 'architect@example.com',
      catalogVersion: '2026-Q4-v1',
    });

    deal.pillars = {
      brief: 'locked',
      compute: 'locked',
      network: 'locked',
      mdc: 'locked',
      storage: 'locked',
      optimization: 'pending',
      commercials: 'locked',
    };

    const updated = applyPillarRipple(deal.pillars, 'network');
    expect(updated.network).toBe('locked');
    expect(updated.mdc).toBe('ripple');
    expect(updated.commercials).toBe('ripple');
    expect(updated.compute).toBe('locked');
  });

  it('triggers optimization back-pressure ripple across compute, network, mdc, storage, and commercials', () => {
    const deal = createBlankDeal({
      clientName: 'Apex AI Factory',
      dealName: '128-GPU MaaS Build',
      archetype: 'commercial_ai_factory',
      siteCity: 'Chennai',
      ownerEmail: 'architect@example.com',
      catalogVersion: '2026-Q4-v1',
    });

    deal.pillars = {
      brief: 'locked',
      compute: 'locked',
      network: 'locked',
      mdc: 'locked',
      storage: 'locked',
      optimization: 'active',
      commercials: 'locked',
    };

    const updated = applyPillarRipple(deal.pillars, 'optimization');
    expect(updated.optimization).toBe('locked');
    expect(updated.compute).toBe('ripple');
    expect(updated.network).toBe('ripple');
    expect(updated.mdc).toBe('ripple');
    expect(updated.storage).toBe('ripple');
    expect(updated.commercials).toBe('ripple');
  });

  it('blocks Freeze when an active pillar is unlocked or a Tier 3 custom item is unacknowledged', () => {
    const deal = createBlankDeal({
      clientName: 'IOCL',
      dealName: 'Sovereign Enterprise Hub',
      archetype: 'public_psu_ministry',
      siteCity: 'Navi Mumbai',
      ownerEmail: 'architect@example.com',
      catalogVersion: '2026-Q4-v1',
    });

    deal.brief.activePillars.mdc = false;
    deal.pillars = {
      brief: 'locked',
      compute: 'locked',
      network: 'locked',
      mdc: 'pending',
      storage: 'locked',
      optimization: 'locked',
      commercials: 'locked',
    };

    deal.sizing.computeItems.push({
      id: 'item-1',
      skuId: 'CUSTOM-CHILLER-01',
      name: 'Peak Summer Trim Chiller (500 kW)',
      qty: 1,
      unitCost: 14000000,
      sourcingTier: 'beyond_catalog_custom',
      acknowledgedForFreeze: false,
    });

    const blocked = evaluateFreezeReadiness(deal);
    expect(blocked.ready).toBe(false);
    expect(blocked.blockers.length).toBe(1);

    deal.sizing.computeItems[0].acknowledgedForFreeze = true;
    const ready = evaluateFreezeReadiness(deal);
    expect(ready.ready).toBe(true);
    expect(ready.blockers).toEqual([]);
  });
});
