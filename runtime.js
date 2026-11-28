/* Mini runtime: renders the page template with the component's values and keeps the DOM in sync. */
(function () {
  var handlers = {}, hid = 0;
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function lookup(path, scopes) {
    path = path.trim();
    if (path === 'true') return true; if (path === 'false') return false;
    if (/^-?\d+(\.\d+)?$/.test(path)) return Number(path);
    var parts = path.split('.');
    for (var i = scopes.length - 1; i >= 0; i--) {
      if (scopes[i] && Object.prototype.hasOwnProperty.call(scopes[i], parts[0])) {
        var v = scopes[i][parts[0]];
        for (var j = 1; j < parts.length && v != null; j++) v = v[parts[j]];
        return v;
      }
    }
    return undefined;
  }
  function findClose(src, tag, from) {
    var depth = 1, re = new RegExp('<(/?)' + tag + '\\b[^>]*>', 'g'); re.lastIndex = from; var m;
    while ((m = re.exec(src))) { depth += m[1] ? -1 : 1; if (depth === 0) return { start: m.index, end: re.lastIndex }; }
    throw new Error('unclosed ' + tag);
  }
  function attrVal(tagText, name) { var m = new RegExp(name + '="([^"]*)"').exec(tagText); return m ? m[1] : null; }
  function holeOnly(v) { var m = /^\{\{\s*([^}]+?)\s*\}\}$/.exec(v || ''); return m ? m[1] : null; }
  function renderTag(tag, scopes) {
    return tag.replace(/\s([a-zA-Z_:][-a-zA-Z0-9_:.]*)="([^"]*)"/g, function (all, name, val) {
      if (/^hint-/.test(name)) return '';
      var only = holeOnly(val);
      if (/^on[A-Z]/.test(name)) {
        if (!only) return '';
        var fn = lookup(only, scopes); if (typeof fn !== 'function') return '';
        var id = 'h' + (++hid); handlers[id] = fn;
        return ' data-on-' + name.slice(2).toLowerCase() + '="' + id + '"';
      }
      if (only) {
        var v = lookup(only, scopes);
        if (v === false || v == null) return name.indexOf('aria-') === 0 ? ' ' + name + '="false"' : '';
        return ' ' + name + '="' + esc(v) + '"';
      }
      return ' ' + name + '="' + val.replace(/\{\{\s*([^}]+?)\s*\}\}/g, function (a, p) { var v = lookup(p, scopes); return v == null ? '' : esc(v); }) + '"';
    });
  }
  function render(src, scopes) {
    var out = '', i = 0;
    var re = /<sc-(for|if)\b[^>]*>|<[a-zA-Z][^>]*>|\{\{\s*([^}]+?)\s*\}\}/g, m;
    while ((m = re.exec(src))) {
      out += src.slice(i, m.index);
      if (m[1]) {
        var kind = m[1], open = m[0], close = findClose(src, 'sc-' + kind, re.lastIndex);
        var inner = src.slice(re.lastIndex, close.start);
        if (kind === 'for') {
          var list = lookup(holeOnly(attrVal(open, 'list')), scopes) || [], as = attrVal(open, 'as');
          for (var k = 0; k < list.length; k++) { var sc = {}; sc[as] = list[k]; sc.$index = k; out += render(inner, scopes.concat([sc])); }
        } else if (lookup(holeOnly(attrVal(open, 'value')), scopes)) out += render(inner, scopes);
        re.lastIndex = close.end;
      } else if (m[2]) { var v = lookup(m[2], scopes); out += v == null ? '' : esc(v); }
      else out += renderTag(m[0], scopes);
      i = re.lastIndex;
    }
    return out + src.slice(i);
  }
  window.DCLogic = function (props) { this.props = props || {}; this.state = {}; };
  DCLogic.prototype.setState = function (p) {
    var s = typeof p === 'function' ? p(this.state) : p;
    for (var k in s) this.state[k] = s[k];
    if (this.__mounted) this.__update();
  };
  DCLogic.prototype.forceUpdate = function () { if (this.__mounted) this.__update(); };
  window.mountPage = function (Component) {
    var root = document.getElementById('app'), tpl = document.getElementById('tpl').textContent;
    var comp = new Component({});
    comp.__update = function () {
      handlers = {}; hid = 0;
      var html = render(tpl, [comp.renderVals()]);
      var next = document.createElement('div'); next.id = 'app'; next.innerHTML = html;
      morphdom(root, next, { onBeforeElUpdated: function (from, to) {
        if (from.tagName === 'DETAILS') { if (from.open) to.setAttribute('open', ''); else to.removeAttribute('open'); }
        if (from === document.activeElement && (from.tagName === 'INPUT' || from.tagName === 'TEXTAREA')) to.value = from.value;
        if (from.tagName === 'VIDEO') return false;
        ['vis','open1'].forEach(function (k) { if (from.classList && from.classList.contains(k)) to.classList.add(k); });
        if (from.classList && from.classList.contains('pn')) { to.classList.toggle('on', from.classList.contains('on')); }
        return true;
      } });
      if (window.__afterUpdate) window.__afterUpdate();
    };
    root.innerHTML = render(tpl, [comp.renderVals()]);
    comp.__mounted = true;
    ['click', 'input', 'change'].forEach(function (ev) {
      document.addEventListener(ev, function (e) {
        var name = ev === 'input' ? 'change' : ev;
        var el = e.target.closest && e.target.closest('[data-on-' + name + ']');
        if (ev === 'change' && el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) return;
        if (el) { var fn = handlers[el.getAttribute('data-on-' + name)]; if (fn) fn(e); }
      });
    });
    document.addEventListener('ended', function (e) {
      var id = e.target.getAttribute && e.target.getAttribute('data-on-ended'); if (id && handlers[id]) handlers[id](e);
    }, true);
    if (window.__afterUpdate) window.__afterUpdate();
    if (comp.componentDidMount) comp.componentDidMount();
  };
})();

/*__keep*/
