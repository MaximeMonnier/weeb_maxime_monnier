import { Suspense, useEffect, useRef, useState } from "react";
import NavBar from "../components/common/Navigation/NavBar";
import Footer from "../components/common/Footer";
import { Outlet, useLocation, useNavigationType } from "react-router-dom";
import { ErrorBoundary } from "react-error-boundary";
import PageEnErreur from "../pages/PageEnErreur";

// Le texte visible est masqué aux lecteurs d'écran : la région live du gabarit l'annonce à sa place.
function EnAttente({ onChange }: { onChange: (enAttente: boolean) => void }) {
  useEffect(() => {
    onChange(true);
    return () => onChange(false);
  }, [onChange]);

  return (
    <p className="container-custom" aria-hidden="true">
      Chargement…
    </p>
  );
}

export default function MainLayout() {
  const location = useLocation();
  const [enAttente, setEnAttente] = useState(false);
  const navigationType = useNavigationType();
  const main = useRef<HTMLElement>(null);
  // La dernière adresse vue écarte l'ouverture du site.
  const derniere = useRef(location);

  useEffect(() => {
    const { key, pathname, search } = derniere.current;
    derniere.current = location;
    if (key === location.key) return;
    // `?q=` et `?category=` filtrent la page sans la quitter.
    if (pathname === location.pathname && search !== location.search) return;
    // Au retour arrière, le navigateur rend sa position à une page déjà à sa hauteur : une liste
    // sort de `memoireDesListes`, un article relu, lui, la perd.
    if (navigationType === "POP") return;
    window.scrollTo(0, 0);
    main.current?.focus({ preventScroll: true });
  }, [location, navigationType]);

  return (
    <div className="min-h-screen flex flex-col">
      <NavBar />
      {/* Toujours montée : une région live apparue avec son texte n'est pas annoncée. */}
      <p role="status" className="sr-only">
        {enAttente ? "Chargement…" : ""}
      </p>
      {/* Sans `tabIndex`, `focus()` ne prend pas ; sans `outline-none`, le contour entoure toute la page. */}
      <main ref={main} tabIndex={-1} className="flex-1 pt-48 md:pt-52 outline-none">
        <ErrorBoundary FallbackComponent={PageEnErreur} resetKeys={[location.key]}>
          {/* La clé remonte la page, d'un article à l'autre aussi : sans elle, l'ancienne resterait pendant l'attente. */}
          <Suspense key={location.pathname} fallback={<EnAttente onChange={setEnAttente} />}>
            <Outlet />
          </Suspense>
        </ErrorBoundary>
      </main>
      <Footer />
    </div>
  );
}
