/** Form controls. */

import {
  createContext, useContext, useId, type ReactElement, type ReactNode,
} from 'react';

/** O rótulo do campo à volta, para um controlo sem nome próprio o usar. */
export const FieldLabel = createContext<string | undefined>(undefined);

export function Field({
  label, hint, error, children, htmlFor,
}: {
  label?: string;
  hint?: string;
  error?: string;
  children: ReactNode;
  htmlFor?: string;
}): ReactElement {
  const labelId = useId();
  return (
    <div className="field">
      {label ? <label id={labelId} htmlFor={htmlFor}>{label}</label> : null}
      <FieldLabel.Provider value={label ? labelId : undefined}>{children}</FieldLabel.Provider>
      {error ? <span className="error">{error}</span> : null}
      {!error && hint ? <span className="hint">{hint}</span> : null}
    </div>
  );
}

/**
 * Controlled when given `value` + `onChange`; uncontrolled when given
 * `defaultValue` + `onBlur`.
 *
 * The uncontrolled form exists for fields that commit on blur. A controlled
 * input whose onChange does not write back is unusable — React reverts every
 * keystroke to the model value, so the user cannot type at all.
 */
export interface InputProps {
  id?: string;
  type?: 'text' | 'number' | 'date' | 'email';
  value?: string | number;
  defaultValue?: string | number;
  onChange?: (value: string) => void;
  onBlur?: (value: string) => void;
  placeholder?: string;
  unit?: string;
  inputMode?: 'text' | 'numeric' | 'decimal' | 'email';
  min?: number | string;
  max?: number | string;
  step?: number;
  maxLength?: number;
  invalid?: boolean;
  autoComplete?: string;
  /** Para um campo sem rótulo à vista: é o que o leitor de ecrã diz. */
  ariaLabel?: string;
}

export function Input({
  id, type = 'text', value, defaultValue, onChange, onBlur, placeholder, unit,
  inputMode, min, max, step, maxLength, invalid, autoComplete = 'off', ariaLabel,
}: InputProps): ReactElement {
  const controlled = value !== undefined;
  const fieldLabel = useContext(FieldLabel);

  const field = (
    <input
      id={id}
      className="input"
      type={type}
      {...(controlled
        ? { value, onChange: (event) => onChange?.(event.target.value) }
        : { defaultValue })}
      placeholder={placeholder}
      inputMode={inputMode}
      min={min}
      max={max}
      step={step}
      maxLength={maxLength}
      autoComplete={autoComplete}
      aria-invalid={invalid || undefined}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabel ? undefined : fieldLabel}
      onBlur={onBlur ? (event) => onBlur(event.target.value) : undefined}
    />
  );

  if (!unit) return field;
  return (
    <div className="input-unit">
      {field}
      <span className="unit">{unit}</span>
    </div>
  );
}

export interface SegmentedOption<T extends string> {
  id: T;
  label: string;
}

export function Segmented<T extends string>({
  options, value, onChange, ariaLabel,
}: {
  options: ReadonlyArray<SegmentedOption<T>>;
  value: T;
  onChange: (id: T) => void;
  ariaLabel?: string;
}): ReactElement {
  return (
    <div className="segmented" role="group" aria-label={ariaLabel}>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          aria-pressed={option.id === value}
          onClick={() => onChange(option.id)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/** Texto de várias linhas. Usa o rótulo do campo à volta, como o `Input`. */
export function TextArea({
  value, onChange, rows = 4, maxLength, placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  rows?: number;
  maxLength?: number;
  placeholder?: string;
}): ReactElement {
  const fieldLabel = useContext(FieldLabel);
  return (
    <textarea
      className="input" value={value} rows={rows} maxLength={maxLength} placeholder={placeholder}
      aria-labelledby={fieldLabel} onChange={(event) => onChange(event.target.value)}
    />
  );
}
