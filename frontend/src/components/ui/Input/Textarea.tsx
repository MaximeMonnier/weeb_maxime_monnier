import { cx } from "../../../lib/cx";
import FormField, { type FieldProps } from "./FormField";

type TextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement> &
  FieldProps & {
    ref?: React.Ref<HTMLTextAreaElement>;
  };

export default function Textarea({
  label,
  error,
  helperText,
  required,
  fullWidth,
  className,
  id,
  rows = 5,
  ref,
  ...props
}: TextareaProps) {
  return (
    <FormField
      label={label}
      error={error}
      helperText={helperText}
      required={required}
      fullWidth={fullWidth}
      id={id}
      className={cx("form-textarea", className)}
    >
      {(attributes) => (
        <textarea ref={ref} rows={rows} {...attributes} {...props} />
      )}
    </FormField>
  );
}
