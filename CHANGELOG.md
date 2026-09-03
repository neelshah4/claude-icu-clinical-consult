# Changelog

All notable changes to this plugin are documented here.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/);
versioning follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.2.0] - 2026-08-31

### Changed
- Version realigned to match the skill's own declared version (v1.2). The initial
  publication used a placeholder 1.0.0.
- README expanded substantially: worked examples with sample output, configuration,
  troubleshooting, limitations, and design rationale.
- Added all three mode examples with sample output, the evidence hierarchy, and an expanded scope and limitations statement.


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
2026-09-03 (v1.2.1): Sync from canonical: Versions entry for the 2026-08-29 Self-improvement block reworded; bundled fabrication-audit updated to match its 2026.9.3 release.
