import React, { useMemo, useState } from 'react';
import { Check, Copy, Download, FileCode2, Package } from 'lucide-react';
import { BANNER_PATH } from '../data/starterData';
import {
  downloadExtensionZip,
  generateExtensionFiles,
} from '../engine/extensionGenerator';
import {
  BlockedCreator,
  ChudBlockConfig,
  CommunitySubscription,
  KeywordRule,
} from '../types/chudblock';

interface ExportPackageViewProps {
  embedded?: boolean;
  config: ChudBlockConfig;
  creators: BlockedCreator[];
  keywords: KeywordRule[];
  subscriptions: CommunitySubscription[];
  onNotify: (msg: string) => void;
}

export const ExportPackageView: React.FC<ExportPackageViewProps> = ({
  embedded = false,
  config,
  creators,
  keywords,
  subscriptions,
  onNotify,
}) => {
  const files = useMemo(
    () => generateExtensionFiles(config, creators, keywords, subscriptions),
    [config, creators, keywords, subscriptions]
  );

  const [selectedPath, setSelectedPath] = useState<string>('README.md');
  const [copiedFile, setCopiedFile] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);

  const selectedFile =
    files.find((f) => f.path === selectedPath) || files[0];

  const handleCopyCurrent = () => {
    navigator.clipboard?.writeText(selectedFile.content);
    setCopiedFile(true);
    onNotify(`Copied ${selectedFile.path}`);
    setTimeout(() => setCopiedFile(false), 1800);
  };

  const handleDownloadSingle = () => {
    const blob = new Blob([selectedFile.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = selectedFile.path;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleDownloadZip = async () => {
    setDownloadingZip(true);
    try {
      await downloadExtensionZip(config, creators, keywords, subscriptions);
      onNotify('Downloaded chudblock-mv3-extension.zip');
    } finally {
      setDownloadingZip(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      {!embedded && (
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-[#242A25]">
          <div>
            <h1 className="text-2xl font-bold text-[#F1F5EF] tracking-tight">
              Manifest V3 Extension Package
            </h1>
            <p className="text-sm text-[#95A094] mt-1">
              Load-ready Manifest V3 browser extension package bundled with {creators.length} creators, {keywords.length} keywords, icon, and banner.
            </p>
          </div>

          <button
            type="button"
            onClick={handleDownloadZip}
            disabled={downloadingZip}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md bg-[#7E9A4E] text-[#0C0E0D] text-xs font-semibold hover:bg-[#95B55E] transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <Package className="w-4 h-4" />
            <span>{downloadingZip ? 'Building ZIP...' : 'Download MV3 Extension (.zip)'}</span>
          </button>
        </div>
      )}

      {/* Bundled README with Banner */}
      <section className="rounded-lg border border-[#262C27] bg-[#141715] overflow-hidden">
        <div className="px-4 py-3 border-b border-[#242A25] flex items-center justify-between gap-3 bg-[#101311]">
          <div className="text-xs font-medium text-[#C5CEC3]">
            README.md
          </div>
          <button
            type="button"
            onClick={() => {
              const readme = files.find((f) => f.path === 'README.md');
              if (readme) {
                navigator.clipboard?.writeText(readme.content);
                onNotify('Copied README.md markdown');
              }
            }}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#95B55E] hover:text-[#B9DC7D]"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>Copy Markdown</span>
          </button>
        </div>

        <div className="p-6 max-w-4xl space-y-5">
          {/* Banner Image */}
          <div className="rounded-md overflow-hidden border border-[#282F29] bg-[#0C0E0D]">
            <img
              src={BANNER_PATH}
              alt="ChudBlock README banner"
              referrerPolicy="no-referrer"
              className="w-full max-h-[300px] object-cover object-center"
            />
          </div>

          {/* Title */}
          <div className="pt-1">
            <h2 className="text-xl font-bold text-[#F1F5EF] leading-tight">ChudBlock</h2>
            <p className="text-xs text-[#9AA499] mt-0.5">
              Lightweight, privacy-first Manifest V3 extension filtering far-right and far-left extremists, toxic creators, and rage-bait on YouTube, X, Reddit, and TikTok.
            </p>
          </div>

          {/* Short Direct Feature Bullets */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2 border-t border-[#222823] text-xs leading-relaxed text-[#CFD8CE]">
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-[#F1F5EF]">What It Does</h3>
              <ul className="space-y-1.5 list-disc pl-4 text-[#B7C1B5]">
                <li>
                  <strong className="text-[#E6EAE4]">Works on install:</strong> Built-in starter blocklist ({creators.length} creators, {keywords.length} keywords) with an independent toggle for far-left extremists and tankie clip channels.
                </li>
                <li>
                  <strong className="text-[#E6EAE4]">One-click blocking:</strong> Adds compact block buttons on cards and comments plus a right-click menu action.
                </li>
                <li>
                  <strong className="text-[#E6EAE4]">Context Shield:</strong> Blocks hate speech and rage-bait locally while sparing journalism, research, and critique.
                </li>
                <li>
                  <strong className="text-[#E6EAE4]">Options &amp; subscriptions:</strong> Manage creators, keywords, far-left filtering, community URLs, and JSON/uBlock Origin exports.
                </li>
                <li>
                  <strong className="text-[#E6EAE4]">Clean feeds:</strong> Collapses blocked items into a subtle bar with one-click Peek, or switches to full removal or blur.
                </li>
              </ul>
            </div>

            <div className="space-y-4">
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-[#F1F5EF]">Quick Install</h3>
                <ol className="space-y-1.5 list-decimal pl-4 text-[#B7C1B5]">
                  <li>Download and unzip the extension archive.</li>
                  <li>
                    <strong className="text-[#E6EAE4]">Chrome / Edge / Brave:</strong> Open{' '}
                    <code className="font-mono text-[#EAB348]">chrome://extensions</code>, enable Developer mode, and load unpacked.
                  </li>
                  <li>
                    <strong className="text-[#E6EAE4]">Firefox:</strong> Open{' '}
                    <code className="font-mono text-[#EAB348]">about:debugging</code> and load{' '}
                    <code className="font-mono text-[#EAB348]">manifest.json</code>.
                  </li>
                </ol>
              </div>

              <div className="space-y-1 pt-2 border-t border-[#222823]">
                <h3 className="text-sm font-semibold text-[#F1F5EF]">Privacy</h3>
                <p className="text-[#B7C1B5]">
                  All DOM scanning and text matching run strictly on your device. Browsing history and watch habits are never sent to external servers.
                </p>
                <p className="text-[#8E998D] pt-1">
                  Optional support:{' '}
                  <a
                    href="https://buymeacoffee.com/zhmurki"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#EAB348] hover:underline"
                  >
                    buymeacoffee.com/zhmurki
                  </a>
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Source Bundle Inspector */}
      <section className="rounded-lg border border-[#262C27] bg-[#141715] overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* File Sidebar */}
          <div className="lg:col-span-3 border-b lg:border-b-0 lg:border-r border-[#242A25] bg-[#101311] p-3 space-y-1">
            <div className="px-2 py-1.5 text-[11px] font-medium text-[#879286]">
              Generated MV3 Files ({files.length} + 2 assets)
            </div>
            {files.map((file) => {
              const active = file.path === selectedFile.path;
              return (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => setSelectedPath(file.path)}
                  className={`w-full flex items-center gap-2 px-2.5 py-2 rounded text-left text-xs font-mono transition-colors ${
                    active
                      ? 'bg-[#212822] text-[#F1F5EF] border border-[#364137]'
                      : 'text-[#96A195] hover:text-[#E6EAE4] border border-transparent'
                  }`}
                >
                  <FileCode2 className="w-3.5 h-3.5 text-[#7E9A4E] shrink-0" />
                  <span className="truncate">{file.path}</span>
                </button>
              );
            })}
            <div className="pt-2 mt-2 border-t border-[#202621] px-2 text-[11px] font-mono text-[#7C877B] space-y-1">
              <div>+ assets/banner.jpg</div>
              <div>+ icons/icon128.png</div>
            </div>
          </div>

          {/* Code Viewer */}
          <div className="lg:col-span-9 flex flex-col min-w-0">
            <div className="px-4 py-3 border-b border-[#242A25] flex flex-wrap items-center justify-between gap-3 bg-[#141715]">
              <div className="min-w-0">
                <div className="text-xs font-mono font-semibold text-[#F1F5EF]">
                  {selectedFile.path}
                </div>
                <div className="text-[11px] text-[#8E998D] mt-0.5">
                  {selectedFile.summary}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleCopyCurrent}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-[#1C211D] border border-[#2F3830] text-[#E6EAE4] hover:border-[#7E9A4E]"
                >
                  {copiedFile ? (
                    <Check className="w-3.5 h-3.5 text-[#95B55E]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedFile ? 'Copied' : 'Copy'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadSingle}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-[#1C211D] border border-[#2F3830] text-[#E6EAE4] hover:border-[#D99B26]"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Save file</span>
                </button>
              </div>
            </div>

            <pre className="p-4 text-xs font-mono text-[#CFD8CE] bg-[#0C0E0D] overflow-x-auto max-h-[500px] leading-relaxed">
              {selectedFile.content}
            </pre>
          </div>
        </div>
      </section>
    </div>
  );
};
