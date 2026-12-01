import { ROUTES } from "../routes";

export function routesDeLApp() {
  return ROUTES.map(({ path }) => path).filter(
    (chemin) => chemin !== "*" && !chemin.includes(":"),
  );
}
