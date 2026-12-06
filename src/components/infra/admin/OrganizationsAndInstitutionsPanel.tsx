import React, { useState } from 'react';
import { Building2, KeyRound, Landmark, Lock, Plus, ShieldCheck } from 'lucide-react';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  Select,
} from '../../ui';
import { adminOperationsClient } from '../../../services/adminOperationsClient';
import type {
  InstitutionAdminSummary,
  OrganizationRecord,
  OrganizationType,
} from '../../../types/adminOperations';
import type {
  OrganizationSsoProtocol,
  SsoAssertionVerificationResult,
} from '../../../types/experimentalLearning';
import type { UserRole } from '../../../domain/sharedModels';

interface OrganizationsAndInstitutionsPanelProps {
  organizations: OrganizationRecord[];
  institutions: InstitutionAdminSummary[];
  viewerRole: UserRole;
  viewerOrgId?: string;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
  onRefresh: () => Promise<void>;
}

export const OrganizationsAndInstitutionsPanel: React.FC<OrganizationsAndInstitutionsPanelProps> = ({
  organizations,
  institutions,
  viewerRole,
  viewerOrgId,
  onNotice,
  onError,
  onRefresh,
}) => {
  const isSuperAdmin = viewerRole === 'super_admin';

  // Create org form
  const [orgName, setOrgName] = useState('');
  const [orgType, setOrgType] = useState<OrganizationType>('school_district');
  const [residency, setResidency] = useState<OrganizationRecord['dataResidency']>('us-central');
  const [seatLimit, setSeatLimit] = useState(250);
  const [verifiedDomain, setVerifiedDomain] = useState('');
  const [creatingOrg, setCreatingOrg] = useState(false);

  // Create institution form
  const [instName, setInstName] = useState('');
  const [instOrgId, setInstOrgId] = useState(viewerOrgId || organizations[0]?.id || '');
  const [instMaxMembers, setInstMaxMembers] = useState(500);
  const [creatingInst, setCreatingInst] = useState(false);

  // Institution Single Sign-On (OIDC / SAML 2.0) state
  const [ssoOrgId, setSsoOrgId] = useState<string>(viewerOrgId || organizations[0]?.id || '');
  const [ssoProtocol, setSsoProtocol] = useState<OrganizationSsoProtocol>('oidc');
  const [ssoEnabled, setSsoEnabled] = useState<boolean>(true);
  const [ssoDomains, setSsoDomains] = useState<string>('northbridge.edu');
  const [ssoDefaultRole, setSsoDefaultRole] = useState<Exclude<UserRole, 'super_admin'>>('student');
  const [oidcIssuer, setOidcIssuer] = useState('https://idp.northbridge.edu/oauth2');
  const [oidcClientId, setOidcClientId] = useState('quizme-campus-oidc');
  const [oidcAuthUrl, setOidcAuthUrl] = useState('https://idp.northbridge.edu/oauth2/authorize');
  const [oidcTokenUrl, setOidcTokenUrl] = useState('https://idp.northbridge.edu/oauth2/token');
  const [oidcJwksUrl, setOidcJwksUrl] = useState('https://idp.northbridge.edu/oauth2/jwks.json');
  const [oidcSecret, setOidcSecret] = useState('');
  const [samlEntityId, setSamlEntityId] = useState('https://idp.northbridge.edu/saml/metadata');
  const [samlSsoUrl, setSamlSsoUrl] = useState('https://idp.northbridge.edu/saml/sso');
  const [samlPem, setSamlPem] = useState('');
  const [savingSso, setSavingSso] = useState(false);

  const [testEmail, setTestEmail] = useState('student@northbridge.edu');
  const [testClaimedRole, setTestClaimedRole] = useState('teacher');
  const [ssoTestResult, setSsoTestResult] = useState<SsoAssertionVerificationResult | null>(null);

  const handleCreateOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgName.trim()) return;
    setCreatingOrg(true);
    try {
      await adminOperationsClient.createOrganization({
        name: orgName.trim(),
        type: orgType,
        dataResidency: residency,
        seatLimit,
        verifiedDomain: verifiedDomain.trim() || undefined,
      });
      setOrgName('');
      setVerifiedDomain('');
      onNotice('Organization provisioned with strict tenant isolation.');
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to create organization.');
    } finally {
      setCreatingOrg(false);
    }
  };

  const handleToggleOrgStatus = async (org: OrganizationRecord) => {
    const nextStatus = org.status === 'suspended' ? 'active' : 'suspended';
    try {
      await adminOperationsClient.updateOrganization(org.id, { status: nextStatus });
      onNotice(`Organization "${org.name}" updated to ${nextStatus}.`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to update organization.');
    }
  };

  const handleCreateInstitution = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!instName.trim()) return;
    setCreatingInst(true);
    try {
      await adminOperationsClient.createInstitution({
        name: instName.trim(),
        orgId: instOrgId || viewerOrgId || undefined,
        maxMembers: instMaxMembers,
        verified: isSuperAdmin,
      });
      setInstName('');
      onNotice('Institution workspace provisioned and linked cleanly.');
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to provision institution workspace.');
    } finally {
      setCreatingInst(false);
    }
  };

  const handleUpdateInstitution = async (
    inst: InstitutionAdminSummary,
    patch: { status?: 'active' | 'pending_verification' | 'suspended'; verified?: boolean }
  ) => {
    try {
      await adminOperationsClient.updateInstitution(inst.id, patch);
      onNotice(`Institution "${inst.name}" updated.`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to update institution.');
    }
  };

  const handleSaveSso = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetOrgId = ssoOrgId || organizations[0]?.id;
    if (!targetOrgId) return;
    setSavingSso(true);
    try {
      const domains = ssoDomains
        .split(',')
        .map((d) => d.trim().toLowerCase())
        .filter(Boolean);
      await adminOperationsClient.configureOrganizationSso(targetOrgId, {
        enabled: ssoEnabled,
        protocol: ssoProtocol,
        enforceForVerifiedDomain: true,
        allowedDomains: domains,
        defaultRoleOnProvision: ssoDefaultRole,
        oidc:
          ssoProtocol === 'oidc'
            ? {
                issuerUrl: oidcIssuer.trim(),
                clientId: oidcClientId.trim(),
                authorizationEndpoint: oidcAuthUrl.trim(),
                tokenEndpoint: oidcTokenUrl.trim(),
                jwksUri: oidcJwksUrl.trim(),
                clientSecret: oidcSecret.trim() || undefined,
              }
            : undefined,
        saml:
          ssoProtocol === 'saml2'
            ? {
                idpEntityId: samlEntityId.trim(),
                ssoUrl: samlSsoUrl.trim(),
                x509CertificatePem: samlPem.trim() || undefined,
              }
            : undefined,
      });
      setOidcSecret('');
      setSamlPem('');
      onNotice(`Saved encrypted ${ssoProtocol.toUpperCase()} SSO settings for ${targetOrgId}.`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to save SSO configuration.');
    } finally {
      setSavingSso(false);
    }
  };

  const handleVerifySsoMapping = async () => {
    const targetOrgId = ssoOrgId || organizations[0]?.id;
    if (!targetOrgId || !testEmail.trim()) return;
    try {
      const res = await adminOperationsClient.verifyOrganizationSso(targetOrgId, {
        email: testEmail.trim(),
        claimedRole: testClaimedRole.trim() || undefined,
      });
      setSsoTestResult(res.result);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'SSO verification test failed.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Organization Management */}
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span>Organization Management</span>
            </CardTitle>
            <CardDescription>
              Manage tenant organizations, seat quotas, regional data residency, and cross-organization isolation.
            </CardDescription>
          </div>
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
            <Lock className="w-3.5 h-3.5" />
            <span>{isSuperAdmin ? 'Platform Multi-Tenant View' : `Scoped Tenant: ${viewerOrgId || 'None'}`}</span>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          {organizations.length === 0 ? (
            <EmptyState
              icon={<Building2 className="w-6 h-6" />}
              title="No organizations in scope"
              description="No organization tenant is currently assigned to this account."
            />
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {organizations.map((org) => (
                <div key={org.id} className="py-3.5 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      {org.name}{' '}
                      <span className="text-xs font-mono font-normal text-slate-500 dark:text-slate-400">
                        ({org.id})
                      </span>
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                      {org.type.replace(/_/g, ' ')} · Residency: {org.dataResidency} · Seats: {org.activeSeats}/{org.seatLimit}
                      {org.verifiedDomain ? ` · Domain: ${org.verifiedDomain}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-xs font-mono font-semibold ${
                        org.status === 'active'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {org.status}
                    </span>
                    {isSuperAdmin && (
                      <Button
                        size="sm"
                        variant={org.status === 'suspended' ? 'primary' : 'outline'}
                        onClick={() => void handleToggleOrgStatus(org)}
                      >
                        {org.status === 'suspended' ? 'Reactivate' : 'Suspend'}
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {isSuperAdmin && (
            <form
              onSubmit={handleCreateOrg}
              className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3"
            >
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Provision New Organization
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
                <Input
                  label="Organization Name"
                  placeholder="e.g. Horizon Science Network"
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  required
                />
                <Select
                  label="Type"
                  value={orgType}
                  onChange={(e) => setOrgType(e.target.value as OrganizationType)}
                  options={[
                    { value: 'school_district', label: 'School District' },
                    { value: 'university', label: 'University' },
                    { value: 'nonprofit', label: 'Nonprofit' },
                    { value: 'enterprise_team', label: 'Enterprise Team' },
                    { value: 'curriculum_publisher', label: 'Curriculum Publisher' },
                  ]}
                />
                <Select
                  label="Data Residency"
                  value={residency}
                  onChange={(e) => setResidency(e.target.value as OrganizationRecord['dataResidency'])}
                  options={[
                    { value: 'us-central', label: 'US Central' },
                    { value: 'europe-west', label: 'Europe West' },
                    { value: 'asia-south', label: 'Asia South' },
                    { value: 'global', label: 'Global' },
                  ]}
                />
                <Input
                  label="Seat Cap"
                  type="number"
                  min={5}
                  max={100000}
                  value={seatLimit}
                  onChange={(e) => setSeatLimit(Number(e.target.value))}
                />
                <Button type="submit" leftIcon={<Plus className="w-3.5 h-3.5" />} isLoading={creatingOrg}>
                  Create Org
                </Button>
              </div>
            </form>
          )}
        </CardContent>
      </Card>

      {/* Institution Administration */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Landmark className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span>Institution Administration</span>
          </CardTitle>
          <CardDescription>
            Verify educational workspaces, enforce tenant isolation, and manage member limits cleanly.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {institutions.length === 0 ? (
            <EmptyState
              icon={<Landmark className="w-6 h-6" />}
              title="No institutions visible"
              description="Provision an institution workspace below to associate classes and educators with this tenant."
            />
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {institutions.map((inst) => (
                <div key={inst.id} className="py-3.5 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      {inst.name}{' '}
                      <span className="text-xs font-mono font-normal text-slate-500 dark:text-slate-400">
                        ({inst.slug})
                      </span>
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                      Members: {inst.memberCount}/{inst.maxMembers} · Lead: {inst.adminMaskedHandle} · Mode: {inst.isolationMode}
                      {inst.orgId ? ` · Org: ${inst.orgId}` : ''}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-mono font-semibold text-slate-700 dark:text-slate-300">
                      {inst.verified ? 'Verified' : 'Unverified'} · {inst.status}
                    </span>
                    {isSuperAdmin && !inst.verified && (
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => void handleUpdateInstitution(inst, { verified: true })}
                      >
                        Verify
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        void handleUpdateInstitution(inst, {
                          status: inst.status === 'suspended' ? 'active' : 'suspended',
                        })
                      }
                    >
                      {inst.status === 'suspended' ? 'Activate' : 'Suspend'}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <form
            onSubmit={handleCreateInstitution}
            className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3"
          >
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Provision / Link Institution Workspace
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
              <Input
                label="Institution Name"
                placeholder="e.g. Northbridge High School"
                value={instName}
                onChange={(e) => setInstName(e.target.value)}
                required
              />
              <Input
                label="Parent Organization ID"
                placeholder={viewerOrgId || 'org_northbridge_academy'}
                value={instOrgId}
                onChange={(e) => setInstOrgId(e.target.value)}
                disabled={!isSuperAdmin && Boolean(viewerOrgId)}
              />
              <Input
                label="Max Members"
                type="number"
                min={5}
                max={50000}
                value={instMaxMembers}
                onChange={(e) => setInstMaxMembers(Number(e.target.value))}
              />
              <Button type="submit" isLoading={creatingInst}>
                Provision Workspace
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Institution Single Sign-On (OIDC / SAML 2.0) */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span>Institution Single Sign-On (OIDC &amp; SAML 2.0)</span>
          </CardTitle>
          <CardDescription>
            Configure tenant-isolated HTTPS identity providers with AES-256-GCM encrypted write-only credentials and strict role escalation blocks.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5 text-xs">
          {organizations.length === 0 ? (
            <EmptyState
              icon={<KeyRound className="w-6 h-6" />}
              title="No organization available for SSO"
              description="Assign or create an organization above to configure federated SSO."
            />
          ) : (
            <>
              <form onSubmit={handleSaveSso} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
                  <Select
                    label="Target Organization Tenant"
                    value={ssoOrgId || organizations[0]?.id || ''}
                    onChange={(e) => setSsoOrgId(e.target.value)}
                    options={organizations.map((o) => ({ value: o.id, label: `${o.name} (${o.id})` }))}
                  />
                  <Select
                    label="Federation Protocol"
                    value={ssoProtocol}
                    onChange={(e) => setSsoProtocol(e.target.value as OrganizationSsoProtocol)}
                    options={[
                      { value: 'oidc', label: 'OpenID Connect (OIDC)' },
                      { value: 'saml2', label: 'SAML 2.0 Identity Provider' },
                    ]}
                  />
                  <Input
                    label="Allowed Email Domains (comma-separated)"
                    value={ssoDomains}
                    onChange={(e) => setSsoDomains(e.target.value)}
                    placeholder="northbridge.edu"
                  />
                  <Select
                    label="Default JIT Role"
                    value={ssoDefaultRole}
                    onChange={(e) => setSsoDefaultRole(e.target.value as Exclude<UserRole, 'super_admin'>)}
                    options={[
                      { value: 'student', label: 'Student' },
                      { value: 'teacher', label: 'Teacher' },
                      { value: 'moderator', label: 'Moderator' },
                      { value: 'org_admin', label: 'Org Admin' },
                    ]}
                  />
                </div>

                {ssoProtocol === 'oidc' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    <Input label="OIDC Issuer URL (HTTPS)" value={oidcIssuer} onChange={(e) => setOidcIssuer(e.target.value)} />
                    <Input label="Client ID" value={oidcClientId} onChange={(e) => setOidcClientId(e.target.value)} />
                    <Input
                      label="Client Secret (Write-Only Encrypted)"
                      type="password"
                      placeholder="Leave blank to keep existing"
                      value={oidcSecret}
                      onChange={(e) => setOidcSecret(e.target.value)}
                    />
                    <Input label="Authorization Endpoint" value={oidcAuthUrl} onChange={(e) => setOidcAuthUrl(e.target.value)} />
                    <Input label="Token Endpoint" value={oidcTokenUrl} onChange={(e) => setOidcTokenUrl(e.target.value)} />
                    <Input label="JWKS URI" value={oidcJwksUrl} onChange={(e) => setOidcJwksUrl(e.target.value)} />
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Input label="SAML IdP Entity ID (HTTPS)" value={samlEntityId} onChange={(e) => setSamlEntityId(e.target.value)} />
                    <Input label="SAML Single Sign-On URL (HTTPS)" value={samlSsoUrl} onChange={(e) => setSamlSsoUrl(e.target.value)} />
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        X.509 Public Signing Certificate (PEM, Write-Only Encrypted)
                      </label>
                      <textarea
                        rows={3}
                        value={samlPem}
                        onChange={(e) => setSamlPem(e.target.value)}
                        placeholder="-----BEGIN CERTIFICATE----- ..."
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-[11px]"
                      />
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <label className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={ssoEnabled}
                      onChange={(e) => setSsoEnabled(e.target.checked)}
                      className="accent-indigo-600"
                    />
                    <span>Enable federated login for verified domains</span>
                  </label>
                  <Button type="submit" isLoading={savingSso}>
                    Save Encrypted SSO Config
                  </Button>
                </div>
              </form>

              {(() => {
                const currentOrg = organizations.find((o) => o.id === (ssoOrgId || organizations[0]?.id));
                const cfg = currentOrg?.ssoConfig;
                if (!cfg) return null;
                return (
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1">
                    <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                      <span>
                        Stored SSO State: {cfg.protocol.toUpperCase()} · {cfg.enabled ? 'Enabled' : 'Disabled'} · Domains: {cfg.allowedDomains.join(', ')}
                      </span>
                    </div>
                    {cfg.oidc && (
                      <div className="text-[11px] text-slate-600 dark:text-slate-300 font-mono">
                        Client: {cfg.oidc.clientId} · Secret:{' '}
                        {cfg.oidc.clientSecretConfigured
                          ? `Encrypted (••••${cfg.oidc.clientSecretLastFour || ''})`
                          : 'Not set'}
                      </div>
                    )}
                    {cfg.saml && (
                      <div className="text-[11px] text-slate-600 dark:text-slate-300 font-mono">
                        SP Entity: {cfg.saml.spEntityId} · Cert SHA-256:{' '}
                        {cfg.saml.certificateFingerprintSha256 || 'Not uploaded'}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Safe Assertion & Escalation Guard Tester */}
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <div className="font-bold text-slate-800 dark:text-slate-200">
                  Simulate IdP Assertion Domain &amp; Role Boundary Check
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                  <Input
                    label="Test Email Assertion"
                    value={testEmail}
                    onChange={(e) => setTestEmail(e.target.value)}
                  />
                  <Input
                    label="Claimed Role Attribute (e.g. teacher or super_admin)"
                    value={testClaimedRole}
                    onChange={(e) => setTestClaimedRole(e.target.value)}
                  />
                  <Button type="button" variant="outline" onClick={() => void handleVerifySsoMapping()}>
                    Verify Assertion Rules
                  </Button>
                </div>

                {ssoTestResult && (
                  <div
                    className={`p-3 rounded-xl border ${
                      ssoTestResult.accepted
                        ? 'border-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
                        : 'border-rose-300 bg-rose-50/70 dark:bg-rose-950/30 text-rose-900 dark:text-rose-200'
                    }`}
                  >
                    <div className="font-bold">
                      {ssoTestResult.accepted
                        ? `Accepted · Provisioned Role: ${ssoTestResult.assignedRole} (Org: ${ssoTestResult.orgId})`
                        : `Blocked (${ssoTestResult.blockedReasons.join(' | ')})`}
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
