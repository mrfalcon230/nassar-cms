(function () {
  'use strict';
  var form = document.getElementById('blockForm');
  if (!form) return;
  var canvas = document.getElementById('blockCanvas');
  var input = document.getElementById('blocksInput');
  var hint = document.getElementById('emptyHint');
  var types = JSON.parse(canvas.getAttribute('data-types') || '[]');
  var categories = JSON.parse(canvas.getAttribute('data-categories') || '[]');
  var state = [];
  try {
    state = JSON.parse(input.value || '[]');
  } catch (error) {
    state = [];
  }
  if (!Array.isArray(state)) state = [];

  var labels = {};
  types.forEach(function (t) { labels[t.id] = t.label; });

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (key) {
      if (key === 'text') node.textContent = attrs[key];
      else if (key === 'html') node.innerHTML = attrs[key];
      else if (key.slice(0, 2) === 'on') node.addEventListener(key.slice(2), attrs[key]);
      else if (key === 'class') node.className = attrs[key];
      else node.setAttribute(key, attrs[key]);
    });
    (children || []).forEach(function (child) { if (child) node.appendChild(child); });
    return node;
  }

  function field(label, control, hintText) {
    var wrap = el('label', { class: 'ad-field' });
    wrap.appendChild(el('span', { text: label }));
    wrap.appendChild(control);
    if (hintText) wrap.appendChild(el('p', { class: 'ad-muted ad-small', text: hintText }));
    return wrap;
  }

  function textInput(value, onInput, placeholder) {
    var node = el('input', { type: 'text', value: value == null ? '' : String(value) });
    if (placeholder) node.setAttribute('placeholder', placeholder);
    node.addEventListener('input', function () { onInput(node.value); });
    return node;
  }

  function area(value, onInput, rows) {
    var node = el('textarea', { rows: rows || 4 });
    node.value = value == null ? '' : String(value);
    node.addEventListener('input', function () { onInput(node.value); });
    return node;
  }

  function select(options, value, onChange) {
    var node = el('select', {});
    options.forEach(function (opt) {
      var o = el('option', { value: opt.value, text: opt.label });
      if (String(opt.value) === String(value)) o.selected = true;
      node.appendChild(o);
    });
    node.addEventListener('change', function () { onChange(node.value); });
    return node;
  }

  function check(labelText, checked, onChange) {
    var wrap = el('label', { class: 'ad-check' });
    var box = el('input', { type: 'checkbox' });
    box.checked = !!checked;
    box.addEventListener('change', function () { onChange(box.checked); });
    wrap.appendChild(box);
    wrap.appendChild(document.createTextNode(' ' + labelText));
    return wrap;
  }

  function repeater(items, fields, onChange) {
    var wrap = el('div', { class: 'ad-repeater' });
    function render() {
      wrap.innerHTML = '';
      items.forEach(function (item, index) {
        var row = el('div', { class: 'ad-repeater-row' });
        fields.forEach(function (f) {
          var control = f.multiline ? area(item[f.key], function (v) { item[f.key] = v; onChange(); }, 3) : textInput(item[f.key], function (v) { item[f.key] = v; onChange(); }, f.placeholder);
          row.appendChild(field(f.label, control));
        });
        row.appendChild(el('button', {
          type: 'button', class: 'ad-btn ad-btn--sm ad-btn--danger', text: 'Remove',
          onclick: function () { items.splice(index, 1); render(); onChange(); }
        }));
        wrap.appendChild(row);
      });
      wrap.appendChild(el('button', {
        type: 'button', class: 'ad-btn ad-btn--sm', text: '+ Add item',
        onclick: function () {
          var fresh = {};
          fields.forEach(function (f) { fresh[f.key] = ''; });
          items.push(fresh); render(); onChange();
        }
      }));
    }
    render();
    return wrap;
  }

  function fields(block, redraw) {
    var d = block.data;
    var wrap = el('div', { class: 'ad-block-fields' });
    var sync = function () { persist(); };
    switch (block.type) {
      case 'heading':
        wrap.appendChild(field('Text', textInput(d.text, function (v) { d.text = v; sync(); }, 'Section heading')));
        wrap.appendChild(field('Level', select([{ value: 'h1', label: 'H1' }, { value: 'h2', label: 'H2' }, { value: 'h3', label: 'H3' }, { value: 'h4', label: 'H4' }], d.level || 'h2', function (v) { d.level = v; sync(); })));
        break;
      case 'text':
        wrap.appendChild(field('Text', area(d.html, function (v) { d.html = v; sync(); }, 6), 'Basic HTML is allowed: <p>, <strong>, <a href="">, <ul><li>.'));
        break;
      case 'image':
        wrap.appendChild(field('Media ID', textInput(d.id, function (v) { d.id = v; sync(); }, 'copy the ID from Media'), 'Open Media in the menu, upload, then paste the image ID here.'));
        wrap.appendChild(field('Alt text', textInput(d.alt, function (v) { d.alt = v; sync(); })));
        wrap.appendChild(field('Caption', textInput(d.caption, function (v) { d.caption = v; sync(); })));
        wrap.appendChild(field('Width', select([{ value: 'narrow', label: 'Narrow' }, { value: 'wide', label: 'Wide' }, { value: 'full', label: 'Full' }], d.width || 'wide', function (v) { d.width = v; sync(); })));
        break;
      case 'gallery':
        wrap.appendChild(field('Media IDs', area(Array.isArray(d.ids) ? d.ids.join('\n') : d.ids, function (v) { d.ids = v.split(/[\s,]+/).filter(Boolean); sync(); }, 4), 'One media ID per line.'));
        wrap.appendChild(field('Alt text', textInput(d.alt, function (v) { d.alt = v; sync(); })));
        break;
      case 'video':
        wrap.appendChild(field('Video URL', textInput(d.url, function (v) { d.url = v; sync(); }, 'YouTube, Vimeo or an .mp4 link')));
        wrap.appendChild(field('Caption', textInput(d.caption, function (v) { d.caption = v; sync(); })));
        break;
      case 'columns': {
        if (!Array.isArray(d.items) || !d.items.length) d.items = ['', ''];
        wrap.appendChild(field('Columns', select([{ value: '2', label: 'Two' }, { value: '3', label: 'Three' }], String(d.items.length || 2), function (v) {
          var n = parseInt(v, 10);
          while (d.items.length < n) d.items.push('');
          d.items.length = n; sync(); redraw();
        })));
        d.items.forEach(function (item, index) {
          wrap.appendChild(field('Column ' + (index + 1), area(item, function (v) { d.items[index] = v; sync(); }, 3), 'Basic HTML is allowed.'));
        });
        break;
      }
      case 'button':
        wrap.appendChild(field('Label', textInput(d.label, function (v) { d.label = v; sync(); })));
        wrap.appendChild(field('Link', textInput(d.url, function (v) { d.url = v; sync(); }, '/products or https://…')));
        wrap.appendChild(field('Style', select([{ value: 'solid', label: 'Solid' }, { value: 'ghost', label: 'Outline' }], d.style || 'solid', function (v) { d.style = v; sync(); })));
        break;
      case 'quote':
        wrap.appendChild(field('Quote', area(d.text, function (v) { d.text = v; sync(); }, 3)));
        wrap.appendChild(field('Attribution', textInput(d.cite, function (v) { d.cite = v; sync(); })));
        break;
      case 'list':
        wrap.appendChild(field('Items', area(Array.isArray(d.items) ? d.items.join('\n') : d.items, function (v) { d.items = v.split('\n').filter(function (x) { return x.trim(); }); sync(); }, 5), 'One item per line.'));
        wrap.appendChild(check('Numbered list', d.ordered, function (v) { d.ordered = v; sync(); }));
        break;
      case 'table':
        wrap.appendChild(field('Header row', textInput(Array.isArray(d.head) ? d.head.join(' | ') : d.head, function (v) { d.head = v.split('|').map(function (x) { return x.trim(); }).filter(Boolean); sync(); }, 'Size | Coating | Use')));
        wrap.appendChild(field('Rows', area(Array.isArray(d.rows) ? d.rows.map(function (r) { return Array.isArray(r) ? r.join(' | ') : r; }).join('\n') : d.rows, function (v) {
          d.rows = v.split('\n').filter(function (x) { return x.trim(); }).map(function (line) { return line.split('|').map(function (c) { return c.trim(); }); });
          sync();
        }, 5), 'One row per line, cells separated by |.'));
        break;
      case 'products': {
        var opts = [{ value: '', label: 'Featured products' }];
        categories.forEach(function (c) { opts.push({ value: c.slug, label: c.name }); });
        wrap.appendChild(field('Product line', select(opts, d.category || '', function (v) { d.category = v; sync(); })));
        wrap.appendChild(field('How many', textInput(d.limit || 6, function (v) { d.limit = parseInt(v, 10) || 6; sync(); })));
        break;
      }
      case 'faq':
        if (!Array.isArray(d.items)) d.items = [];
        wrap.appendChild(repeater(d.items, [{ key: 'q', label: 'Question' }, { key: 'a', label: 'Answer', multiline: true }], function () { persist(); }));
        break;
      case 'tabs':
        if (!Array.isArray(d.items)) d.items = [];
        wrap.appendChild(repeater(d.items, [{ key: 'label', label: 'Tab label' }, { key: 'html', label: 'Tab content', multiline: true }], function () { persist(); }));
        break;
      case 'contact':
        wrap.appendChild(field('Button label', textInput(d.label, function (v) { d.label = v; sync(); }, 'Send message')));
        break;
      case 'divider':
        wrap.appendChild(el('p', { class: 'ad-muted ad-small', text: 'A horizontal rule between sections. No options.' }));
        break;
      case 'html':
        wrap.appendChild(field('HTML', area(d.html, function (v) { d.html = v; sync(); }, 6), 'Pasted as-is. Script tags are removed when the page renders.'));
        break;
      default:
        wrap.appendChild(el('p', { class: 'ad-muted', text: 'Unknown block type.' }));
    }
    return wrap;
  }

  var dragIndex = null;

  function render() {
    canvas.innerHTML = '';
    hint.style.display = state.length ? 'none' : 'block';
    state.forEach(function (block, index) {
      block.data = block.data || {};
      var card = el('div', { class: 'ad-block', draggable: 'true' });
      card.addEventListener('dragstart', function (event) {
        dragIndex = index;
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', String(index));
        card.classList.add('is-dragging');
      });
      card.addEventListener('dragend', function () { card.classList.remove('is-dragging'); });
      card.addEventListener('dragover', function (event) { event.preventDefault(); card.classList.add('is-over'); });
      card.addEventListener('dragleave', function () { card.classList.remove('is-over'); });
      card.addEventListener('drop', function (event) {
        event.preventDefault();
        card.classList.remove('is-over');
        if (dragIndex === null || dragIndex === index) return;
        var moved = state.splice(dragIndex, 1)[0];
        state.splice(index, 0, moved);
        dragIndex = null;
        persist();
        render();
      });

      var head = el('div', { class: 'ad-block-head' }, [
        el('span', { class: 'ad-drag', text: '⠿', title: 'Drag to reorder' }),
        el('strong', { text: labels[block.type] || block.type }),
        el('span', { class: 'ad-block-actions' }, [
          el('button', { type: 'button', class: 'ad-btn ad-btn--sm', text: '↑', title: 'Move up', onclick: function () { if (index > 0) { var b = state.splice(index, 1)[0]; state.splice(index - 1, 0, b); persist(); render(); } } }),
          el('button', { type: 'button', class: 'ad-btn ad-btn--sm', text: '↓', title: 'Move down', onclick: function () { if (index < state.length - 1) { var b = state.splice(index, 1)[0]; state.splice(index + 1, 0, b); persist(); render(); } } }),
          el('button', { type: 'button', class: 'ad-btn ad-btn--sm ad-btn--danger', text: 'Delete', onclick: function () { state.splice(index, 1); persist(); render(); } })
        ])
      ]);
      card.appendChild(head);
      card.appendChild(fields(block, render));
      canvas.appendChild(card);
    });
    persist();
  }

  function persist() {
    input.value = JSON.stringify(state);
  }

  document.querySelectorAll('[data-add]').forEach(function (button) {
    button.addEventListener('click', function () {
      var type = button.getAttribute('data-add');
      state.push({ type: type, data: {} });
      persist();
      render();
      var cards = canvas.querySelectorAll('.ad-block');
      var last = cards[cards.length - 1];
      if (last) last.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  });

  var preview = document.getElementById('previewBtn');
  if (preview) preview.addEventListener('click', persist);

  render();
})();
