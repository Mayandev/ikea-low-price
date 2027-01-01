import { migrateFilters } from "@/localFilters";
import NextDocument, { Html, Head, Main, NextScript } from "next/document";
import React from "react";
import { pauseKey } from "@/utils/ga";
import { brandIcon, siteUrl } from "@/const";

const measurementId = process.env.NEXT_PUBLIC_GOOGLE_ANALYTICS;

class Document extends NextDocument {
  render() {
    return (
      <Html>
        <Head>
          <link
            rel="preload"
            href="/fonts/figtree-latin-v6.woff2"
            as="font"
            type="font/woff2"
            crossOrigin="anonymous"
          />
          <script
            id="local-filters"
            dangerouslySetInnerHTML={{ __html: migrateFilters }}
          />
          <link
            rel="icon"
            type="image/png"
            sizes="48x48"
            href="/favicon/favicon-48x48.png?v=2"
          />
          <link rel="icon" type="image/svg+xml" sizes="any" href={brandIcon} />
          <link
            rel="apple-touch-icon"
            sizes="180x180"
            href="/favicon/apple-touch-icon.png?v=2"
          />
          <link
            rel="mask-icon"
            href="/favicon/safari-pinned-tab.svg?v=2"
            color="#1156c3"
          />
          <link rel="manifest" href="/favicon/site.webmanifest?v=2" />
          <meta
            name="msapplication-config"
            content="/favicon/browserconfig.xml?v=2"
          />
          {process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION && (
            <meta
              name="google-site-verification"
              content={process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION}
            />
          )}
          {measurementId && (
            <script
              id="site-analytics"
              dangerouslySetInnerHTML={{
                __html: `
                (function () {
                  if (location.origin !== ${JSON.stringify(siteUrl)}) return;
                  var key = '${pauseKey}';
                  var flag = 'ga-disable-${measurementId}';
                  var query = new URLSearchParams(location.search);
                  var pause = query.get('analytics') === 'off';
                  try {
                    if (pause) localStorage.setItem(key, '1');
                    pause = pause || localStorage.getItem(key) === '1';
                  } catch (e) {}
                  if (pause) document.documentElement.dataset.analytics = 'paused';
                  if (pause || navigator.webdriver || window[flag]) {
                    window[flag] = true;
                    return;
                  }
                  window.addEventListener('storage', function(e) {
                    if (e.key === key && e.newValue === '1') window[flag] = true;
                  });
                  var campaign = {};
                  var source = query.get('utm_source');
                  var medium = query.get('utm_medium');
                  var name = query.get('utm_campaign');
                  var label = /^[a-z][a-z0-9_-]{0,39}$/i;
                  if (source && medium && label.test(source) && label.test(medium)) {
                    campaign.campaign_source = source.toLowerCase();
                    campaign.campaign_medium = medium.toLowerCase();
                    if (name && label.test(name)) campaign.campaign_name = name;
                  }
                  window.dataLayer = window.dataLayer || [];
                  window.gtag = function(){window.dataLayer.push(arguments)};
                  window.gtag('js', new Date());
                  window.gtag('config', '${measurementId}', Object.assign(campaign, {
                    send_page_view: false,
                    page_location: location.origin + location.pathname,
                    page_referrer: document.referrer.split(/[?#]/)[0],
                    allow_google_signals: false,
                    allow_ad_personalization_signals: false
                  }));
                  var tag = document.createElement('script');
                  tag.async = true;
                  tag.src = 'https://www.googletagmanager.com/gtag/js?id=${measurementId}';
                  document.head.appendChild(tag);
                })();`,
              }}
            />
          )}
        </Head>
        <body className="font-bold">
          <Main />
          <NextScript />
        </body>
      </Html>
    );
  }
}

export default Document;
