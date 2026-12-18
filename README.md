# MetService New Zealand Weather Pebble Plugin

This plugin replaces the stock weather API in Pebble with better and more local forecasts, provided by MetService NZ.

## Usage

Install via the Pebble store, change your weather provider to use MetService in your Pebble's settings.

## Features

This is a city-only, zero-config weather provider. It lists the weather locations
configured in the Pebble app (defaulting to the phone's current position) and reads
MetService's public web data for the matching New Zealand town or city. There is no
in-plugin configuration page and no API key.

This plugin reports the following weather information:

- Current/feels-like temperature
- Today's high/low
- Humidity
- Wind speed, gusts & direction
- UV Index
- Sunrise/Sunset
- Weather warnings (and an optional timeline pin / notification for high UV)
- Daily forecast (7 days)
- Hourly temperatures, conditions & precipitation (48 hours)

These are additionally reported by the plugin when MetService provides them, even though
Pebble doesn't use them - you can bring them into your own app or watchface:

- Rainfall and forecast text descriptions
- Atmospheric pressure and trend
- Drying index
- Fire season / danger
- Pollen levels
- Moonrise / moonset / moon phase
- Tomorrow's and part-day breakdown conditions

Not included: regional, mountain/ski and marine forecasts, tides, and any location
outside New Zealand (those locations are simply omitted). Weather warnings are added to
your Pebble timeline; pinning high-UV reminders is opt-in and off by default.

## Development / Build

Requires Node.js (for esbuild and the tests) and the Pebble SDK, which only runs in WSL.

```sh
npm ci                # or: npm install (if node_modules is missing)
npm run build:js      # bundle src/plugin/index.js -> dist/plugin/index.js (esbuild)
npm test              # rebuild the bundle, then run the node:test suite against test/fixtures
npm run build:pebble  # pebble build (run this in WSL with dist/plugin/index.js already built)
npm run build         # build:js, then build:pebble
```

- `dist/plugin/index.js` is a generated classic-script bundle of the ESM modules in
  `src/plugin/` (`index.js` is the only entry; it imports the other modules). It must
  exist before `pebble build`; `build:js` (and `pretest`) regenerate it.
- Final output: `build/metservice-weather.pbw`.

## Disclaimer

> [!WARNING]
> Never rely on this integration for safety-of-life or emergency decisions. Weather data updates every 20 minutes and may be delayed, incomplete or wrong, so in time-critical situations check [MetService](https://www.metservice.com) directly.

This plugin is not affiliated with, endorsed by, or supported by MetService or NIWA. It's an independent, project that reads MetService's public web data. MetService's data is restricted; check their terms before redistributing or using it commercially.

Data and software are provided "as is", without warranty of any kind, express or implied. The author accepts no responsibility for any loss, damage, or inconvenience arising from use of this integration, including from automations or physical devices that act on its data.

## Credits

- Derived from the excellent [nagelm/metservice-weather](https://github.com/nagelm/metservice-weather/tree/main) component for HomeAssistant
- Shared architecture with the single-file `metservice-weather-ai` Pebble plugin
