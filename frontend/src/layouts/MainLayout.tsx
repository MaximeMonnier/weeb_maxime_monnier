import { Suspense } from "react";
import NavBar from "../components/common/Navigation/NavBar";
import Footer from "../components/common/Footer";
import { Outlet, useLocation } from "react-router-dom";
import { ErrorBoundary } from "react-error-boundary";
import PageEnErreur from "../pages/PageEnErreur";

export default function MainLayout() {
  const { pathname } = useLocation();

  return (
    <div className="min-h-screen flex flex-col">
      <NavBar />
      <main className="flex-1 pt-32">
        <ErrorBoundary FallbackComponent={PageEnErreur} resetKeys={[pathname]}>
          <Suspense fallback={<p className="container-custom">Chargement…</p>}>
            <Outlet />
          </Suspense>
        </ErrorBoundary>
      </main>
      <Footer />
    </div>
  );
}
