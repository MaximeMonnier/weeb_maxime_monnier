import Button from "./Button";

type BoutonEnvoiProps = {
  enCours: boolean;
  fullWidth?: boolean;
  children: React.ReactNode;
};

export default function BoutonEnvoi({ enCours, fullWidth, children }: BoutonEnvoiProps) {
  return (
    <div className="flex justify-center">
      <Button
        type="submit"
        variant="primary"
        size="lg"
        disabled={enCours}
        fullWidth={fullWidth}
      >
        {enCours ? "Veuillez patienter…" : children}
      </Button>
    </div>
  );
}
