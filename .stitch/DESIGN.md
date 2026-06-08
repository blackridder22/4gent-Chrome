# 4gent Chrome UI Style

## Current Direction: Tactile Command Cockpit

4gent Chrome should feel like a high-performance browser-agent command cockpit:
compact, dark, physical, and alive. The interface should not read as stock
shadcn, a flat white chat panel, or a marketing surface. It should feel like a
specialized product built into the browser.

The active design source is the Stitch variant:

- Project: `6053323644323853643`
- Screen: `be5ffc0fe412451f995c5e213d8e328c`
- Local screenshot:
  `.stitch/designs/4gent-tactile-command-cockpit/screen.png`
- Local HTML:
  `.stitch/designs/4gent-tactile-command-cockpit/screen.html`

## Overall Direction

4gent Chrome should feel like a precise, premium browser agent: compact, calm,
technical, and product-led. The reference is Clerk's interface language rather
than stock shadcn: near-white canvas, near-black text, subtle borders, very
small radii, restrained elevation, and one vivid purple accent.

The Clerk-like pass was too flat by itself. Keep the compact precision, but the
primary shipped direction now leans darker, heavier, and more dimensional.

## Design System

- Platform: Chrome side panel, desktop-first but narrow responsive.
- Palette: deep ink canvas `#06070a`, graphite surfaces `#11131a` and
  `#1a1c25`, bright text `#e8e7ef`, muted text `#9c98aa`, purple primary
  `#6c47ff`, blue energy accent `#49a2ff`.
- Typography: Geist/Suisse-style sans stack with Apple/system fallbacks.
- Radius: 5px controls, 8px major composed surfaces.
- Elevation: beveled 1px top highlights, dark bottom edges, inset wells, and
  compact shadows. No airy card stacks, no rainbow chips, no bulky pills.
- Motion: active perimeter shimmer while the agent is working, breathing status
  orb, composer energy sweep, drawer slide, and hover lift on controls.

## Component Rules

- Header: compact floating-product feel with brand on the left and icon tools
  on the right.
- Composer: treated as the main control console. It should feel tactile,
  recessed, and active, not like a generic textarea.
- Buttons: compact, 30-36px tall, small-radius, text-forward, purple only for
  primary action.
- Badges and chips: small instrument chips with dark wells and subtle edge
  lighting.
- Assistant messages: dense graphite modules with a left energy rail. User
  messages use the purple accent but stay compact.
- Popovers and drawers: dark raised surfaces with bevels, no generic card look.

## Stitch Prompt

Clean, premium browser-agent side panel for a desktop Chrome extension.

**DESIGN SYSTEM REQUIRED**
- Platform: Web extension side panel, narrow desktop-first responsive layout.
- Palette: near-white canvas, white raised surfaces, near-black text, muted
  neutral labels, one vivid purple action color.
- Styles: compact controls, 6px small radii, 8px card radii, soft one-pixel
  borders, subtle low shadows, no generic shadcn visual weight.

**PAGE STRUCTURE**
1. Header: compact app bar with 4gent mark, title, icon actions.
2. Main: welcome state or scrollable conversation with precise message bubbles.
3. Composer: raised command surface with model selector, reasoning control,
   attachment, microphone, and send/stop action.
4. Drawer: tabbed settings/history panel with compact form controls.
