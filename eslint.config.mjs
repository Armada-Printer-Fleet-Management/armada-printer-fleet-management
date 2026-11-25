// Shared lint rules for the web app, desktop frontend, and TypeScript packages.
import js from '@eslint/js';
import { plugin as shadcn } from '@shadcn/lint';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import playwright from 'eslint-plugin-playwright';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

const typescriptFiles = ['apps/**/*.{ts,tsx}', 'packages/**/*.{ts,tsx}'];
const browserTests = ['apps/**/e2e/**/*.ts', 'packages/ui-tests/e2e/**/*.ts'];
const browserTestHelpers = ['packages/ui-tests/src/**/*.ts'];

// Waits that can pass or fail by timing, which the Playwright plugin has no rule for.
const retryingOnly = [
  'error',
  {
    selector: 'CallExpression[callee.name="expect"] > AwaitExpression',
    message:
      'expect(await …) reads the page once and never retries. Assert on a locator (await expect(locator).toHaveText(…)) or poll (await expect.poll(() => …)).',
  },
  {
    selector: 'CallExpression[callee.object.name="expect"] > AwaitExpression',
    message:
      'expect.soft(await …) reads the page once and never retries. Pass a locator, or poll with a function.',
  },
  {
    selector: 'CallExpression[callee.property.name="waitFor"]',
    message:
      'locator.waitFor() waits but asserts nothing. Use await expect(locator).toBeVisible(), toBeAttached() or toHaveAttribute().',
  },
];

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/.pnpm-store/**',
      '**/gen/**',
      '**/*_gen/**',
      '**/dist/**',
      '**/build/**',
      '**/coverage/**',
      '**/.idea/**',
      '**/.vscode/**',
      '**/.env',
      '**/.env.*',
    ],
  },
  {
    files: typescriptFiles,
    extends: [
      js.configs.recommended,
      ...tseslint.configs.recommendedTypeChecked,
    ],
    languageOptions: {
      parserOptions: {
        projectService: true,
      },
    },
    plugins: { shadcn },
  },
  {
    files: [
      'apps/web/**/*.{ts,tsx}',
      'apps/desktop/frontend/**/*.{ts,tsx}',
      'packages/ui-kit/**/*.{ts,tsx}',
      'packages/slicer/**/*.{ts,tsx}',
      'packages/ui-tests/**/*.{ts,tsx}',
    ],
    languageOptions: {
      parserOptions: {
        ecmaFeatures: { jsx: true },
      },
    },
    plugins: {
      react,
      'react-hooks': reactHooks,
      'jsx-a11y': jsxA11y,
    },
    settings: {
      react: { version: 'detect' },
    },
    rules: {
      ...react.configs.recommended.rules,
      ...react.configs['jsx-runtime'].rules,
      ...reactHooks.configs.recommended.rules,
      ...jsxA11y.flatConfigs.recommended.rules,
      // A scrollable <pre> must take focus so a keyboard can scroll it (axe: scrollable-region-focusable).
      'jsx-a11y/no-noninteractive-tabindex': [
        'error',
        { tags: ['pre'], roles: ['tabpanel'], allowExpressionValues: true },
      ],
      'react/prop-types': 'off',
    },
  },
  {
    ...playwright.configs['flat/recommended'],
    files: browserTests,
    rules: {
      ...playwright.configs['flat/recommended'].rules,
      // Some tests assert only through these helpers.
      'playwright/expect-expect': [
        'warn',
        { assertFunctionNames: ['expectWcagAA', 'expectTheme'] },
      ],
      'no-restricted-syntax': retryingOnly,
    },
  },
  {
    // Shared helpers, so openPage() cannot hide a waitFor() from the tests that call it.
    files: browserTestHelpers,
    rules: { 'no-restricted-syntax': retryingOnly },
  },
);
