<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Project rules

- Read `README.md` first. It lists the stack, the commands and the environment variables.
- Write code comments, docs and commit messages in ASD-STE100 Simplified Technical English.
- UI text goes into `src/i18n/cs.ts` (default) and `src/i18n/en.ts`. Do not put UI text into components.
- Database access is only on the server, in `src/server`. Check access with `placeForUser` or `meterForUser` in each Server Action and Route Handler.
- `cacheComponents` is off. Pages render on each request.
- Change the schema in `src/server/db/schema.ts`, then run `npm run db:generate`. Do not write migration SQL by hand.
- Keep consumption logic in `src/lib/consumption.ts` as pure functions with tests.
- For HTML, CSS and client JavaScript, use Modern Web Guidance (`npx -y modern-web-guidance@latest search "<pattern>"`) before you write the code. Use native platform features (for example `<dialog>`, invoker commands, `:user-invalid`). Load a polyfill only when the browser does not have the feature (see `src/components/polyfills.tsx`).
- Before you finish a change, run `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`.
- The repository is public. Do not add secrets, personal data or real meter data.
