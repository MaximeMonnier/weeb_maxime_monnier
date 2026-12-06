import { lazy } from "react";
import type { ComponentType, ReactElement } from "react";
import Home from "./pages/Home";

type RouteDeLApp = { path: string; element: ReactElement };

// `Home` reste statique : page d'arrivée, un aller-retour réseau de plus la retarderait.
function pageALaDemande(charger: () => Promise<{ default: ComponentType }>) {
  const Page = lazy(charger);
  return <Page />;
}

export const ROUTES: RouteDeLApp[] = [
  { path: "/", element: <Home /> },
  { path: "/contact", element: pageALaDemande(() => import("./pages/Contact")) },
  { path: "/login", element: pageALaDemande(() => import("./pages/Login")) },
  {
    path: "/forgot-password",
    element: pageALaDemande(() => import("./pages/ForgotPassword")),
  },
  {
    path: "/reset-password",
    element: pageALaDemande(() => import("./pages/ResetPassword")),
  },
  {
    path: "/change-password",
    element: pageALaDemande(() => import("./pages/ChangePassword")),
  },
  {
    path: "/delete-account",
    element: pageALaDemande(() => import("./pages/DeleteAccount")),
  },
  { path: "/subscribe", element: pageALaDemande(() => import("./pages/Subscribe")) },
  { path: "/about", element: pageALaDemande(() => import("./pages/About")) },
  { path: "/blog", element: pageALaDemande(() => import("./pages/Blog/Blog")) },
  {
    path: "/articles/:id",
    element: pageALaDemande(() => import("./pages/Blog/ArticleDetails")),
  },
  {
    path: "/mes-articles",
    element: pageALaDemande(() => import("./pages/Blog/MesArticles")),
  },
  { path: "/terms", element: pageALaDemande(() => import("./pages/Terms")) },
  { path: "/privacy", element: pageALaDemande(() => import("./pages/Privacy")) },
  { path: "*", element: pageALaDemande(() => import("./pages/NotFound")) },
];
