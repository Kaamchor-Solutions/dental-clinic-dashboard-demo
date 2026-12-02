# Dental clinic dashboard demo (Clinic Desk)

A clickable dental clinic dashboard for a small two-chair practice: front desk, doctor, and
owner screens for booking, patient records, AI-drafted notes, follow-ups, payments, and staff
training. All data is invented.

**Live demo:** https://kaamchor-solutions.github.io/dental-clinic-dashboard-demo/

![Today screen with appointments, medical alerts, an AI call escalation, and items needing attention](docs/media/today.png)

![Diary with both chairs, booked appointments, and free slots](docs/media/diary.png)

## Try this first

Click **Walk me through** at the top. The guided demo has 12 steps:

1. A normal Monday
2. A new patient calls
3. She fills the form on her phone
4. Booked into a reserved slot
5. The doctor speaks, the AI writes
6. Reviewed and signed
7. Follow-ups set themselves up
8. 48 hours later: the AI calls
9. A human closes the loop
10. Payment on her phone
11. Paid
12. When she comes back

## Screens

- **Today** - today's appointments, medical alerts, and due tasks.
- **Patients** - searchable patient list, and a new-patient wizard with a phone pre-registration form.
- **Patient record** - history, tooth chart, notes, balances, and messages for one patient.
- **Diary** - chair and dentist schedule with free slots.
- **Case files** - AI-drafted case notes that a dentist reviews and signs.
- **Follow-ups** - post-procedure check-ins and recalls, with editable timings.
- **AI calls** - simulated check-in calls, transcripts, and escalations to a person.
- **Payments** - balances, payment links, and receipts.
- **Training** - staff modules and phone scripts.

Use the **Front desk / Doctor / Owner** switcher to see each role's navigation. Patient-facing
text appears in English, Hindi, and Marathi.

## Run it

Requires Node 20.19 or later.

```bash
npm ci
npm run dev
```

Open http://localhost:4173

Checks:

```bash
npm run typecheck && npm run lint && npm test -- --run && npm run build
npx playwright install chromium   # once
npm run test:e2e                  # starts the dev server on 127.0.0.1:4173
```

The build in `dist/` uses relative asset paths, so it works from any sub-path, including
GitHub Pages.

## What is synthetic

Everything. The clinic (Bright Molar Dental Clinic, Example Nagar), the dentists, staff,
patients, medical histories, appointments, bills, and calls are invented. Phone numbers follow
the `+91 00000 000NN` pattern and the GSTIN is a placeholder. The AI dictation, scan drafts,
calls, WhatsApp messages, and payment links are canned; drafts stay marked as drafts until a
person signs them. Nothing leaves the browser. Refreshing or pressing **Reset** restores the
starting data.

## What it does not do

- No sign-in, no persistence, no server.
- No real WhatsApp, telephony, or payment gateway.
- No real transcription, OCR, or language model.
- No ABDM integration and no GST filing.
- It is not medical software and gives no clinical advice. Follow-up timings are illustrative.

## What a real engagement adds

- **Real data connections** - your appointment book, practice software, WhatsApp Business
  account, payment gateway, and phone system, wired in with consent.
- **Permissions** - sign-in for each staff member, with front desk, doctor, and owner seeing
  only what their role needs.
- **Audit trail** - a stored record of who viewed, signed, changed, or sent what, kept for as
  long as clinical records must be.
- **Your workflow** - your own follow-up protocols, message wording, languages, and pricing,
  with a dentist signing every note and approving anything sent to a patient.

## Project layout

- `src/App.tsx` - shell, navigation, guided walkthrough
- `src/views/` - one file per screen
- `src/components/` - shared parts (tooth chart, note review, WhatsApp preview, wizard)
- `src/domain/` - types, reducer, selectors, slot finder, and the invented data
- `tests/e2e/` - Playwright journeys and accessibility checks (axe)
- `docs/solutions/` - a note on reviewing generated prototypes

## License

MIT. See [LICENSE](LICENSE).

## Who builds this

Built by [Kaamchor](https://bekaamchor.com/?utm_source=github&utm_medium=readme&utm_campaign=dental-clinic-dashboard-demo),
a small team that connects the tools a business already uses to AI, with a person keeping the
final say. If this looks like a problem you have,
[book a free 30-minute call](https://bekaamchor.com/contact?utm_source=github&utm_medium=readme&utm_campaign=dental-clinic-dashboard-demo)
or write to [hello@bekaamchor.com](mailto:hello@bekaamchor.com).
More: [demos](https://github.com/Kaamchor-Solutions/demos) ·
[all Kaamchor repos](https://github.com/Kaamchor-Solutions).
