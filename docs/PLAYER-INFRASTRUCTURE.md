# Player infrastructure batch

This batch adds a reusable status panel for **authorized video sources**.

## Scope
- Display idle/loading/ready/unavailable/error states.
- Provide an optional retry callback.
- Show a disclosure explaining source handling.
- Does not resolve, proxy, or embed third-party streaming URLs.

## Integration
Import `LicensedSourcePanel` from `@/components/video/LicensedSourcePanel` in a player page and pass a status value and optional retry callback. Only use it alongside content you have rights to stream.

## Verification
This repository connector can commit source files, but a local lint/test run was not available in this session. Verify with the project's npm scripts and Vercel preview before merging.
