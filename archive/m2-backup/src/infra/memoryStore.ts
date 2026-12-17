import type { MasterCatalog, PlaybookFile } from '../types/anchorProject';

/**
 * Runtime-only vault memory.
 * Confidential catalog pricing and internal playbooks are NEVER written to
 * localStorage or unencrypted browser caches, and are wiped on logout.
 */
interface VaultMemory {
  accessToken: string | null;
  catalog: MasterCatalog | null;
  playbooks: PlaybookFile[];
}

const state: VaultMemory = {
  accessToken: null,
  catalog: null,
  playbooks: [],
};

export function setVaultAccessToken(token: string | null): void {
  state.accessToken = token;
}

export function getVaultAccessToken(): string | null {
  return state.accessToken;
}

export function setVaultCatalog(catalog: MasterCatalog | null): void {
  state.catalog = catalog;
}

export function getVaultCatalog(): MasterCatalog | null {
  return state.catalog;
}

export function setVaultPlaybooks(playbooks: PlaybookFile[]): void {
  state.playbooks = playbooks;
}

export function getVaultPlaybooks(): PlaybookFile[] {
  return state.playbooks;
}

export function clearVaultMemory(): void {
  state.accessToken = null;
  state.catalog = null;
  state.playbooks = [];
}
