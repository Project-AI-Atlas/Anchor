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
  cumulativeMemorySummary?: string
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
  return null;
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
