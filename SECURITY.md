# Security policy

ConstructsBot is a proof of concept maintained by one person. Only the `main` branch is supported.

## Reporting a vulnerability

Please do not open a public issue. Use [private vulnerability reporting](https://github.com/philipmather/constructsbot.philipmather.me.uk/security/advisories/new) instead, and include steps to reproduce the problem.

This is a personal project, so there is no guaranteed response time.

## Running untrusted packages

Synthesizing a CDK app runs the code of its dependencies. Until the isolated sandbox exists ([#12](https://github.com/philipmather/constructsbot.philipmather.me.uk/issues/12)), only audit packages you have reviewed and trust, on a machine with no cloud credentials.
