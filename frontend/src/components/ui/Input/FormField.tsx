import { useId } from "react";
import { cx } from "../../../lib/cx";

// Input et Textarea transmettent tout : les valeurs par défaut se posent ici seulement.
export type FieldProps = {
  label?: string;
  error?: string;
  helperText?: string;
  required?: boolean;
  fullWidth?: boolean;
};

type FieldAttributes = {
  id: string;
  className: string;
  "aria-invalid": boolean;
  "aria-required": true | undefined;
  "aria-describedby": string | undefined;
};

type FormFieldProps = FieldProps & {
  id?: string;
  className?: string;
  children: (attributes: FieldAttributes) => React.ReactNode;
};

export default function FormField({
  label,
  error,
  helperText,
  required = false,
  fullWidth = false,
  id,
  className,
  children,
}: FormFieldProps) {
  const generatedId = useId();
  const fieldId = id || generatedId;
  const hasError = !!error;

  return (
    <div className={cx(fullWidth && "w-full")}>
      {label && (
        <label
          htmlFor={fieldId}
          className={cx("form-label", required && "form-label-required")}
        >
          {label}
        </label>
      )}

      {children({
        id: fieldId,
        className: cx(
          "form-input",
          hasError && "error",
          className
        ),
        "aria-invalid": hasError,
        "aria-required": required || undefined,
        "aria-describedby": error
          ? `${fieldId}-error`
          : helperText
            ? `${fieldId}-helper`
            : undefined,
      })}

      {error && (
        <p id={`${fieldId}-error`} className="form-error-message">
          {error}
        </p>
      )}

      {helperText && !error && (
        <p id={`${fieldId}-helper`} className="form-helper-text">
          {helperText}
        </p>
      )}
    </div>
  );
}
