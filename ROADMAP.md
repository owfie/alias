# Alias v0

Alias has one job. A developer or a browser test can reproduce a screen as a specific test user and return to the original session. A useful release should work locally with no account or hosted service.

## What ships

- A persona names a user type. Optional states set up data for the same identity. Keep both in version control.
- One guarded HTTP handler powers the Next.js overlay, plain HTML and browser automation. The app supplies session cookies through an adapter.
- Mock is for local UI fixtures. Supabase is the first real session integration. A preview link replays a switch on a private deployment.
- Three examples test different claims. Vanilla demonstrates portability, the lab exercises the overlay and Polynomial checks real permissions.

## When to expand

The next useful proof would be a second real cookie provider in an app outside Next.js. Choose it based on actual requests. An adapter should demonstrate a server-rendered permission change and restore the original session before being listed as supported.

For teams testing the same route across many personas, start with a loop in their existing browser runner. Keep assertions, screenshots and reporting there. Hosted dashboards, visual diffs, MCP, persona editing and a new test runner are outside v0.

Earlier [design explorations](docs/archive/ux-brief.md) describe ideas that predate the release. The [README](README.md) is the supported feature list.
