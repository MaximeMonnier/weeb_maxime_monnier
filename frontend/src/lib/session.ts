import { apiFetch } from "./api";
import { clearTokens, estTitulaire, getRefreshToken, titulaire } from "./tokens";

// Jetons effacés même sur panne ou refus, sinon l'interface resterait connectée.
export async function logout(): Promise<void> {
  const membre = titulaire();
  try {
    await apiFetch<unknown>("/auth/logout/", {
      method: "POST",
      body: JSON.stringify({ refresh: getRefreshToken() }),
    });
  } catch {
    // La déconnexion locale a lieu quand même.
  } finally {
    // Un autre membre connecté pendant l'envoi garde sa session ; une session expirée s'efface.
    if (titulaire() === null || estTitulaire(membre)) clearTokens();
  }
}
