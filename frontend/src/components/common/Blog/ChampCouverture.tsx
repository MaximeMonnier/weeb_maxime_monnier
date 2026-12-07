import { Input } from "../../ui/Input";
import Button from "../../ui/Button/Button";
import { TEXTE_AIDE_COUVERTURE, TYPES_IMAGE } from "./couverture";

type ChampCouvertureProps = {
  ref: React.Ref<HTMLInputElement>;
  apercu: string | null;
  error?: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onRetirer: () => void;
};

const ChampCouverture = ({
  ref,
  apercu,
  error,
  onChange,
  onRetirer,
}: ChampCouvertureProps) => {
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
