# MCP Server Card Detector

A Chrome MV3 extension built with WXT, React, and TypeScript. It checks the active website for a primary MCP Server Card at:

```text
/.well-known/mcp-server-card
```

It follows the draft MCP Server Cards proposal in [modelcontextprotocol/modelcontextprotocol#2127](https://github.com/modelcontextprotocol/modelcontextprotocol/pull/2127).

The extension shows the result in the toolbar badge and popup. It only discovers and displays public metadata; it does not connect to MCP servers, execute tools, collect credentials, or inspect page content.

## Development

```sh
pnpm install
pnpm dev
```

## Verification

```sh
pnpm test
pnpm compile
pnpm build
```
