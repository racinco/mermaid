# @mermaid-js/mermaid-market-research

A lightweight split-pane diagram editor and research-visualization package built on top of [Mermaid.js](https://mermaid.js.org).

Originally developed as the interactive layer for the [`market_research`](../../) app, which uses Claude to generate Mermaid diagrams from research documents.

## Features

- **Split-pane editor** — Mermaid code on the left, live preview on the right  
- **Debounced auto-render** — updates 700 ms after you stop typing  
- **Keyboard shortcut** — `Ctrl/Cmd+Enter` applies immediately  
- **Multi-format export** — `.mmd` source, SVG vector, 2× PNG with dark background  
- **Inline error display** — syntax errors shown in the preview pane  
- **UMD bundle** — works as a plain `<script>` tag or `require()`  
- **Zero runtime dependencies** — only requires Mermaid.js as a peer  

## Quick start

```html
<script src="https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.min.js"></script>
<script src="editor.js"></script>

<div id="editor" style="height:520px; border-radius:12px; overflow:hidden;"></div>

<script>
  mermaid.initialize({ startOnLoad: false, theme: 'dark', securityLevel: 'loose' });

  const editor = new MermaidResearchEditor(
    document.getElementById('editor'),
    mermaid,
    'graph TD\n  A --> B'
  );

  editor.on('change', code => console.log('updated', code));
</script>
```

See [`example/index.html`](example/index.html) for a full working demo.

## API

### `new MermaidResearchEditor(container, mermaid, initialCode?)`

| Param | Type | Description |
|-------|------|-------------|
| `container` | `HTMLElement` | Element to mount into (contents are replaced) |
| `mermaid` | Mermaid instance | The `mermaid` global from CDN or npm |
| `initialCode` | `string` | Optional starting diagram code |

### Methods

| Method | Returns | Description |
|--------|---------|-------------|
| `setCode(code)` | `void` | Update content and re-render |
| `getCode()` | `string` | Current editor content (including unrendered edits) |
| `on(event, fn)` | `this` | Subscribe to an event |
| `off(event, fn)` | `this` | Unsubscribe |
| `destroy()` | `void` | Unmount from DOM |

### Events

| Event | Payload | When |
|-------|---------|------|
| `change` | `string` | After every successful render |

## Integration with `market_research` app

The `market_research` app serves this editor from `static/mermaid-editor.js` and initialises it in `templates/index.html` after Claude generates diagram code. The editor replaces the old read-only preview — users can tweak the generated Mermaid code and download the result without re-generating.
