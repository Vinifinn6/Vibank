---
name: "Aureo — Warm Editorial Minimalism"
description: "Quiet luxury, warm editorial personal finance design system with linen surfaces, earthy sage and terracotta accents, serif-sans pairing, and strict 1.5px linear iconography."
---

## Overview

Aureo is a personal finance companion designed with **Warm Editorial Minimalism** and **Quiet Luxury Cozy** sensibilities. It rejects cold corporate fintech tropes, neon gradients, and cluttered dashboards in favor of the calm, tactile warmth of an editorial magazine paired with a bespoke leather-bound financial journal.

- **Audience:** Individuals seeking a serene, intentional, and sophisticated relationship with their personal finances, credit cards, and monthly cash flow.
- **Emotional Tone:** Calm, grounded, tactile, refined, and unhurried.
- **Design Style:** Editorial minimalism with ultra-fine warm borders (`1px`), generous breathing room, soft rounded corners (`16px`–`24px`), tabular-numeral precision, and physical card materiality.

## Colors

The palette is anchored in warm linen (`#F7F5F0`) and pure off-white cards (`#FFFFFF`) framed by hair-thin warm borders (`#E8E3DA`), paired with deep charcoal ink (`#1E1C1A`) and taupe secondary copy (`#7A746C`). Earthy accents carry clear semantic meaning: soft sage green (`#4E6E58`) for healthy balances and goals, burnt terracotta (`#B85D43`) for high-spend alerts and due dates, and golden sand (`#C49A6C`) for refined highlights. Dark mode transitions seamlessly to warm espresso charcoal (`#151412`) and roasted card surfaces (`#1F1D1A`).

```yaml
colors:
  warm-linen: "#F7F5F0"
  pure-off-white: "#FFFFFF"
  warm-border: "#E8E3DA"
  deep-charcoal: "#1E1C1A"
  taupe-gray: "#7A746C"
  sage-green: "#4E6E58"
  burnt-terracotta: "#B85D43"
  golden-sand: "#C49A6C"
  card-plum: "#4A314D"
  card-plum-highlight: "#604264"
  card-terracotta: "#9E4F37"
  card-terracotta-highlight: "#B86349"
  card-black: "#22201E"
  card-black-highlight: "#33302D"
  light:
    primary: "#4E6E58"
    on-primary: "#FFFFFF"
    primary-container: "#E3ECE5"
    on-primary-container: "#183624"
    secondary: "#C49A6C"
    on-secondary: "#1E1C1A"
    secondary-container: "#F5ECE1"
    on-secondary-container: "#462A06"
    tertiary: "#99452D"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#F9EAE5"
    on-tertiary-container: "#5C1905"
    surface: "#F7F5F0"
    surface-container-lowest: "#FFFFFF"
    surface-container: "#EFECE5"
    surface-container-high: "#E8E3DA"
    on-surface: "#1E1C1A"
    on-surface-variant: "#635E56"
    outline: "#7A746C"
    outline-variant: "#E8E3DA"
    error: "#99452D"
    on-error: "#FFFFFF"
  dark:
    primary: "#91B39A"
    on-primary: "#183624"
    primary-container: "#2E4D39"
    on-primary-container: "#D5FADE"
    secondary: "#ECBE8E"
    on-secondary: "#2B1700"
    secondary-container: "#5F401A"
    on-secondary-container: "#FFEEDF"
    tertiary: "#F78F72"
    on-tertiary: "#3B0900"
    tertiary-container: "#7A2F18"
    on-tertiary-container: "#FFDBD1"
    surface: "#151412"
    surface-container-lowest: "#1A1816"
    surface-container: "#1F1D1A"
    surface-container-high: "#2A2723"
    on-surface: "#F7F5F0"
    on-surface-variant: "#B1AAA1"
    outline: "#969087"
    outline-variant: "#343029"
    error: "#F78F72"
    on-error: "#3B0900"
```

## Typography

