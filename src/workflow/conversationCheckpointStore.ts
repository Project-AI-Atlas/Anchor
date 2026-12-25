import type { SpecialistAgentId } from './pursuitTypes';

export interface ConversationTouchCheckpoint {
  dealId: string;
  updatedAtIso: string;
  lastActiveAgentId: SpecialistAgentId | 'principal';
  lastActiveAgentName: string;
  lastStageId: string;
  lastViewportSummary: string;
  lastUserTopic: string;
  lastAgentTakeaway: string;
  discussedTopics: string[];
  alreadyIntroducedAgents: string[];
}

const CHECKPOINT_STORAGE_PREFIX = 'anchor_conv_checkpoint_v1:';
const EMBEDDED_MARKER = '[LAST_TOUCH_CHECKPOINT]';

export function loadConversationCheckpoint(
  dealId: string,
  cumulativeMemorySummary?: string,
  fallbackTurns?: Array<{ speaker: string; text: string; silent?: boolean }>,
  fallbackCommentary?: Array<{ kind: string; fromActor?: string; toActor?: string; message: string }>
): ConversationTouchCheckpoint | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(`${CHECKPOINT_STORAGE_PREFIX}${dealId}`);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<ConversationTouchCheckpoint>;
        if (parsed && parsed.lastUserTopic) {
          return {
            dealId,
            updatedAtIso: parsed.updatedAtIso || new Date().toISOString(),
            lastActiveAgentId: parsed.lastActiveAgentId || 'principal',
            lastActiveAgentName: parsed.lastActiveAgentName || 'Principal Advisor',
            lastStageId: parsed.lastStageId || 'stage_1_reqs',
            lastViewportSummary: parsed.lastViewportSummary || 'Stage 1 Brief & Reqs',
            lastUserTopic: parsed.lastUserTopic,
            lastAgentTakeaway: parsed.lastAgentTakeaway || '',
            discussedTopics: Array.isArray(parsed.discussedTopics) ? parsed.discussedTopics.slice(-8) : [],
            alreadyIntroducedAgents: Array.isArray(parsed.alreadyIntroducedAgents)
              ? parsed.alreadyIntroducedAgents
              : [],
          };
        }
      }
    }
  } catch {
    // ignore storage read error
  }

  // Fallback: hydrate directly from Deal Workspace JSON (`cumulativeMemorySummary`) if opened on another browser/device!
  if (cumulativeMemorySummary && cumulativeMemorySummary.includes(EMBEDDED_MARKER)) {
    try {
      const idx = cumulativeMemorySummary.indexOf(EMBEDDED_MARKER);
      const jsonPart = cumulativeMemorySummary.slice(idx + EMBEDDED_MARKER.length).trim();
      const parsed = JSON.parse(jsonPart) as Partial<ConversationTouchCheckpoint>;
      if (parsed && parsed.lastUserTopic) {
        return {
          dealId,
          updatedAtIso: parsed.updatedAtIso || new Date().toISOString(),
          lastActiveAgentId: parsed.lastActiveAgentId || 'principal',
          lastActiveAgentName: parsed.lastActiveAgentName || 'Principal Advisor',
          lastStageId: parsed.lastStageId || 'stage_1_reqs',
          lastViewportSummary: parsed.lastViewportSummary || 'Stage 1 Brief & Reqs',
          lastUserTopic: parsed.lastUserTopic,
          lastAgentTakeaway: parsed.lastAgentTakeaway || '',
          discussedTopics: Array.isArray(parsed.discussedTopics) ? parsed.discussedTopics.slice(-8) : [],
          alreadyIntroducedAgents: Array.isArray(parsed.alreadyIntroducedAgents)
            ? parsed.alreadyIntroducedAgents
            : [],
        };
      }
    } catch {
      // ignore malformed embedded summary
    }
  }
  // Fallback 3: Synthesize continuity checkpoint from existing deal transcript/commentary (backward-compatible for older saved deals!)
  const visible = (fallbackTurns || []).filter((t) => !t.silent && t.text && t.text.trim().length > 2);
  const lastUserTurn = [...visible].reverse().find((t) => t.speaker === 'user');
  const lastAgentTurn = [...visible].reverse().find((t) => t.speaker === 'agent');
  const handoffActors = new Set<string>();
  if (visible.length > 0) handoffActors.add('principal');
  (fallbackCommentary || []).forEach((c) => {
    if (c.kind === 'agent_handoff') {
      const to = (c.toActor || '').toLowerCase();
      if (to.includes('wbs-3.1') || to.includes('mdc')) handoffActors.add('role_7_mdc');
      if (to.includes('wbs-2.3') || to.includes('network')) handoffActors.add('role_6b_network');
      if (to.includes('wbs-2.1') || to.includes('compute')) handoffActors.add('role_6a_compute');
      if (to.includes('wbs-2.2') || to.includes('storage')) handoffActors.add('role_5_runtime_storage');
      if (to.includes('wbs-1.2') || to.includes('workload')) handoffActors.add('role_4_workload');
    }
  });
  if (lastUserTurn || lastAgentTurn) {
    return {
      dealId,
      updatedAtIso: new Date().toISOString(),
      lastActiveAgentId: 'principal',
      lastActiveAgentName: 'Principal Advisor',
      lastStageId: 'stage_5_wave_c',
      lastViewportSummary: 'Previous active engineering view',
      lastUserTopic: (lastUserTurn?.text || lastAgentTurn?.text || '').slice(0, 150),
      lastAgentTakeaway: (lastAgentTurn?.text || '').slice(0, 180),
      discussedTopics: visible
        .filter((t) => t.speaker === 'user')
        .slice(-5)
        .map((t) => t.text.slice(0, 100)),
      alreadyIntroducedAgents: Array.from(handoffActors),
    };
  }
  return null;
}

