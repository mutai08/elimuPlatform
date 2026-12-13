// Hash router: works on Cloudflare Pages and Vercel with no rewrite rules,
// and survives refresh on any route.
export function parseRoute(hash = location.hash) {
  const parts = hash.replace(/^#\/?/, '').split('?')[0].split('/').filter(Boolean).map(decodeURIComponent);
  const [page = 'overview', a, b] = parts;
  switch (page) {
    case 'login': return { page: 'login' };
    case 'entry': return a ? { page: 'entry', knec: a, step: b || 'school' } : { page: 'entry-pick' };
    case 'analytics': return { page: 'analytics', tab: a || 'rankings' };
    case 'report': return { page: 'report', knec: a || null };
    case 'overview': return { page: 'overview' };
    case 'admin': return { page: a === 'audit' ? 'audit' : 'users' };
    default: return { page: 'notfound' };
  }
}

export const go = (path) => { if (location.hash !== `#${path}`) location.hash = path; };
export const href = (path) => `#${path}`;
