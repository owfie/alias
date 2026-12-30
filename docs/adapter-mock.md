# Mock adapter

The [mock adapter](../packages/adapter-mock) stores the persona ID in an unsigned cookie. The [vanilla demo](../examples/vanilla) reads that cookie to render a fixture. The [overlay lab](overlay-lab.md) adds delay and error controls.

Use the mock for local UI tests only. To verify actual server permissions, use a real provider adapter with an isolated test project.
