type SignatureArticleProps = {
  auteur: string;
  date: string;
  className?: string;
};

export default function SignatureArticle({
  auteur,
  date,
  className,
}: SignatureArticleProps) {
  return (
    <p className={className}>
      Par {auteur} le {new Date(date).toLocaleDateString("fr-FR")}
    </p>
  );
}
