# Changelog

All notable changes to this plugin are documented here.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/);
versioning follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2026-08-31

### Added
- Initial public release as a Claude Code plugin.
- MIT license, plugin manifest, and installable marketplace entry.
- Bundled `fabrication-audit` v1.0.0 and the `citation-verifier` agent so both
  verification gates work on install.
- Explicit clinical-decision-support scope statement in the README.

### Changed
- `extras/icu-consult.js` ships as a manual-install workflow; Claude Code does not
  load `workflows/` from a plugin.
