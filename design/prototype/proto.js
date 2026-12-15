/* Flatsical 原型交互（仅用于设计演示，不参与应用构建） */
(function () {
  var root = document.documentElement;

  // 主题：跟随上次选择，默认浅色
  try {
    var saved = localStorage.getItem('flatsical:proto-theme');
    if (saved === 'dark' || saved === 'light') root.setAttribute('data-theme', saved);
  } catch (e) {}

  function toggleTheme() {
    var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    try {
      localStorage.setItem('flatsical:proto-theme', next);
    } catch (e) {}
    document.querySelectorAll('[data-theme-label]').forEach(function (el) {
      el.textContent = next === 'dark' ? '浅色' : '深色';
    });
  }

  document.querySelectorAll('[data-toggle-theme]').forEach(function (btn) {
    btn.addEventListener('click', toggleTheme);
  });

  // 原型屏幕切换（外壳 / 笔记 / 画布 / 空状态）
  var app = document.querySelector('.app');
  var VALID = ['notes', 'canvas', 'empty'];
  var GROUP = { notes: 'notes', empty: 'notes', canvas: 'canvas' };

  function setScreen(name, push) {
    if (!app || VALID.indexOf(name) < 0) name = 'notes';
    app.setAttribute('data-screen', name);
    document.querySelectorAll('[data-go]').forEach(function (el) {
      var target = el.getAttribute('data-go');
      el.classList.toggle('is-active', target === name || (name === 'empty' && target === 'notes'));
    });
    document.querySelectorAll('[data-rail]').forEach(function (el) {
      var target = el.getAttribute('data-rail');
      el.classList.toggle('is-active', target === GROUP[name]);
      el.setAttribute('aria-pressed', target === GROUP[name] ? 'true' : 'false');
    });
    if (push !== false && history.replaceState) {
      try {
        history.replaceState(null, '', '#' + name);
      } catch (e) {}
    }
    if (name === 'canvas') {
      var menuEl = document.querySelector('[data-canvas-menu]');
      if (menuEl) menuEl.classList.remove('hidden');
      placeSelectionToolbar();
    } else {
      closeMenus();
    }
  }

  document.querySelectorAll('[data-go]').forEach(function (el) {
    el.addEventListener('click', function (event) {
      var target = el.getAttribute('data-go');
      if (el.tagName === 'A' && target) {
        event.preventDefault();
        setScreen(target);
      } else if (target) {
        setScreen(target);
      }
    });
  });

  var initial = (location.hash || '').replace('#', '');
  if (app) setScreen(VALID.indexOf(initial) >= 0 ? initial : 'notes', false);

  window.addEventListener('hashchange', function () {
    var name = (location.hash || '').replace('#', '');
    setScreen(VALID.indexOf(name) >= 0 ? name : 'notes', false);
  });

  // 笔记模式：阅读 / 编辑 / 分栏
  var noteShell = document.querySelector('.note-shell');
  document.querySelectorAll('[data-note-mode] button').forEach(function (btn) {
    btn.addEventListener('click', function () {
      if (!noteShell) return;
      var mode = btn.getAttribute('data-mode');
      noteShell.setAttribute('data-mode', mode);
      document.querySelectorAll('[data-note-mode] button').forEach(function (other) {
        other.classList.toggle('is-active', other === btn);
        other.setAttribute('aria-pressed', other === btn ? 'true' : 'false');
      });
    });
  });

  // 面板开关
  document.querySelectorAll('[data-toggle-panel]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var target = document.querySelector(btn.getAttribute('data-toggle-panel'));
      if (!target) return;
      var willShow = target.classList.contains('is-collapsed');
      target.classList.toggle('is-collapsed');
      target.classList.toggle('is-open', willShow);
      target.dataset.touched = '1';
      btn.classList.toggle('is-active', willShow);
      btn.setAttribute('aria-pressed', willShow ? 'true' : 'false');
      if (willShow) {
        var menuEl = document.querySelector('[data-canvas-menu]');
        if (menuEl) menuEl.classList.add('hidden');
      }
    });
  });

  // 窄屏下画布属性面板默认收起为覆盖层
  var canvasInspector = document.querySelector('.canvas-row .inspector');
  var canvasPanelBtn = document.querySelector('[data-toggle-panel="#canvas-panel"]');
  function syncViewportPanel() {
    if (!canvasInspector || canvasInspector.dataset.touched === '1') return;
    if (window.matchMedia('(max-width: 1320px)').matches) {
      canvasInspector.classList.add('is-collapsed');
      canvasInspector.classList.remove('is-open');
      if (canvasPanelBtn) {
        canvasPanelBtn.classList.remove('is-active');
        canvasPanelBtn.setAttribute('aria-pressed', 'false');
      }
    }
  }
  syncViewportPanel();
  window.addEventListener('resize', syncViewportPanel);

  // 命令面板
  var overlay = document.querySelector('[data-palette]');
  function openPalette() {
    if (!overlay) return;
    overlay.classList.remove('hidden');
    var input = overlay.querySelector('input');
    if (input) input.focus();
  }
  function closePalette() {
    if (overlay) overlay.classList.add('hidden');
  }
  document.querySelectorAll('[data-open-palette]').forEach(function (el) {
    el.addEventListener('click', function (event) {
      event.preventDefault();
      openPalette();
    });
  });
  if (overlay) {
    overlay.addEventListener('mousedown', function (event) {
      if (event.target === overlay) closePalette();
    });
  }

  // 右键菜单（画布）
  var contextMenu = document.querySelector('[data-canvas-menu]');
  var stage = document.querySelector('.canvas-stage');

  function placeSelectionToolbar() {
    var toolbar = document.querySelector('.selection-toolbar');
    var node = document.querySelector('.canvas-stage .node.is-selected');
    if (!toolbar || !node || !stage) return;
    var s = stage.getBoundingClientRect();
    var n = node.getBoundingClientRect();
    toolbar.style.left = Math.round(n.left - s.left) + 'px';
    toolbar.style.top = Math.round(n.top - s.top - 44) + 'px';
  }
  window.addEventListener('resize', placeSelectionToolbar);
  placeSelectionToolbar();
  function closeMenus() {
    closePalette();
    if (contextMenu) contextMenu.classList.add('hidden');
    document.querySelectorAll('[data-help-sheet]').forEach(function (el) {
      el.classList.add('hidden');
    });
  }
  if (stage && contextMenu) {
    stage.addEventListener('contextmenu', function (event) {
      event.preventDefault();
      var rect = stage.getBoundingClientRect();
      var x = Math.min(event.clientX - rect.left, rect.width - 224);
      var y = Math.min(event.clientY - rect.top, rect.height - 260);
      contextMenu.style.left = Math.max(8, x) + 'px';
      contextMenu.style.top = Math.max(8, y) + 'px';
      contextMenu.classList.remove('hidden');
    });
    stage.addEventListener('mousedown', function (event) {
      if (!contextMenu.contains(event.target)) contextMenu.classList.add('hidden');
    });
  }

  // 帮助浮层
  document.querySelectorAll('[data-help-toggle]').forEach(function (btn) {
    btn.addEventListener('click', function (event) {
      event.stopPropagation();
      var sheet = document.querySelector('[data-help-sheet]');
      if (sheet) sheet.classList.toggle('hidden');
    });
  });

  // 节点选择（演示用）
  document.querySelectorAll('.canvas-stage .node').forEach(function (node) {
    node.addEventListener('mousedown', function (event) {
      event.stopPropagation();
      document.querySelectorAll('.canvas-stage .node').forEach(function (other) {
        other.classList.toggle('is-selected', other === node);
      });
      placeSelectionToolbar();
    });
  });

  // 全局快捷键
  document.addEventListener('keydown', function (event) {
    var mod = event.metaKey || event.ctrlKey;
    if (mod && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      openPalette();
      return;
    }
    if (mod && event.key === '\\') {
      event.preventDefault();
      var sidebar = document.querySelector('.sidebar');
      if (sidebar) sidebar.classList.toggle('is-collapsed');
      return;
    }
    if (event.key === 'Escape') closeMenus();
  });

  // 主题按钮文字
  var themeNow = root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  document.querySelectorAll('[data-theme-label]').forEach(function (el) {
    el.textContent = themeNow === 'dark' ? '浅色' : '深色';
  });
})();
