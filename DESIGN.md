# Playtrace interface

Arcade cabinet side art: flat fields of colour, wide lettering and a bundle of bent stripes. The stripe is the product's idea made visible. It climbs from left to right the way a project climbs from its first post to its latest update, and the same shape draws each project's real history (`js/trace-line.js`).

Real game art leads. Playtrace's own graphics frame it and never imitate it: a project without a preview gets a title card, its name on its genre's colour (`js/title-card.js`), never invented artwork. The name is lettered once: when the art is the title card, a card does not repeat it as a visible heading.

## Where styles live

- `css/cabinet.css`: tokens, fonts, header skin, buttons, masthead, genre colours, title cards, traces. Change shared looks here only.
- Page layout: `css/home.css`, `css/collection.css` + `css/report.css` + `css/campaign.css` (browse, project dialog, feedback, forms), `css/game-page.css`, `css/insights.css`, `css/quiz.css`, `css/shuffle.css`, `css/directory.css` (directory, genre and platform pages), `css/forms.css` (submit and feedback), `css/about.css` (about and 404).
- The Neorgon header, footer, auth and navigation kits are vendored. Skin them through their documented variables.

## Colour

- `--pt-night` (deep indigo) is the header and the home wall in both schemes. `--pt-ink`, `--pt-text`, `--pt-muted` are the reading colours; the system dark preference switches them.
- Stripe colours: `--band-amber`, `--band-tangerine`, `--band-rose`, `--band-teal`. `--band-ink` is the lettering on amber, tangerine and teal; rose takes white.
- Amber (`--pt-amber`) is the brand and the primary action. `--pt-link` (rose) is for links, `--pt-gold` for focus and stars on pale grounds.
- `data-genre="<id>"` sets `--genre` and `--genre-ink`. Use the pair together so text stays readable.
- Each page opens on its own field: Browse amber, Insights teal, Add your game rose, Feedback and Quiz rose, About night. In the dark scheme amber and teal fields turn to night and colour the lettering.

## Type

- Archivo (variable width) for display. Mastheads use `font-stretch: 125%; font-weight: 900`; section headings 114% / 800.
- Source Sans 3 for body and controls. Body measure 65–75 characters. Monospace only for code.
- No kickers above headings and no numbered section labels.

## Components

- Masthead: `<header class="masthead" data-tone="…"><div class="masthead__inner">`. Stripes run along its foot and leave at the right; they draw once on load.
- Buttons: `.btn` is a chunky cap with a lower edge that presses down. `--primary` amber, `--ink` for use on colour fields, `--ghost` for quiet actions. 44px minimum targets.
- Focus rings stay visible on every ground. Every animation has a `prefers-reduced-motion` alternative, and content is visible without it.

## Content rules that shape the design

- Show title, maker credit and source on every project. Keep full titles in project notes and accessible names.
- Never manufacture popularity, urgency or play counts. A count or date on screen comes from a record.
- Public notes and private questionnaire answers stay clearly labelled as such.
- Charts keep visible denominators, unknowns, accessible tables and keyboard access. Comparisons never imply cause.
- Admin tools share the tokens and stay plain.
