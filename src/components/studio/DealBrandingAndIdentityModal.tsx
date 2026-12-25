import React, { useEffect, useState } from 'react';
import {
  readLogoFileAsDataUrl,
  type DealBrandingAndIdentity,
} from '../../workflow/dealBrandingAndRosterStore';

export interface DealBrandingAndIdentityModalProps {
  isOpen: boolean;
  branding: DealBrandingAndIdentity;
  onSaveBranding: (next: DealBrandingAndIdentity) => void;
  onOpenSpecialistRoster: () => void;
  onClose: () => void;
}

export const DealBrandingAndIdentityModal: React.FC<DealBrandingAndIdentityModalProps> = ({
  isOpen,
  branding,
  onSaveBranding,
  onOpenSpecialistRoster,
  onClose,
}) => {
  const [draft, setDraft] = useState<DealBrandingAndIdentity>(branding);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setDraft(branding);
      setErrorMsg(null);
    }
  }, [isOpen, branding]);

  if (!isOpen) return null;

  const handleUpload = async (slot: 'our' | 'client', file: File | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    try {
      const dataUrl = await readLogoFileAsDataUrl(file);
      setDraft((prev) =>
        slot === 'our' ? { ...prev, ourLogoDataUrl: dataUrl } : { ...prev, clientLogoDataUrl: dataUrl }
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not read logo file.');
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 110,
        background: 'rgba(15, 23, 42, 0.45)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
    >
      <div
        style={{
          width: 'min(740px, 100%)',
          maxHeight: '90vh',
          overflowY: 'auto',
          background: '#FFFFFF',
          borderRadius: 14,
          border: '1px solid var(--anvaya-border)',
          boxShadow: '0 16px 42px rgba(0,0,0,0.2)',
          padding: 16,
          display: 'grid',
          gap: 14,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <div>
            <strong style={{ fontSize: 15 }}>
              🏷 Deal Logos, Engineering Title Block &amp; All-Agent Identity
            </strong>
            <div style={{ fontSize: 11.4, opacity: 0.78, marginTop: 2 }}>
              Automatically stamps all 4K CAD blueprint exports (PNG/SVG) and Phase B5 CoS Living Solution Documents (.docx / PDF / .pptx).
            </div>
          </div>
          <button type="button" className="shell-btn" style={{ padding: '4px 10px' }} onClick={onClose}>
            ✕
          </button>
        </div>

        {errorMsg && (
          <div style={{ padding: '7px 10px', borderRadius: 8, background: '#FEF2F2', border: '1px solid #FCA5A5', color: '#991B1B', fontSize: 11.4 }}>
            {errorMsg}
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 10 }}>
          <div style={{ padding: 10, borderRadius: 10, background: '#FAF8F3', border: '1px solid var(--anvaya-border)', display: 'grid', gap: 8 }}>
            <strong style={{ fontSize: 12.4 }}>Our Corporate Logo (Reused Across Deals)</strong>
            <div style={{ height: 56, borderRadius: 8, background: '#FFFFFF', border: '1px dashed #CBD5E1', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 6 }}>
              {draft.ourLogoDataUrl ? (
                <img src={draft.ourLogoDataUrl} alt="Our Logo" style={{ maxHeight: 44, maxWidth: '100%', objectFit: 'contain' }} />
              ) : (
                <span className="mono-tag" style={{ fontSize: 10.5, opacity: 0.65 }}>No corporate logo uploaded yet</span>
              )}
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <label className="shell-btn primary" style={{ padding: '4px 10px', fontSize: 10.8, cursor: 'pointer' }}>
                ⬆ Upload Our Logo
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/svg+xml"
                  style={{ display: 'none' }}
                  onChange={(e) => void handleUpload('our', e.target.files?.[0])}
                />
              </label>
              {draft.ourLogoDataUrl && (
                <button
                  type="button"
                  className="shell-btn"
                  style={{ padding: '4px 8px', fontSize: 10.5 }}
                  onClick={() => setDraft((p) => ({ ...p, ourLogoDataUrl: undefined }))}
                >
                  Clear
                </button>
              )}
            </div>
            <label className="intake-field">
              <span>Our Organization Display Name</span>
              <input
                className="shell-input"
                value={draft.ourCompanyName}
                onChange={(e) => setDraft((p) => ({ ...p, ourCompanyName: e.target.value }))}
              />
            </label>
          </div>

          <div style={{ padding: 10, borderRadius: 10, background: '#FAF8F3', border: '1px solid var(--anvaya-border)', display: 'grid', gap: 8 }}>
            <strong style={{ fontSize: 12.4 }}>Client Logo (Saved Per Deal)</strong>
            <div style={{ height: 56, borderRadius: 8, background: '#FFFFFF', border: '1px dashed #CBD5E1', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 6 }}>
              {draft.clientLogoDataUrl ? (
                <img src={draft.clientLogoDataUrl} alt="Client Logo" style={{ maxHeight: 44, maxWidth: '100%', objectFit: 'contain' }} />
              ) : (
                <span className="mono-tag" style={{ fontSize: 10.5, opacity: 0.65 }}>No client logo uploaded for this deal</span>
              )}
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <label className="shell-btn accent" style={{ padding: '4px 10px', fontSize: 10.8, cursor: 'pointer' }}>
                ⬆ Upload Client Logo
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/svg+xml"
                  style={{ display: 'none' }}
                  onChange={(e) => void handleUpload('client', e.target.files?.[0])}
                />
              </label>
              {draft.clientLogoDataUrl && (
                <button
                  type="button"
                  className="shell-btn"
                  style={{ padding: '4px 8px', fontSize: 10.5 }}
                  onClick={() => setDraft((p) => ({ ...p, clientLogoDataUrl: undefined }))}
                >
                  Clear
                </button>
              )}
            </div>
            <label className="intake-field">
              <span>Client / Project Display Name</span>
              <input
                className="shell-input"
                value={draft.clientDisplayName}
                onChange={(e) => setDraft((p) => ({ ...p, clientDisplayName: e.target.value }))}
              />
            </label>
          </div>
        </div>

        <div style={{ padding: 10, borderRadius: 10, background: '#F8FAFC', border: '1px solid #CBD5E1', display: 'grid', gap: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <strong style={{ fontSize: 12.4 }}>Executive Agent Names (All Agents Editable)</strong>
            <button
              type="button"
              className="shell-btn"
              style={{ padding: '3px 9px', fontSize: 10.8 }}
              onClick={() => {
                onSaveBranding(draft);
                onClose();
                onOpenSpecialistRoster();
              }}
            >
              👥 Edit All 11 Specialist Names →
            </button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8 }}>
            <label className="intake-field">
              <span>Principal Advisor Name</span>
              <input
                className="shell-input"
                value={draft.principalAdvisorNameOverride}
                onChange={(e) => setDraft((p) => ({ ...p, principalAdvisorNameOverride: e.target.value }))}
              />
            </label>
            <label className="intake-field">
              <span>Chief of Staff (CoS) Name</span>
              <input
                className="shell-input"
                value={draft.cosAgentNameOverride}
                onChange={(e) => setDraft((p) => ({ ...p, cosAgentNameOverride: e.target.value }))}
              />
            </label>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 8 }}>
          <label className="intake-field">
            <span>RFP / Reference Number</span>
            <input
              className="shell-input"
              value={draft.rfpRefNumber}
              onChange={(e) => setDraft((p) => ({ ...p, rfpRefNumber: e.target.value }))}
            />
          </label>
          <label className="intake-field">
            <span>Prepared By / Author</span>
            <input
              className="shell-input"
              value={draft.preparedByAuthor}
              onChange={(e) => setDraft((p) => ({ ...p, preparedByAuthor: e.target.value }))}
            />
          </label>
          <label className="intake-field">
            <span>Document / Drawing Version</span>
            <input
              className="shell-input"
              value={draft.documentVersion}
              onChange={(e) => setDraft((p) => ({ ...p, documentVersion: e.target.value }))}
            />
          </label>
          <label className="intake-field">
            <span>Confidentiality Stamp</span>
            <input
              className="shell-input"
              value={draft.confidentialityStamp}
              onChange={(e) => setDraft((p) => ({ ...p, confidentialityStamp: e.target.value }))}
            />
          </label>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, paddingTop: 4, borderTop: '1px solid var(--anvaya-border)' }}>
          <button type="button" className="shell-btn" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="shell-btn primary"
            style={{ fontWeight: 700 }}
            onClick={() => {
              onSaveBranding(draft);
              onClose();
            }}
          >
            ✓ Save Branding &amp; Identity
          </button>
        </div>
      </div>
    </div>
  );
};
