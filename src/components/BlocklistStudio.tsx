import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import {
  exportToChudBlockJson,
  exportToPlainText,
  exportToUBlockOrigin,
  parseImportedList,
} from '../engine/matcher';
import {
  BlockedCreator,
  ChudBlockConfig,
  CommunitySubscription,
  KeywordRule,
  Platform,
} from '../types/chudblock';
import { ExportPackageView } from './ExportPackageView';

interface BlocklistStudioProps {
  config: ChudBlockConfig;
  creators: BlockedCreator[];
  keywords: KeywordRule[];
  subscriptions: CommunitySubscription[];
  onAddCreator: (handle: string, displayName: string, platform: Platform) => void;
  onRemoveCreator: (id: string) => void;
  onAddKeyword: (phrase: string, weight: number, category: string) => void;
  onRemoveKeyword: (id: string) => void;
  onToggleSubscription: (id: string) => void;
  onAddCustomSubscription: (
    name: string,
    url: string,
    parsedCreators: Omit<BlockedCreator, 'id' | 'source' | 'subscriptionId' | 'addedAt'>[],
    parsedKeywords: Omit<KeywordRule, 'id' | 'source' | 'subscriptionId'>[]
  ) => void;
  onRefreshSubscriptions: () => void;
  onToggleFarLeft: () => void;
  onDownloadExtensionZip: () => void;
  zipBusy?: boolean;
  onNotify: (msg: string) => void;
}

