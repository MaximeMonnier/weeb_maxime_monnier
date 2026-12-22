import FormField, { type FieldProps } from "./FormField";

type InputProps = React.InputHTMLAttributes<HTMLInputElement> &
  FieldProps & {
    ref?: React.Ref<HTMLInputElement>;
  };

// Ce que reçoit un champ partagé : tout `Input`, le retour de `register` étalé compris.
// `name` n'est pas dans le type : il vient de `register`, étalé par l'appelant.
export type ChampProps = Omit<React.ComponentProps<typeof Input>, "label" | "name">;

export default function Input({
  label,
  error,
  helperText,
  required,
  fullWidth,
  className,
  id,
  type = "text",
  ref,
  ...props
}: InputProps) {
  return (
    <FormField
      label={label}
      error={error}
      helperText={helperText}
      required={required}
      fullWidth={fullWidth}
      id={id}
      className={className}
    >
      {(attributes) => (
        <input ref={ref} type={type} {...attributes} {...props} />
      )}
    </FormField>
  );
}
