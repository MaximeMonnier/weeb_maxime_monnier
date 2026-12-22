# Weeb : frontend

Site vitrine et blog en React/TypeScript. Installation complète, API, Docker et CI :
[`../README.md`](../README.md). Limites connues : [`../docs/rapport-technique.md`](../docs/rapport-technique.md#limites-actuelles).

[Technologies](#technologies) · [Installation](#installation) · [Scripts disponibles](#scripts-disponibles) ·
[Pages disponibles](#pages-disponibles) · [Structure du projet](#structure-du-projet) ·
[Conventions](#conventions) · [Design System](#design-system)

## Technologies

React 19.2 · TypeScript 5.9 · Vite 7.3 · React Router DOM 7.18 · react-error-boundary 6.1 · Tailwind CSS 4.1 (config dans
`index.css`, aucun `tailwind.config.js`) · Lucide React · Embla Carousel 8.6 · react-markdown 10 + @tailwindcss/typography 0.5 (texte des articles) · React Hook Form 7.94 + Zod 4.6 (formulaires) · TanStack Query 5.108 (chargement des données) · Vitest 5 +
Testing Library (`jsdom`) · Playwright 1.63.

## Installation

```bash
npm install
cp .env.example .env   # sans VITE_API_URL, src/lib/api.ts lève au chargement
npm run dev
```

## Scripts disponibles

| Commande | Effet |
|---|---|
| `npm run dev` | Serveur de développement, http://localhost:5173 |
| `npm run build` | `tsc -b`, puis build de production dans `dist/` |
| `npm run preview` | Sert le build |
| `npm run lint` | ESLint |
| `npm test` | Vitest, sans base ni conteneur |
| `npm run test:e2e` | Playwright contre la pile Compose de développement (connexion, inscription, blog) ; identifiants dans `E2E_EMAIL` et `E2E_PASSWORD` |

## Pages disponibles

| Route | Page |
|---|---|
| `/` | Accueil |
| `/about` | Présentation |
| `/contact` | Formulaire de contact |
| `/blog`, `/articles/:id` | Liste et détail des articles ; `?q=<mots>` cherche dans les articles, `?category=<slug>` filtre la liste par catégorie |
| `/mes-articles` | Les articles du membre connecté, brouillons compris ; le visiteur est invité à se connecter |
| `/login`, `/subscribe` | Connexion, inscription |
| `/forgot-password` | Demande du lien de réinitialisation |
| `/reset-password` | Nouveau mot de passe, depuis le lien du mail (`uid`, `token`). Ne pas renommer : les liens déjà envoyés casseraient |
| `/change-password`, `/delete-account` | Membre connecté seulement ; le visiteur est invité à se connecter |
| `/terms`, `/privacy` | Conditions d'utilisation, confidentialité |
| `/*` | 404 |

## Structure du projet

```
src/
├── components/
│   ├── common/      # métier, par domaine : Blog, Commentaires, Compte, Contact, Home, Legal, Login, Navigation, Subscribe, Vitrine, Footer, ThemeToggle
│   └── ui/          # générique, sans métier : Alert, Attente, Button, Cadre, Input, Liste, Logo, Modal, PageDeMessage, Signature, Title
├── pages/           # une page par route, plus PageEnErreur (repli de rendu)
├── layouts/         # MainLayout
├── hooks/           # useCarrousel, useFocusApresAttente, useFocusDuRefus, useFocusSurMessage, useFormulaire, useIsAuthenticated, useListePaginee, useNavigationSiMonte, useTheme
├── lib/
│   ├── annonceAttente.ts   # contexte : une page annonce son attente dans la zone du gabarit
│   ├── api.ts              # apiFetch, seul point d'appel réseau
│   ├── apiErrors.ts        # toFormErrors : refus de l'API -> messages du formulaire
│   ├── cx.ts               # assemblage de classes conditionnelles
│   ├── focus.ts            # rend le focus du clavier, s'il est retombé sur la page
│   ├── navigation.ts       # CHEMINS et LIEN_* : tout chemin interne
│   ├── queryClient.ts      # client TanStack Query unique, vidé quand un autre membre se connecte
│   ├── recherche.ts        # ?q= et ?category= : terme normalisé, adresse filtrée
│   ├── session.ts          # logout : révoque le refresh, puis efface les jetons
│   ├── tokens.ts           # seul accès aux jetons JWT
│   └── validationRules.ts  # constantes et schémas Zod partagés entre formulaires
├── types/           # types partagés
├── test/            # aides partagées des tests : articleDetails, articles, blog, blogComposants (sonde d'adresse), commentaires, connexion (fausse page de connexion), css, embla, focus, formArticle, formulaire (formulaire de test de useFormulaire), jetons (JWT factice), listes, modale (dialog), rendu (client de requêtes), reseau (fetch), routes, scriptEnLigne
├── routes.tsx       # ROUTES : chemin et page, la ligne * en dernier
├── App.tsx          # routeur, sous MainLayout
└── index.css        # thème et classes maison
e2e/                 # parcours Playwright
public/              # servi tel quel : favicon, robots.txt, sitemap.xml (pages fixes ; les articles sont au plan servi par Django, `/sitemap-articles.xml`), og-image.jpg (origine https://weeb.kickster.fr écrite en dur, gardée par referencement.test.ts)
```

Un test Vitest (`*.test.ts(x)`) vit à côté de sa source.

## Conventions

- **Réseau** : tout passe par `apiFetch<T>()`. Une liste revient paginée
  (`{count, next, previous, results}`), jamais en tableau, sauf `/categories/`, liste courte lue entière.
- **Données** : une lecture passe par `useQuery` ou `useInfiniteQuery` (TanStack Query), une écriture par `useMutation`, sauf celle d'un formulaire, envoyée par `useFormulaire`, et la déconnexion (`logout`) ; écrire ou supprimer un article invalide les listes (`invaliderLesListes()` de `lib/queryClient.ts`).
- **Jetons** : seul `lib/tokens.ts` touche aux jetons du `localStorage`, sinon
  `useIsAuthenticated` n'est pas prévenu ; le thème y est écrit par `useTheme`.
- **Formulaires** : `useFormulaire` enveloppe React Hook Form (focus sur le premier refus, message d'ensemble effacé à la frappe) et `champ(nom)` branche un champ (`register` et message du refus) ; les champs sont dans `SaisieVerrouillee` (un `fieldset` désactivé pendant l'envoi), et le bouton est `BoutonEnvoi`. Les règles sont un schéma Zod hors du composant, tiré de `lib/validationRules.ts`. Un refus de l'API passe par `toFormErrors` ; un libellé propre au formulaire par les options `unauthorized`, `notFound` ou `translate`. Modèle : `FormContact.tsx`.
- **Liens de navigation** : tout chemin interne vient de `CHEMINS` ou d'un `LIEN_*` de
  `lib/navigation.ts`, jamais écrit en dur (ESLint refuse un `to`, même dans un objet, ou un `navigate` littéral) ; un
  lien dans le texte passe par `TextLink`.
- **Boutons** : aucune classe CSS, tout vient de `buttonClasses()`, y compris pour un lien-bouton.
- **Tests** : aucune globale. Chaque fichier importe `describe`/`it`/`expect` de `vitest`, et un
  test rendu inscrit `afterEach(cleanup)`. Couper le réseau à `globalThis.fetch`, jamais à
  `apiFetch`.
- **Pages** : chaque page pose son titre d'onglet par `TitreDOnglet` (« Blog · Weeb ») ; hors `Home`, elle est chargée à la demande (`lazy` dans `routes.tsx`), et un test qui rend son `element` l'enveloppe dans un `Suspense` et attend par `findBy…`.

## Design System

### Classes maison

Dans `index.css` : `.form-label`, `.form-label-required`, `.form-input` (`.error`),
`.form-textarea`, `.form-error-message`, `.form-helper-text`, `.form-alert`, `.form-alert-error`,
`.form-alert-success`, `.nav-link` (`.active`), `.footer`, `.footer-link`, `.touch-target`,
`.container-custom`, `.embla__viewport`, `.embla__container`,
`.embla__slide`, `.marquee-mask`, `.marquee-group`, `.marquee-track`, `.en-pause`.

Tailwind n'y décline **aucune variante** : `hover:nav-link` ne produit rien, et
`index.css.test.ts` le refuse.

### Variables CSS

Valeur claire dans `@theme`, redéfinie sous `.dark`. Une couleur absente de `.dark` garderait
sa valeur claire sans que le navigateur le signale : `index.css.test.ts` le refuse. `palette.test.ts` contrôle les contrastes. On lit les utilitaires (`bg-surface-alt`, `text-ink-soft`,
`border-line`), jamais de paire `dark:` ni de classe à valeur arbitraire sur une variable de rôle.
Le texte d'un article porte `prose prose-theme` : `@utility prose-theme` branche les couleurs de @tailwindcss/typography sur ces variables.

```css
--color-surface --color-surface-alt --color-surface-hover   /* fonds */
--color-field --color-field-focus --color-field-line        /* champs */
--color-ink --color-ink-soft --color-ink-faint --color-on-accent   /* on-accent : texte posé sur l'accent */
--color-line --color-line-strong                            /* bordures */
--color-accent --color-accent-hover --color-success --color-error
--color-overlay                                             /* voile derrière les fenêtres */
--color-shadow                                              /* couleur des ombres */
--text-body --text-body-sm
--radius-button --radius-input
--shadow-md --shadow-xl --shadow-glow-primary --shadow-focus-primary --shadow-focus-error
```

**Tailwind balaie aussi ce README** : toute classe ou variable citée ici sort dans le CSS, même
sans lecteur. Retirer une variable, c'est retirer sa ligne ici.
