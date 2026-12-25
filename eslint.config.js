import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import globals from 'globals';

export default [
  {
    ignores: [
      '**/vendor/',
      '**/dist/',
      'packages/gym-web/src/images.js',
      'packages/gym-web/src/ziggurat-tables.js',
      'packages/gym-web-ale/src/ale.js',
      'packages/gym-web-box2d/src/digits.js',
      'packages/gym-web-mujoco/src/assets.js',
      'packages/gym-web-mujoco/src/mujoco.js',
    ],
  },
  js.configs.recommended,
  {
    languageOptions: { ecmaVersion: 2024, sourceType: 'module' },
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    rules: {
      curly: ['error', 'multi-line'],
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
      'no-shadow': 'error',
      'no-unused-expressions': 'error',
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      'no-var': 'error',
      'object-shorthand': 'error',
      'one-var': ['error', { initialized: 'never' }],
      'prefer-const': 'error',
    },
  },
  { files: ['packages/**/*.js', 'site/**/*.js'], languageOptions: { globals: globals.browser } },
  {
    files: ['scripts/**', 'test/**', '*.config.js'],
    languageOptions: { globals: globals.node },
  },
  prettier,
];
