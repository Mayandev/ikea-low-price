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
  const commit = process.env.WORKERS_CI_COMMIT_SHA;
  if (phase === PHASE_PRODUCTION_BUILD && process.env.WORKERS_CI === "1") {
    if (process.env.WORKERS_CI_BRANCH !== "main") {
      throw new Error("Production builds require main");
    }
    if (!/^[a-f0-9]{40}$/.test(commit || "")) {
      throw new Error("Missing Workers Builds commit SHA");
    }
  }
  return {
    generateBuildId: async () => (process.env.WORKERS_CI === "1" ? commit : null),
    i18n: { locales, defaultLocale, localeDetection: false },
    env: {
      NEXT_PUBLIC_SITE_URL: origin,
      NEXT_PUBLIC_VIEWER_VERSION:
        require("./package.json").dependencies["@google/model-viewer"],
    },
    reactStrictMode: true,
    images: { domains: ["www.ikea.cn", "www.ikea.com"] },
  };
};
