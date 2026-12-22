import React, { useEffect, useState } from 'react';
import { Check, Copy, Eye, EyeOff, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { TACTICAL_EASE, TACTICAL_SPRING } from './MotionControls';

export const MONERO_ADDRESS =
  '84mcKLoCHRAjUugKx7Ru5vQFkU671xZYac8qczU6BLtH4HRsp6JgcE5Zri1YEDgyRo2B2ex739BupUsG5jgdbyVdJt8eCVd';

interface MoneroDonateModalProps {
  open: boolean;
  onClose: () => void;
}

export const MoneroDonateModal: React.FC<MoneroDonateModalProps> = ({ open, onClose }) => {
  const prefersReducedMotion = useReducedMotion();
  const [showAddress, setShowAddress] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(MONERO_ADDRESS);
    } catch {
      const el = document.createElement('textarea');
      el.value = MONERO_ADDRESS;
      el.style.position = 'fixed';
      el.style.opacity = '0';
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="monero-donate-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={prefersReducedMotion ? { duration: 0.01 } : { duration: 0.14, ease: TACTICAL_EASE }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
        >
          <motion.div
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 4 }}
            transition={prefersReducedMotion ? { duration: 0.01 } : TACTICAL_SPRING}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-xl border border-white/[0.1] bg-[#111113] p-5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <h2
                  id="monero-donate-title"
                  className="text-sm font-semibold text-zinc-100 tracking-tight"
                >
                  Donate with Monero (XMR)
                </h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Scan the QR code or copy the receiving address below.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Monero donation dialog"
                className="p-1.5 rounded-md text-zinc-400 hover:text-white hover:bg-white/[0.06] transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex justify-center py-2">
              <div className="rounded-xl bg-white p-3">
                <img
                  src="/assets/monero-qr.png"
                  alt="Monero XMR donation QR code"
                  referrerPolicy="no-referrer"
                  className="w-48 h-48 block"
                />
              </div>
            </div>

            <div className="mt-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-zinc-400 font-medium">Monero Address</span>
                <button
                  type="button"
                  onClick={() => setShowAddress((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 text-zinc-400 hover:text-zinc-100 transition-colors whitespace-nowrap"
                >
                  {showAddress ? (
                    <>
                      <EyeOff className="w-3.5 h-3.5" />
                      <span>Hide</span>
                    </>
                  ) : (
                    <>
                      <Eye className="w-3.5 h-3.5" />
                      <span>Show</span>
                    </>
                  )}
                </button>
              </div>

              {showAddress ? (
                <div className="rounded-lg border border-white/[0.08] bg-[#09090B] px-3 py-2.5">
                  <code className="block font-mono text-[11px] leading-relaxed text-zinc-200 break-all select-all">
                    {MONERO_ADDRESS}
                  </code>
                </div>
              ) : (
                <div className="rounded-lg border border-white/[0.06] bg-[#09090B] px-3 py-2.5 text-xs text-zinc-500">
                  Address hidden · Click Show to reveal or Copy below
                </div>
              )}

              <button
                type="button"
                onClick={handleCopy}
                className={`w-full h-9 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                  copied
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/35'
                    : 'bg-white text-zinc-950 hover:bg-zinc-200'
                }`}
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Address copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Monero address</span>
                  </>
                )}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
