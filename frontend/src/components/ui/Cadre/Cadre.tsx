import { cx } from "../../../lib/cx";

const LARGEURS = { md: "max-w-md", "2xl": "max-w-2xl" } as const;

type CadreProps = {
  largeur?: keyof typeof LARGEURS;
  children: React.ReactNode;
};

export default function Cadre({ largeur = "md", children }: CadreProps) {
  return (
    <div className={cx("w-full my-8 border border-line p-6 rounded-lg", LARGEURS[largeur])}>
      {children}
    </div>
  );
}
