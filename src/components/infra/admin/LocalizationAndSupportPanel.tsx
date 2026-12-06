import React, { useState } from 'react';
import { Globe, LifeBuoy, Send, ShieldCheck } from 'lucide-react';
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
import { useAccessibility } from '../../../context/AccessibilityContext';
import { adminOperationsClient } from '../../../services/adminOperationsClient';
import type { SupportedLocaleCode } from '../../../types/accessibility';
import type {
  LocalizationLocaleStatus,
  SupportTicket,
  SupportTicketCategory,
  SupportTicketPriority,
  SupportTicketStatus,
} from '../../../types/adminOperations';

interface LocalizationAndSupportPanelProps {
  locales: LocalizationLocaleStatus[];
  supportTickets: SupportTicket[];
  canManageLocalization: boolean;
  canManageSupport: boolean;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
  onRefresh: () => Promise<void>;
}

export const LocalizationAndSupportPanel: React.FC<LocalizationAndSupportPanelProps> = ({
  locales,
  supportTickets,
  canManageLocalization,
  canManageSupport,
  onNotice,
  onError,
  onRefresh,
}) => {
  const { setTranslationOverride } = useAccessibility();

  // Localization override state
  const [selectedLocale, setSelectedLocale] = useState<SupportedLocaleCode>('es');
  const [overrideKey, setOverrideKey] = useState('nav.operations');
  const [overrideValue, setOverrideValue] = useState('');
  const [savingLocale, setSavingLocale] = useState(false);

  // Support ticket creation state
  const [ticketCategory, setTicketCategory] = useState<SupportTicketCategory>('accessibility_help');
  const [ticketPriority, setTicketPriority] = useState<SupportTicketPriority>('normal');
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketDesc, setTicketDesc] = useState('');
  const [creatingTicket, setCreatingTicket] = useState(false);

  // Ticket reply drafts
  const [replyDrafts, setReplyDrafts] = useState<Record<string, { body: string; internal: boolean }>>({});

  const activeLocaleObj = locales.find((l) => l.locale === selectedLocale) || locales[0];

  const handleStageChange = async (
    locale: SupportedLocaleCode,
    releaseStage: 'active' | 'beta' | 'draft'
  ) => {
    try {
      await adminOperationsClient.updateLocalization(locale, { releaseStage });
      onNotice(`Locale "${locale}" release stage set to ${releaseStage}.`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to update locale stage.');
    }
  };

  const handlePublishOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!overrideKey.trim() || !overrideValue.trim()) return;
    setSavingLocale(true);
    try {
      await adminOperationsClient.updateLocalization(selectedLocale, {
        overrides: { [overrideKey.trim()]: overrideValue.trim() },
      });
      setTranslationOverride(selectedLocale, overrideKey.trim(), overrideValue.trim());
      setOverrideValue('');
      onNotice(`Published verified override for ${selectedLocale} -> ${overrideKey.trim()}.`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to publish translation override.');
    } finally {
      setSavingLocale(false);
    }
  };

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticketSubject.trim() || !ticketDesc.trim()) return;
    setCreatingTicket(true);
    try {
      await adminOperationsClient.createSupportTicket({
        category: ticketCategory,
        priority: ticketPriority,
        subject: ticketSubject.trim(),
        description: ticketDesc.trim(),
      });
      setTicketSubject('');
      setTicketDesc('');
      onNotice('Support ticket logged with privacy-masked requester handle.');
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to create support ticket.');
    } finally {
      setCreatingTicket(false);
    }
  };

  const handleUpdateTicket = async (
    ticketId: string,
    patch: { status?: SupportTicketStatus; assignToSelf?: boolean }
  ) => {
    const draft = replyDrafts[ticketId];
    try {
      await adminOperationsClient.updateSupportTicket(ticketId, {
        ...patch,
        replyBody: draft?.body?.trim() || undefined,
        internalOnly: draft?.internal || false,
      });
      if (draft?.body) {
        setReplyDrafts((prev) => ({ ...prev, [ticketId]: { body: '', internal: false } }));
      }
      onNotice('Support ticket updated.');
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to update support ticket.');
    }
  };

  return (
    <div className="space-y-5">
      {/* 3. Localization Management Console */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Globe className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span>Localization Management Console</span>
          </CardTitle>
          <CardDescription>
            Track translation key coverage across platform locales, manage release stages, and publish verified overrides.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2 pr-3 font-semibold">Language</th>
                  <th className="py-2 px-3 font-semibold">Direction</th>
                  <th className="py-2 px-3 font-semibold">Coverage</th>
                  <th className="py-2 px-3 font-semibold">Overrides</th>
                  <th className="py-2 px-3 font-semibold">Release Stage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
                {locales.map((loc) => (
                  <tr key={loc.locale} className="text-slate-800 dark:text-slate-200">
                    <td className="py-2.5 pr-3 font-medium">
                      {loc.englishName}{' '}
                      <span className="text-slate-500 dark:text-slate-400">
                        ({loc.nativeName} · {loc.locale})
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono uppercase">{loc.dir}</td>
                    <td className="py-2.5 px-3 font-mono tabular-nums">
                      {loc.coveragePct}% ({loc.translatedKeys}/{loc.totalKeys})
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums">{loc.customOverrideCount}</td>
                    <td className="py-2.5 px-3">
                      {canManageLocalization ? (
                        <Select
                          aria-label={`Release stage for ${loc.englishName}`}
                          value={loc.releaseStage}
                          onChange={(e) =>
                            void handleStageChange(
                              loc.locale,
                              e.target.value as 'active' | 'beta' | 'draft'
                            )
                          }
                          className="w-28 h-8 text-xs"
                          options={[
                            { value: 'active', label: 'Active' },
                            { value: 'beta', label: 'Beta' },
                            { value: 'draft', label: 'Draft' },
                          ]}
                        />
                      ) : (
                        <span className="font-mono capitalize">{loc.releaseStage}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {activeLocaleObj && activeLocaleObj.missingKeys.length > 0 && (
            <div className="text-xs text-slate-600 dark:text-slate-400">
              Missing keys for <strong className="text-slate-800 dark:text-slate-200">{activeLocaleObj.englishName}</strong>:{' '}
              <span className="font-mono">{activeLocaleObj.missingKeys.slice(0, 8).join(', ')}</span>
            </div>
          )}

          {canManageLocalization && (
            <form
              onSubmit={handlePublishOverride}
              className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3"
            >
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Publish Verified Translation Override
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                <Select
                  label="Target Locale"
                  value={selectedLocale}
                  onChange={(e) => setSelectedLocale(e.target.value as SupportedLocaleCode)}
                  options={locales.map((l) => ({
                    value: l.locale,
                    label: `${l.englishName} (${l.locale})`,
                  }))}
                />
                <Input
                  label="Translation Key"
                  placeholder="e.g. nav.operations"
                  value={overrideKey}
                  onChange={(e) => setOverrideKey(e.target.value)}
                  required
                />
                <Input
                  label="Localized String"
                  placeholder="Verified translation text"
                  value={overrideValue}
                  onChange={(e) => setOverrideValue(e.target.value)}
                  required
                />
                <Button type="submit" isLoading={savingLocale}>
                  Publish Override
                </Button>
              </div>
            </form>
          )}
        </CardContent>
      </Card>

      {/* 6. User Support Management */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <LifeBuoy className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span>User Support Management</span>
          </CardTitle>
          <CardDescription>
            Privacy-preserving ticket queue masking personal contact emails and keeping agent investigation notes internal.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {supportTickets.length === 0 ? (
            <EmptyState
              icon={<LifeBuoy className="w-6 h-6" />}
              title="No support tickets in view"
              description="Open an inquiry below for account recovery, accessibility setup, or organization onboarding."
            />
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {supportTickets.map((ticket) => {
                const draft = replyDrafts[ticket.id] || { body: '', internal: false };
                return (
                  <div key={ticket.id} className="py-4 first:pt-0 last:pb-0 space-y-2.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-0.5">
                        <div className="text-sm font-semibold text-slate-900 dark:text-white">
                          {ticket.subject}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          Ticket {ticket.id} · {ticket.category.replace(/_/g, ' ')} · Priority: {ticket.priority} · Requester: {ticket.requesterLabel} ({ticket.maskedContact})
                        </div>
                      </div>
                      <span className="text-xs font-mono font-semibold text-indigo-700 dark:text-indigo-300">
                        {ticket.status.replace(/_/g, ' ')}
                      </span>
                    </div>

                    <div className="space-y-1.5 pl-3 border-l border-slate-200 dark:border-slate-800">
                      {ticket.messages.map((msg) => (
                        <div key={msg.id} className="text-xs text-slate-700 dark:text-slate-300">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {msg.senderRole === 'support_agent' ? 'Support Team' : 'Requester'}
                            {msg.internalOnly ? ' (Internal Note)' : ''}:
                          </span>{' '}
                          {msg.body}
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <Input
                        placeholder="Write reply or resolution update..."
                        value={draft.body}
                        onChange={(e) =>
                          setReplyDrafts((prev) => ({
                            ...prev,
                            [ticket.id]: { ...draft, body: e.target.value },
                          }))
                        }
                        className="flex-1 min-w-[200px]"
                      />
                      {canManageSupport && (
                        <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={draft.internal}
                            onChange={(e) =>
                              setReplyDrafts((prev) => ({
                                ...prev,
                                [ticket.id]: { ...draft, internal: e.target.checked },
                              }))
                            }
                            className="rounded border-slate-300 dark:border-slate-700"
                          />
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>Internal note</span>
                        </label>
                      )}
                      <Button
                        size="sm"
                        variant="secondary"
                        leftIcon={<Send className="w-3 h-3" />}
                        onClick={() => void handleUpdateTicket(ticket.id, { assignToSelf: canManageSupport })}
                      >
                        Send
                      </Button>
                      {canManageSupport && ticket.status !== 'resolved' && (
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={() => void handleUpdateTicket(ticket.id, { status: 'resolved' })}
                        >
                          Resolve
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Create Ticket Form */}
          <form
            onSubmit={handleCreateTicket}
            className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3"
          >
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Open Support Request
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Select
                label="Category"
                value={ticketCategory}
                onChange={(e) => setTicketCategory(e.target.value as SupportTicketCategory)}
                options={[
                  { value: 'accessibility_help', label: 'Accessibility Help' },
                  { value: 'account_recovery', label: 'Account Recovery' },
                  { value: 'bug_report', label: 'Bug Report' },
                  { value: 'content_dispute', label: 'Content Dispute' },
                  { value: 'institution_onboarding', label: 'Institution Onboarding' },
                  { value: 'quota_billing', label: 'Quota & Seats' },
                ]}
              />
              <Select
                label="Priority"
                value={ticketPriority}
                onChange={(e) => setTicketPriority(e.target.value as SupportTicketPriority)}
                options={[
                  { value: 'low', label: 'Low' },
                  { value: 'normal', label: 'Normal' },
                  { value: 'high', label: 'High' },
                  { value: 'urgent', label: 'Urgent' },
                ]}
              />
              <Input
                label="Subject"
                placeholder="Brief summary of request"
                value={ticketSubject}
                onChange={(e) => setTicketSubject(e.target.value)}
                required
              />
            </div>
            <div className="flex flex-col sm:flex-row gap-3 items-end">
              <div className="flex-1 w-full">
                <Input
                  label="Details"
                  placeholder="Describe what happened or what assistance you need..."
                  value={ticketDesc}
                  onChange={(e) => setTicketDesc(e.target.value)}
                  required
                />
              </div>
              <Button type="submit" isLoading={creatingTicket}>
                Submit Ticket
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
};
