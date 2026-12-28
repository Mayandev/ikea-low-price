// cf deploy ./dist --mode staging publishes only to workers.dev.
// Keep production domains out of staging until the published assets pass checks.
export default ({ mode }: { mode?: string }) => ({
  worker: {
    name: mode === "staging" ? "furniradar-staging" : "furniradar",
    compatibilityDate: "2026-03-01",
    workersDev: mode === "staging",
    domains: mode === "staging" ? [] : ["furniradar.com"],
    assets: {
      htmlHandling: "drop-trailing-slash",
      notFoundHandling: "404-page",
    },
  },
});
