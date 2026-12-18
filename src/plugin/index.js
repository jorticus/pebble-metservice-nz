// MetService NZ Weather plugin entry point.
// Bundled by scripts/build-plugin.cjs into dist/plugin/index.js.
import { handleSourceRequest } from './source.js';

Pebble.registerSourceHandler(async function (request, respond) {
  return handleSourceRequest(request, respond);
});
