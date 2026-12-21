import {mkdirSync, lstatSync, readFileSync, unlinkSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {homedir} from 'node:os';

const OWNER_FILE = '.lumi-verify-owner';
const OWNER_PREFIX = 'lumi-verify-skill-owner-v1';
const digest = data => createHash('sha256').update(data).digest('hex');
const stat = path => lstatSync(path, {throwIfNoEntry: false});
const ownerContents = hash => `${OWNER_PREFIX}\n${hash}\n`;

function readOwnerHash(path) {
  const match = new RegExp(`^${OWNER_PREFIX}\\n([a-f0-9]{64})\\n$`).exec(readFileSync(path, 'utf8'));
  if (!match) throw Error('Refusing to change invalid skill ownership marker: ' + path);
  return match[1];
}

export function manageSkill({remove = false, dryRun = false, target} = {}) {
  const root = process.cwd();
  const home = stat(homedir());
  const current = stat(root);
  if (home && home.dev === current.dev && home.ino === current.ino) throw Error('Run --skill in a project outside the home directory root');
  if (target !== undefined && !['claude', 'codex', 'all'].includes(target)) throw Error('Expected --target claude|codex|all');

  const roots = ['.claude', '.agents'].filter((dir, i) => target === undefined ? stat(dir) : target === 'all' || target === ['claude', 'codex'][i]);
  if (!roots.length) throw Error('No project agent directory detected. Specify --target claude|codex|all');

  const template = readFileSync(new URL('../integrations/skills/lumi-guardrail/SKILL.md', import.meta.url));
  const templateHash = digest(template);
  const plans = roots.map(dir => {
    const dirs = [dir, join(dir, 'skills'), join(dir, 'skills', 'lumi-guardrail')];
    for (const parent of dirs) {
      const info = stat(parent);
      if (info && !info.isDirectory()) throw Error('Unsafe skill directory: ' + parent);
    }

    const path = join(dirs.at(-1), 'SKILL.md');
    const ownerPath = join(dirs.at(-1), OWNER_FILE);
    const info = stat(path);
    const ownerInfo = stat(ownerPath);
    if (ownerInfo && !ownerInfo.isFile()) throw Error('Unsafe skill ownership marker: ' + ownerPath);
    if (info && !info.isFile()) throw Error('Refusing to change modified or unmanaged skill: ' + path);

    const ownerHash = ownerInfo ? readOwnerHash(ownerPath) : undefined;
    const contentHash = info ? digest(readFileSync(path)) : undefined;
    let action;

    if (info && !ownerInfo) {
      if (contentHash !== templateHash) throw Error('Refusing to change modified or unmanaged skill: ' + path);
      if (remove) throw Error('Refusing to remove an unmanaged skill without an ownership marker: ' + path);
      action = 'unmanaged-identical';
    } else if (info && ownerInfo) {
      if (contentHash !== ownerHash) throw Error('Refusing to change modified skill: ' + path);
      if (!remove && contentHash !== templateHash) throw Error('Refusing to update an older managed skill; inspect it before reinstalling: ' + path);
      action = remove ? 'remove' : 'unchanged';
    } else if (ownerInfo) {
      if (remove) action = 'remove-marker';
      else if (ownerHash === templateHash) action = 'restore';
      else throw Error('Refusing to restore an older managed skill; inspect it before reinstalling: ' + path);
    } else {
      action = remove ? 'unchanged' : 'install';
    }

    return {dirs, path, ownerPath, action};
  });

  return plans.map(({dirs, path, ownerPath, action}) => {
    if (!dryRun && action === 'install') {
      for (const dir of dirs) if (!stat(dir)) mkdirSync(dir);
      writeFileSync(ownerPath, ownerContents(templateHash), {flag: 'wx'});
      try {
        writeFileSync(path, template, {flag: 'wx'});
      } catch (error) {
        unlinkSync(ownerPath);
        throw error;
      }
    } else if (!dryRun && action === 'restore') {
      writeFileSync(path, template, {flag: 'wx'});
    } else if (!dryRun && action === 'remove') {
      unlinkSync(path);
      unlinkSync(ownerPath);
    } else if (!dryRun && action === 'remove-marker') {
      unlinkSync(ownerPath);
    }

    const states = {
      install: dryRun ? 'would install' : 'installed',
      restore: dryRun ? 'would restore' : 'restored',
      remove: dryRun ? 'would remove' : 'removed',
      'remove-marker': dryRun ? 'would remove ownership marker' : 'removed ownership marker',
      unchanged: 'unchanged',
      'unmanaged-identical': 'unmanaged-identical; left unchanged'
    };
    return {path, state: states[action]};
  });
}
