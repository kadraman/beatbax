/**
 * ESLint rule: no-hardcoded-color (feature 122, FR-001).
 *
 * Bans colour literals (#hex, rgb()/rgba(), hsl()/hsla()) in string literals
 * and template quasis of .ts/.tsx sources, except files listed in
 * scripts/color-allowlist.json (owner + expiry per entry). CSS files are
 * covered by scripts/audit-tokens.mjs instead.
 */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const allowlist = JSON.parse(
  readFileSync(join(here, '../scripts/color-allowlist.json'), 'utf8'),
);

const COLOR_RE = /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/;

function isAllowlisted(filename) {
  const rel = filename.split('\\').join('/');
  return allowlist.some((e) => {
    if (e.path && (rel.endsWith(e.path) || rel.endsWith('/' + e.path))) return true;
    if (e.glob && rel.includes(e.glob.split('\\').join('/'))) return true;
    return false;
  });
}

export default {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Disallow hardcoded colour literals; use --bb-* design tokens (specs/global/ux/design-system.md)',
    },
    schema: [],
    messages: {
      hardcoded:
        'Hardcoded colour "{{value}}" is banned (feature 122 / FR-001). Use a --bb-* token from @beatbax/ui-tokens (design-system.md) or add a time-boxed entry to scripts/color-allowlist.json.',
    },
  },
  create(context) {
    const filename = context.filename ?? context.getFilename();
    if (isAllowlisted(filename)) return {};
    const check = (value, node) => {
      if (typeof value !== 'string') return;
      const m = value.match(COLOR_RE);
      if (m) {
        context.report({ node, messageId: 'hardcoded', data: { value: m[0] } });
      }
    };
    return {
      Literal(node) {
        check(node.value, node);
      },
      TemplateLiteral(node) {
        for (const quasi of node.quasis) check(quasi.value.cooked, quasi);
      },
    };
  },
};
