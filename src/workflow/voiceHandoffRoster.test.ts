import { describe, expect, it } from 'vitest';
import { GLOBAL_PERSONA_REGISTRY } from '../platform/locale/geoVoiceLocale';
import {
  buildSpecialistAccentDirective,
  buildSpecialistVoicePersona,
  formatSpecialistRosterForPrompt,
  ORDERED_SPECIALIST_IDS,
  resolveSpecialistAgentIdFromQuery,
  resolveSpecialistHumanName,
  resolveSpecialistSarvamSpeaker,
} from '../platform/personas/specialistVoicePersonas';

describe('Phase B4 Step 1 — Named Specialist Roster & 4-Part Voice Fingerprints', () => {
  it('assigns distinct region-authentic human names, non-colliding voiceIds, Sarvam speakers, and 4-part fingerprints to all 11 specialists', () => {
    const principal = GLOBAL_PERSONA_REGISTRY[0];
    const inNames = new Set<string>();

    ORDERED_SPECIALIST_IDS.forEach((id) => {
      const name = resolveSpecialistHumanName(id, 'IN', principal.name);
      expect(name.length).toBeGreaterThanOrEqual(3);
      expect(inNames.has(name)).toBe(false);
      inNames.add(name);

      const persona = buildSpecialistVoicePersona(id, principal);
      expect(persona.voiceId).not.toBe(principal.voiceId);
      expect(persona.name).toContain(name);

      const sarvam = resolveSpecialistSarvamSpeaker(id);
      expect(sarvam.length).toBeGreaterThanOrEqual(3);

      const directive = buildSpecialistAccentDirective(id, 'IN', principal.name, 'en-IN');
      expect(directive).toContain(`Your name is ${name}`);
      expect(directive).toContain('VOICE FINGERPRINT:');
      expect(directive).toContain('NEVER use an American accent');
    });

    // Global names swap cleanly for non-IN deals
    expect(resolveSpecialistHumanName('role_6b_network', 'IN', 'Ananya')).toBe('Vikram');
    expect(resolveSpecialistHumanName('role_6b_network', 'US', 'Claire')).toBe('Marcus');
    expect(resolveSpecialistHumanName('role_7_mdc', 'IN', 'Ananya')).toBe('Siddharth');
    expect(resolveSpecialistHumanName('role_7_mdc', 'DE', 'Anna')).toBe('Henrik');
  });

  it('prevents Principal name collision, honors user overrides, and resolves specialists by first name or role', () => {
    // If user named Principal Advisor "Vikram", Network Architect auto-switches to alternate "Sameer"
    expect(resolveSpecialistHumanName('role_6b_network', 'IN', 'Vikram')).toBe('Sameer');

    // User custom override takes highest precedence & is searchable by spoken query
    const customOverrides = {
      role_6b_network: { customName: 'Karan', voiceId: 'Charon', sarvamSpeaker: 'abhilash' },
    };
    expect(resolveSpecialistHumanName('role_6b_network', 'IN', 'Ananya', customOverrides)).toBe('Karan');
    expect(resolveSpecialistAgentIdFromQuery('introduce me to Karan', customOverrides)).toBe('role_6b_network');
    expect(resolveSpecialistSarvamSpeaker('role_6b_network', customOverrides)).toBe('abhilash');

    const roster = formatSpecialistRosterForPrompt('IN', 'Ananya', customOverrides);
    expect(roster).toContain('Karan (Network & Interconnect Architect, WBS-2.3)');
    expect(roster).toContain('Siddharth (MDC, Site Climate & MEP Architect, WBS-3.1)');
  });
});
