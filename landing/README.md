# Learning Journey landing page

A standalone Next.js landing page for Learning Journey. The page links to the main study app.

## Development

```sh
npm ci
npm run dev
```

Open the URL printed by Next.js. Run `npm run build` to check the production build.

## Design and content

- `app/page.tsx` composes the page.
- `app/learning-loop.tsx` and `app/feature-cards.tsx` implement the interactive previews.
- `app/live-design.css` contains the original deployed site's styles, formatted for editing.
- `app/logo.tsx` and `app/logo.css` apply the supplied logo.
- `app/site-content.ts` holds the app link and creator information.
- `public/` contains the local font, portrait, and logo assets.

## Deployment

This folder is linked to the separate `learning-journey-landing` Vercel project. Deploy from this directory with the Vercel CLI. The parent repository also contains the main Learning Journey app.
