# PreMailCheck distribution migration

PreMailCheck is the public brand. The current repository development package uses the npm name `premailcheck`. This is preparation for publication, not a claim that the package or the VS Code extension is available in a registry.

| Surface | Preferred | Compatibility |
| --- | --- | --- |
| CLI | `premailcheck` | `mail-gauge` |
| MCP command | `premailcheck-mcp` | `mail-gauge-mcp` |
| Package import | `import { checkHtml } from "premailcheck"` | existing pinned GitHub releases keep their previous package identity |
| VS Code command | `premailcheck.checkFile` | `mailGauge.checkFile` |
| VS Code CLI override | `PREMAILCHECK_CLI` | `MAIL_GAUGE_CLI` |
| Existing config and automation | Existing legacy keys and file names | unchanged |

Both binaries share one engine. Both MCP entry points accept standard UTF-8 newline-delimited JSON-RPC over stdio for protocol version 2024-11-05 and retain compatibility with legacy Content-Length clients. Framing is selected per connection, responses use the same framing, request sizes are bounded, and malformed input never prints campaign content to stderr. This does not claim support for newer MCP protocol revisions. The legacy CLI version prefix and legacy MCP identity are unchanged. Both report the current package version. Stored configuration names, rule IDs, report schemas and browser storage keys remain intentionally stable. Existing dependency imports named `mail-gauge` require an explicit dependency migration when adopting the new package name. Update imports to `premailcheck`, retain a pinned old GitHub release, or install the locally built tarball under the explicit old dependency key: `npm install mail-gauge@file:./premailcheck-0.6.0.tgz`. The latter path has been tested in a clean consumer directory; it preserves the old import name. This is a local tarball example, not a registry alias or published release. The npm name lookup is not a reservation or publication authorization.

## Release checklist

1. Build/test the code on supported Node releases and inspect the tarball contents.
2. Install the tarball in a clean local directory and exercise the branded and legacy commands, identical JSON output and MCP initialization.
3. Review the actual registry name, authenticated publisher/account, and distribution settings before any publish. Do not commit credentials.
4. Create a new version and changelog for the release; verify tag, tarball and package version match.
5. Validate the unpacked VS Code extension and package it under a verified publisher identity; the historical extension ID is retained for compatibility. Verify access and listing before publishing.
6. Publish only after verified account access and release checks; confirm registry/marketplace entries and install from the published version. Do not describe local GitHub installations as npm/marketplace publication.

No new expenses, accounts, or secrets are needed for local package validation.

The versioned npm and VSIX packages can be built with the **Build distribution artifacts** GitHub Actions workflow. It validates version consistency, runs tests, packages both formats and generates SHA-256 checksums. It runs on manual dispatch or version tags, and uploads artifacts for review without publishing to either registry. The candidate 0.6.0 packages were built and locally smoke-tested before opening the release-preparation change.
