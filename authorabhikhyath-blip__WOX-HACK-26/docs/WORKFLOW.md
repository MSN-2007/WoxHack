# Team workflow: two lanes, one final game

| Lane | Branch | Who | What lives there |
|---|---|---|---|
| **Other dev** | `main` | character art + storytelling | story docs, character images/skins, content drafts |
| **Engine / final game** | `claude/gifted-dijkstra-quiuqi` (ours) | engine, AI, polish, integration | the playable game; **the final game is assembled here** |

Rule of thumb: **main flows into our branch, never the other way round.** Our branch is where everything is merged, tested and demoed.

## Who owns which files (this is what keeps merges painless)
| Path | Owner | Notes |
|---|---|---|
| `public/skins/<style>/`, `docs/story/` | other dev (main) | new folders only; they rarely conflict |
| `src/content/story.json`, `src/content/npcs.json` | **shared**: the storyteller edits text, we edit structure | the only likely conflict spot; change *values*, not keys (`npm run validate` guards this) |
| `src/game/**`, `vite/`, `tools/`, `tests/` | ours | other dev: please don't edit; ask us |
| `README.md`, `docs/*.md` (except `docs/story/`) | ours | |

## Bringing the other dev's work in (anyone, any time)
```powershell
cd "C:\Game WOXHACK\WOX-HACK-26"
git checkout claude/gifted-dijkstra-quiuqi
git pull                                   # our own latest
npm run sync:main                          # DRY RUN: what's new on main, by area, any conflicts?
npm run sync:main -- --apply               # merge main into our branch, then validate + typecheck
npm run dev                                # LOOK at it in the game
git push origin claude/gifted-dijkstra-quiuqi
```
`npm run sync:main -- --apply --push` merges, checks, and pushes our branch in one go (it never pushes `main`).
It refuses to run with uncommitted changes, or if you are on `main`.

## Resolving a conflict
The tool stops and lists the files. For each one:
- **Code (`src/game/**`)**: keep ours: `git checkout --ours <file>`.
- **`README.md` / our docs**: keep ours the same way.
- **`src/content/*.json`**: open the file; keep the structure, take the other dev's *text* (their opening line, lore facts, ending text). Then `npm run validate`.
- Then: `git add <files>` and `git commit`. To cancel: `git merge --abort`.

## For the other dev: delivering without breaking anything
1. Work on `main`; commit and push as you like.
2. **Art:** add a folder under `public/skins/` ([SKINS.md](SKINS.md)); run `npm run validate` if you can (Node only, no install needed: `node tools/validate-content.mjs`).
3. **Story:** put drafts in `docs/story/`. When final, edit `src/content/story.json` / `npcs.json` *values* ([CONTENT_GUIDE.md](CONTENT_GUIDE.md)), or just tell us and we'll integrate.
4. Tell us when something is ready; we run `npm run sync:main`.

## Final game checklist (on our branch)
`npm run sync:main -- --apply` → `npm test` → `npm run features` → `npm run e2e` → `npm run build` → play it start to finish with each style (F3) → `git tag final-demo` → push.

## Where `main` stands today (heads-up)
Earlier, at the team's request, the *engine was pushed to `main`* too, so `main` currently equals our branch. That works (merges become no-ops) but it means the other dev's `main` already contains our code. If the other dev would rather have a clean lane, `main` can be reset to the original `initial commit` (3b815ce): see the decision in the chat; it needs an explicit go-ahead because it rewrites `main`.
