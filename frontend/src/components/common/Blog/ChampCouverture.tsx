import { useEffect } from "react";
import { Input } from "../../ui/Input";
import Button from "../../ui/Button/Button";
import { TEXTE_AIDE_COUVERTURE, TYPES_IMAGE, type ChoixDeCouverture } from "./couverture";

type ChampCouvertureProps = {
  ref: React.Ref<HTMLInputElement>;
  image: ChoixDeCouverture;
  apercuDeLArticle: string | null;
  error?: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onRetirer: () => void;
};

const ChampCouverture = ({
  ref,
  image,
  apercuDeLArticle,
  error,
  onChange,
  onRetirer,
}: ChampCouvertureProps) => {
  const apercuChoisi = image !== null && image !== "retiree" ? image.apercu : null;
  useEffect(
    () => () => {
      if (apercuChoisi) URL.revokeObjectURL(apercuChoisi);
    },
    [apercuChoisi],
  );
  const apercu =
    apercuChoisi ?? (image === "retiree" ? null : apercuDeLArticle);

  return (
    <>
      <Input
        ref={ref}
        label="Image de couverture"
        name="cover"
        type="file"
        accept={TYPES_IMAGE.join(",")}
        onChange={onChange}
        error={error}
        helperText={TEXTE_AIDE_COUVERTURE}
        fullWidth
      />

      {apercu && (
        <div className="space-y-3">
          <img
            src={apercu}
            alt="Aperçu de l'image de couverture"
            className="aspect-video w-full object-cover rounded-lg"
          />
          <Button type="button" variant="outline" size="sm" onClick={onRetirer}>
            Retirer l'image
          </Button>
        </div>
      )}
    </>
  );
};

export default ChampCouverture;
