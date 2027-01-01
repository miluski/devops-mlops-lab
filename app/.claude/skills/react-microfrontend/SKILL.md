---
name: react-microfrontend
description: Layout and conventions for a React microfrontend in app/web. Use when creating or changing frontend code.
---
# React microfrontend

```text
web/<name>/
  package.json     own package, `build` script runs Vite
  pnpm-lock.yaml   committed
  README.md        what it does, how to run it, every setting
  src/             components, with tests beside them as *.test.tsx
```

- Vite, React, TypeScript with `strict`, ESLint, Vitest and Testing Library. Add packages with `pnpm add`.
- Vite's template ships oxlint. Replace it with ESLint: `@eslint/js`, `typescript-eslint` strict and `eslint-plugin-react-hooks`.
- Pin `typescript@~6.0`. typescript-eslint does not support TypeScript 7 yet.
- Pin `"packageManager": "pnpm@11.18.0"` in `package.json`. Without it, corepack fetches a newer pnpm that does not start here.
- `web/shell` owns layout, navigation and routing. It loads the other microfrontends at runtime, so each one builds and deploys alone.
- Microfrontends share nothing but the contract written in the shell's README. No imports from a sibling's source.
- The shell keeps working when a microfrontend fails to load.
- API addresses are read at runtime, not baked in at build time.
- Every view that loads data handles loading, empty and error states.
- `DESIGN.md` decides the look. Put its values in one shared set of CSS custom properties per app, never as loose numbers or colors in components.
- `make check` scans `src` for AI-slop patterns. Fix the design, never silence the rule.
- Use semantic HTML, labels and visible focus. Everything works with a keyboard and at phone width.
- Validate API responses at the boundary. No `any`.
- If pnpm blocks a dependency's install script, approve only that package and say so in the report.
