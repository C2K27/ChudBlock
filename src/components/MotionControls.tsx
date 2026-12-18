import React from 'react';
import { motion, useReducedMotion } from 'motion/react';

export const TACTICAL_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

export const TACTICAL_SPRING = {
  type: 'spring' as const,
  stiffness: 560,
  damping: 36,
  mass: 0.7,
};

export interface SegmentedOption<T extends string> {
  id: T;
  label: string;
  count?: number;
}

interface SegmentedControlProps<T extends string> {
  layoutId: string;
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  fullWidth?: boolean;
  size?: 'sm' | 'md';
  variant?: 'surface' | 'underline';
  className?: string;
}

export function SegmentedControl<T extends string>({
  layoutId,
  options,
  value,
  onChange,
  ariaLabel,
  fullWidth = false,
  size = 'sm',
  variant = 'surface',
  className = '',
}: SegmentedControlProps<T>) {
  const prefersReducedMotion = useReducedMotion();

  if (variant === 'underline') {
    return (
      <div
        role="tablist"
        aria-label={ariaLabel}
        className={`flex items-center gap-5 max-w-full overflow-x-auto no-scrollbar ${
          fullWidth ? 'w-full' : ''
        } ${className}`}
      >
        {options.map((opt) => {
          const active = value === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChange(opt.id)}
              className={`relative inline-flex items-center gap-1.5 pb-2.5 font-medium transition-colors whitespace-nowrap shrink-0 ${
                size === 'md' ? 'text-[13px]' : 'text-xs'
              } ${active ? 'text-zinc-50' : 'text-zinc-500 hover:text-zinc-200'}`}
            >
              <span>{opt.label}</span>
              {typeof opt.count === 'number' && (
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    active ? 'text-zinc-300' : 'text-zinc-600'
                  }`}
                >
                  {opt.count}
                </span>
              )}
              {active && (
                <motion.span
                  layoutId={layoutId}
                  transition={prefersReducedMotion ? { duration: 0.01 } : TACTICAL_SPRING}
                  className="absolute bottom-0 inset-x-0 h-[1.5px] bg-zinc-100"
                />
              )}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-[#111113] border border-white/[0.08] max-w-full overflow-x-auto no-scrollbar ${
        fullWidth ? 'w-full' : ''
      } ${className}`}
    >
      {options.map((opt) => {
        const active = value === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.id)}
            className={`relative z-10 inline-flex items-center justify-center gap-1.5 rounded-md font-medium transition-colors whitespace-nowrap shrink-0 ${
              fullWidth ? 'flex-1' : ''
            } ${size === 'md' ? 'px-3 py-1.5 text-xs' : 'px-2.5 py-1 text-xs'} ${
              active ? 'text-zinc-50' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={prefersReducedMotion ? { duration: 0.01 } : TACTICAL_SPRING}
                className="absolute inset-0 -z-10 rounded-md bg-zinc-800/90"
              />
            )}
            <span>{opt.label}</span>
            {typeof opt.count === 'number' && (
              <span
                className={`font-mono text-[11px] tabular-nums ${
                  active ? 'text-zinc-300' : 'text-zinc-500'
                }`}
              >
                {opt.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

interface TactileSwitchProps {
  checked: boolean;
  onChange: () => void;
  ariaLabel: string;
  size?: 'sm' | 'md';
}

export const TactileSwitch: React.FC<TactileSwitchProps> = ({
  checked,
  onChange,
  ariaLabel,
  size = 'sm',
}) => {
  const prefersReducedMotion = useReducedMotion();
  const isMd = size === 'md';

  return (
    <motion.button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={onChange}
      whileTap={prefersReducedMotion ? undefined : { scale: 0.94 }}
      transition={{ duration: 0.09 }}
      className={`relative inline-flex items-center rounded-full p-0.5 transition-colors duration-150 shrink-0 select-none ${
        isMd ? 'w-10 h-[22px]' : 'w-8 h-[18px]'
      } ${checked ? 'bg-emerald-500' : 'bg-zinc-800 hover:bg-zinc-700'}`}
    >
      <motion.span
        animate={{
          x: checked ? (isMd ? 18 : 14) : 0,
        }}
        transition={prefersReducedMotion ? { duration: 0.01 } : TACTICAL_SPRING}
        className={`block rounded-full bg-white shadow-sm ${
          isMd ? 'w-[18px] h-[18px]' : 'w-3.5 h-3.5'
        }`}
      />
    </motion.button>
  );
};
