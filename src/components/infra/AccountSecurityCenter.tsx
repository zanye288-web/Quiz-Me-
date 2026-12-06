import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  KeyRound,
  Smartphone,
  Laptop,
  LifeBuoy,
  AlertTriangle,
  History,
  CheckCircle2,
  Trash2,
  RefreshCw,
  Copy,
  Lock,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { infrastructureService } from '../../services/infrastructureService';
import type {
  ActiveSession,
  AuditLogEntry,
  MfaStatusView,
  PasskeyCredential,
  SuspiciousAlert,
  TrustedDevice,
} from '../../domain/sharedModels';

export const AccountSecurityCenter: React.FC = () => {
  const { user, isGuestMode } = useAuth();
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [mfaStatus, setMfaStatus] = useState<MfaStatusView>({
    enabled: false,
    remainingRecoveryCodes: 0,
    recoveryEmail: null,
  });
  const [mfaSetupSecret, setMfaSetupSecret] = useState<{
    secret: string;
    otpauthUri: string;
    recoveryCodes: string[];
  } | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [passkeys, setPasskeys] = useState<PasskeyCredential[]>([]);
  const [passkeyName, setPasskeyName] = useState('My Laptop Passkey');
  const [sessions, setSessions] = useState<ActiveSession[]>([]);
  const [devices, setDevices] = useState<TrustedDevice[]>([]);
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [recoveryCodeInput, setRecoveryCodeInput] = useState('');
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [alerts, setAlerts] = useState<SuspiciousAlert[]>([]);

  const uid = user?.uid;

  const refreshAll = async () => {
    if (!uid) return;
    setLoading(true);
    setError(null);
    try {
      const [mfaRes, pkRes, sessRes, devRes, auditRes] = await Promise.all([
        infrastructureService.getMfaStatus(uid),
        infrastructureService.getPasskeys(uid),
        infrastructureService.getUserSessions(uid),
        infrastructureService.getTrustedDevices(uid),
        infrastructureService.getMySecurityLogs(),
      ]);
      setMfaStatus(mfaRes.status);
      setRecoveryEmail(mfaRes.status.recoveryEmail || user?.email || '');
      setPasskeys(pkRes.passkeys);
      setSessions(sessRes.sessions);
      setDevices(devRes.devices);
      setAuditLogs(auditRes.logs);
      setAlerts(auditRes.alerts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load security status.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (uid && !isGuestMode) {
      void infrastructureService.registerCurrentSession().catch(() => {});
      void refreshAll();
    }
  }, [uid, isGuestMode]);

  if (!uid || isGuestMode) {
    return (
      <div
        className="rounded-2xl border p-6 text-center space-y-2"
        style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)', color: 'var(--qm-text)' }}
      >
        <Lock className="w-8 h-8 mx-auto opacity-70" />
        <h3 className="text-base font-bold">Sign In Required for Account Security Center</h3>
        <p className="text-xs opacity-75">
          Passkeys, TOTP Multi-Factor Authentication, Trusted Devices, Active Sessions, and Account Recovery are
          available for signed-in accounts.
        </p>
      </div>
    );
  }

  const handleSetupMfa = async () => {
    setError(null);
    try {
      const res = await infrastructureService.setupMfa(uid);
      setMfaSetupSecret({ secret: res.secret, otpauthUri: res.otpauthUri, recoveryCodes: res.recoveryCodes });
      setNotice('TOTP secret generated. Verify a 6-digit authenticator code below to activate MFA.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to initialize MFA');
    }
  };

  const handleVerifyMfa = async () => {
    setError(null);
    try {
      const res = await infrastructureService.verifyMfa(uid, totpCode.trim());
      if (res.verified) {
        setNotice('MFA verified and activated cleanly.');
        setMfaSetupSecret(null);
        setTotpCode('');
        await refreshAll();
      } else {
        setError('Invalid TOTP or recovery code.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification error');
    }
  };

  const handleRegisterPasskey = async () => {
    setError(null);
    try {
      await infrastructureService.registerPasskey(uid, passkeyName.trim() || 'Platform Passkey');
      setNotice('Passkey registered cleanly.');
      await refreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Passkey registration failed.');
    }
  };

  const handleTrustThisBrowser = async () => {
    const devId = localStorage.getItem('quizme_device_id') || `dev_${Date.now()}`;
    localStorage.setItem('quizme_device_id', devId);
    await infrastructureService.trustCurrentDevice(uid, devId, navigator.platform || 'Trusted Browser');
    setNotice('Current browser registered as a 30-day trusted device.');
    await refreshAll();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold flex items-center gap-2" style={{ color: 'var(--qm-text)' }}>
            <ShieldCheck className="w-5 h-5" style={{ color: 'var(--qm-accent)' }} />
            Account & Security Infrastructure
          </h2>
          <p className="text-xs opacity-75" style={{ color: 'var(--qm-text-secondary)' }}>
            Manage WebAuthn Passkeys, RFC 6238 TOTP MFA, Active Sessions, Trusted Devices, Recovery Codes & Security Audit Logs.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refreshAll()}
          disabled={loading}
          className="px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          style={{ borderColor: 'var(--qm-border)', color: 'var(--qm-text)' }}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {notice && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-400 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-400 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {alerts.filter((a) => !a.resolved).length > 0 && (
        <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 space-y-2">
          <div className="text-xs font-extrabold text-rose-400 flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4" />
            Suspicious Activity Alerts ({alerts.filter((a) => !a.resolved).length})
          </div>
          {alerts.filter((a) => !a.resolved).map((a) => (
            <p key={a.id} className="text-xs opacity-90">
              {a.reason} — {new Date(a.detectedAt).toLocaleString()}
            </p>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Passkeys */}
        <div className="rounded-2xl border p-4 space-y-3" style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}>
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold flex items-center gap-1.5" style={{ color: 'var(--qm-text)' }}>
              <KeyRound className="w-4 h-4" />
              Passkeys (WebAuthn)
            </h3>
            <span className="text-[11px] font-semibold opacity-70">{passkeys.length} registered</span>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={passkeyName}
              onChange={(e) => setPasskeyName(e.target.value)}
              placeholder="Passkey device label"
              className="flex-1 rounded-xl border px-3 py-1.5 text-xs bg-transparent"
              style={{ borderColor: 'var(--qm-border)', color: 'var(--qm-text)' }}
            />
            <button
              type="button"
              onClick={() => void handleRegisterPasskey()}
              className="px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer"
              style={{ backgroundColor: 'var(--qm-button)', color: 'var(--qm-button-ink)' }}
            >
              Add Passkey
            </button>
          </div>
          <div className="space-y-1.5 max-h-36 overflow-y-auto">
            {passkeys.length === 0 ? (
              <p className="text-xs opacity-60">No passkeys registered yet.</p>
            ) : (
              passkeys.map((pk) => (
                <div key={pk.id} className="flex items-center justify-between text-xs border rounded-xl px-3 py-2" style={{ borderColor: 'var(--qm-border)' }}>
                  <div>
                    <div className="font-bold">{pk.deviceName}</div>
                    <div className="text-[11px] opacity-60">Added {new Date(pk.createdAt).toLocaleDateString()}</div>
                  </div>
                  <button
                    type="button"
                    aria-label={`Remove passkey ${pk.deviceName}`}
                    onClick={() => void infrastructureService.revokePasskey(uid, pk.id).then(refreshAll)}
                    className="p-1.5 text-rose-400 hover:bg-rose-500/10 rounded-lg cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Multi-Factor Authentication */}
        <div className="rounded-2xl border p-4 space-y-3" style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}>
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold flex items-center gap-1.5" style={{ color: 'var(--qm-text)' }}>
              <Smartphone className="w-4 h-4" />
              Multi-Factor Authentication (TOTP)
            </h3>
            <span className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${mfaStatus.enabled ? 'bg-emerald-500/15 text-emerald-400' : 'bg-amber-500/15 text-amber-400'}`}>
              {mfaStatus.enabled ? 'Active' : 'Not Active'}
            </span>
          </div>

          {!mfaSetupSecret ? (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleSetupMfa()}
                className="px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer"
                style={{ backgroundColor: 'var(--qm-button)', color: 'var(--qm-button-ink)' }}
              >
                {mfaStatus.enabled ? 'Rotate TOTP Secret' : 'Enable TOTP MFA'}
              </button>
              {mfaStatus.enabled && (
                <button
                  type="button"
                  onClick={() => void infrastructureService.disableMfa(uid).then(refreshAll)}
                  className="px-3 py-1.5 rounded-xl border border-rose-500/40 text-rose-400 text-xs font-bold cursor-pointer"
                >
                  Disable MFA
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-2 text-xs">
              <div className="p-2.5 rounded-xl border space-y-1" style={{ borderColor: 'var(--qm-border)' }}>
                <div className="font-bold flex items-center justify-between">
                  <span>Secret Key: <code className="font-mono">{mfaSetupSecret.secret}</code></span>
                  <button
                    type="button"
                    onClick={() => void navigator.clipboard.writeText(mfaSetupSecret.otpauthUri)}
                    className="flex items-center gap-1 text-[11px] opacity-80 hover:opacity-100 cursor-pointer"
                  >
                    <Copy className="w-3 h-3" /> Copy URI
                  </button>
                </div>
                <div className="text-[11px] opacity-75">
                  Save your single-use recovery codes: {mfaSetupSecret.recoveryCodes.join(', ')}
                </div>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                  placeholder="Enter 6-digit TOTP or recovery code"
                  className="flex-1 rounded-xl border px-3 py-1.5 text-xs bg-transparent"
                  style={{ borderColor: 'var(--qm-border)', color: 'var(--qm-text)' }}
                />
                <button
                  type="button"
                  onClick={() => void handleVerifyMfa()}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer"
                  style={{ backgroundColor: 'var(--qm-button)', color: 'var(--qm-button-ink)' }}
                >
                  Verify & Activate
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Active Sessions & Trusted Devices */}
        <div className="rounded-2xl border p-4 space-y-3" style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}>
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold flex items-center gap-1.5" style={{ color: 'var(--qm-text)' }}>
              <Laptop className="w-4 h-4" />
              Active Sessions & Trusted Devices
            </h3>
            <button
              type="button"
              onClick={() => void handleTrustThisBrowser()}
              className="text-[11px] font-bold px-2.5 py-1 rounded-lg border cursor-pointer"
              style={{ borderColor: 'var(--qm-border)' }}
            >
              Trust This Device
            </button>
          </div>
          <div className="space-y-1.5 max-h-40 overflow-y-auto text-xs">
            {sessions.map((s) => (
              <div key={s.sessionId} className="flex items-center justify-between border rounded-xl px-3 py-2" style={{ borderColor: 'var(--qm-border)' }}>
                <div className="min-w-0">
                  <div className="font-bold truncate">{s.deviceInfo}</div>
                  <div className="text-[11px] opacity-65">
                    {s.trusted ? 'Trusted' : 'Standard'} · Active {new Date(s.lastActive).toLocaleTimeString()}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void infrastructureService.revokeSession(s.sessionId).then(refreshAll)}
                  className="text-[11px] font-bold text-rose-400 px-2 py-1 rounded-lg hover:bg-rose-500/10 cursor-pointer"
                >
                  Revoke
                </button>
              </div>
            ))}
          </div>
          {devices.length > 0 && (
            <div className="pt-2 border-t text-xs space-y-1" style={{ borderColor: 'var(--qm-border)' }}>
              <div className="font-bold opacity-75">Trusted Devices ({devices.length})</div>
              {devices.map((d) => (
                <div key={d.deviceId} className="flex items-center justify-between text-[11px]">
                  <span>{d.deviceName} (expires {new Date(d.expiresAt).toLocaleDateString()})</span>
                  <button
                    type="button"
                    onClick={() => void infrastructureService.revokeTrustedDevice(uid, d.deviceId).then(refreshAll)}
                    className="text-rose-400 cursor-pointer"
                  >
                    Untrust
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Account Recovery Center */}
        <div className="rounded-2xl border p-4 space-y-3" style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}>
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold flex items-center gap-1.5" style={{ color: 'var(--qm-text)' }}>
              <LifeBuoy className="w-4 h-4" />
              Account Recovery Center
            </h3>
            <span className="text-[11px] opacity-75">{mfaStatus.remainingRecoveryCodes} recovery codes left</span>
          </div>
          <div className="flex gap-2">
            <input
              type="email"
              value={recoveryEmail}
              onChange={(e) => setRecoveryEmail(e.target.value)}
              placeholder="Backup recovery email"
              className="flex-1 rounded-xl border px-3 py-1.5 text-xs bg-transparent"
              style={{ borderColor: 'var(--qm-border)', color: 'var(--qm-text)' }}
            />
            <button
              type="button"
              onClick={() =>
                void infrastructureService
                  .configureRecoveryEmail(uid, recoveryEmail)
                  .then(() => {
                    setNotice('Recovery email updated.');
                    return refreshAll();
                  })
                  .catch((e) => setError(e.message))
              }
              className="px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer"
              style={{ borderColor: 'var(--qm-border)' }}
            >
              Save Email
            </button>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={recoveryCodeInput}
              onChange={(e) => setRecoveryCodeInput(e.target.value)}
              placeholder="Emergency recovery code (e.g. A1B2-C3D4)"
              className="flex-1 rounded-xl border px-3 py-1.5 text-xs bg-transparent"
              style={{ borderColor: 'var(--qm-border)', color: 'var(--qm-text)' }}
            />
            <button
              type="button"
              onClick={() =>
                void infrastructureService
                  .executeRecovery(uid, recoveryCodeInput)
                  .then((r) => {
                    if (r.recovered) {
                      setNotice(`Recovery succeeded. Revoked ${r.revokedSessions} other sessions.`);
                      setRecoveryCodeInput('');
                      return refreshAll();
                    }
                    setError('Invalid recovery code.');
                  })
              }
              className="px-3 py-1.5 rounded-xl border border-amber-500/40 text-amber-400 text-xs font-bold cursor-pointer"
            >
              Recover Account
            </button>
          </div>
        </div>
      </div>

      {/* Personal Security Audit Trail */}
      <div className="rounded-2xl border p-4 space-y-2" style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}>
        <h3 className="text-sm font-bold flex items-center gap-1.5" style={{ color: 'var(--qm-text)' }}>
          <History className="w-4 h-4" />
          Personal Security Audit Trail
        </h3>
        <div className="max-h-44 overflow-y-auto space-y-1 text-xs">
          {auditLogs.length === 0 ? (
            <p className="opacity-60">No security audit events recorded for this session yet.</p>
          ) : (
            auditLogs.slice(0, 15).map((log) => (
              <div key={log.id} className="flex items-center justify-between border-b py-1.5 last:border-b-0" style={{ borderColor: 'var(--qm-border)' }}>
                <span className="font-mono font-semibold">{log.action}</span>
                <span className="text-[11px] opacity-65">{new Date(log.createdAt).toLocaleString()}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
