'use client';

import React from 'react';

export interface SwitchProps {
  id?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
}

export const Switch: React.FC<SwitchProps> = ({
  id,
  checked,
  onChange,
  label,
  description,
  disabled = false,
}) => {
  const switchId = id || `switch-${label.toLowerCase().replace(/\s+/g, '-')}`;

  return (
    <div className="flex items-center justify-between gap-4 py-2 min-h-[44px]">
      <div className="flex flex-col">
        <label
          htmlFor={switchId}
          className="font-label text-[14px] md:text-[15px] font-semibold text-deep-teal cursor-pointer select-none"
        >
          {label}
        </label>
        {description && (
          <p className="font-body text-[12px] md:text-[13px] text-muted-teal leading-normal mt-0.5">
            {description}
          </p>
        )}
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        <span aria-hidden="true" className="font-label text-[13px] font-medium text-muted-teal">
          {checked ? 'On' : 'Off'}
        </span>
        <button
          id={switchId}
          type="button"
          role="switch"
          aria-checked={checked}
          disabled={disabled}
          onClick={() => onChange(!checked)}
          className={`apple-button relative inline-flex h-[28px] w-[50px] shrink-0 items-center rounded-full p-1 border transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine focus-visible:ring-offset-2 focus-visible:ring-offset-cream ${
            checked
              ? 'bg-deep-teal border-deep-teal'
              : 'bg-sand border-[rgba(11,59,60,0.2)]'
          }`}
        >
          <span
            className={`pointer-events-none inline-block h-[20px] w-[20px] rounded-full bg-cream shadow-sm transition-transform duration-200 ease-out motion-reduce:transition-none ${
              checked ? 'translate-x-[22px]' : 'translate-x-0'
            }`}
          />
        </button>
      </div>
    </div>
  );
};
