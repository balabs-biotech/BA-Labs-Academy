# Direction — Academy learner admission UI

## Audience and outcome
- Applicants who need to request Academy access, create a confirmed account, and redeem an approved code.
- Active Academy Owner/Admin members who review applications and issue or renew codes.
- Keep learner admission separate from editorial membership and preserve the existing GitHub Pages SPA.

## Direction

### Color
- Surface: `#101815`, application canvas.
- Raised: `#17221d`, form and review panels.
- Ink: `#edf2ec`, 15.9:1 on surface and 14.4:1 on raised.
- Muted: `#a1b0a5`, 8.0:1 on surface and 7.2:1 on raised.
- Accent: `#b5d38b`, primary action and workflow markers; 10.9:1 on surface and 9.9:1 on raised.
- Focus and perceptible control boundary: `#71856f`, at least 4.1:1 on raised and 4.5:1 on surface.
- No new gradients, colors, or shadow language.

### Type
- Display: existing Inter/system stack, 42–68 px page-title range, weight 450, line-height inherited from the Academy title system.
- Body: existing Inter/system stack, 11–15 px, line-height 1.6–1.8, muted text for helper content.
- Utility: existing 9–11 px uppercase eyebrow and metadata style; no new type family.

### Layout
- Existing app shell (1440 px max width, 5.5vw desktop gutter; 22 px tablet gutter).
- Applicant pages: intro, linear 3-step admission sequence, then one bounded form panel.
- Activation: two equal account panels on desktop; single-column stack below 680 px.
- Admin queue: vertically ordered application records; review form uses two columns on desktop and one column below 680 px.
- Existing spacing and shape tokens remain the only spacing/radius owners; new controls reuse the existing 3 px form/button geometry.

### Inventory and interaction
1. Public application intro and three sequential gates: submit, BA Labs review, account activation.
2. Application form: name, email, requested domain, motivation, Turnstile challenge, submit and live status.
3. Activation: signup or sign-in, then one-time code redemption.
4. Admin queue: applicant identity, requested scope, motivation, status, approved-scope JSON, decision, code issue/renew action, and one-time code display.
5. Errors, loading, success, and disabled states use live status text; controls remain keyboard-operable native forms.

### Signature
- One horizontal three-stage admission sequence, numbered 01–03, collapses to a vertical sequence on mobile.
- Its order is specific to this gated Academy workflow: application → BA Labs decision → confirmed account and code redemption.
- No other decorative device is added.

## Responsive wireframes
- Desktop 1280: three-step sequence in three columns; activation in two columns; admin review form in two columns.
- Tablet 768: app shell uses existing 22 px gutter; forms retain two columns only where content fits.
- Mobile 375: one-column flow, full-width controls, no horizontal overflow; review card and action stack vertically.

## Tried
- Generic equal-card SaaS dashboard rejected: it obscures the sequential approval gate.
- New color palette or gradients rejected: the existing Academy forest palette already meets text contrast requirements.
- Separate frontend framework rejected: preserve the current static GitHub Pages application.

## Critique
- Subject substitution: generic onboarding shares the sequence shape, but not the explicit third-party review and account-bound one-time code. The stages therefore remain labelled with the actual admission actions, not generic onboarding labels.
- Default clusters: no generic gradient hero, bento grid, or promotional metric cards introduced.
- Free axes: palette, type, layout, and route structure remain pinned to the existing Academy system; no new convention-only tokens.
- Concentration: the 3-stage admission sequence is the only identity-bearing device.
- Arithmetic: contrast ratios calculated against the actual existing surface and raised colors; responsive switch is 680 px; no fabricated metrics or real applicant records are included.
