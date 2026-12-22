import { configure } from "@testing-library/react";

// `findBy…` et `waitFor` abandonnent après 1 s par défaut, trop court sur une machine chargée.
configure({ asyncUtilTimeout: 5_000 });
