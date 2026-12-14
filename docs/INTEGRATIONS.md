# VibeKit 0.4 · Developer integrations

From the VibeKit checkout, run `npm ci` and `npm run build`. Keep generated data in the project's ignored `.vibekit/` directory. Only open trusted projects. Run `npm run web` for the dashboard.

## VS Code

With Node on your PATH, launch a development window from the VibeKit checkout.

```sh
code --extensionDevelopmentPath="$PWD/extensions/vscode" /path/to/project
```

Use Command Palette and type **VibeKit**. Resume Session reads the local brief. Build Context, Review Changes and Prepare Release Notes ask for a task. Diagnose Selected Error uses the selection in a text editor. Results open in a new Markdown document. Commands use the active file's workspace folder or the first open folder. If you move the extension, set `vibekit.cliPath` to the absolute path of the built CLI in your user settings.

## MCP server

Add a stdio server to your MCP client. Replace both paths with absolute paths. On Windows, forward slashes work in JSON paths.

```json
{
  "mcpServers": {
    "vibekit": {
      "command": "node",
      "args": ["/path/to/vibekit/apps/cli/dist/cli.js", "mcp", "--cwd", "/path/to/project"]
    }
  }
}
```

The client gets four read-only tools. `resume` includes notes, the last prompt and recent Git activity. `context` returns source excerpts for a task and optional token budget. `review` matches changed paths to task terms. `validation` reads the most recent saved summary. Only connect clients you trust with this project's data. Your client may send results to its model provider.

## Chrome Visual Inspector

Open `chrome://extensions`, enable Developer mode and choose **Load unpacked**. Select the `extensions/chrome` folder. Open a regular webpage, click the VibeKit toolbar action and select a rendered element. Edit the generated prompt and copy it, or use **Pick again**. Escape closes the inspector. Selection uses the top document. Chrome internal pages and cross-origin frame contents are unavailable.

## GitHub

Open **Integrations** in a project whose Git origin points to github.com. Enter the base and comparison branches, both already pushed, plus a title and description. The default base is the locally known remote HEAD or `main`. The comparison opens on GitHub with the draft in the URL. Review the details there and submit manually. Omit private details from URLs and browser history.

## API Playground

Start a local application. Select a detected route or enter a custom path, set the app origin and method, then choose **Send request**. The default GET checks VibeKit's own health endpoint. Non-GET requests ask for confirmation. Use test data.

The route list recognizes common literal Express and Fastify registrations and Next.js App Router handlers. Verify prefixes, dynamic parameters and request bodies yourself. Browser requests target localhost or 127.0.0.1, omit credentials, reject redirects and time out after 12 seconds. Other ports need CORS support. Text responses are limited to 1 MiB.
