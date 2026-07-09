// @ts-check
import eslint from '@eslint/js'
import pluginVitest from '@vitest/eslint-plugin'
import { defineConfig } from 'eslint/config'
import configPrettier from 'eslint-config-prettier/flat'
import pluginSimpleImportSort from 'eslint-plugin-simple-import-sort'
import pluginVue from 'eslint-plugin-vue'
import globals from 'globals'
import tseslint from 'typescript-eslint'

import autoImportConfig from './.eslintrc-auto-import.json' with { type: 'json' }

export default defineConfig([
  ...pluginVue.configs['flat/recommended'],
  {
    ignores: ['**/dist/'],
  },
  {
    files: ['**/*.{js,mjs,cjs,jsx,mjsx,ts,tsx,mtsx}'],

    languageOptions: {
      globals: {
        ...globals.browser,
        ...autoImportConfig.globals,
      },
    },
    // The key of the `plugins` object the prefix used in the rules below
    plugins: {
      'simple-import-sort': pluginSimpleImportSort,
    },

    extends: [eslint.configs.recommended, tseslint.configs.recommended],

    rules: {
      '@typescript-eslint/explicit-module-boundary-types': 'off',
      'no-undef': 'off',
      /**
       * Enforce a consistent import order and grouping. It uses the default
       * group order of `builtin`, `external`, `internal`, etc. which is common
       * at least to Python's PEP 8 style guide.
       *
       * @see https://github.com/lydell/eslint-plugin-simple-import-sort
       */
      'simple-import-sort/imports': [
        'error',
        {
          /**
           * A modified version of the default groups is used here to group relative
           * imports by parent vs same-folder, and to place type imports at the end of
           * each group.
           *
           * @see https://github.com/lydell/eslint-plugin-simple-import-sort/blob/main/examples/.eslintrc.js#L211
           */
          groups: [
            [
              // Side effect imports.
              '^\\u0000',
            ],
            // Node.js builtins prefixed with `node:`.
            ['^node:', '^node:.*\\u0000$'],
            // Packages.
            // Things that start with a letter (or digit or underscore), or `@` followed by a letter.
            ['^@?\\w', '^@?\\w.*\\u0000$'],
            // Absolute imports and other imports such as Vue-style `@/foo`.
            // Anything not matched in another group.
            ['^(?!.*\\u0000$)', '^(?=.*\\u0000$)'],
            // Parent imports. Put `..` last.
            ['^\\.\\.(?!/?$)', '^\\.\\./?$', '^\\.\\..*\\u0000$'],
            // Other relative imports. Put same-folder imports and `.` last.
            ['^\\./(?=.*/)(?!/?$)', '^\\.(?!/?$)', '^\\./?$', '^\\..*\\u0000$'],
          ],
        },
      ],
      'simple-import-sort/exports': 'error',

      'no-console': 'warn',
      'no-debugger': 'warn',
    },
  },
  {
    name: 'test-files',
    files: [
      '**/*.spec.{js,ts}',
      '**/*.spec-d.{js,ts}',
      '**/tests/**/*.{js,ts}',
    ],
    plugins: {
      vitest: pluginVitest,
    },
    rules: {
      'vue/one-component-per-file': 'off', // Allow multiple "components" in test files
      '@typescript-eslint/no-explicit-any': 'off', // Types in tests can be finicky
      // Required as part of vitest fixturing, vitest will throw a runtime error if not used
      // @see https://vitest.dev/guide/test-context.html#extend-test-context
      'no-empty-pattern': ['error', { allowObjectPatternsAsParameters: true }],

      // Vitest specific rules
      // @see https://github.com/vitest-dev/eslint-plugin-vitest?tab=readme-ov-file#rules
      ...pluginVitest.configs.recommended.rules,
      'vitest/consistent-test-filename': [
        'error',
        { pattern: '.*\\.spec\\.[tj]s?$' },
      ],
      'vitest/consistent-vitest-vi': ['error', { fn: 'vi' }],
      'vitest/no-focused-tests': 'error',
      'vitest/prefer-called-once': 'warn',
      'vitest/prefer-expect-assertions': 'warn',

      // Disabling for the moment as sub functions like 'it.for()' will trigger the rule
      'vitest/no-standalone-expect': 'off',
      // When extending `test` and assigning `const it = test` the rule generates
      // false positives without the `additionalTestBlockFunctions` option
      // 'vitest/no-standalone-expect': [
      //   'error',
      //   {
      //     additionalTestBlockFunctions: ['it', 'test'],
      //   },
      // ],

      // The rules enforce using the `expect` matchers for better readability
      'vitest/prefer-comparison-matcher': 'warn',
      'vitest/prefer-each': 'warn',
      'vitest/prefer-to-contain': 'warn',
      'vitest/prefer-todo': 'warn',
      'vitest/require-top-level-describe': 'error',
    },
    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.vitest,
      },
    },
  },
  /**
   * Disabled formatting rules that conflict with Prettier
   * Placing the config at the end ensures the rules it disables aren't overwritten
   */
  configPrettier,
  {
    rules: {
      /**
       * Allows brace-less single-line control statements but requires them
       * for any multi-line nesting. This provides a balance between cleaner
       * looking code and more readable code.
       *
       * `consistent` means if any control statement in a block uses braces they
       * all must use braces.
       *
       * @see https://eslint.org/docs/latest/rules/curly#multi-or-nest
       *
       * While the Prettier config warns against using `multi-or-nest` because
       * it may add line breaks, those situations will self-resolve with an
       * additional `eslint --fix` to settle the rules.
       *
       * @see https://github.com/prettier/eslint-config-prettier?tab=readme-ov-file#curly
       *
       * The following example highlights this edge case (place it in a file and
       * run the standard formatting and linting commands).
       *
       * @example
       * if (condition) doSomething(param1, param2, param3, param4, param5, param6, param7, param8, param9, param10, param11, param12)
       */
      curly: ['error', 'multi-or-nest', 'consistent'],
    },
  },
])
