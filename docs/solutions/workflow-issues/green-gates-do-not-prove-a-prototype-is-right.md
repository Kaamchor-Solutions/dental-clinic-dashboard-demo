---
title: Green gates do not prove a generated prototype is right
date: 2026-10-24
category: workflow-issues
module: clinic-desk-prototype
problem_type: workflow_issue
component: development_workflow
severity: medium
applies_when:
  - Building a UI prototype with synthetic demo data and a fixed demo date
  - Fanning out parallel agents that each build one screen of a shared app
  - Deciding a generated prototype is ready for a stakeholder to look at
tags:
  - prototype
  - parallel-agents
  - demo-data
  - visual-review
  - integration
---

# Green gates do not prove a generated prototype is right

## Context

The Clinic Desk prototype (a dental clinic dashboard) was built by fanning out nine screen builders in parallel. Shared domain types, the reducer, and shared components were written first, and each agent owned a disjoint set of files. Typecheck, lint, unit tests, and a browser smoke test all passed before anyone looked at a rendered screen.

Looking at screenshots and checking the numbers by hand found four defects that every automated gate had passed.

## Guidance

1. Give each parallel builder disjoint file ownership. Write the shared contract first: types, reducer, shared components, and the project instructions file. This part worked. Twenty-three agents ran with no file collisions.
2. Treat a green gate as necessary but not sufficient for a demo. Before calling a prototype done, render every screen at desktop and phone width and read it. Read the numbers against the demo date, not only against the code.
3. Express fixture times relative to one clock constant, and compute "overdue" and "in N hours" from that same clock.
4. Derive new identifiers from the highest existing value. Do not derive them from a count of records.
5. When a rule must hide an element at one breakpoint, check whether another rule with the same specificity sets `display` on that element. A later class can silently win.

## Why This Matters

The four defects were:

- **Mobile menu button on desktop.** The `.icon-btn` rule set `display` after the `.menu-btn { display: none }` rule, at equal specificity, so the later rule won (`src/styles.css:137`, `:85`). Fixed by selecting `.icon-btn.menu-btn`.
- **"Overdue by 40 h" on a call that had just run.** The call's scheduled time was a fixed fixture date, Saturday 24 Oct. The demo clock is Monday 26 Oct 11:40 (`src/domain/fixtures.ts:24`). `slaMinutesLeft` subtracts the scheduled time from the clock (`src/domain/selectors.ts:51-54`), so every fixture timestamp older than the clock produced an overdue figure. Fixed by giving the call a time on the demo day.
- **"Collected today: ₹0".** No fixture payment carried a payment time on the demo date. Fixed by adding one.
- **Possible duplicate bill numbers.** The bill counter was derived from the count of matching bills plus a fixed offset, so it could collide with a fixture number. Fixed to use the highest existing number plus one (`src/domain/reducer.ts:142-144`).

Nothing in typecheck, lint, or unit tests could catch these. The integration step reported the gate clean and no screen fixes needed. The copy reviewers changed a few lines of wording. Neither looked at layout or checked whether the numbers made sense against the demo date.

A prototype that shows an impossible number loses the stakeholder's trust faster than a missing feature does.

## When to Apply

- Any agent-built UI prototype that uses demo data and a fixed demo date.
- Any time more than one agent edits screens that share state.
- Before handing a generated prototype to someone who will judge it by looking at it.

## Examples

Fixture times tied to the demo clock, instead of a fixed date that drifts out of range:

```ts
// Before: fixed date, reads as "overdue by 40 h" when the demo clock is Monday 11:40
scheduledAt: '2026-10-24T18:00',

// After: same day as the demo clock, so the countdown is correct
scheduledAt: `${T}T11:05`,
```

Identifier from the highest existing value, not a count:

```ts
const last = Math.max(0, ...invoices.filter(i => i.number.startsWith(prefix))
  .map(i => Number(i.number.split('/').pop())))
const number = `${prefix}/26-27/${String(last + 1).padStart(4, '0')}`
```
