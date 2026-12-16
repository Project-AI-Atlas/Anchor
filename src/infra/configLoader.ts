import type { AnchorAppConfig } from '../types/anchorProject';

export interface ConfigValidation {
  config: AnchorAppConfig;
  isConfigured: boolean;
  missingFields: string[];
}

function isPlaceholder(val: string | undefined): boolean {
  return !val || val.trim() === '' || val.startsWith('REPLACE_WITH_');
}

export async function loadAnchorConfig(): Promise<ConfigValidation> {
  const response = await fetch('./anchor-config.json', { cache: 'no-store' });
  if (!response.ok) {
    throw new Error(`Unable to load public/anchor-config.json (HTTP ${response.status})`);
  }

  const config = (await response.json()) as AnchorAppConfig;
  const missingFields: string[] = [];

  if (isPlaceholder(config.auth?.googleClientId)) {
    missingFields.push('auth.googleClientId');
  }
  if (isPlaceholder(config.drive?.catalogFileId)) {
    missingFields.push('drive.catalogFileId');
  }
  if (isPlaceholder(config.drive?.playbooksFolderId)) {
    missingFields.push('drive.playbooksFolderId');
  }
  if (isPlaceholder(config.drive?.dealsFolderId)) {
    missingFields.push('drive.dealsFolderId');
  }

  return {
    config,
    isConfigured: missingFields.length === 0,
    missingFields,
  };
}
