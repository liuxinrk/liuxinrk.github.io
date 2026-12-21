(function () {
  function T(key, vars, fallback) {
    var i = window.XLi18n;
    if (i) return i.t(key, vars, fallback);
    return fallback.replace(/\{(\w+)\}/g, function (m, k) { return vars && vars[k] != null ? vars[k] : m; });
  }
  var renderers = [];
  window.addEventListener('xl:lang', function () { renderers.forEach(function (f) { f(); }); });

  // mobile navigation
  var toggle = document.querySelector('.nav-toggle');
  var nav = document.querySelector('.site-nav');
  if (toggle && nav) {
    toggle.addEventListener('click', function () {
      var open = nav.classList.toggle('open');
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    nav.addEventListener('click', function (e) {
      if (e.target.tagName === 'A') { nav.classList.remove('open'); toggle.setAttribute('aria-expanded', 'false'); }
    });
  }

  // "show N / show all" lists; filter() may return a row test, and then every match shows
  function limitList(list, n, button, filter) {
    var items = Array.prototype.slice.call(list.children);
    var expanded = false;
    var matches = items.length;
    function render() {
      var f = filter ? filter() : null;
      matches = 0;
      items.forEach(function (li) {
        var ok = !f || f(li);
        li.hidden = !ok || (!f && !expanded && matches >= n);
        if (ok) matches++;
      });
      if (button) {
        button.hidden = !!f || items.length <= n;
        button.textContent = expanded ? T('ui.showFewer', null, 'Show fewer')
          : T(button.dataset.key || 'ui.showAll', { n: items.length }, button.dataset.label);
      }
    }
    if (button) button.addEventListener('click', function () { expanded = !expanded; render(); });
    renderers.push(render);
    render();
    return {
      reset: function () { expanded = false; render(); },
      render: render,
      count: function () { return matches; }
    };
  }

  // publications: search + year filter + show more
  var pubList = document.getElementById('pub-list');
  if (pubList) {
    var q = document.getElementById('pub-q');
    var yearSel = document.getElementById('pub-year');
    var moreBtn = document.getElementById('pub-more');
    var empty = document.getElementById('pub-empty');
    var rows = Array.prototype.slice.call(pubList.children);
    var LIMIT = 5;
    var expanded = false;
    function apply() {
      var term = (q.value || '').trim().toLowerCase();
      var yr = yearSel.value;
      var filtering = term || yr;
      var shown = 0;
      rows.forEach(function (li) {
        var ok = (!term || li.textContent.toLowerCase().indexOf(term) !== -1) && (!yr || li.dataset.year === yr);
        var visible = ok && (filtering || expanded || shown < LIMIT);
        li.hidden = !visible;
        if (ok) shown++;
      });
      moreBtn.hidden = !!filtering || rows.length <= LIMIT;
      moreBtn.textContent = expanded ? T('ui.showFewer', null, 'Show fewer')
        : T(moreBtn.dataset.key || 'ui.showAllPubs', { n: rows.length }, moreBtn.dataset.label);
      empty.hidden = shown !== 0;
    }
    q.addEventListener('input', apply);
    yearSel.addEventListener('change', apply);
    moreBtn.addEventListener('click', function () { expanded = !expanded; apply(); });
    renderers.push(apply);
    apply();
  }

  // tab groups (presentations, projects): each panel limited, groups independent.
  // A .toolbar right before the tabs (presentations, projects) adds search + year filter across all panels.
  Array.prototype.forEach.call(document.querySelectorAll('.tabs'), function (group) {
    var tabs = Array.prototype.slice.call(group.querySelectorAll('.tab'));
    var bar = group.previousElementSibling;
    var q = bar && bar.classList.contains('toolbar') ? bar.querySelector('input') : null;
    var yearSel = q && bar.querySelector('select');
    function filter() {
      if (!q) return null;
      var term = (q.value || '').trim().toLowerCase();
      var yr = yearSel.value;
      if (!term && !yr) return null;
      // data-year may list several years ("2020 2021 2022"): a project matches every year it runs
      return function (li) {
        return (!term || li.textContent.toLowerCase().indexOf(term) !== -1) &&
          (!yr || (' ' + li.dataset.year + ' ').indexOf(' ' + yr + ' ') !== -1);
      };
    }
    var panes = tabs.map(function (tab) {
      var panel = document.getElementById(tab.getAttribute('aria-controls'));
      var list = panel.querySelector('.rows');
      var btn = panel.querySelector('.more .btn');
      var ctl = limitList(list, 5, btn, filter);
      tab.addEventListener('click', function () {
        tabs.forEach(function (t) {
          var sel = t === tab;
          t.setAttribute('aria-selected', sel ? 'true' : 'false');
          document.getElementById(t.getAttribute('aria-controls')).hidden = !sel;
        });
        ctl.reset();
      });
      var c = tab.querySelector('.c');
      return { panel: panel, ctl: ctl, c: c, total: c ? c.textContent : '' };
    });
    if (!q) return;
    panes.forEach(function (p) {
      p.empty = document.createElement('p');
      p.empty.className = 'empty';
      p.empty.hidden = true;
      p.panel.appendChild(p.empty);
    });
    function update() {
      var on = !!filter();
      panes.forEach(function (p) {
        p.ctl.render();
        var n = p.ctl.count();
        if (p.c) p.c.textContent = on ? n : p.total;
        p.empty.textContent = T(bar.dataset.emptyKey, null, bar.dataset.empty);
        p.empty.hidden = !on || n !== 0;
      });
    }
    q.addEventListener('input', update);
    yearSel.addEventListener('change', update);
    renderers.push(update);
  });

  // blog: click a thumbnail to view it enlarged (arrows / Esc; prev-next within the post)
  var thumbs = document.querySelectorAll('.post-media a');
  if (thumbs.length) {
    var box = document.createElement('div');
    box.className = 'lightbox';
    box.hidden = true;
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.innerHTML = '<img alt=""><button class="lb-close" type="button" aria-label="Close">\u00d7</button>' +
      '<button class="lb-prev" type="button" aria-label="Previous">\u2039</button>' +
      '<button class="lb-next" type="button" aria-label="Next">\u203a</button><p class="lb-count"></p>';
    document.body.appendChild(box);
    var big = box.querySelector('img'), counter = box.querySelector('.lb-count');
    var group = [], cur = 0, opener = null;
    var show = function (n) {
      cur = (n + group.length) % group.length;
      big.src = group[cur].getAttribute('href');
      counter.textContent = group.length > 1 ? (cur + 1) + ' / ' + group.length : '';
    };
    var close = function () {
      box.hidden = true;
      big.removeAttribute('src');
      document.documentElement.style.overflow = '';
      if (opener) opener.focus();
    };
    thumbs.forEach(function (a) {
      a.addEventListener('click', function (e) {
        e.preventDefault();
        opener = a;
        group = Array.prototype.slice.call(a.parentNode.querySelectorAll('a'));
        box.classList.toggle('single', group.length < 2);
        show(group.indexOf(a));
        box.hidden = false;
        document.documentElement.style.overflow = 'hidden';
        box.querySelector('.lb-close').focus();
      });
    });
    box.addEventListener('click', function (e) { if (e.target === box) close(); });
    box.querySelector('.lb-close').addEventListener('click', close);
    box.querySelector('.lb-prev').addEventListener('click', function () { show(cur - 1); });
    box.querySelector('.lb-next').addEventListener('click', function () { show(cur + 1); });
    document.addEventListener('keydown', function (e) {
      if (box.hidden) return;
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowLeft' && group.length > 1) show(cur - 1);
      else if (e.key === 'ArrowRight' && group.length > 1) show(cur + 1);
    });
  }
})();
