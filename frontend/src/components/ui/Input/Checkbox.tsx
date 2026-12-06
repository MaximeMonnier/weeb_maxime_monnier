import FormField, { type FieldProps } from "./FormField";
import { cx } from "../../../lib/cx";

type CheckboxProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> &
  FieldProps & {
    ref?: React.Ref<HTMLInputElement>;
  };

// Le libellé suit la case, et `form-input`, faite pour un champ texte, ne lui sert pas.
export default function Checkbox({
  label,
  error,
  helperText,
  required,
  fullWidth,
  className,
  id,
  ref,
  ...props
}: CheckboxProps) {
  return (
    <FormField
      error={error}
      helperText={helperText}
      required={required}
      fullWidth={fullWidth}
      id={id}
    >
      {(attributes) => (
        <div className="flex items-center gap-2">
          <input
            ref={ref}
            type="checkbox"
            id={attributes.id}
            aria-invalid={attributes["aria-invalid"]}
            aria-required={attributes["aria-required"]}
            aria-describedby={attributes["aria-describedby"]}
            {...props}
            className={cx(
              "size-4 shrink-0 cursor-pointer accent-accent",
              className,
            )}
          />
          {label && (
            <label htmlFor={attributes.id} className="cursor-pointer text-ink">
              {label}
            </label>
          )}
        </div>
      )}
    </FormField>
  );
}
