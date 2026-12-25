export interface DealBrandingAndIdentity {
  /** Corporate ("Our") logo data URL (PNG/JPG/SVG). Auto-hydrated from BrandLogoVault if saved. */
  ourLogoDataUrl?: string;
  ourCompanyName: string;
  /** Per-deal Client logo data URL (PNG/JPG/SVG). */
  clientLogoDataUrl?: string;
  clientDisplayName: string;
  /** Engineering Title Block & Living Solution Document metadata */
  rfpRefNumber: string;
  preparedByAuthor: string;
  confidentialityStamp: string;
  documentVersion: string;
  /** Editable names for Principal Advisor & Chief of Staff (CoS) alongside the 11 specialists */
  principalAdvisorNameOverride: string;
  cosAgentNameOverride: string;
}

const DEAL_BRANDING_PREFIX = 'anchor_deal_branding_v1:';
const GLOBAL_OUR_LOGO_KEY = 'anchor_global_our_logo_v1';
const GLOBAL_EXEC_AGENTS_KEY = 'anchor_exec_agent_names_v1';

export function discoverStoredCorporateLogoDataUrl(): string | undefined {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return undefined;
    const direct = window.localStorage.getItem(GLOBAL_OUR_LOGO_KEY);
    if (direct && direct.startsWith('data:image/')) return direct;

    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (!k) continue;
      if (k.toLowerCase().includes('brand') && k.toLowerCase().includes('logo')) {
        const raw = window.localStorage.getItem(k);
        if (!raw) continue;
        if (raw.startsWith('data:image/')) return raw;
        try {
          const parsed = JSON.parse(raw) as Record<string, { dataUrl?: string } | string>;
          const corp = parsed?.corporate;
          if (typeof corp === 'object' && corp?.dataUrl && corp.dataUrl.startsWith('data:image/')) {
            return corp.dataUrl;
          }
          if (typeof corp === 'string' && corp.startsWith('data:image/')) {
            return corp;
          }
        } catch {
          // ignore non-JSON
        }
      }
    }
  } catch {
    // ignore storage access errors
  }
  return undefined;
}

export function createDefaultDealBranding(params: {
  clientName?: string;
  principalAdvisorName?: string;
}): DealBrandingAndIdentity {
  let savedExec: { principal?: string; cos?: string; company?: string; author?: string } = {};
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(GLOBAL_EXEC_AGENTS_KEY);
      if (raw) savedExec = JSON.parse(raw);
    }
  } catch {
    // ignore
  }

  return {
    ourLogoDataUrl: discoverStoredCorporateLogoDataUrl(),
    ourCompanyName: savedExec.company || 'Anchor Systems Architecture',
    clientLogoDataUrl: undefined,
    clientDisplayName: params.clientName?.trim() || 'Client AI Factory',
    rfpRefNumber: 'RFP-AI-2026-01',
    preparedByAuthor: savedExec.author || 'Principal Solutions Architecture',
    confidentialityStamp: 'CONFIDENTIAL — CLIENT REVIEW',
    documentVersion: 'v0.1',
    principalAdvisorNameOverride: savedExec.principal || params.principalAdvisorName || 'Maitreyi',
    cosAgentNameOverride: savedExec.cos || 'Ananya',
  };
}

export function loadDealBrandingAndIdentity(
  branchId: string,
  defaults: { clientName?: string; principalAdvisorName?: string }
): DealBrandingAndIdentity {
  const base = createDefaultDealBranding(defaults);
  try {
    if (typeof window === 'undefined' || !window.localStorage) return base;
    const raw = window.localStorage.getItem(`${DEAL_BRANDING_PREFIX}${branchId}`);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<DealBrandingAndIdentity>;
    return {
      ...base,
      ...parsed,
      ourLogoDataUrl: parsed.ourLogoDataUrl || base.ourLogoDataUrl,
      clientDisplayName: parsed.clientDisplayName || base.clientDisplayName,
      principalAdvisorNameOverride:
        parsed.principalAdvisorNameOverride?.trim() || base.principalAdvisorNameOverride,
      cosAgentNameOverride: parsed.cosAgentNameOverride?.trim() || base.cosAgentNameOverride,
    };
  } catch {
    return base;
  }
}

export function saveDealBrandingAndIdentity(
  branchId: string,
  branding: DealBrandingAndIdentity
): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(`${DEAL_BRANDING_PREFIX}${branchId}`, JSON.stringify(branding));
    if (branding.ourLogoDataUrl && branding.ourLogoDataUrl.startsWith('data:image/')) {
      window.localStorage.setItem(GLOBAL_OUR_LOGO_KEY, branding.ourLogoDataUrl);
    } else if (!branding.ourLogoDataUrl) {
      window.localStorage.removeItem(GLOBAL_OUR_LOGO_KEY);
    }
    window.localStorage.setItem(
      GLOBAL_EXEC_AGENTS_KEY,
      JSON.stringify({
        principal: branding.principalAdvisorNameOverride,
        cos: branding.cosAgentNameOverride,
        company: branding.ourCompanyName,
        author: branding.preparedByAuthor,
      })
    );
  } catch {
    // ignore quota errors
  }
}

export function readLogoFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (file.size > 2 * 1024 * 1024) {
      reject(new Error('Logo file exceeds 2 MB limit. Please upload a compact PNG, JPG, or SVG.'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.startsWith('data:image/')) {
        resolve(reader.result);
      } else {
        reject(new Error('Unsupported logo format. Please upload PNG, JPG, or SVG.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read logo file.'));
    reader.readAsDataURL(file);
  });
}
