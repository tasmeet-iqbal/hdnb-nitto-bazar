# Work order B5: SQL console

You own `public/console/**`. Read: `docs/build_contract.md`, `docs/api-contract.md`. The credibility prop: a student doubts a number, the instructor runs the query in front of the class and it returns exactly the figure. Neutral internal-tool styling (between ops and dashboard), English, single page.

Layout: topbar "Nitto Bazar Data Console". Two-pane: left = editor area, right (or below on narrow) = results.

1. **Preset picker**: dropdown (or searchable list) fed by `GET /api/console/presets`: "V08: Seller cancels June (3,400)" style labels. Choosing one fills the editor with the SQL (does NOT auto-run; the instructor hits Run deliberately). `console-preset`.
2. **Editor**: monospace textarea, 15-16px (readable on projector), Run button (`console-run`) and Ctrl+Enter. Optional tiny schema hint line listing table names.
3. **Results**: clean table, max 200 rows (show "truncated at 200" note when flagged), row count + elapsed ms line ("1 row, 12 ms"). Errors: the verbatim SQLite message in a plain red-text block (no toast, no modal). Single big numbers (1x1 results) ALSO render as a large stat readout above the table: when the class checks "3,400", the number should be readable from the back row (48px).
4. **Deep link**: `?preset=V08` preselects and fills that preset (used by slides). `?preset=V08&run=1` also executes it: the slides use this for live reveals.

Acceptance: run V01, V08, V23 presets live and get 50,000 / 3,400 / 30,000; a `SELECT * FROM orders LIMIT 500` truncates at 200 with the note; an UPDATE attempt shows the readonly error verbatim; deep link with run=1 works from another tab; zero console errors; testids; lint clean; legible at 1920x1080.
