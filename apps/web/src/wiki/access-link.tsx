import { useEffect, useState } from 'react';

import {
  parseAccessInput,
  resolveAccessToken,
  saveWikiToken,
} from '@colanode/web/wiki/api';
import { navigate } from '@colanode/web/wiki/router';
import { readerHref } from '@colanode/web/wiki/routes';

const Message = ({ title, children }: { title: string; children: string }) => (
  <div className="mx-auto max-w-xl px-4 py-24 text-center">
    <h1 className="text-2xl font-semibold">{title}</h1>
    <p className="mt-3 text-muted-foreground">{children}</p>
  </div>
);

// Opens a wiki published by link: the pasted link (or its secret) is
// checked by the server, then kept in this browser for the wiki.
export const openWithAccessLink = async (input: string): Promise<boolean> => {
  const token = parseAccessInput(input);
  if (!token) {
    return false;
  }

  try {
    const { slug } = await resolveAccessToken(token);
    saveWikiToken(slug, token);
    navigate(readerHref(slug), { replace: true });
    return true;
  } catch {
    return false;
  }
};

// Page opened by an access link: stores the secret, then shows the wiki.
export const WikiAccessLink = ({ token }: { token: string }) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    // The secret must not leave through the Referer header.
    const meta = document.createElement('meta');
    meta.name = 'referrer';
    meta.content = 'no-referrer';
    document.head.appendChild(meta);

    openWithAccessLink(token).then((opened) => setFailed(!opened));
    return () => meta.remove();
  }, [token]);

  return failed ? (
    <Message title="Lien d'accès">
      Ce lien n'est pas valide ou a été remplacé. Demandez-en un nouveau à
      l'administrateur du wiki.
    </Message>
  ) : (
    <Message title="Lien d'accès">Ouverture du wiki…</Message>
  );
};

// /wiki alone lists nothing: a wiki is opened by its address or by its link.
export const WikiLanding = () => {
  useEffect(() => {
    document.title = 'Wikis';
  }, []);

  return (
    <Message title="Wiki introuvable">
      Ouvrez un wiki avec son adresse ou avec le lien d'accès reçu.
    </Message>
  );
};