/**
 * Builds a strict anti-preamble specialist rejoin prompt grounded in the deal's last-touch checkpoint.
 */
export function buildSpecialistContinuationPrompt(params: {
  humanName: string;
  roleTitle: string;
  wbsCode: string;
  alreadyMet: boolean;
  checkpoint: ConversationTouchCheckpoint | null;
  briefNote?: string;
  principalName: string;
  telemetryDigest: string;
}): string {
  const { humanName, roleTitle, wbsCode, alreadyMet, checkpoint, briefNote, principalName, telemetryDigest } = params;
  const cpLine = checkpoint
    ? `Last point discussed: "${checkpoint.lastUserTopic}" on screen "${checkpoint.lastViewportSummary}"${checkpoint.lastAgentTakeaway ? ` (Prior takeaway: "${checkpoint.lastAgentTakeaway.slice(0, 120)}")` : ''}.`
    : '';

  if (alreadyMet || checkpoint) {
    return `[SYSTEM CONTINUATION — SPEAK IMMEDIATELY AS ${humanName.toUpperCase()} (${roleTitle})]: STRICT ANTI-PREAMBLE RULE: Do NOT introduce yourself ("Hi, I'm ${humanName}...") and do NOT restart an overview or summary of the whole ${roleTitle} design. ${cpLine} ${briefNote?.trim() ? `Current handoff cue from ${principalName}: "${briefNote.trim()}". ` : ''}Pick up straight from where we left off in 1-2 natural sentences — briefly mention the last discussion point and ask: "Last we left off here — would you like to continue on that, or did you have another specific question (like UPS, water loop, VESDA/IBMS, or container floor)?" Whenever the user asks for a subsystem, ALWAYS call focus_engineering_view and get_mdc_engineering_specs immediately. Telemetry: ${telemetryDigest}`;
  }
  return `[SYSTEM HANDOFF — SPEAK IMMEDIATELY AS ${humanName.toUpperCase()}]: ${principalName} just handed the floor to you (${humanName}, ${roleTitle}, ${wbsCode}). ${briefNote?.trim() ? `Focus: "${briefNote.trim()}". ` : ''}Give a brief 1-sentence hello by first name (no long design monologue) and ask which specific detail or diagram they want to inspect first (SLD/UPS, Water Loop, Container Under-Floor, VESDA/IBMS, or 3D Walkthrough). Telemetry: ${telemetryDigest}`;
}

