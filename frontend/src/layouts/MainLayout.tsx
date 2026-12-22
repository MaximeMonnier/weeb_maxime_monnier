import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import NavBar from "../components/common/Navigation/NavBar";
import Footer from "../components/common/Footer";
import EnAttente from "../components/ui/Attente/EnAttente";
import { AnnonceAttente } from "../lib/annonceAttente";
import { Outlet, useLocation, useNavigationType } from "react-router-dom";
import { ErrorBoundary } from "react-error-boundary";
import PageEnErreur from "../pages/PageEnErreur";

export default function MainLayout() {
  const location = useLocation();
  const [attentes, setAttentes] = useState(0);
  const compterLesAttentes = useCallback((ecart: 1 | -1) => setAttentes((n) => n + ecart), []);
  const navigationType = useNavigationType();
  const main = useRef<HTMLElement>(null);
  // La dernière adresse vue écarte l'ouverture du site.
  const derniere = useRef(location);

  useEffect(() => {
    const { key, pathname } = derniere.current;
    derniere.current = location;
    if (key === location.key) return;
    // Un filtre se signale (`ETAT_FILTRE`) : un autre lien vers la même page, « Blog », la remonte.
    if (pathname === location.pathname && location.state?.filtre) return;
    // Au retour arrière, le navigateur rend sa position à une page déjà à sa hauteur : listes et
    // articles sortent du cache des requêtes.
    if (navigationType === "POP") return;
    window.scrollTo(0, 0);
    main.current?.focus({ preventScroll: true });
  }, [location, navigationType]);

  return (
    <div className="min-h-screen flex flex-col">
      <NavBar />
      {/* Toujours montée : une région live apparue avec son texte n'est pas annoncée. */}
      <p role="status" className="sr-only">
        {attentes > 0 ? "Chargement…" : ""}
      </p>
      {/* Sans `tabIndex`, `focus()` ne prend pas ; sans `outline-none`, le contour entoure toute la page. */}
      <main ref={main} tabIndex={-1} className="flex-1 pt-48 md:pt-52 outline-none">
        <ErrorBoundary FallbackComponent={PageEnErreur} resetKeys={[location.key]}>
          <AnnonceAttente value={compterLesAttentes}>
            {/* La clé remonte la page, d'un article à l'autre aussi : sans elle, l'ancienne resterait pendant l'attente. */}
            <Suspense
              key={location.pathname}
              fallback={
                <div className="container-custom">
                  <EnAttente />
                </div>
              }
            >
              <Outlet />
            </Suspense>
          </AnnonceAttente>
        </ErrorBoundary>
      </main>
      <Footer />
    </div>
  );
}
