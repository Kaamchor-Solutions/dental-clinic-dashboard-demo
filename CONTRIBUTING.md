# Contributing

Issues and small pull requests are welcome.

1. `npm ci`
2. Make the change.
3. Run `npm run typecheck && npm run lint && npm test -- --run && npm run build`
   (and `npm run test:e2e` if you touched a screen).
4. Open a pull request that says what changed and why.

Keep all data invented. Do not add real clinic names, real localities, real people, phone
numbers, or tax IDs. Demo phone numbers use the `+91 00000 000NN` pattern.
