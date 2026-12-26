# Contributing to SSEGlass

Use Node.js 20 or newer. The project has no runtime dependencies.

```sh
npm test
npm run build
git diff --check
```

Add a minimal synthetic stream with expected fragments and terminal events. Check that summary mode reveals no response content.

Edit source files under `src/` and include regenerated `docs/index.html` and examples when affected. Check the offline demo on a narrow screen in both English and Chinese. Include reproduction steps, expected results and a focused test. Remove private prompts, secrets, directory names, session IDs and real customer data from examples and screenshots.

For pull requests, install the pinned development tools with `npm ci --ignore-scripts`. Run `npm run test:types`, then `npm run test:browser` with Chrome installed. The browser checks use local fixtures and include automated axe scans. They do not replace a manual keyboard or assistive technology review.

Contributions are distributed under the [MIT license](LICENSE).
