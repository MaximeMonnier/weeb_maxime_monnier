import { useCallback, useEffect, useRef } from "react";
import { useNavigate, type NavigateOptions, type To } from "react-router-dom";

// Une réponse tardive ne ramène pas qui a quitté la page : muet une fois le composant démonté.
export function useNavigationSiMonte() {
  const navigate = useNavigate();
  const monte = useRef(false);

  // Posée et retirée par un effet : le double montage de StrictMode la repose.
  useEffect(() => {
    monte.current = true;
    return () => {
      monte.current = false;
    };
  }, []);

  return useCallback(
    (chemin: To, options?: NavigateOptions) => {
      if (monte.current) navigate(chemin, options);
    },
    [navigate],
  );
}
