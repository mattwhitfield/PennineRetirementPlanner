import React from 'react';
import { Check, Pencil } from 'lucide-react';

interface SliderFieldProps {
  label: React.ReactNode;
  ariaLabel?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  displayValue: string;
  helperText?: string;
  onChange: (value: number) => void;
  id?: string;
  lockable?: boolean;
}

export const SliderField: React.FC<SliderFieldProps> = ({
  label,
  ariaLabel,
  value,
  min,
  max,
  step = 1,
  displayValue,
  helperText,
  onChange,
  id,
  lockable = false,
}) => {
  const [isEditing, setIsEditing] = React.useState(!lockable);
  const pct = max > min ? Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100)) : 0;
  const unlocked = !lockable || isEditing;
  const labelText = ariaLabel ?? (typeof label === 'string' ? label : 'value');

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={unlocked ? id : undefined} className="inline-flex items-center gap-1.5 text-sm font-medium text-[#344054] min-w-0">
          {label}
        </label>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="font-mono text-sm font-semibold text-[#101828] tabular-nums whitespace-nowrap">
            {displayValue}
          </span>
          {lockable && (
            <button
              type="button"
              onClick={() => setIsEditing((prev) => !prev)}
              aria-label={isEditing ? `Done editing ${labelText}` : `Edit ${labelText}`}
              title={isEditing ? 'Done editing' : 'Edit value'}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors cursor-pointer shrink-0 ${
                isEditing
                  ? 'bg-[#0F5A4B] text-white hover:bg-[#0B463A]'
                  : 'text-[#667085] hover:bg-[#F2F4F7] hover:text-[#101828]'
              }`}
            >
              {isEditing ? (
                <Check className="h-4 w-4" strokeWidth={2.5} />
              ) : (
                <Pencil className="h-3.5 w-3.5" />
              )}
            </button>
          )}
        </div>
      </div>
      {unlocked ? (
        <div className="py-1.5">
          <input
            id={id}
            type="range"
            min={min}
            max={max}
            step={step}
            value={value}
            onChange={(e) => onChange(Number(e.target.value))}
            className="pennine-slider w-full"
          />
        </div>
      ) : (
        <div className="py-2" aria-hidden="true">
          <div className="h-1.5 w-full rounded-full bg-[#EAECF0] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#0F5A4B]/70"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      )}
      {helperText && (
        <p className="text-xs text-[#667085] leading-snug">{helperText}</p>
      )}
    </div>
  );
};

interface NumberInputProps {
  label: React.ReactNode;
  value: number;
  prefix?: string;
  suffix?: string;
  min?: number;
  max?: number;
  step?: number;
  helperText?: string;
  onChange: (value: number) => void;
}

export const NumberInput: React.FC<NumberInputProps> = ({
  label,
  value,
  prefix,
  suffix,
  min = 0,
  max,
  step = 100,
  helperText,
  onChange,
}) => {
  const [focused, setFocused] = React.useState(false);
  const [text, setText] = React.useState(() => (Number.isFinite(value) ? String(value) : ''));

  React.useEffect(() => {
    if (!focused) {
      setText(Number.isFinite(value) ? String(value) : '');
    }
  }, [value, focused]);

  const commitValue = (raw: string) => {
    if (raw.trim() === '') {
      const fallback = min > 0 ? value : 0;
      const clamped = max !== undefined ? Math.min(max, Math.max(min, fallback)) : Math.max(min, fallback);
      onChange(clamped);
      setText(String(clamped));
      return;
    }
    const parsed = parseFloat(raw);
    if (Number.isNaN(parsed)) {
      setText(Number.isFinite(value) ? String(value) : String(min));
      return;
    }
    const clamped = max !== undefined ? Math.min(max, Math.max(min, parsed)) : Math.max(min, parsed);
    onChange(clamped);
    setText(String(clamped));
  };

  return (
    <label className="block space-y-1.5">
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#475467]">{label}</span>
      <div className="flex items-center rounded-lg border border-[#D0D5DD] bg-white transition-colors focus-within:border-[#0F5A4B] focus-within:ring-2 focus-within:ring-[#0F5A4B]/15">
        {prefix && (
          <span className="pl-3 pr-1 text-sm font-mono text-[#667085] select-none">{prefix}</span>
        )}
        <input
          type="number"
          inputMode="decimal"
          value={text}
          min={min}
          max={max}
          step="any"
          onFocus={() => setFocused(true)}
          onBlur={(e) => {
            setFocused(false);
            commitValue(e.target.value);
          }}
          onChange={(e) => {
            const raw = e.target.value;
            setText(raw);
            if (raw.trim() === '') return;
            const parsed = parseFloat(raw);
            if (Number.isNaN(parsed)) return;
            const inRange = parsed >= min && (max === undefined || parsed <= max);
            if (inRange) {
              onChange(parsed);
            }
          }}
          className={`w-full min-h-[42px] bg-transparent font-mono text-sm font-medium text-[#101828] tabular-nums outline-none ${
            prefix ? 'pl-1' : 'pl-3'
          } ${suffix ? 'pr-1' : 'pr-3'}`}
        />
        {suffix && (
          <span className="pr-3 pl-1 text-xs font-medium text-[#667085] select-none">{suffix}</span>
        )}
      </div>
      {helperText && <span className="block text-[11px] text-[#667085] leading-tight">{helperText}</span>}
    </label>
  );
};

interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

interface SegmentedControlProps<T extends string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  size?: 'sm' | 'md';
  fullWidth?: boolean;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  size = 'sm',
  fullWidth = false,
}: SegmentedControlProps<T>) {
  return (
    <div
      className={`inline-flex items-center gap-0.5 rounded-lg bg-[#EAECF0] p-1 ${
        fullWidth ? 'w-full' : ''
      }`}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={`${fullWidth ? 'flex-1' : ''} whitespace-nowrap shrink-0 rounded-md font-medium transition-all cursor-pointer ${
              size === 'sm' ? 'min-h-[32px] px-2.5 text-xs' : 'min-h-[38px] px-3.5 text-xs sm:text-sm'
            } ${
              active
                ? 'bg-white text-[#101828] shadow-xs'
                : 'text-[#475467] hover:text-[#101828]'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

interface SuccessRingProps {
  pct: number;
  size?: number;
}

export const SuccessRing: React.FC<SuccessRingProps> = ({ pct, size = 112 }) => {
  const clamped = Math.max(0, Math.min(100, pct));
  const strokeWidth = 10;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;

  const color = clamped >= 85 ? '#0F5A4B' : clamped >= 70 ? '#B45309' : '#DC2626';
  const trackColor = clamped >= 85 ? '#D6EDE8' : clamped >= 70 ? '#FEF3C7' : '#FEE2E2';
  const statusLabel = clamped >= 85 ? 'Strong' : clamped >= 70 ? 'Moderate' : 'At risk';

  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={trackColor}
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          style={{ transition: 'stroke-dashoffset 280ms cubic-bezier(0.16, 1, 0.3, 1)' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="font-mono text-2xl font-semibold tracking-tight text-[#101828] tabular-nums leading-none">
          {Math.round(clamped)}%
        </span>
        <span className="mt-1 text-[11px] font-medium text-[#475467]">{statusLabel}</span>
      </div>
    </div>
  );
};
