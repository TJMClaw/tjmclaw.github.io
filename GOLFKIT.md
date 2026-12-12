# GolfKit

GolfKit is connected for this repository through Cursor MCP and a small REST helper.

## Key

Create a key at https://golfkit.dev/app and save it as the environment variable `GOLFKIT_API_KEY`. Keys start with `gk_live_` and are shown once. Do not commit the key or put it in client-side code.

## Cursor MCP

`.cursor/mcp.json` registers the Streamable HTTP server at `https://api.golfkit.dev/mcp` and sends `Authorization: Bearer ${env:GOLFKIT_API_KEY}`.

## REST

```sh
scripts/golfkit status
scripts/golfkit catalog
scripts/golfkit call search_courses '{"query":"Pebble Beach"}'
scripts/golfkit call get_balance '{}'
```

`search_courses` costs $0.001 when it returns results. `get_balance` costs $0.001. Errors and empty results are not charged.

Reference: https://api.golfkit.dev/llms.txt
