type SignatureProps = {
  auteur: string;
  date: string;
  className?: string;
};

export default function Signature({ auteur, date, className }: SignatureProps) {
  return (
    <p className={className}>
      Par {auteur} le {new Date(date).toLocaleDateString("fr-FR")}
    </p>
  );
}
