# Landing page redesign notes

## Visitor and job

- **Visitor:** a student trying to keep courses, assignments, notes, and study time organized.
- **Job:** understand the app quickly and move to the existing Learning Journey product.
- **Main action:** open the app (configured with `NEXT_PUBLIC_APP_URL`).
- **Evidence:** inspected the actual App Router pages and their components, including the deep-learning tracker, subject workspace, YouTube playlist import, assignment planner, Notes Vault, spaced-repetition review, Pomodoro timer, progress storage, backups, and Google sync.

## Two compositions considered

1. **Dashboard-first hero:** headline beside a static screenshot-like sample dashboard. Familiar and quick to scan, but close to common SaaS templates and weak at expressing how the features connect.
2. **Loop-first hero (selected):** a real study sequence—plan, learn, recall, progress—animates along one path around a compact app preview. The motion shows how separate tools support one learning habit and gives the page a product-specific signature.

## Visual and motion system

- **Palette:** midnight ink `#0b0c10`, slate surface `#191b22`, violet `#907cff`, mint `#81e2ba`, and warm progress gold `#f0ca7e`.
- **Type:** Manrope for headlines and compact UI; DM Sans for readable body copy; restrained Georgia italics for warmth.
- **Layout:** a left-aligned hero with an animated preview, then a six-part product grid, an explanatory learning rhythm, learner-owned data message, and a final app CTA.
- **Motion vocabulary:** trace, arrive, shift, settle. A dashed study path progresses; the selected step changes the preview; copy settles into place; feature sketches use low-amplitude movement.
- **Accessibility/performance:** native CSS and one small client component instead of a new motion framework; IntersectionObserver reveals once; the hero can be paused by hover/focus and selected by keyboard; reduced-motion disables automatic and decorative movement.

## Content integrity

The page labels the hero data as an illustrative preview and describes functions present in the app. It does not claim AI tutoring, measured learning outcomes, a public user base, or automatic recommendations. The primary CTA points to the product only after `NEXT_PUBLIC_APP_URL` is configured.

## Skill references reviewed

- `F:/Projects/ui-motion-skill-research/agent-design-SKILL.md` — compare materially different page directions, ground copy in the business and inspect quality.
- `F:/Projects/ui-motion-skill-research/motion-web-design-SKILL.md` — motion timing tokens, one section at a time, hero choreography, scroll reveals, mobile and performance checks.
- The session's `frontend-design` skill — keep a distinct signature moment and use motion sparingly to draw attention.
