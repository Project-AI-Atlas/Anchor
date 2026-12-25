import { describe, expect, it } from 'vitest';
import {
  createDefaultDealBranding,
  loadDealBrandingAndIdentity,
} from './dealBrandingAndRosterStore';

describe('Phase B4 Step 2B-3B — Deal Branding, Dual Logos & All-Agent Identity Store', () => {
  it('initializes per-deal branding with editable Principal Advisor and CoS agent names plus Title Block metadata', () => {
    const b = createDefaultDealBranding({
      clientName: 'Vial Sovereign AI',
      principalAdvisorName: 'Maitreyi',
    });
    expect(b.clientDisplayName).toBe('Vial Sovereign AI');
    expect(b.principalAdvisorNameOverride).toBe('Maitreyi');
    expect(b.cosAgentNameOverride).toBe('Ananya');
    expect(b.rfpRefNumber).toContain('RFP-');
    expect(b.confidentialityStamp).toContain('CONFIDENTIAL');
  });

  it('safely loads default branding in headless/node test environments without window.localStorage', () => {
    const loaded = loadDealBrandingAndIdentity('branch-main', {
      clientName: 'Dharamshala AI Factory',
      principalAdvisorName: 'Maitreyi',
    });
    expect(loaded.clientDisplayName).toBe('Dharamshala AI Factory');
    expect(loaded.ourCompanyName.length).toBeGreaterThan(3);
  });
});
