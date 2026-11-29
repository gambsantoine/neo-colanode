// A workaround to make the globals.css file work in the web app
import '../../../../packages/ui/src/styles/globals.css';

import { WikiAccessLink, WikiLanding } from '@colanode/web/wiki/access-link';
import { WikiReader } from '@colanode/web/wiki/reader';
import { useLocation } from '@colanode/web/wiki/router';
import { parseWikiRoute } from '@colanode/web/wiki/routes';

// Public reader of the published wikis. It needs neither an account nor the
// local database: the server only provides the content.
export const WikiApp = () => {
  const { pathname } = useLocation();
  const route = parseWikiRoute(pathname);

  return (
    <div className="min-h-screen bg-background text-foreground">
      {route.name === 'link' && <WikiAccessLink token={route.token} />}
      {route.name === 'home' && <WikiLanding />}
      {route.name === 'reader' && (
        <WikiReader key={route.slug} slug={route.slug} path={route.path} />
      )}
    </div>
  );
};