export function saveConversationCheckpoint(
  dealId: string,
  checkpoint: ConversationTouchCheckpoint
): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(
        `${CHECKPOINT_STORAGE_PREFIX}${dealId}`,
        JSON.stringify(checkpoint)
      );
    }
  } catch {
    // ignore quota error
  }
}

export function updateConversationCheckpointTurn(params: {
  dealId: string;
  existing: ConversationTouchCheckpoint | null;
  activeAgentId: SpecialistAgentId | 'principal';
  activeAgentName: string;
  stageId: string;
  viewportSummary: string;
  userTopic?: string;
  agentTakeaway?: string;
}): ConversationTouchCheckpoint {
  const prev = params.existing;
  const cleanUser = (params.userTopic || '').replace(/\s+/g, ' ').trim().slice(0, 150);
  const cleanAgent = (params.agentTakeaway || '').replace(/\s+/g, ' ').trim().slice(0, 180);

  const prevTopics = prev?.discussedTopics || [];
  const nextTopics = cleanUser
    ? [...prevTopics.filter((t) => t.toLowerCase() !== cleanUser.toLowerCase()), cleanUser].slice(-8)
    : prevTopics;

  const introSet = new Set<string>(prev?.alreadyIntroducedAgents || []);
  introSet.add(params.activeAgentId);

  const next: ConversationTouchCheckpoint = {
    dealId: params.dealId,
    updatedAtIso: new Date().toISOString(),
    lastActiveAgentId: params.activeAgentId,
    lastActiveAgentName: params.activeAgentName,
    lastStageId: params.stageId,
    lastViewportSummary: params.viewportSummary || prev?.lastViewportSummary || 'Stage 1 Brief & Reqs',
    lastUserTopic: cleanUser || prev?.lastUserTopic || 'Initial architecture discovery',
    lastAgentTakeaway: cleanAgent || prev?.lastAgentTakeaway || '',
    discussedTopics: nextTopics,
    alreadyIntroducedAgents: Array.from(introSet),
  };

  saveConversationCheckpoint(params.dealId, next);
  return next;
}

/**
 * Serializes the checkpoint neatly onto `workspace.cumulativeMemorySummary` so it is
 * automatically preserved inside IndexedDB, Google Drive Vault JSON, and `.pursuit.json` exports!
 */
export function serializeCheckpointIntoSummary(
  baseSummary: string,
  checkpoint: ConversationTouchCheckpoint
): string {
  const cleanBase = baseSummary.includes(EMBEDDED_MARKER)
    ? baseSummary.slice(0, baseSummary.indexOf(EMBEDDED_MARKER)).trim()
    : baseSummary.trim();
  return `${cleanBase}\n${EMBEDDED_MARKER} ${JSON.stringify(checkpoint)}`.trim();
}

/**
 * Builds the natural resumption prompt when reconnecting live voice on an existing deal:
 * Prevents robotic re-introductions and instructs the agent to ask:
 * "Last we left off on <point>, would you like to continue there or did you have another question in mind?"
 */
export function buildSessionResumePromptFromCheckpoint(params: {
  checkpoint: ConversationTouchCheckpoint;
  activeAgentName: string;
}): string {
  const { checkpoint, activeAgentName } = params;
  const recentTrail =
    checkpoint.discussedTopics.length > 1
      ? ` Recent topics covered: ${checkpoint.discussedTopics.slice(-4).join(' → ')}.`
      : '';
  return `[SYSTEM SESSION CONTINUITY — RESUME FROM LAST-TOUCH CHECKPOINT AS ${activeAgentName.toUpperCase()}]: You are resuming an existing deal discussion with the architect — do NOT re-introduce yourself from scratch and do NOT give a generic onboarding speech. Warmly welcome them back in 1-2 crisp, natural sentences citing where we last left off (Screen: "${checkpoint.lastViewportSummary}", Last point discussed: "${checkpoint.lastUserTopic}"${checkpoint.lastAgentTakeaway ? ` — ${checkpoint.lastAgentTakeaway.slice(0, 100)}` : ''}), and ask naturally: "Last we left off here — would you like to continue from this point, or did you have another question in mind?"${recentTrail}`;
}
