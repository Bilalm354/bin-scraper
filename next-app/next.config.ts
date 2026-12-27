import type { NextConfig } from "next";
import { SHORT_LINK_SOURCES } from "./lib/visits/visitSource";

const nextConfig: NextConfig = {
  // Links to post in each place, such as binday.org/linkedin.
  redirects: async () =>
    SHORT_LINK_SOURCES.map((source) => ({
      source: `/${source}`,
      destination: `/?ref=${source}`,
      permanent: false,
    })),
};

export default nextConfig;