Aureo pairs **Instrument Serif** for editorial greetings and key reflective headings with **Plus Jakarta Sans** for all financial figures, card labels, and UI controls. Every monetary amount, percentage, date, and card digit MUST apply `tabular-nums` (`font-variant-numeric: tabular-nums`) so numbers align cleanly.

**Strict Icon Rule:** Zero emojis anywhere in the interface. Use exclusively minimalist, thin linear inline `<svg>` icons (Lucide-style, `stroke-width="1.5"`, `stroke-linecap="round"`, `stroke-linejoin="round"`). Never load icon fonts or Material Symbols.

```yaml
typography:
  display-lg:
    fontFamily: "Instrument Serif"
    fontSize: 40px
    fontWeight: 400
    lineHeight: 46px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Instrument Serif"
    fontSize: 30px
    fontWeight: 400
    lineHeight: 36px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 34px
    fontWeight: 600
    lineHeight: 40px
    letterSpacing: -0.75px
  headline-lg-mobile:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 28px
    fontWeight: 600
    lineHeight: 34px
    letterSpacing: -0.5px
  headline-md:
    fontFamily: "Instrument Serif"
    fontSize: 24px
    fontWeight: 400
    lineHeight: 30px
    letterSpacing: -0.25px
  title-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: -0.2px
  title-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 15px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0px
  body-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 16px
    letterSpacing: 0.1px
  label-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 13px
    fontWeight: 600
    lineHeight: 18px
    letterSpacing: 0.15px
  label-sm:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 14px
    letterSpacing: 0.3px
```

## Layout & Spacing

Aureo is a **Mobile-First PWA** (`390px` base) that expands gracefully to a centered, spacious editorial grid on desktop (`max-w-5xl` with a two-column dashboard rhythm). A strict `4px` / `8px` spacing scale maintains calm, generous whitespace between sections and inside cards.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 12px
  gutter-lg: 16px
  gutter-xl: 24px
  section: 28px
  page-margin: 20px
```

## Elevation & Depth

Hierarchy relies on **tonal surface contrast and ultra-thin warm borders** (`1px solid #E8E3DA` in light mode, `1px solid #343029` in dark mode) rather than heavy drop shadows. Primary cards sit on `#FFFFFF` over `#F7F5F0` linen with barely perceptible ambient warmth (`0 2px 12px rgba(30, 28, 26, 0.03)`). The floating bottom navigation bar uses a soft, diffused shadow (`0 8px 30px rgba(30, 28, 26, 0.08)`) to float above scrolled content.

## Shapes

Generous, tactile corner radii soften every surface, evoking fine stationery and physical bank cards (`16px` to `24px`).

```yaml
rounded:
  sm: 8px
  DEFAULT: 12px
  md: 16px
  lg: 20px
  xl: 24px
  full: 9999px
```

## Motion & Micro-interaction

Motion is unhurried, quiet, and purposeful. Tap states and privacy-mode blur toggles respond smoothly without bouncy or arcade-like physics.

```yaml
motion:
  state-change:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-enter:
    duration: 280ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  privacy-blur:
    duration: 200ms
    delay: 0ms
    timingFunction: ease-out
```

## Voice & Content Strategy

- **Tone of voice:** Calm, warm, concise, and respectful—written in natural Brazilian Portuguese (`pt-BR`). Never alarmist or overly casual.
- **Formatting:** Currency values always use `R$ 0.000,00` with `tabular-nums`. Dates use concise Portuguese phrasing (`15 Dez`, `Hoje`, `Em 3 dias`).
- **Action Labels:** Clear, outcome-oriented verbs or concise nouns (`Novo lançamento`, `Ver fatura`, `Ocultar valores`).
- **Zero Emojis:** Never use emojis in labels, categories, or notifications; pair every category with a refined 1.5px linear icon.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **List** → `@components/list.html` — `list-single`, `list-two-line`, `list-leading-icon`, `list-trailing-action`, `list-interactive`, `list-interactive-2`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
