import { useNavigate } from "react-router-dom";
import { apiFetch } from "../lib/api";
import { clearTokens } from "../lib/tokens";
import { CHEMINS } from "../lib/navigation";
import { MOT_DE_PASSE_REQUIS, erreursDe, regleRequise } from "../lib/validationRules";
import { useForm } from "../hooks/useForm";
import type { FormErrors } from "../hooks/useForm";
import { useIsAuthenticated } from "../hooks/useIsAuthenticated";
import { Input } from "../components/ui/Input";
import Button from "../components/ui/Button/Button";
import Cadre from "../components/ui/Cadre/Cadre";
import HeroTitle from "../components/ui/Title/HeroTitle";
import TitreDOnglet from "../components/ui/Title/TitreDOnglet";
import ErrorAlert from "../components/ui/Alert/ErrorAlert";
import ReserveAuxMembres from "../components/common/Compte/ReserveAuxMembres";

type FormData = { password: string };

const CHAMPS = ["password"] as const;

const VALEURS_INITIALES: FormData = { password: "" };

const reglesDeSaisie = (formData: FormData): FormErrors<FormData> =>
  erreursDe({ password: regleRequise(formData.password, MOT_DE_PASSE_REQUIS) });

const DeleteAccount = () => {
  const isAuthenticated = useIsAuthenticated();
  const navigate = useNavigate();

  const { formData, errors, formError, isSubmitting, handleChange, submit } =
    useForm<FormData>(VALEURS_INITIALES);

  const handleSubmit = (e: React.FormEvent) =>
    submit(e, {
      rules: reglesDeSaisie,
      fields: CHAMPS,
      send: async (values) => {
        await apiFetch<null>("/auth/account/", {
          method: "DELETE",
          body: JSON.stringify({ password: values.password }),
        });
        // Pas `logout()` : le compte supprimé n'a plus de refresh à révoquer.
        clearTokens();
        navigate(CHEMINS.accueil, { replace: true });
      },
    });

  return (
    <div className="container-custom">
      <TitreDOnglet>Supprimer mon compte</TitreDOnglet>
      <div className="flex flex-col items-center justify-center">
        <HeroTitle
          line1={<>Supprimer mon compte</>}
          line2="Une suppression définitive, sans retour possible"
        />

        <Cadre>
          {!isAuthenticated ? (
            <ReserveAuxMembres action="pour supprimer votre compte" />
          ) : (
            <form onSubmit={handleSubmit}>
              <p className="mb-6">
                La suppression est définitive : votre compte, tous les articles que
                vous avez publiés et vos commentaires seront effacés, sans possibilité
                de les récupérer.
              </p>

              <ErrorAlert message={formError} />

              <div className="space-y-6">
                <Input
                  label="Mot de passe"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="••••••••"
                  value={formData.password}
                  onChange={handleChange}
                  helperText="Redonnez votre mot de passe pour confirmer"
                  error={errors.password}
                  required
                  fullWidth
                />

                <div className="flex justify-center">
                  <Button
                    type="submit"
                    variant="primary"
                    size="lg"
                    disabled={isSubmitting}
                    fullWidth
                  >
                    {isSubmitting ? "Veuillez patienter…" : "Supprimer définitivement"}
                  </Button>
                </div>
              </div>
            </form>
          )}
        </Cadre>
      </div>
    </div>
  );
};

export default DeleteAccount;