export const BlocklistStudio: React.FC<BlocklistStudioProps> = ({
  config,
  creators,
  keywords,
  subscriptions,
  onAddCreator,
  onRemoveCreator,
  onAddKeyword,
  onRemoveKeyword,
  onToggleSubscription,
  onAddCustomSubscription,
  onRefreshSubscriptions,
  onToggleFarLeft,
  onDownloadExtensionZip,
  zipBusy = false,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<'rules' | 'subscriptions' | 'export' | 'package'>('rules');

  // Rule add forms
  const [newHandle, setNewHandle] = useState('');
  const [newPlatform, setNewPlatform] = useState<Platform>('youtube');
  const [newKeyword, setNewKeyword] = useState('');
  const [newWeight, setNewWeight] = useState<number>(2);
  const [ruleFilter, setRuleFilter] = useState('');

  // Custom subscription import state
  const [subName, setSubName] = useState('');
  const [subUrl, setSubUrl] = useState('');
  const [subRawText, setSubRawText] = useState('');
  const [subLoading, setSubLoading] = useState(false);

  // Export state
  const [exportFormat, setExportFormat] = useState<'json' | 'ublock' | 'plaintext'>('ublock');
  const [copiedExport, setCopiedExport] = useState(false);

  const filteredCreators = useMemo(() => {
    const q = ruleFilter.trim().toLowerCase();
    if (!q) return creators;
    return creators.filter(
      (c) =>
        c.handle.toLowerCase().includes(q) ||
        c.displayName.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q)
    );
  }, [creators, ruleFilter]);

  const filteredKeywords = useMemo(() => {
    const q = ruleFilter.trim().toLowerCase();
    if (!q) return keywords;
    return keywords.filter(
      (k) =>
        k.phrase.toLowerCase().includes(q) || k.category.toLowerCase().includes(q)
    );
  }, [keywords, ruleFilter]);

  const exportOutput = useMemo(() => {
    if (exportFormat === 'json') return exportToChudBlockJson(creators, keywords);
    if (exportFormat === 'ublock') return exportToUBlockOrigin(creators, keywords);
    return exportToPlainText(creators, keywords);
  }, [exportFormat, creators, keywords]);

  const handleAddCreatorSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newHandle.trim();
    if (!trimmed) return;
    const formatted =
      trimmed.startsWith('@') || trimmed.startsWith('u/')
        ? trimmed
        : newPlatform === 'reddit'
          ? `u/${trimmed}`
          : `@${trimmed}`;
    onAddCreator(formatted, formatted.replace(/^(@|u\/)/, ''), newPlatform);
    setNewHandle('');
  };

  const handleAddKeywordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newKeyword.trim();
    if (!trimmed) return;
    onAddKeyword(
      trimmed,
      newWeight,
      newWeight === 3 ? 'Hard Block' : 'Custom Rage-Bait'
    );
    setNewKeyword('');
  };

  const handleImportSubscription = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUrl = subUrl.trim();
    const cleanName = subName.trim() || 'Community List';
    let payloadText = subRawText.trim();

    if (!payloadText && cleanUrl) {
      setSubLoading(true);
      try {
        const res = await fetch(cleanUrl);
        if (res.ok) {
          payloadText = await res.text();
        }
      } catch {
        // CORS or unreachable URL fallback message
      } finally {
        setSubLoading(false);
      }
    }

    if (!payloadText) {
      onNotify(
        'Could not fetch that URL directly in the browser. Paste list contents below to import locally.'
      );
      return;
    }

    const parsed = parseImportedList(payloadText);
    if (parsed.creators.length === 0 && parsed.keywords.length === 0) {
      onNotify('No valid @handles or keywords were found in the imported list.');
      return;
    }

    onAddCustomSubscription(
      cleanName,
      cleanUrl || 'local://pasted-blocklist',
      parsed.creators,
      parsed.keywords
    );
    setSubName('');
    setSubUrl('');
    setSubRawText('');
  };

  const handleCopyExport = () => {
    navigator.clipboard?.writeText(exportOutput);
    setCopiedExport(true);
    onNotify('Copied filter rules to clipboard');
    setTimeout(() => setCopiedExport(false), 1800);
  };

  const handleDownloadExport = () => {
    const ext = exportFormat === 'json' ? 'json' : 'txt';
    const blob = new Blob([exportOutput], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `chudblock-${exportFormat}-rules.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="space-y-8">
      {/* Settings Sub-Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-[#242A25]">
        <div>
          <h1 className="text-2xl font-bold text-[#F1F5EF] tracking-tight">
            Settings & Blocklists
          </h1>
          <p className="text-sm text-[#95A094] mt-1">
            Manage blocked creators and keywords, configure community subscriptions, export filter lists, and package the browser extension.
          </p>
        </div>

        <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#141715] border border-[#262C27] self-start">
          {[
            { id: 'rules', label: 'Rules' },
            { id: 'subscriptions', label: 'Subscriptions' },
            { id: 'export', label: 'Export Rules' },
            { id: 'package', label: 'Extension Package' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() =>
                setActiveTab(tab.id as 'rules' | 'subscriptions' | 'export' | 'package')
              }
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                activeTab === tab.id
                  ? 'bg-[#252C26] text-[#F1F5EF] border border-[#3B463C]'
                  : 'text-[#8E998D] hover:text-[#DDE3DB] border border-transparent'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Extension Controls & Manifest V3 Package Download */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="lg:col-span-5 rounded-lg border border-[#262C27] bg-[#141715] px-4 py-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-sm font-semibold text-[#F1F5EF]">
              Far-Left Extremist Filter
            </div>
            <p className="text-xs text-[#95A094] mt-0.5 leading-relaxed">
              Blocks authoritarian commentators, tankie clip channels, and violent rhetoric phrases.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={config.blockFarLeftExtremists}
            onClick={onToggleFarLeft}
            className={`px-3.5 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 border ${
              config.blockFarLeftExtremists
                ? 'bg-[#212B19] text-[#B9DC7D] border-[#667F3C]'
                : 'bg-[#101311] text-[#8E998D] border-[#2C332D] hover:text-white'
            }`}
          >
            {config.blockFarLeftExtremists ? 'Enabled' : 'Disabled'}
          </button>
        </section>

        <section className="lg:col-span-7 rounded-lg border border-[#262C27] bg-[#141715] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-sm font-semibold text-[#F1F5EF]">
              Install Browser Extension (Manifest V3 Package)
            </div>
            <p className="text-xs text-[#95A094] mt-0.5 leading-relaxed">
              Packages your current rules into a ready-to-load Manifest V3 extension (.zip) for Chrome, Edge, Brave, and Firefox (Load Unpacked).
            </p>
          </div>
          <button
            type="button"
            onClick={onDownloadExtensionZip}
            disabled={zipBusy}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-md bg-[#7E9A4E] text-[#0C0E0D] text-xs font-semibold hover:bg-[#95B55E] transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{zipBusy ? 'Packaging...' : 'Download MV3 Zip'}</span>
          </button>
        </section>
      </div>

      {/* TAB 1: BLOCKED CREATORS & KEYWORDS */}
      {activeTab === 'rules' && (
        <div className="space-y-6">
          {/* Search Filter for Tables */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-[#9AA499] tabular-nums">
              Showing {filteredCreators.length} blocked creators · {filteredKeywords.length} keyword rules
            </div>
            <input
              type="text"
              value={ruleFilter}
              onChange={(e) => setRuleFilter(e.target.value)}
              placeholder="Filter creators or keywords..."
              className="sm:w-64 px-3 py-1.5 text-xs rounded-md bg-[#141715] border border-[#262C27] text-[#E6EAE4] placeholder:text-[#6D776C] focus:border-[#7E9A4E] focus:outline-none"
            />
          </div>

          {/* Two-Column Tables: Blocked Creators & Keywords */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            {/* Creators Table */}
            <section className="rounded-lg border border-[#262C27] bg-[#141715] overflow-hidden">
              <div className="px-4 py-3.5 border-b border-[#242A25] flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[#F1F5EF]">
                  Blocked Creators & Channels
                </h2>
                <span className="font-mono text-xs text-[#9AA499] tabular-nums">
                  {filteredCreators.length}
                </span>
              </div>

              <form
                onSubmit={handleAddCreatorSubmit}
                className="p-3 bg-[#101311] border-b border-[#222823] flex flex-wrap sm:flex-nowrap gap-2"
              >
                <input
                  type="text"
                  value={newHandle}
                  onChange={(e) => setNewHandle(e.target.value)}
                  placeholder="@channel or u/username"
                  className="flex-1 min-w-[140px] px-2.5 py-1.5 text-xs rounded bg-[#0C0E0D] border border-[#29302A] text-[#EEF2EC] placeholder:text-[#6B756A] focus:border-[#7E9A4E] focus:outline-none"
                />
                <select
                  value={newPlatform}
                  onChange={(e) => setNewPlatform(e.target.value as Platform)}
                  aria-label="Platform"
                  className="px-2.5 py-1.5 text-xs rounded bg-[#0C0E0D] border border-[#29302A] text-[#D5DDD3] focus:border-[#7E9A4E] focus:outline-none"
                >
                  <option value="youtube">YouTube</option>
                  <option value="x">X</option>
                  <option value="reddit">Reddit</option>
                  <option value="tiktok">TikTok</option>
                </select>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded bg-[#7E9A4E] text-[#0C0E0D] hover:bg-[#95B55E] transition-colors whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </form>

              <div className="divide-y divide-[#202621] max-h-[420px] overflow-y-auto">
                {filteredCreators.map((creator) => (
                  <div
                    key={creator.id}
                    className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-[#181C19] transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-[#EEF2EC] truncate">
                        {creator.displayName}{' '}
                        <span className="font-mono text-[#95B55E] ml-1">
                          {creator.handle}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#838E82] mt-0.5 truncate">
                        {creator.platforms.join(', ')} · {creator.category} ·{' '}
                        <span className="capitalize">{creator.source}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemoveCreator(creator.id)}
                      className="p-1.5 text-[#7E897D] hover:text-[#E36767] transition-colors shrink-0"
                      aria-label={`Remove ${creator.handle}`}
                      title="Remove rule"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
                {filteredCreators.length === 0 && (
                  <div className="px-4 py-8 text-center text-xs text-[#838E82]">
                    No blocked creators match your filter.
                  </div>
                )}
              </div>
            </section>

            {/* Keywords Table */}
            <section className="rounded-lg border border-[#262C27] bg-[#141715] overflow-hidden">
              <div className="px-4 py-3.5 border-b border-[#242A25] flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[#F1F5EF]">
                  Rage-Bait & Harassment Keywords
                </h2>
                <span className="font-mono text-xs text-[#9AA499] tabular-nums">
                  {filteredKeywords.length}
                </span>
              </div>

              <form
                onSubmit={handleAddKeywordSubmit}
                className="p-3 bg-[#101311] border-b border-[#222823] flex flex-wrap sm:flex-nowrap gap-2"
              >
                <input
                  type="text"
                  value={newKeyword}
                  onChange={(e) => setNewKeyword(e.target.value)}
                  placeholder="Enter phrase to filter..."
                  className="flex-1 min-w-[140px] px-2.5 py-1.5 text-xs rounded bg-[#0C0E0D] border border-[#29302A] text-[#EEF2EC] placeholder:text-[#6B756A] focus:border-[#7E9A4E] focus:outline-none"
                />
                <select
                  value={newWeight}
                  onChange={(e) => setNewWeight(Number(e.target.value))}
                  aria-label="Severity weight"
                  className="px-2.5 py-1.5 text-xs rounded bg-[#0C0E0D] border border-[#29302A] text-[#D5DDD3] focus:border-[#7E9A4E] focus:outline-none"
                >
                  <option value={1}>Soft (1)</option>
                  <option value={2}>Standard (2)</option>
                  <option value={3}>Hard Block (3)</option>
                </select>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded bg-[#D99B26] text-[#0C0E0D] hover:bg-[#EAB348] transition-colors whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </form>

              <div className="divide-y divide-[#202621] max-h-[420px] overflow-y-auto">
                {filteredKeywords.map((rule) => (
                  <div
                    key={rule.id}
                    className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-[#181C19] transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-mono text-[#EEF2EC] truncate">
                        "{rule.phrase}"
                      </div>
                      <div className="text-[11px] text-[#838E82] mt-0.5 truncate">
                        Weight {rule.weight}
                        {rule.weight === 3 ? ' (No exemption)' : ''} · {rule.category} ·{' '}
                        <span className="capitalize">{rule.source}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemoveKeyword(rule.id)}
                      className="p-1.5 text-[#7E897D] hover:text-[#E36767] transition-colors shrink-0"
                      aria-label={`Remove keyword ${rule.phrase}`}
                      title="Remove keyword"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
                {filteredKeywords.length === 0 && (
                  <div className="px-4 py-8 text-center text-xs text-[#838E82]">
                    No keyword rules match your filter.
                  </div>
                )}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* TAB 2: SUBSCRIBABLE COMMUNITY BLOCKLISTS */}
      {activeTab === 'subscriptions' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#F1F5EF]">
                Subscribed Community Blocklists
              </h2>
              <button
                type="button"
                onClick={onRefreshSubscriptions}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-[#141715] border border-[#262C27] text-[#C5CEC3] hover:border-[#7E9A4E] hover:text-white transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Check for updates</span>
              </button>
            </div>

            <div className="rounded-lg border border-[#262C27] bg-[#141715] divide-y divide-[#222823]">
              {subscriptions.map((sub) => (
                <div
                  key={sub.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="text-sm font-semibold text-[#F1F5EF]">{sub.name}</div>
                    <p className="text-xs text-[#9DA89C] leading-relaxed">
                      {sub.description}
                    </p>
                    <div className="text-[11px] font-mono text-[#7C877B] truncate">
                      {sub.url}
                    </div>
                    <div className="text-[11px] text-[#8E998D] tabular-nums pt-0.5">
                      {sub.creators.length} creators · {sub.keywords.length} keywords · Updated{' '}
                      {sub.lastUpdated} · Format: {sub.format}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleSubscription(sub.id)}
                    className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      sub.enabled
                        ? 'bg-[#7E9A4E] text-[#0C0E0D] hover:bg-[#95B55E]'
                        : 'bg-[#1F2520] border border-[#313B32] text-[#C5CEC3] hover:text-white'
                    }`}
                  >
                    {sub.enabled ? 'Subscribed' : 'Enable'}
                  </button>
                </div>
              ))}
            </div>
          </div>

          <section className="lg:col-span-5 rounded-lg border border-[#262C27] bg-[#141715] p-5 space-y-4">
            <h2 className="text-sm font-semibold text-[#F1F5EF]">
              Import Community List via URL or Paste
            </h2>
            <p className="text-xs text-[#95A094] leading-relaxed">
              Supports ChudBlock JSON, plain text (@handles and phrases), and uBlock Origin cosmetic lines. Auto-refreshes every 24 hours in the MV3 extension via chrome.alarms.
            </p>

            <form onSubmit={handleImportSubscription} className="space-y-3">
              <div>
                <label className="block text-xs text-[#9AA499] mb-1">List name</label>
                <input
                  type="text"
                  value={subName}
                  onChange={(e) => setSubName(e.target.value)}
                  placeholder="e.g. Clean Tech Feed Pack"
                  className="w-full px-3 py-2 text-xs rounded-md bg-[#0C0E0D] border border-[#29302A] text-[#EEF2EC] focus:border-[#7E9A4E] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-[#9AA499] mb-1">
                  Subscription URL (optional if pasting below)
                </label>
                <input
                  type="url"
                  value={subUrl}
                  onChange={(e) => setSubUrl(e.target.value)}
                  placeholder="https://example.org/lists/chudblock.json"
                  className="w-full px-3 py-2 text-xs font-mono rounded-md bg-[#0C0E0D] border border-[#29302A] text-[#EEF2EC] focus:border-[#7E9A4E] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-[#9AA499] mb-1">
                  Or paste JSON, uBlock Origin filters, or plain text
                </label>
                <textarea
                  rows={5}
                  value={subRawText}
                  onChange={(e) => setSubRawText(e.target.value)}
                  placeholder={'@outrage_channel\nu/spam_account\nculture war clickbait'}
                  className="w-full px-3 py-2 text-xs font-mono rounded-md bg-[#0C0E0D] border border-[#29302A] text-[#EEF2EC] placeholder:text-[#636D62] focus:border-[#7E9A4E] focus:outline-none resize-none"
                />
              </div>
              <button
                type="submit"
                disabled={subLoading}
                className="w-full py-2 px-4 text-xs font-semibold rounded-md bg-[#7E9A4E] text-[#0C0E0D] hover:bg-[#95B55E] transition-colors disabled:opacity-60"
              >
                {subLoading ? 'Fetching list...' : 'Subscribe and merge rules'}
              </button>
            </form>
          </section>
        </div>
      )}

      {/* TAB 3: UBLOCK ORIGIN & JSON EXPORTER */}
      {activeTab === 'export' && (
        <section className="rounded-lg border border-[#262C27] bg-[#141715] overflow-hidden">
          <div className="p-4 border-b border-[#242A25] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1 p-1 rounded-md bg-[#0C0E0D] border border-[#242A25] self-start">
              {[
                { id: 'ublock', label: 'uBlock Origin Filters' },
                { id: 'json', label: 'ChudBlock JSON' },
                { id: 'plaintext', label: 'Plain Text' },
              ].map((fmt) => (
                <button
                  key={fmt.id}
                  type="button"
                  onClick={() =>
                    setExportFormat(fmt.id as 'json' | 'ublock' | 'plaintext')
                  }
                  className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    exportFormat === fmt.id
                      ? 'bg-[#252C26] text-[#F1F5EF]'
                      : 'text-[#8E998D] hover:text-[#DDE3DB]'
                  }`}
                >
                  {fmt.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyExport}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-[#1C211D] border border-[#2F3830] text-[#E6EAE4] hover:border-[#7E9A4E] transition-colors"
              >
                {copiedExport ? (
                  <Check className="w-3.5 h-3.5 text-[#95B55E]" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedExport ? 'Copied' : 'Copy rules'}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadExport}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-[#7E9A4E] text-[#0C0E0D] hover:bg-[#95B55E] transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download file</span>
              </button>
            </div>
          </div>

          <pre className="p-4 text-xs font-mono text-[#CFD8CE] bg-[#0C0E0D] overflow-x-auto max-h-[460px] leading-relaxed">
            {exportOutput}
          </pre>
        </section>
      )}

      {/* TAB 4: EXTENSION PACKAGE & SOURCE BUNDLE */}
      {activeTab === 'package' && (
        <ExportPackageView
          embedded
          config={config}
          creators={creators}
          keywords={keywords}
          subscriptions={subscriptions}
          onNotify={onNotify}
        />
      )}
    </div>
  );
};
