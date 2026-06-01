/**
 * MermaidResearchEditor
 *
 * A self-contained split-pane diagram editor built on top of Mermaid.js.
 * Provides live editing, syntax-error feedback, and multi-format export.
 *
 * Usage:
 *   const editor = new MermaidResearchEditor(container, mermaid, initialCode);
 *   editor.on('change', code => console.log('updated:', code));
 *   editor.setCode('graph TD\n  A --> B');
 *
 * UMD — works as a plain <script> tag or CommonJS require().
 */
(function (global, factory) {
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = factory();
  } else {
    global.MermaidResearchEditor = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // ── Stylesheet ──────────────────────────────────────────────────────────────
  const STYLES = `
    .mre { display:flex; height:100%; min-height:420px; font-family:ui-sans-serif,system-ui,sans-serif; }

    /* Left pane — code editor */
    .mre-left { display:flex; flex-direction:column; width:42%; min-width:260px; border-right:1px solid #1e293b; background:#0f172a; }
    .mre-bar  { display:flex; align-items:center; gap:6px; padding:7px 12px; border-bottom:1px solid #1e293b; flex-shrink:0; }
    .mre-bar-title { font-size:11px; font-weight:600; color:#475569; text-transform:uppercase; letter-spacing:.06em; flex:1; }
    .mre-btn  { display:inline-flex; align-items:center; gap:3px; padding:4px 9px; font-size:11px;
                border-radius:6px; border:1px solid #334155; background:transparent; color:#94a3b8;
                cursor:pointer; transition:color .15s,border-color .15s; white-space:nowrap; }
    .mre-btn:hover { color:#f1f5f9; border-color:#475569; }
    .mre-btn-primary { background:#4f46e5; border-color:#4f46e5; color:#fff !important; }
    .mre-btn-primary:hover { background:#4338ca; border-color:#4338ca; }
    .mre-textarea { flex:1; background:#020617; color:#34d399;
                    font-family:ui-monospace,'Cascadia Code',monospace; font-size:12px;
                    line-height:1.65; padding:14px 16px; border:none; outline:none; resize:none;
                    caret-color:#f8fafc; }
    .mre-textarea::placeholder { color:#1e293b; }
    .mre-status { padding:3px 12px 4px; font-size:11px; color:#64748b;
                  border-top:1px solid #1e293b; min-height:22px; line-height:22px; flex-shrink:0; }
    .mre-status-err { color:#f87171; }

    /* Right pane — diagram preview */
    .mre-right { flex:1; background:#020617; overflow:auto; display:flex;
                 align-items:flex-start; justify-content:center; padding:20px; }
    .mre-diagram { width:100%; }
    .mre-diagram svg { max-width:100%; height:auto; display:block; margin:0 auto; }
    .mre-render-err { color:#fca5a5; font-family:ui-monospace,monospace; font-size:11px;
                      white-space:pre-wrap; line-height:1.6; padding:8px; }
    .mre-placeholder { color:#1e293b; font-size:13px; }
  `;

  let _styleInjected = false;

  function injectStyles() {
    if (_styleInjected || typeof document === 'undefined') return;
    const s = document.createElement('style');
    s.id = 'mermaid-research-editor-styles';
    s.textContent = STYLES;
    document.head.appendChild(s);
    _styleInjected = true;
  }

  // ── Editor class ────────────────────────────────────────────────────────────
  class MermaidResearchEditor {
    /**
     * @param {HTMLElement} container   - Element to mount into (emptied on mount)
     * @param {object}      mermaid     - Mermaid.js instance (window.mermaid or import)
     * @param {string}      [initialCode=''] - Starting diagram code
     */
    constructor(container, mermaid, initialCode = '') {
      this._mermaid        = mermaid;
      this._code           = initialCode;
      this._listeners      = {};
      this._debounceTimer  = null;
      this._renderCounter  = 0;

      injectStyles();
      this._mount(container);

      if (initialCode.trim()) {
        this._textarea.value = initialCode;
        this._render();
      }
    }

    // ── Public API ─────────────────────────────────────────────────────────

    /** Replace editor content and re-render. */
    setCode(code) {
      this._code = code;
      this._textarea.value = code;
      this._render();
    }

    /** Return the current editor content (may include unrendered edits). */
    getCode() {
      return this._textarea.value;
    }

    /** Subscribe to an event. Returns `this` for chaining. */
    on(event, fn) {
      if (!this._listeners[event]) this._listeners[event] = [];
      this._listeners[event].push(fn);
      return this;
    }

    /** Unsubscribe. Returns `this` for chaining. */
    off(event, fn) {
      if (!this._listeners[event]) return this;
      this._listeners[event] = this._listeners[event].filter(f => f !== fn);
      return this;
    }

    /** Remove the editor from the DOM. */
    destroy() {
      if (this._container) this._container.innerHTML = '';
    }

    // ── Mount ──────────────────────────────────────────────────────────────

    _mount(container) {
      this._container = container;
      container.innerHTML = `
        <div class="mre">
          <div class="mre-left">
            <div class="mre-bar">
              <span class="mre-bar-title">Mermaid Code</span>
              <button class="mre-btn mre-btn-primary" data-action="apply" title="Apply changes (Ctrl+Enter)">Apply ↵</button>
            </div>
            <textarea class="mre-textarea" spellcheck="false"
                      placeholder="Mermaid code…"></textarea>
            <div class="mre-bar" style="border-top:1px solid #1e293b;border-bottom:none;">
              <span class="mre-bar-title">Export</span>
              <button class="mre-btn" data-action="mmd" title="Download source code">↓ .mmd</button>
              <button class="mre-btn" data-action="svg" title="Download as SVG vector">↓ SVG</button>
              <button class="mre-btn" data-action="png" title="Download as 2× PNG">↓ PNG</button>
            </div>
            <div class="mre-status"></div>
          </div>
          <div class="mre-right">
            <div class="mre-diagram">
              <span class="mre-placeholder">Diagram preview will appear here.</span>
            </div>
          </div>
        </div>
      `;

      this._textarea = container.querySelector('.mre-textarea');
      this._diagram  = container.querySelector('.mre-diagram');
      this._status   = container.querySelector('.mre-status');

      // Auto-render on input (debounced)
      this._textarea.addEventListener('input', () => {
        clearTimeout(this._debounceTimer);
        this._setStatus('Waiting…');
        this._debounceTimer = setTimeout(() => this._render(), 700);
      });

      // Ctrl/Cmd+Enter → immediate render
      this._textarea.addEventListener('keydown', e => {
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
          e.preventDefault();
          clearTimeout(this._debounceTimer);
          this._render();
        }
      });

      // Toolbar button delegation
      container.addEventListener('click', e => {
        const btn = e.target.closest('[data-action]');
        if (!btn) return;
        switch (btn.dataset.action) {
          case 'apply': clearTimeout(this._debounceTimer); this._render(); break;
          case 'mmd':   this._exportMMD(); break;
          case 'svg':   this._exportSVG(); break;
          case 'png':   this._exportPNG(); break;
        }
      });
    }

    // ── Render ─────────────────────────────────────────────────────────────

    async _render() {
      const code = this._textarea.value.trim();
      this._code = code;

      if (!code) {
        this._diagram.innerHTML = '<span class="mre-placeholder">Diagram preview will appear here.</span>';
        this._setStatus('');
        return;
      }

      this._setStatus('Rendering…');
      const ticket = ++this._renderCounter;

      try {
        const id = `mre-${Date.now()}-${ticket}`;
        const { svg } = await this._mermaid.render(id, code);

        if (ticket < this._renderCounter) return; // stale — a newer render is in flight

        this._diagram.innerHTML = svg;
        this._setStatus('', false);
        this._emit('change', code);
      } catch (err) {
        if (ticket < this._renderCounter) return;
        this._diagram.innerHTML =
          `<div class="mre-render-err">&#9888; ${this._esc(err.message)}</div>`;
        this._setStatus('Syntax error — check the code', true);
      }
    }

    // ── Exports ────────────────────────────────────────────────────────────

    _exportMMD() {
      const code = this._textarea.value;
      if (!code.trim()) return;
      this._dl(
        URL.createObjectURL(new Blob([code], { type: 'text/plain' })),
        'diagram.mmd'
      );
    }

    _exportSVG() {
      const svg = this._getSVG();
      if (!svg) return;
      const str = new XMLSerializer().serializeToString(svg);
      this._dl(
        URL.createObjectURL(new Blob([str], { type: 'image/svg+xml;charset=utf-8' })),
        'diagram.svg'
      );
    }

    _exportPNG() {
      const svg = this._getSVG();
      if (!svg) return;

      const clone = svg.cloneNode(true);
      const rect  = svg.getBoundingClientRect();
      const w = Math.max(rect.width,  100);
      const h = Math.max(rect.height, 100);
      clone.setAttribute('width',  w);
      clone.setAttribute('height', h);

      const str  = new XMLSerializer().serializeToString(clone);
      const blob = new Blob([str], { type: 'image/svg+xml;charset=utf-8' });
      const url  = URL.createObjectURL(blob);
      const img  = new Image();

      img.onload = () => {
        const scale  = 2;
        const canvas = document.createElement('canvas');
        canvas.width  = w * scale;
        canvas.height = h * scale;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#020617';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.scale(scale, scale);
        ctx.drawImage(img, 0, 0);
        URL.revokeObjectURL(url);
        canvas.toBlob(
          b => this._dl(URL.createObjectURL(b), 'diagram.png'),
          'image/png'
        );
      };
      img.onerror = () => URL.revokeObjectURL(url);
      img.src = url;
    }

    // ── Helpers ────────────────────────────────────────────────────────────

    _getSVG()  { return this._diagram.querySelector('svg') || null; }

    _setStatus(msg, isErr = false) {
      this._status.textContent = msg;
      this._status.classList.toggle('mre-status-err', isErr);
    }

    _emit(event, data) {
      (this._listeners[event] || []).forEach(fn => fn(data));
    }

    _esc(s) {
      return String(s)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }

    _dl(url, filename) {
      const a = Object.assign(document.createElement('a'), { href: url, download: filename });
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
  }

  return MermaidResearchEditor;
}));
