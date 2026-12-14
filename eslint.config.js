import tseslint from 'typescript-eslint';

export default [
  {
    ignores: [
      '**/dist/**',
      '**/node_modules/**',
      '**/.next/**',
      '**/coverage/**',
      '**/.vibekit/**',
      '.agents/**',
    ],
  },
  ...tseslint.configs.recommended.map((config) => ({
    ...config,
    files: ['apps/**/*.ts', 'packages/**/*.ts', 'vitest.config.ts'],
  })),
  {
    files: ['**/*.js', '**/*.mjs'],
    rules: { 'no-unreachable': 'error', 'no-dupe-keys': 'error', 'no-constant-condition': 'error' },
  },
];
