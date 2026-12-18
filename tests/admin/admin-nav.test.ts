import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { ADMIN_NAV_GROUPS, ADMIN_NAV_ITEMS, CHATBOT_NAV_ITEM, isNavActive } from '@/lib/admin-nav';
import { config, proxy } from '@/proxy';
import { NextRequest } from 'next/server';

const adminPages = ADMIN_NAV_GROUPS.flatMap((g) => g.items);

test('isNavActive matches the page and pages beneath it only', () => {
  assert.equal(isNavActive('/monitor', '/monitor'), true);
  assert.equal(isNavActive('/monitor/detail', '/monitor'), true);
  assert.equal(isNavActive('/monitoring', '/monitor'), false);
  assert.equal(isNavActive('/', '/'), true);
  assert.equal(isNavActive('/monitor', '/'), false);
  assert.equal(isNavActive(null, '/monitor'), false);
});

test('the dropdown and the side panel list the same pages, once each', () => {
  const hrefs = ADMIN_NAV_ITEMS.map((i) => i.href);
  assert.equal(new Set(hrefs).size, hrefs.length);
  assert.deepEqual(hrefs, [CHATBOT_NAV_ITEM.href, ...adminPages.map((i) => i.href)]);
});

test('every admin page in the navigation exists inside the (admin) layout', () => {
  for (const item of adminPages) {
    const file = join(process.cwd(), 'src', 'app', '(admin)', item.href.slice(1), 'page.tsx');
    assert.ok(existsSync(file), `missing page for ${item.href}: ${file}`);
  }
});

test('every admin page sends signed-out visitors to the login page', () => {
  for (const item of adminPages) {
    assert.ok(
      config.matcher.includes(`${item.href}/:path*`),
      `${item.href} is missing from the proxy matcher`
    );
    const res = proxy(new NextRequest(`http://localhost${item.href}`));
    const location = res.headers.get('location');
    assert.ok(location, `${item.href} was not redirected`);
    const url = new URL(location);
    assert.equal(url.pathname, '/login');
    assert.equal(url.searchParams.get('next'), item.href);
  }
});

test('a signed-in admin passes through the proxy', () => {
  const req = new NextRequest('http://localhost/overview', {
    headers: { cookie: 'byuh_admin_session=abc' },
  });
  assert.equal(proxy(req).headers.get('location'), null);
});
