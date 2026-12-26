import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  // Without these two, "next dev" writes an AGENTS.md file into the project.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default config;
