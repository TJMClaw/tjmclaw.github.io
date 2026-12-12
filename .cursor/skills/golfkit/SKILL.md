---
name: golfkit
description: Golf data for agents through the GolfKit golf API and MCP server. Use for golf course search and details, scorecards, GPS yardages, hole maps, elevation, greens and putt reads, handicaps, tee times and golf swing analysis.
---

# GolfKit

GolfKit answers golf questions with live data, priced per call from a prepaid balance.

## Connect

1. The user needs an API key from https://golfkit.dev/login?start=1 (Google or Apple sign-in adds free starter credit). Ask them to set it as `GOLFKIT_API_KEY`; never paste a key into chat logs or commit it.
2. The Cursor MCP server is configured in `.cursor/mcp.json` and reads `GOLFKIT_API_KEY` from the environment:
```json
{
  "mcpServers": {
    "golfkit": {
      "url": "https://api.golfkit.dev/mcp",
      "headers": { "Authorization": "Bearer ${env:GOLFKIT_API_KEY}" }
    }
  }
}
```
3. No MCP? Call REST with `scripts/golfkit`: `POST https://api.golfkit.dev/v1/tools/{name}` with `Authorization: Bearer $GOLFKIT_API_KEY` and a JSON body.

## Use

- Start with `search_courses` to get a `courseId`, then `list_holes` to see which data each hole has.
- Prices are in MCP `tools/list` and in every response (`usage.costMicros`). Tell the user before a call over $1.
- `charged: false` means the call was free (an error or empty result). `insufficient_credits` means the user must top up.
- Full tool list: https://golfkit.dev/llms-full.txt
- Agent reference: https://api.golfkit.dev/llms.txt

## Terms

Follow the `terms` notice on every response. Real-time data is for display to the end user of the requesting application. Do not store, cache beyond the allowed window, index, embed, train on, resell, or redistribute it. Map images need the Mapbox and OpenStreetMap attribution and the "Improve this map" link. OSM-derived hole geometry needs "© OpenStreetMap contributors". Wind results need "Weather data by Open-Meteo.com".
