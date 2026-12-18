import React, { useState } from 'react';
import {
  GEO_LOCALE_PROFILES,
  SARVAM_BULBUL_SPEAKERS,
  type DealAdvisorProfileConfig,
  type GeoCountryCode,
  type GeoLocaleProfile,
  type LanguageRegisterMode,
  type VoiceEngineChoice,
} from '../platform/locale/geoVoiceLocale';
import type { AgentPersonaConfig } from '../platform/personas/agentPersonas';

export interface AdvisorConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  advisorCfg: DealAdvisorProfileConfig;
  activeGeo: GeoLocaleProfile;
  persona: AgentPersonaConfig;
  siteCity: string;
  onUpdateProfile: (patch: Partial<DealAdvisorProfileConfig>) => void;
}

export const AdvisorConfigModal: React.FC<AdvisorConfigModalProps> = ({
  isOpen,
  onClose,
  advisorCfg,
  activeGeo,
  persona,
  siteCity,
  onUpdateProfile,
}) => {
  const [nameDraft, setNameDraft] = useState<string>(advisorCfg.customName);

  if (!isOpen) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card-md" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <div>
            <h3 className="editorial-title" style={{ fontSize: 23 }}>
              Deal Co-Architect &amp; Multilingual Room
            </h3>
            <div className="mono-tag" style={{ opacity: 0.78, marginTop: 2 }}>
              Saved per deal &middot; Active Site: {siteCity} ({activeGeo.shortTag})
            </div>
          </div>
          <button type="button" className="shell-btn primary" onClick={onClose}>
            Done
          </button>
        </div>

        {/* 1. Deal Country / Locale Selector */}
        <div className="card-calm" style={{ marginBottom: 0, display: 'grid', gap: 8 }}>
          <strong style={{ fontSize: 13 }}>1. Deal Country &amp; Regional Accent Profile</strong>
          <select
            className="shell-input"
            value={advisorCfg.countryAutoFromCity ? 'AUTO' : advisorCfg.countryCode}
            onChange={(e) => {
              const val = e.target.value;
              if (val === 'AUTO') {
                onUpdateProfile({
                  countryAutoFromCity: true,
                  customNamePinned: false,
                });
              } else {
                const code = val as GeoCountryCode;
                const lead = GEO_LOCALE_PROFILES[code].regionalPersonas[0];
                setNameDraft(lead.name);
                onUpdateProfile({
                  countryAutoFromCity: false,
                  countryCode: code,
                  presetId: lead.id,
                  customName: lead.name,
                  customNamePinned: false,
                  gender: lead.gender,
                  voiceId: lead.voiceId,
                  sarvamSpeaker:
                    lead.defaultSarvamSpeaker || (lead.gender === 'female' ? 'anushka' : 'manan'),
                });
              }
            }}
          >
            <option value="AUTO">Auto from Deal City ({activeGeo.shortLabel})</option>
            {(Object.keys(GEO_LOCALE_PROFILES) as GeoCountryCode[]).map((code) => (
              <option key={code} value={code}>
                {GEO_LOCALE_PROFILES[code].label}
              </option>
            ))}
          </select>
          <div className="mono-tag" style={{ fontSize: 10.5, opacity: 0.8 }}>
            Switching country updates the entire advisor roster, accent prosody, and number/currency diction automatically.
          </div>
        </div>

        {/* 2. Full Regional Persona Team (All Wired to Regional Voice & Diction!) */}
        <div className="card-calm" style={{ marginBottom: 0, display: 'grid', gap: 8 }}>
          <strong style={{ fontSize: 13 }}>
            2. {activeGeo.shortLabel} Co-Architect Roster (All Wired to {activeGeo.shortTag})
          </strong>
          <div className="form-grid-2">
            {activeGeo.regionalPersonas.map((rp) => {
              const isSelected = advisorCfg.presetId === rp.id;
              return (
                <button
                  key={rp.id}
                  type="button"
                  onClick={() => {
                    setNameDraft(rp.name);
                    onUpdateProfile({
                      presetId: rp.id,
                      customName: rp.name,
                      customNamePinned: false,
                      gender: rp.gender,
                      voiceId: rp.voiceId,
                      sarvamSpeaker:
                        rp.defaultSarvamSpeaker || (rp.gender === 'female' ? 'anushka' : 'manan'),
                    });
                  }}
                  style={{
                    padding: '9px 11px',
                    borderRadius: 8,
                    border: `2px solid ${
                      isSelected ? 'var(--anvaya-accent)' : 'var(--anvaya-border)'
                    }`,
                    background: 'var(--anvaya-surface)',
                    color: 'var(--anvaya-ink)',
                    textAlign: 'left',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong>{rp.name}</strong>
                    <span className="mono-tag" style={{ fontSize: 9.5 }}>
                      {rp.gender === 'female' ? 'F' : 'M'} &middot; {rp.voiceId}
                    </span>
                  </div>
                  <div style={{ fontSize: 11.5, opacity: 0.82, marginTop: 3 }}>{rp.title}</div>
                </button>
              );
            })}
          </div>

          {/* Optional Custom Deal-Pinned Name */}
          <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 4, flexWrap: 'wrap' }}>
            <input
              className="shell-input"
              style={{ flex: 1, minWidth: 160 }}
              value={nameDraft}
              placeholder="Or pin a custom advisor name for this deal..."
              onChange={(e) => setNameDraft(e.target.value)}
            />
            <button
              type="button"
              className="shell-btn"
              onClick={() => {
                if (nameDraft.trim()) {
                  onUpdateProfile({
                    customName: nameDraft.trim(),
                    customNamePinned: true,
                  });
                }
              }}
            >
              Pin Custom Name
            </button>
            {advisorCfg.customNamePinned && (
              <button
                type="button"
                className="shell-btn"
                onClick={() => {
                  const lead =
                    activeGeo.regionalPersonas.find((p) => p.id === advisorCfg.presetId) ||
                    activeGeo.regionalPersonas[0];
                  setNameDraft(lead.name);
                  onUpdateProfile({
                    customName: lead.name,
                    customNamePinned: false,
                  });
                }}
              >
                Reset to Preset
              </button>
            )}
          </div>
        </div>

        {/* 3. Multilingual Room Autodetection & Register */}
        <div className="card-calm" style={{ marginBottom: 0, display: 'grid', gap: 10 }}>
          <strong style={{ fontSize: 13 }}>3. Multilingual Room &amp; Spoken Register</strong>

          <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 12.5, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={advisorCfg.multilingualRoomAutoDetect}
              onChange={(e) =>
                onUpdateProfile({ multilingualRoomAutoDetect: e.target.checked })
              }
              style={{ marginTop: 3 }}
            />
            <span>
              <strong>Multilingual Room Autodetect &amp; English Transcript Capture</strong>
              <div style={{ fontSize: 11.5, opacity: 0.82, marginTop: 2 }}>
                Autodetects when someone in the room speaks another language (Hindi, Tamil, Marathi, Bengali, Assamese, French, German, Spanish, Japanese, etc.), pauses and greets them back in their language, and logs their thoughts below in clean English.
              </div>
            </span>
          </label>

          <div className="form-grid-2">
            <label style={{ display: 'grid', gap: 3, fontSize: 12 }}>
              <strong>Primary Deal Register</strong>
              <select
                className="shell-input"
                value={advisorCfg.languageMode}
                onChange={(e) =>
                  onUpdateProfile({
                    languageMode: e.target.value as LanguageRegisterMode,
                  })
                }
              >
                <option value="regional_english">
                  Regional Executive English ({activeGeo.englishBcp47})
                </option>
                {activeGeo.supportsHinglish && (
                  <option value="hinglish_codemix">
                    Hinglish Boardroom Code-Mix (English + Hindi)
                  </option>
                )}
                <option value="native_local">
                  Native Language ({activeGeo.nativeLanguageLabel})
                </option>
              </select>
            </label>

            {activeGeo.supportsSarvamBulbul && (
              <label style={{ display: 'grid', gap: 3, fontSize: 12 }}>
                <strong>Voice Synthesis Engine</strong>
                <select
                  className="shell-input"
                  value={advisorCfg.voiceEngine}
                  disabled={advisorCfg.multilingualRoomAutoDetect}
                  onChange={(e) =>
                    onUpdateProfile({
                      voiceEngine: e.target.value as VoiceEngineChoice,
                    })
                  }
                >
                  <option value="gemini_live">
                    Gemini Live Native ({activeGeo.englishBcp47} · {persona.voiceId})
                  </option>
                  <option value="sarvam_bulbul">
                    Sarvam Bulbul Indian Studio (Turn off Multilingual Room to lock India-only TTS)
                  </option>
                </select>
              </label>
            )}
          </div>

          {activeGeo.supportsSarvamBulbul &&
            !advisorCfg.multilingualRoomAutoDetect &&
            advisorCfg.voiceEngine === 'sarvam_bulbul' && (
              <label style={{ display: 'grid', gap: 3, fontSize: 12 }}>
                <strong>Sarvam Bulbul Speaker</strong>
                <select
                  className="shell-input"
                  value={advisorCfg.sarvamSpeaker}
                  onChange={(e) => onUpdateProfile({ sarvamSpeaker: e.target.value })}
                >
                  {SARVAM_BULBUL_SPEAKERS.map((sp) => (
                    <option key={sp.id} value={sp.id}>
                      {sp.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
        </div>
      </div>
    </div>
  );
};
