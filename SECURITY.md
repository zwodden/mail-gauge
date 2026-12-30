# Security

## Reporting a vulnerability

Please do not open a public issue for a security problem.

Use GitHub's private vulnerability reporting on [https://github.com/zwodden/premailcheck](https://github.com/zwodden/premailcheck) if it is enabled, or contact the maintainer through the repository owner profile.

Include:

- the affected version or commit
- the command or API call
- a minimal reproduction with fictional data
- the impact you observed

## Scope

PreMailCheck reads local HTML and, only when asked, fetches public URLs. Security-sensitive areas include:

- live link checks and SSRF protections
- secret-pattern detection
- handling of untrusted HTML

Live checks refuse private, local, link-local, unique-local, mapped, and metadata addresses, including IPv6. They pin each connection to the addresses that passed the DNS check, re-check every redirect hop, follow a small number of redirects, and never request unsubscribe or one-click URLs. HTML reports escape finding text. Inputs above the documented size limits are refused. If you find a way around those limits, report it privately.

## Secrets in templates

If PreMailCheck reports a possible leaked secret, rotate that credential. Do not paste the live secret into an issue.
