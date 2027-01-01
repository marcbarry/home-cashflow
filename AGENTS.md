# Salary planner

Static HTML, CSS and plain JavaScript, served by GitHub Pages from the root of `main`. There is no backend, and pushing to `main` deploys.

## Files

- `index.html`: page structure
- `js/state.js`: what gets stored, loading and saving
- `js/calculations.js`: all the sums
- `js/view.js`: formatting, pie charts and rendering
- `js/calendar.js`: the calendar under date fields
- `js/reorder.js`: dragging costs and groups to reorder them
- `js/saving.js`: the autosave switch, counting and discarding unsaved changes
- `js/app.js`: events, import and export
- `css/tailwind.css`: style source
- `css/site.css`: generated from it and committed, never edit by hand

## Styles

After changing `css/tailwind.css`, or using a new Tailwind class in the HTML or JavaScript, rebuild and commit `css/site.css`:

```
npm install
npm run build
```

`npm run watch` rebuilds as you edit.

## Rules

- Keep it simple: no frameworks or bundler.
- Load nothing from other sites. The page holds salary figures.
- Scripts are classic scripts sharing one global scope, loaded in order. ES modules would stop `index.html` opening directly from disk.
- Use relative paths, because the site is served from `/home-cashflow/`.
- Store only what the user types. Work out everything else in `js/calculations.js`, in whole pence.
- When the stored shape changes, update `clean()` in `js/state.js` so that saved plans and old exports still load.
- Escape user text with `esc()` before putting it in HTML.
- Never commit an exported plan or real figures. The repo is public.
