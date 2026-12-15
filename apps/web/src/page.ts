export function renderPage(hosted = false) {
  return `<!doctype html>
<html lang="en"${hosted ? ' data-pages' : ''}>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>VibeKit</title>
  <link rel="icon" href="/logo.svg" type="image/svg+xml">
  <link rel="stylesheet" href="/dashboard.css">
  <link rel="preload" as="font" href="/dm-sans.woff2" type="font/woff2" crossorigin>
  <script type="module" src="/client/app.js"></script>
</head>
<body>
<a class="skip" href="#content">Skip to content</a>
<div id="scrim" hidden></div>
<aside id="sidebar">
  <button id="dismiss" class="square" aria-label="Close navigation"></button>
  <a href="#overview" class="brand"><img src="/logo.svg" alt="" width="33" height="30">VibeKit</a>
  <nav aria-label="Workspace">
    <span class="eyebrow">Workspace</span>
    <a href="#overview">Overview</a>
    <a href="#daily">Memory &amp; resume</a>
    <a href="#reports">Reports</a>
    <span class="eyebrow">Developer tools</span>
    <a href="#prompt">Prompt Engineer</a>
    <a href="#context">Context Builder</a>
    <a href="#fix">Error to Fix</a>
    <a href="#design">Design Doctor</a>
    <a href="#shield">VibeShield</a>
    <span class="eyebrow">Changes</span>
    <a href="#changes">Review &amp; ship</a>
    <a href="#checkpoints">Checkpoints</a>
    <a href="#components">Component Finder</a>
    <span class="eyebrow">Connect</span>
    <a href="#playground">API Playground</a>
    <a href="#integrations">Integrations</a>
  </nav>
  <div class="sidebar-foot">
    <button id="help">Keyboard shortcuts</button>
    <div class="server"><span><i></i>${hosted ? 'Browser demo' : 'Local server'}</span><code>v0.5.0</code></div>
  </div>
</aside>
<div id="workspace">
  <header>
    <div class="flex crumb"><button class="square" id="toggle" aria-label="Toggle sidebar" aria-controls="sidebar"></button>
      <button class="plain" id="project" aria-label="Switch project">Project</button><span id="divider"></span><span id="view"></span>
    </div>
    <div class="flex">
      <button id="jump"></button>
      <button id="theme" class="square" aria-label="Switch theme"></button>
    </div>
  </header>
  ${hosted ? '<div class="demo-note between wrap"><span>Sample project · Changes stay in this tab</span><a class="action" href="https://github.com/phanikumar122/vibekit#quick-start">Run locally ↗</a></div>' : ''}
  <main id="content"  tabindex="-1"><p role="status">Reading project…</p></main>
</div>
<dialog id="modal" aria-labelledby="dialog-title"></dialog>
<div id="toast" role="status"></div>
</body>
</html>`;
}
