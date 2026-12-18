// Brings the other dev's work from origin/main into OUR branch (never the other way round).
//   npm run sync:main                 dry run: what is new on main, which files, would anything conflict?
//   npm run sync:main -- --apply      do the merge into the current branch (then validates; stops cleanly on conflicts)
//   npm run sync:main -- --apply --push   also push OUR branch afterwards (never pushes main)
//   --base <name>   remote branch to take from (default: main)
import { spawnSync } from 'node:child_process'; import fs from 'node:fs';
const args = process.argv.slice(2); const APPLY = args.includes('--apply'); const PUSH = args.includes('--push'); const base = args.includes('--base') ? args[args.indexOf('--base') + 1] : 'main'; const remote = `origin/${base}`;
const git = (...a) => spawnSync('git', a, { encoding: 'utf8' }); const out = (...a) => git(...a).stdout.trim(); const say = (m = '') => console.log(m); const die = (m) => { console.error('\n✖ ' + m); process.exit(1); };

const branch = out('rev-parse', '--abbrev-ref', 'HEAD');
if (branch === base) die(`You are on "${base}". Switch to our branch first (git checkout <our-branch>). This tool only merges main INTO our branch.`);
if (out('status', '--porcelain')) die('You have uncommitted changes. Commit or stash them first, then run again.\n\n' + out('status', '--short'));
say(`Our branch: ${branch}   |   taking from: ${remote}`); const f = git('fetch', 'origin'); if (f.status !== 0) die('git fetch failed: ' + f.stderr);
if (git('rev-parse', '--verify', remote).status !== 0) die(`${remote} does not exist on GitHub.`);

const [ahead, behind] = out('rev-list', '--left-right', '--count', `HEAD...${remote}`).split(/\s+/).map(Number);
say(`Ours is ${ahead} commit(s) ahead and ${behind} behind ${remote}.`);
if (behind === 0) { say('\n✔ Nothing new on main. Nothing to merge.'); process.exit(0); }

say('\nIncoming commits from main:'); say(out('log', '--format=  %h  %an  %s', `HEAD..${remote}`));
const files = out('diff', '--name-only', `HEAD...${remote}`).split('\n').filter(Boolean);
const area = (p) => /^(src\/content|docs\/story)/.test(p) ? 'story & NPC content' : /^public\/skins/.test(p) ? 'character art (skins)' : /^public\/audio/.test(p) ? 'audio' : /^(src\/game|vite|tools|tests|src\/(main|style))/.test(p) ? 'game code' : /^(docs|README)/.test(p) ? 'docs' : /^(package|tsconfig)/.test(p) ? 'dependencies/config' : 'other';
const groups = {}; files.forEach((p) => (groups[area(p)] ??= []).push(p));
say('\nFiles changed on main, by area:'); for (const [k, v] of Object.entries(groups)) { say(`  ${k} (${v.length})`); v.slice(0, 6).forEach((p) => say('     ' + p)); if (v.length > 6) say(`     … +${v.length - 6} more`); }

// dry-run: try the merge, list conflicts, then abort
const t = git('merge', '--no-commit', '--no-ff', remote); const conflicts = out('diff', '--name-only', '--diff-filter=U').split('\n').filter(Boolean); git('merge', '--abort');
if (conflicts.length) { say(`\n⚠ ${conflicts.length} file(s) would conflict (both sides edited the same lines):`); conflicts.forEach((c) => say('   ' + c)); say('\n   See docs/WORKFLOW.md → "Resolving a conflict". Content/skin files rarely conflict; code files are ours (keep our side for src/game/**).'); }
else say('\n✔ No conflicts expected.');
if (!APPLY) { say('\nDry run only. To merge into ' + branch + ':  npm run sync:main -- --apply'); process.exit(0); }

say(`\nMerging ${remote} into ${branch} …`); const m = git('merge', '--no-ff', '-m', `Merge ${remote} (other dev's work) into ${branch}`, remote); say(m.stdout.trim());
if (m.status !== 0) { const c = out('diff', '--name-only', '--diff-filter=U'); die(`Merge stopped on conflicts:\n${c}\n\nOpen those files, fix the <<<<<<< markers, then:  git add <files>  &&  git commit\n(or cancel with: git merge --abort)`); }
const run = (cmd, a) => { say(`\n$ ${cmd} ${a.join(' ')}`); const r = spawnSync(cmd, a, { stdio: 'inherit', shell: process.platform === 'win32' }); return r.status === 0; };
if (files.some((p) => /^package(-lock)?\.json$/.test(p))) run('npm', ['install']);
const okV = run('npm', ['run', 'validate']); const okT = fs.existsSync('node_modules') ? run('npm', ['run', 'test:npc']) : true; const okTs = fs.existsSync('node_modules') ? run('npx', ['tsc', '--noEmit']) : true;
say(`\n${okV && okT && okTs ? '✔' : '⚠'} merged. validate: ${okV ? 'ok' : 'ERRORS'}   npc tests: ${okT ? 'ok' : 'FAIL'}   typecheck: ${okTs ? 'ok' : 'ERRORS'}`);
if (PUSH) { if (!(okV && okT && okTs)) die('Not pushing: fix the problems above first.'); const p = git('push', 'origin', branch); say(p.stdout + p.stderr); }
else say(`Review with the game (npm run dev), then push our branch:  git push origin ${branch}`);
process.exit(okV && okT && okTs ? 0 : 1);
