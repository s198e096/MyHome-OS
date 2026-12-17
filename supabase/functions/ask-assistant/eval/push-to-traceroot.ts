// Publishes the golden examples to TraceRoot cloud as two datasets (see
// datasets.ts). Each push creates a new immutable dataset version. Pushing
// unchanged content does nothing. Case ids come from the example `id`, so
// editing an example updates that case instead of adding a duplicate.
//
// run-traceroot.ts publishes automatically before each run, so you only need
// this to update the datasets without running anything.
//
// Usage (from this eval/ directory, TRACEROOT_API_KEY in .env):
//   deno run --allow-net --allow-env --allow-read --env-file=.env push-to-traceroot.ts
// Set TRACEROOT_ASSUME_YES=1 to skip the "add a new version?" prompt.

import { PlatformDatasetSync } from "npm:@traceroot-ai/traceroot@0.8.3";
import { buildRoutingDataset, buildToolCallDataset } from "./datasets.ts";

const sync = new PlatformDatasetSync(); // reads TRACEROOT_API_KEY / TRACEROOT_HOST_URL
for (const ds of [buildRoutingDataset(), buildToolCallDataset()]) {
  const res = await ds.push(sync);
  console.log(`${ds.name}: ${res.status}, ${ds.size} cases, version ${res.versionNumber ?? "-"} (${res.datasetVersionId ?? "n/a"})`);
}
