# Contributing to SF FLS Manager

## Local development

- Install dependencies: `npm ci`
- Build once: `npm run compile`
- Watch mode: `npm run watch`
- Run tests: `npm test` (compiles, then runs the FLS text-editor suite)
- Run the extension:
  - In VS Code, add an "Extension" debug configuration if you don't have one yet.
  - Start debugging to launch the Extension Development Host.

Build output is generated in `out/` and should not be committed.

Test metadata changes in a sample Salesforce DX project and review the Git diff. Include a regression test for changes to the XML editor.

See the [release guide](docs/releasing.md) for packaging and publishing.
