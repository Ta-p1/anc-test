# Design System Master File — ANC Insurance

> **LOGIC:** When building or updating a specific page, follow this Master file and `tokens.css` as the single source of truth.

---

**Project:** ANC Insurance (Online Insurance E-Commerce)
**Direction:** Light Minimal · Calm Teal & Emerald · Ultra-Clean Soft Borders
**Token files:** `tokens.json` (W3C DTCG) & `tokens.css` (`:root` CSS variables)
**Design Dials:** Variance 2/10 (Centered / Minimal) | Motion 3/10 (Subtle) | Density 3/10 (Spacious)

---

## Global Rules

### 1. Color Palette

| Role | Hex | CSS Variable | Usage |
|------|-----|--------------|-------|
| Primary | `#0F766E` | `--color-primary` | Main CTAs, active step, selected plan border/ring |
| Primary Hover | `#115E59` | `--color-primary-hover` | Hover state for primary buttons |
| Primary Soft | `#F0FDFA` | `--color-primary-soft` | Subtle tint for selected plan card, active badges |
| On Primary | `#FFFFFF` | `--color-on-primary` | Text/icons on primary fill (5.42:1 WCAG AA) |
| Secondary | `#F1F5F9` | `--color-secondary` | Secondary button fill, subtle pills |
| On Secondary | `#0F172A` | `--color-on-secondary` | Text on secondary fill |
| Accent (Emerald) | `#059669` | `--color-accent` | Completed stepper badge, trust/verified indicators |
| Accent Soft | `#ECFDF5` | `--color-accent-soft` | Completed step pill background |
| Background | `#FAFAFA` | `--color-background` | Page canvas (ultra-clean off-white) |
| Foreground | `#0F172A` | `--color-foreground` | Primary headings & body text |
| Card | `#FFFFFF` | `--color-card` | Card, dialog, and header surfaces |
| Muted | `#F1F5F9` | `--color-muted` | Coverage preview box, disabled surfaces |
| Muted Foreground | `#64748B` | `--color-muted-foreground` | Captions, metadata, helper text |
| Border | `#E2E8F0` | `--color-border` | 1px soft borders on cards, dividers, header |
| Input | `#CBD5E1` | `--color-input` | Form input & select borders |
| Destructive | `#DC2626` | `--color-destructive` | Validation errors, remove actions |
| Ring | `#0F766E` | `--color-ring` | Keyboard focus ring |

### 2. Typography

- **Heading & Body Font:** `IBM Plex Sans Thai`, `IBM Plex Sans`, `sans-serif`
- **Monospace Font:** `Geist Mono`, `ui-monospace`, `monospace` (for plan codes, order numbers, tabular numbers)
- **Numbers:** Use `tabular-nums` (`font-variant-numeric: tabular-nums`) for all insurance premiums, coverage limits, and order totals.

```css
@import url('https://fonts.googleapis.com/css2?family=Geist+Mono:wght@400;500;600&family=IBM+Plex+Sans+Thai:wght@400;500;600;700&family=IBM+Plex+Sans:wght@400;500;600;700&display=swap');
```

### 3. Surface & Border Rules (Ultra-Clean Soft Borders)

- **Cards:** `#FFFFFF` background with `1px solid #E2E8F0` border and `14px` radius (`--radius-lg`). Avoid heavy drop shadows; rely on `--shadow-xs` or `--shadow-sm` on hover.
- **Selected State:** `1.5px solid #0F766E` border + `0 0 0 3px rgba(15, 118, 110, 0.12)` ring + subtle `#F0FDFA` header/footer tint.
- **Whitespace:** Generous padding (`24px` card padding, `32px–48px` section spacing) so coverage lists and pricing remain effortless to scan.
- **Header Stepper (Single-Line Compact Pattern):** Active step displays the full pill with step number and label (`1. เลือกแผนประกัน`); inactive steps (completed or pending) display only the circular step number (`1`, `2`, `3`) with `title`/`aria-label` so all steps stay on a single line without wrapping across viewports.
- **Business Logic Integrity:** UI refactoring must preserve all existing state, API calls, form validation, pricing calculations, and routing in `OrderContext`, `api.ts`, and page components.
