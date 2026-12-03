import React, { useEffect, useState } from 'react';
import clsx from 'clsx';
import Link from '@docusaurus/Link';
import Translate from '@docusaurus/Translate';
import { useLocation } from '@docusaurus/router';
import { useAllDocsData } from '@docusaurus/plugin-content-docs/client';
import Heading from '@theme/Heading';
import { labelForDoc, listLatestDocs, suggestDocs } from '../suggestDocs';

function brokenLinkReportUrl(missingUrl) {
  const params = new URLSearchParams({
    template: 'broken_link.md',
    title: `Broken link: ${missingUrl}`,
    body: `Please describe where you found this link so we can track it down and fix it. Thank you!`,
  });
  return `https://github.com/UnstableDesign/AdaCAD/issues/new?${params.toString()}`;
}

export default function NotFoundContent({ className }) {
  const { pathname } = useLocation();
  const docs = listLatestDocs(useAllDocsData());
  // Wait until after hydration. The static 404 page is rendered at /404.html,
  // while the browser address is the missing URL.
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);
  const suggestions = mounted ? suggestDocs(pathname, docs) : [];
  const brokenLinkUrl = mounted ? brokenLinkReportUrl(window.location.href) : '';

  return (
    <main className={clsx('container margin-vert--xl', className)}>
      <div className="row">
        <div className="col col--6 col--offset-3">
          <Heading as="h1" className="hero__title">
            <Translate
              id="theme.NotFound.title"
              description="The title of the 404 page">
              Page Not Found
            </Translate>
          </Heading>
          <p>
            <Translate
              id="theme.NotFound.p1"
              description="The first paragraph of the 404 page">
              We could not find what you were looking for.
            </Translate>
          </p>
          {mounted && suggestions.length > 0 && (
            <>
              <p>Were you looking for one of these?</p>
              <ul>
                {suggestions.map((doc) => (
                  <li key={doc.path}>
                    <Link to={doc.path}>{labelForDoc(doc)}</Link>
                  </li>
                ))}
              </ul>
            </>
          )}
          {mounted && suggestions.length === 0 && (
            <p>
              <Translate
                id="theme.NotFound.p2"
                description="The 2nd paragraph of the 404 page"
                values={{
                  reportLink: (
                    <Link to={brokenLinkUrl}>GitHub Broken Link Report</Link>
                  ),
                }}>
                {'Please let us know that the link is broken using our {reportLink}'}
              </Translate>
            </p>
          )}
          <p>
            <Link to="/">Back to the AdaCAD documentation home</Link>
          </p>
        </div>
      </div>
    </main>
  );
}
