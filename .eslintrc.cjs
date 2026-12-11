// Engineering's lint rules, from adobe-rnd/aem-apps .eslintrc.js (Airbnb base), scoped to SC Studio.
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
    // Like schema-editor's UI: modules served by da.live (nx, nx2) load over https.
    'import/no-unresolved': ['error', { ignore: ['^https://'] }],
  },
  overrides: [
    {
      // Views are Lit elements, linted as Experience Workspace lints its own (da-live
      // eslint.config.js): Lit's reactive state is `this._name`, render methods needn't use
      // `this`, and `da-lit` is the page's importmap name for Lit.
      files: ['ui/**/*.js'],
      settings: { 'import/core-modules': ['da-lit'] },
      rules: {
        'class-methods-use-this': 0,
        'no-underscore-dangle': ['error', { allowAfterThis: true }],
      },
    },
    {
      files: ['test/**/*.js'],
      env: { node: true },
    },
    {
      // As schema-editor's core: pure, so it runs under node --test.
      files: ['core/**/*.js'],
      env: { browser: false, 'shared-node-browser': true },
      rules: {
        'import/no-restricted-paths': ['error', {
          basePath: __dirname,
          zones: [{
            target: './core',
            from: './',
            except: ['./core'],
            message: 'core/ is pure: it only imports other core modules.',
          }],
        }],
        'no-restricted-imports': ['error', {
          patterns: [{
            group: ['*:*'],
            message: 'core/ is pure: it does not load modules from the network.',
          }],
        }],
      },
    },
  ],
};
