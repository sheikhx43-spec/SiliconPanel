<!--
  SECURITY.md
  SiliconPanel
  Created by MD MAINUL HASAN on 24/12/2026.
  Copyright (c) 2026 Silicon Empire Ltd. All rights reserved.
-->

# Silicon Panel Security Policy

Welcome and thanks for helping keep **Silicon Panel** (developed and powered by **Silicon Empire Ltd**, authored by **MD MAINUL HASAN**) secure!

We welcome responsible vulnerability reports from Silicon Panel users and security researchers.

If you believe you have discovered a security vulnerability in **Silicon Panel**, please report it privately to our team via [GitHub Security Advisories](https://github.com/sheikhx43-spec/SiliconPanel/security/advisories/new) or by emailing <security@siliconpanel.com>.

Please include:
- A detailed description of the vulnerability
- The affected services or components (e.g., nginx, exim, dovecot, panel UI, CLI scripts) and versions tested
- Complete steps to reproduce the issue
- Observed behavior and expected results

Please do not open a public GitHub issue or post publicly on social media before our team has verified the report and released a fix.

## Supported Versions

| Version | Supported |
| ------- | --------- |
| 1.0.0 (Latest) | :white_check_mark: |

## Qualifying Vulnerabilities

### High-Priority Vulnerabilities

- Remote command execution (RCE)
- Code or SQL injection
- Authentication bypass
- Privilege escalation
- Cross-site scripting (XSS)
- Performing administrative actions without authorization
- Cross-site request forgery (CSRF)

### Additional Qualifying Vulnerabilities

- Open redirects
- Password brute-forcing that circumvents rate limiting

## Non-Qualifying Vulnerabilities

- Theoretical attacks without proof of exploitability
- Vulnerabilities originating in third-party libraries (please report those to the upstream library maintainers)
- Social engineering
- Reflected file download
- Physical attacks
- Weak SSL/TLS/SSH algorithms or protocols configured outside defaults
- Attacks requiring physical access to a user's device or an already compromised network (e.g., active man-in-the-middle)
- Self-XSS or attacks where a user targets themselves
- Anything inside the `/test/` directory

---

Powered by [Silicon Empire](https://siliconempire.co.uk/) · [Privacy Policy](https://siliconempire.co.uk/privacy%20policy/) · [Support](https://siliconempire.co.uk/support/) · Zero Data Collection / No Telemetry
