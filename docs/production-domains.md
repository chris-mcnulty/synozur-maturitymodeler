# Orion production hostname

The canonical public site is **https://orion.synozur.com**.

## Redirect behavior

In production only, requests whose actual Host is `models.synozur.com` receive
HTTP **308 Permanent Redirect** to the Orion hostname. Paths and query strings
are preserved, including encoded values and repeated parameters. All methods
are redirected before body parsing, sessions and authentication. A 308 instructs
compatible clients to retain the method and body.

The target origin is fixed, never supplied by a request header or URL parameter.
Forwarded-host headers cannot select a destination. Development, preview,
generated deployment and other hostnames are unchanged. The separate existing
Polaris redirect is unchanged.

Initial HTML, model sharing pages, and client model social metadata use the
Orion hostname. The generic HTML template does too. Historical QA evidence
retains the hostname on which its observations were made.

## Before publishing

1. Keep **both** domains connected to this deployment, with valid DNS and HTTPS.
   Do not remove the old hostname: it must remain reachable to issue redirects.
2. In the Microsoft Entra application, verify that
   `https://orion.synozur.com/auth/sso/callback` is registered as a Web redirect
   URI. New sign-ins on the old hostname redirect before their authorization
   flow starts, so their callback is generated on the Orion hostname.
3. Complete existing sign-ins before the change where possible. An in-flight
   authorization started on the old origin may fail after redirect because its
   redirect URI or session cookie no longer matches. Restart sign-in on Orion.
   Existing host-specific sessions do not automatically migrate.
4. Update Synozur Web and other API clients to call Orion directly. Some clients
   do not follow redirects, and cross-host redirects can drop authorization
   headers. A 308 cannot make those clients retain credentials.
5. Review external OAuth/OIDC clients, issuer/discovery configuration, webhooks
   and consent links for old-origin configuration. Update the owning systems;
   the code change does not modify external registrations or production secrets.

## Publish and verify

Publishing is required to activate this production-only behavior. Afterward:

- Request an old-host page without following redirects and confirm status 308
  and its exact `Location` on Orion, preserving path and query.
- Repeat for an API path and a non-GET method using a harmless test target.
- Request the Orion URL and confirm no hostname redirect loop.
- Check canonical, Open Graph and Twitter metadata on public introductions.
- Start a fresh Microsoft sign-in on Orion and verify return to the intended page.
- Confirm authenticated central reporting by calling Orion directly, not by
  relying on forwarding an old-host authorization header.

Production-only behavior is covered by isolated HTTP middleware tests without
changing the development server's environment or contacting Microsoft.
