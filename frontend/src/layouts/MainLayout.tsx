import { Suspense, useEffect, useRef } from "react";
import NavBar from "../components/common/Navigation/NavBar";
import Footer from "../components/common/Footer";
import { Outlet, useLocation, useNavigationType } from "react-router-dom";
import { ErrorBoundary } from "react-error-boundary";
import PageEnErreur from "../pages/PageEnErreur";

export default function MainLayout() {
  const { pathname, key } = useLocation();
  const navigationType = useNavigationType();
  const main = useRef<HTMLElement>(null);
  // Le dernier chemin vu écarte `?q=` et l'ouverture du site : seul un changement de page agit.
  const dernierChemin = useRef(pathname);

  useEffect(() => {
    if (dernierChemin.current === pathname) return;
    dernierChemin.current = pathname;
    // Au retour arrière, le navigateur rend sa position à la page.
    if (navigationType === "POP") return;
    window.scrollTo(0, 0);
    main.current?.focus({ preventScroll: true });
  }, [pathname, navigationType]);

  return (
    <div className="min-h-screen flex flex-col">
      <NavBar />
      {/* Sans `tabIndex`, `focus()` ne prend pas ; sans `outline-none`, le contour entoure toute la page. */}
      <main ref={main} tabIndex={-1} className="flex-1 pt-48 md:pt-52 outline-none">
        <ErrorBoundary FallbackComponent={PageEnErreur} resetKeys={[key]}>
          <Suspense
            key={pathname}
            fallback={
              <p role="status" className="container-custom">
                Chargement…
              </p>
            }
          >
            <Outlet />
          </Suspense>
        </ErrorBoundary>
      </main>
      <Footer />
    </div>
  );
}
