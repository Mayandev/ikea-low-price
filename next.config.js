const {
  PHASE_DEVELOPMENT_SERVER,
  PHASE_PRODUCTION_BUILD,
} = require("next/constants");

module.exports = (phase) => {
  const { locales, defaultLocale, origin } = require("./scripts/site");
  const measurementId = process.env.NEXT_PUBLIC_GOOGLE_ANALYTICS;
  if (measurementId && !/^G-[A-Z0-9]+$/.test(measurementId)) {
    throw new Error(
      "NEXT_PUBLIC_GOOGLE_ANALYTICS must be a GA4 measurement ID"
    );
  }
  if ([PHASE_DEVELOPMENT_SERVER, PHASE_PRODUCTION_BUILD].includes(phase)) {
    require("./scripts/prepare")();
  }
  return {
    i18n: { locales, defaultLocale, localeDetection: false },
    env: { NEXT_PUBLIC_SITE_URL: origin },
    reactStrictMode: true,
    images: { domains: ["www.ikea.cn", "www.ikea.com"] },
  };
};
