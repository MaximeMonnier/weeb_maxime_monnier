import { apiFetch } from "./api";
import { clearTokens, getRefreshToken } from "./tokens";

// Jetons effacés même sur panne ou refus, sinon l'interface resterait connectée.
export async function logout(): Promise<void> {
  try {
    await apiFetch<unknown>("/auth/logout/", {
      method: "POST",
      body: JSON.stringify({ refresh: getRefreshToken() }),
    });
  } catch {
    // La déconnexion locale a lieu quand même.
  } finally {
    clearTokens();
  }
}
