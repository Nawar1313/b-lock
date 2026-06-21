import type { ReactNode } from 'react';

interface FieldProps {
  label: string;
  /** Optional helper text shown under the input. Use for hints / errors. */
  hint?: string;
  /** Marks the label with an asterisk; doesn't enforce HTML required. */
  required?: boolean;
  className?: string;
  children: ReactNode;
}

/**
 * Form-field wrapper used in every modal so labels, spacing and hints
 * stay visually consistent. The actual <input>/<select> is passed in as
 * children so each form keeps full control of its props.
 */
export function Field({ label, hint, required, className = '', children }: FieldProps) {
  return (
    <label className={`flex flex-col gap-1.5 ${className}`}>
      <span className="text-[11px] text-[var(--text3)]">
        {label}{required && <span className="text-[var(--red)] mr-1">*</span>}
      </span>
      {children}
      {hint && <span className="text-[10px] text-[var(--text3)]">{hint}</span>}
    </label>
  );
}
