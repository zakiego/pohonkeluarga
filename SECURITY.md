# Security policy

Pohon Keluarga stores names, dates and relationships of real families, so security reports get priority.

## Reporting a vulnerability

Please don't open a public issue. Report it privately through GitHub: go to the [Security tab](https://github.com/zakiego/pohonkeluarga/security/advisories/new) and choose "Report a vulnerability". Only the maintainer sees the report.

Include what you found, how to reproduce it, and what an attacker could do with it. A proof of concept helps but isn't required.

Please don't test against https://pohonkeluarga.zakiego.com beyond what's needed to show the problem, and never read or change data that isn't yours.

You'll get a reply within 7 days. Once a fix ships, the advisory is published with credit to you, unless you'd rather stay anonymous.

## Supported versions

Only the latest release gets security fixes. Until the first release is tagged, that's the latest commit on `main`.

## Scope

In scope:

- The app (`apps/app`): sign-in, sessions, tree sharing and every server function
- The Docker image built from the root `Dockerfile`

Out of scope:

- The libSQL database server you point `DATABASE_URL` at
- Reports that need a compromised server or a malicious admin of the same instance

## How Pohon Keluarga protects data

- Every tree is private. Only its members see it, and every server function checks the member's role (viewer, editor or owner) before it reads or writes.
- Passwords are hashed by Better Auth, and sessions live in an HTTP-only cookie.
