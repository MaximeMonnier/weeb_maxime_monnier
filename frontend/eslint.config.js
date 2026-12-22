import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 'latest',
      globals: globals.browser,
    },
  },
  {
    // Un chemin écrit en dur échappe à navigation.test.ts, qui ne compare que CHEMINS et LIEN_* aux routes.
    // navigation.ts, où ils sont déclarés, est excepté.
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/**/*.test.{ts,tsx}', 'src/routes.tsx', 'src/lib/navigation.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: ["JSXAttribute[name.name='to'] ", "CallExpression[callee.name='navigate'] > ", "Property[key.name='to'] > "]
            .flatMap((ou) => [
              `${ou}Literal[value=/^\\u002F/]`,
              `${ou}TemplateLiteral > TemplateElement:first-child[value.raw=/^\\u002F/]`,
            ])
            .join(', '),
          message: 'Chemin interne écrit en dur : le lire dans CHEMINS ou un LIEN_* de lib/navigation.ts.',
        },
      ],
    },
  },
])
