// Engineering's lint rules: adobe-rnd/aem-apps .eslintrc.js (Airbnb base) and the two blocks it
// gives each app, as schema-editor's: its Lit files and its pure core. In aem-apps the same blocks
// name tools/apps/sc-studio (the handoff gate checks Studio with them).
// eslint-disable-next-line import/extensions -- the package exports this subpath without one
const { rules: airbnbStyle } = require('eslint-config-airbnb-base/rules/style');

module.exports = {
  root: true,
  extends: 'airbnb-base',
  env: {
    browser: true,
  },
  parser: '@babel/eslint-parser',
  parserOptions: {
    allowImportExportEverywhere: true,
    sourceType: 'module',
    requireConfigFile: false,
  },
  rules: {
    'import/extensions': ['error', { js: 'always' }], // require js file extensions in imports
    'linebreak-style': ['error', 'unix'], // enforce unix linebreaks
    'no-param-reassign': [2, { props: false }], // allow modifying properties of param
    'import/no-cycle': 0, // Allow modules to use each other
  },
  overrides: [
    {
      files: ['test/**/*.js'],
      env: { node: true },
      // the site setup scripts (scripts/*.mjs) stay in this repo; their tests import them
      rules: { 'import/extensions': ['error', { js: 'always', mjs: 'always' }] },
    },
    {
      files: ['core/**/*.js'],
      env: { browser: false, 'shared-node-browser': true },
      rules: {
        'import/no-restricted-paths': ['error', {
          basePath: __dirname,
          zones: [{
            target: './core',
            from: './',
            // The bundled SC SDK is pure too, and the single source of truth for validation.
            except: ['./core', './tools/deps/da-sc-sdk/dist'],
            message: 'SC Studio core is pure: it only imports other core modules and the SC SDK.',
          }],
        }],
        'no-restricted-imports': ['error', {
          patterns: [{
            group: ['*:*'],
            message: 'SC Studio core is pure: it does not load modules from the network.',
          }],
        }],
      },
    },
    {
      // Lit elements: `_` marks private members and reactive state.
      // aem-apps names tools/apps/sc-studio/*.js: the app's own folder, not its subfolders
      files: ['*.js', 'ui/**/*.js'],
      excludedFiles: ['adapters/**', 'core/**', 'test/**', 'tools/**'],
      rules: {
        'no-underscore-dangle': 'off',
        'import/no-unresolved': ['error', { ignore: ['^da-lit$', '^https://'] }],
        'import/prefer-default-export': 'off',
        'class-methods-use-this': 'off',
        'no-restricted-syntax': [...airbnbStyle['no-restricted-syntax'], {
          selector: ':matches(Literal[value=/da\\.live.nx2/], TemplateElement[value.raw=/da\\.live.nx2/])',
          message: 'Load nx2 through `getNx2()` (ui/shared/nx.js): nx2 is expected to become nx.',
        }],
      },
    },
  ],
};
