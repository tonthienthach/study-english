import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// No R2 incremental cache: keeps the setup free of extra resources.
export default defineCloudflareConfig();
