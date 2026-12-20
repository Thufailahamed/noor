/** Widget deep links only open allow-listed screens that exist in the route table. */
import { routeFromWidgetLink, widgetLink, WIDGET_DEFINITIONS } from '@noor-together/widgets';
import { describe, expect, it } from 'vitest';
import { manifest } from '../src/features/manifest';
import { safeRoute } from '../src/lib/routes';

describe('widget links', () => {
  it('every registry route resolves to a real, allow-listed screen', () => {
    for (const d of WIDGET_DEFINITIONS) {
      const parsed = routeFromWidgetLink(widgetLink(d.route, { cfg: 'abc123' }));
      expect(parsed?.configurationId).toBe('abc123');
      expect(safeRoute(parsed?.route), d.kind).toBe(d.route);
      const [, module, screen] = d.route.split('/');
      expect(manifest[module!]?.[screen!], d.route).toBeDefined();
    }
  });

  it('rejects crafted links', () => {
    for (const url of ['noortogether://w/settings/delete-account', 'noortogether://w/../admin', 'https://evil.example/w/home/pets', 'noortogether://w/home/pets?next=https://x', 'noortogether://w/widgets/gallery#x']) {
      expect(safeRoute(routeFromWidgetLink(url)?.route), url).toBeNull();
    }
  });
});
