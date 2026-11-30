# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.2.0] - 2026-11-30

## [1.1.0] - 2026-11-30

### Added

- First version of the EnergyID integration, created from the Gladys JavaScript template.
- EnergyID cloud client (provisioning key and secret, claim flow, batched upload honouring EnergyID's upload policy).
- "EnergyID" device showing the connection, the readings sent and the readings waiting.
- Scene action "Send a reading to EnergyID" and "Upload to EnergyID now"; scene triggers "EnergyID device to claim" and "EnergyID upload failed".
- Dashboard widget "EnergyID status" with an upload-now button.
- "Test the connection" button in the configuration, and real descriptions in en, fr, de and es, with the user documentation in the four languages.
- Cover image drawn for the integration.

### Changed

- The SDK is already at its latest version (`@gladysassistant/integration-sdk` 0.16.1): no bump needed.

### Removed

- The template demo devices (weather station, plug, light, switch, motion sensor, camera), the Open-Meteo driver and their manifest entries, tests and documentation.

[Unreleased]: https://github.com/gboulvin/gladys-energyid/compare/v1.2.0...HEAD
[1.2.0]: https://github.com/gboulvin/gladys-energyid/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/gboulvin/gladys-energyid/releases/tag/v1.1.0
