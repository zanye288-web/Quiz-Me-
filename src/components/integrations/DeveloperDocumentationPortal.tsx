import React, { useEffect, useState } from 'react';
import { Check, Code2, Copy, KeyRound, Lock, Puzzle, ShieldCheck, Webhook } from 'lucide-react';
import type { DeveloperPortalCatalog } from '../../types/experimentalLearning';
import { experimentalLearningClient } from '../../services/experimentalLearningClient';

export const DeveloperDocumentationPortal: React.FC = () => {
  const [catalog, setCatalog] = useState<DeveloperPortalCatalog | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    experimentalLearningClient
      .getDeveloperDocs()
      .then((res) => {
        if (active) setCatalog(res.catalog);
      })
      .catch((err) => {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to load developer documentation.');
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const copySnippet = (text: string, key: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  if (errorMsg) {
    return (
      <div className="p-4 rounded-2xl border border-rose-300 bg-rose-50 text-xs text-rose-800">
        {errorMsg}
      </div>
    );
  }

  if (!catalog) {
    return (
      <div className="p-6 rounded-2xl border text-xs" style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}>
        Loading public API &amp; SDK documentation...
      </div>
    );
  }

  return (
    <div className="space-y-6 text-xs">
      <div
        className="p-6 rounded-2xl border space-y-3"
        style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5">
              <Code2 className="w-4 h-4" />
              <span>Developer Documentation Portal · Stable ({catalog.apiVersion})</span>
            </div>
            <h2 className="text-lg font-bold mt-0.5">
              Public REST Contracts, Webhook Verification, Plugin SDK &amp; Institution SSO
            </h2>
          </div>
          <span className="font-mono text-[11px] px-2.5 py-1 rounded-lg border" style={{ borderColor: 'var(--qm-border)' }}>
            Secret-Free Reference Schema
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
          <div className="p-3 rounded-xl border space-y-1" style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}>
            <div className="font-bold flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-teal-600" />
              <span>Authentication Header</span>
            </div>
            <div className="font-mono text-[11px] break-all">{catalog.authHeaderPattern}</div>
          </div>
          <div className="p-3 rounded-xl border space-y-1" style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}>
            <div className="font-bold flex items-center gap-1.5">
              <Webhook className="w-3.5 h-3.5 text-indigo-600" />
              <span>Webhook Integrity Headers</span>
            </div>
            <div className="font-mono text-[11px]">
              {catalog.webhookSignatureHeader} · {catalog.webhookTimestampHeader}
            </div>
          </div>
        </div>
      </div>

      {/* REST Endpoints */}
      <div
        className="p-6 rounded-2xl border space-y-4"
        style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
      >
        <h3 className="text-base font-bold">Versioned Endpoints (/api/v1)</h3>
        <div className="space-y-4">
          {catalog.endpoints.map((ep) => (
            <div
              key={`${ep.method}_${ep.path}`}
              className="p-4 rounded-xl border space-y-2"
              style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-mono font-bold text-sm">
                  <span className="text-indigo-600 dark:text-indigo-400 mr-2">{ep.method}</span>
                  <span>{ep.path}</span>
                </div>
                <div className="text-[11px]" style={{ color: 'var(--qm-text-secondary)' }}>
                  Scope: <strong>{ep.scopeRequired}</strong> · {ep.rateLimitTier}
                </div>
              </div>
              <p style={{ color: 'var(--qm-text-secondary)' }}>{ep.summary}</p>
              {ep.requestExample && (
                <pre className="p-2.5 rounded-lg border font-mono text-[11px] overflow-x-auto" style={{ borderColor: 'var(--qm-border)' }}>
                  {ep.requestExample}
                </pre>
              )}
              <pre className="p-2.5 rounded-lg border font-mono text-[11px] overflow-x-auto" style={{ borderColor: 'var(--qm-border)' }}>
                {ep.responseExample}
              </pre>
            </div>
          ))}
        </div>
      </div>

      {/* HMAC Webhook Verification Snippets */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div
          className="p-5 rounded-2xl border space-y-3"
          style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
        >
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm">Node.js HMAC-SHA256 Webhook Verification</h3>
            <button
              type="button"
              onClick={() => copySnippet(catalog.webhookNodeSnippet, 'node')}
              className="px-2.5 py-1 rounded border font-semibold cursor-pointer flex items-center gap-1"
              style={{ borderColor: 'var(--qm-border)' }}
            >
              {copiedKey === 'node' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              <span>{copiedKey === 'node' ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
          <pre className="p-3 rounded-xl border font-mono text-[11px] overflow-x-auto" style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}>
            {catalog.webhookNodeSnippet}
          </pre>
        </div>

        <div
          className="p-5 rounded-2xl border space-y-3"
          style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
        >
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm">Browser / Edge Web Crypto Verification</h3>
            <button
              type="button"
              onClick={() => copySnippet(catalog.webhookWebCryptoSnippet, 'web')}
              className="px-2.5 py-1 rounded border font-semibold cursor-pointer flex items-center gap-1"
              style={{ borderColor: 'var(--qm-border)' }}
            >
              {copiedKey === 'web' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              <span>{copiedKey === 'web' ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
          <pre className="p-3 rounded-xl border font-mono text-[11px] overflow-x-auto" style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}>
            {catalog.webhookWebCryptoSnippet}
          </pre>
        </div>
      </div>

      {/* Plugin SDK + Institution SSO Metadata */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div
          className="p-5 rounded-2xl border space-y-3"
          style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
        >
          <h3 className="font-bold text-sm flex items-center gap-1.5">
            <Puzzle className="w-4 h-4 text-teal-600" />
            <span>Sandboxed Plugin SDK Hooks</span>
          </h3>
          <div className="space-y-2">
            {catalog.pluginSdkLifecycleHooks.map((hk) => (
              <div key={hk.hook} className="p-3 rounded-xl border space-y-0.5" style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}>
                <div className="font-mono font-bold">{hk.hook}</div>
                <p style={{ color: 'var(--qm-text-secondary)' }}>{hk.description}</p>
                <div className="text-[11px] font-semibold text-teal-600 dark:text-teal-400">
                  Required Scope: {hk.permissionRequired}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div
          className="p-5 rounded-2xl border space-y-3"
          style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
        >
          <h3 className="font-bold text-sm flex items-center gap-1.5">
            <Lock className="w-4 h-4 text-indigo-600" />
            <span>Institution SSO Callback &amp; Security Guarantees</span>
          </h3>
          <div className="p-3 rounded-xl border font-mono text-[11px] space-y-1" style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}>
            <div>OIDC Redirect: {catalog.ssoIntegrationGuide.oidcRedirectPathPattern}</div>
            <div>SAML 2.0 ACS: {catalog.ssoIntegrationGuide.samlAcsPathPattern}</div>
          </div>
          <ul className="space-y-1.5">
            {catalog.ssoIntegrationGuide.securityGuarantees.map((g) => (
              <li key={g} className="flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>{g}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
};
