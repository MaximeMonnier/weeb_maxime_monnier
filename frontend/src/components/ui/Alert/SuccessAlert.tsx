type SuccessAlertProps = {
  message?: React.ReactNode;
};

export default function SuccessAlert({ message }: SuccessAlertProps) {
  // Toujours monté : une région live apparue avec son texte n'est pas annoncée.
  return (
    <p role="status" className="form-alert-success">
      {message}
    </p>
  );
}
