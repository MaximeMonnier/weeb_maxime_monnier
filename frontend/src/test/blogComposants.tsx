import { Link, useLocation, useNavigate } from "react-router-dom";

import { LIEN_BLOG } from "../lib/navigation";

export function PageDeConnexion() {
  const { state } = useLocation() as { state: { depuis?: string } | null };
  return (
    <>
      <p>Page de connexion</p>
      <p>Origine : {state?.depuis}</p>
    </>
  );
}

export function SondeDAdresse() {
  const { pathname, search } = useLocation();
  const naviguer = useNavigate();
  return (
    <>
      <p data-testid="adresse">{`${pathname}${search}`}</p>
      <Link to={`${LIEN_BLOG.to}?q=autre`}>Autre adresse</Link>
      <button type="button" onClick={() => naviguer(-1)}>
        Page précédente
      </button>
    </>
  );
}
