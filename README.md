# NisseFabrik

A web page in Danish that turns a picture into a `.vp3` embroidery file for a Husqvarna Viking DESIGNER EPIC. The picture never leaves the browser.

- `index.html` is the whole app. Open it directly, no build step.
- `node check.mjs` checks the stitches and the file format (needs [uv](https://docs.astral.sh/uv/) for pyembroidery).

A push to `main` runs the checks and publishes `index.html` to GitHub Pages.
