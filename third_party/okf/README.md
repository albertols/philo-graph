# OKF reference validator (vendored)

`validate.py` is an unchanged copy from the Open Knowledge Format repository:

- Source: <https://github.com/open-knowledge-format/open-knowledge-format>, `skills/okf-generate/scripts/validate.py`
- Commit: `dfef2d1572aba0f9a1b7d305f6cf02836b62cce1` (2026-12-09), specification v0.3
- Licence: Apache-2.0, see `LICENSE.md` in this directory

The `okf` gate runs it on the content bundles. To update it, copy the new file, change the
commit above and run `pnpm gates`. Decision: [ADR 0002](../../docs/adr/0002-content-format-okf.md).
