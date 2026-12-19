import type {
  AnchorProject,
  DriveDealSummary,
  MasterCatalog,
  PlaybookFile,
} from '../types/anchorProject';

const DRIVE_API = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3';

async function handleDriveError(res: Response, label: string): Promise<never> {
  if (res.status === 403) {
    throw new Error(
      `Access denied (403) reading ${label}. Verify this Google account has Drive ACL permission and that "Viewers can download" is enabled on the folder.`
    );
  }
  if (res.status === 404) {
    throw new Error(
      `Not found (404) for ${label}. Verify the File/Folder ID in public/anchor-config.json.`
    );
  }
  const text = await res.text().catch(() => '');
  throw new Error(`Drive API error (${res.status}) on ${label}: ${text.slice(0, 180)}`);
}

export async function fetchRestrictedCatalog(
  accessToken: string,
  catalogFileId: string
): Promise<MasterCatalog> {
  const res = await fetch(
    `${DRIVE_API}/files/${encodeURIComponent(catalogFileId)}?alt=media`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.ok) {
    await handleDriveError(res, 'Master Catalog');
  }
  const data = (await res.json()) as MasterCatalog;
  if (!data?.meta?.catalogVersion || !Array.isArray(data.compute)) {
    throw new Error('Master Catalog JSON loaded, but schema does not match Project AI-Atlas v2.');
  }
  return data;
}

export async function fetchRestrictedPlaybooks(
  accessToken: string,
  playbooksFolderId: string
): Promise<PlaybookFile[]> {
  const query = encodeURIComponent(
    `'${playbooksFolderId}' in parents and trashed = false and name contains '.md'`
  );
  const listRes = await fetch(
    `${DRIVE_API}/files?q=${query}&fields=files(id,name)&orderBy=name`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!listRes.ok) {
    await handleDriveError(listRes, 'Playbooks Folder');
  }

  const listJson = (await listRes.json()) as {
    files?: Array<{ id: string; name: string }>;
  };
  const files = listJson.files ?? [];

  const loaded = await Promise.all(
    files.map(async (f) => {
      const contentRes = await fetch(
        `${DRIVE_API}/files/${encodeURIComponent(f.id)}?alt=media`,
        {
          headers: { Authorization: `Bearer ${accessToken}` },
        }
      );
      if (!contentRes.ok) {
        await handleDriveError(contentRes, `Playbook ${f.name}`);
      }
      const content = await contentRes.text();
      return { id: f.id, name: f.name, content };
    })
  );

  return loaded;
}

export async function listDealsInVault(
  accessToken: string,
  dealsFolderId: string
): Promise<DriveDealSummary[]> {
  const query = encodeURIComponent(
    `'${dealsFolderId}' in parents and trashed = false and (name contains '.anchor.json' or name contains '.atlas.json')`
  );
  const res = await fetch(
    `${DRIVE_API}/files?q=${query}&fields=files(id,name,modifiedTime)&orderBy=modifiedTime desc`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.ok) {
    await handleDriveError(res, 'Deals Folder');
  }
  const json = (await res.json()) as {
    files?: Array<{ id: string; name: string; modifiedTime: string }>;
  };

  return (json.files ?? []).map((f) => ({
    fileId: f.id,
    name: f.name,
    modifiedTime: f.modifiedTime,
  }));
}

export async function loadDealFromVault(
  accessToken: string,
  fileId: string
): Promise<AnchorProject> {
  const res = await fetch(
    `${DRIVE_API}/files/${encodeURIComponent(fileId)}?alt=media`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.ok) {
    await handleDriveError(res, 'Deal File');
  }
  return (await res.json()) as AnchorProject;
}

export async function saveDealToVault(
  accessToken: string,
  dealsFolderId: string,
  deal: AnchorProject,
  existingFileId?: string,
  snapshotLabel?: string
): Promise<{ fileId: string; fileName: string }> {
  const safeClient =
    deal.meta.clientName
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'Draft_Baseline';
  const dateTag = deal.meta.createdAt.slice(0, 10);
  const safeSnap = snapshotLabel
    ? '_' +
      snapshotLabel
        .replace(/[^a-zA-Z0-9_-]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 36)
    : '';
  const fileName = `${safeClient}${safeSnap}_${dateTag}.anchor.json`;

  const updatedDeal: AnchorProject = {
    ...deal,
    meta: {
      ...deal.meta,
      updatedAt: new Date().toISOString(),
    },
  };

  const boundary = 'anchor_multipart_boundary_2026';
  const metadata =
    existingFileId && !snapshotLabel
      ? { name: fileName, mimeType: 'application/json' }
      : { name: fileName, mimeType: 'application/json', parents: [dealsFolderId] };

  const body = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(metadata),
    `--${boundary}`,
    'Content-Type: application/json',
    '',
    JSON.stringify(updatedDeal, null, 2),
    `--${boundary}--`,
  ].join('\r\n');

  const isPatch = Boolean(existingFileId && !snapshotLabel);
  const endpoint = isPatch
    ? `${DRIVE_UPLOAD_API}/files/${encodeURIComponent(existingFileId!)}?uploadType=multipart`
    : `${DRIVE_UPLOAD_API}/files?uploadType=multipart`;

  const res = await fetch(endpoint, {
    method: isPatch ? 'PATCH' : 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body,
  });

  if (!res.ok) {
    await handleDriveError(res, 'Save Deal');
  }

  const saved = (await res.json()) as { id: string; name: string };
  return { fileId: saved.id, fileName: saved.name };
}

export async function trashDealInVault(
  accessToken: string,
  fileId: string
): Promise<void> {
  const res = await fetch(`${DRIVE_API}/files/${encodeURIComponent(fileId)}`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ trashed: true }),
  });
  if (!res.ok) {
    await handleDriveError(res, 'Trash Deal Iteration');
  }
}

export async function saveRestrictedCatalogToDrive(
  accessToken: string,
  catalogFileId: string,
  catalog: MasterCatalog
): Promise<void> {
  const updated: MasterCatalog = {
    ...catalog,
    meta: {
      ...catalog.meta,
      effectiveDate: new Date().toISOString().slice(0, 10),
    },
  };
  const res = await fetch(
    `${DRIVE_UPLOAD_API}/files/${encodeURIComponent(catalogFileId)}?uploadType=media`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json; charset=UTF-8',
      },
      body: JSON.stringify(updated, null, 2),
    }
  );
  if (!res.ok) {
    await handleDriveError(res, 'Save Master Catalog');
  }
}
