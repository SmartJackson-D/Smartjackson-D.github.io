(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const days = byId('days');
  const reader = byId('reader');
  const dock = byId('dock');
  if (!days || !reader || !dock) return;

  const date = byId('date');
  const query = byId('query');
  const reset = byId('reset');
  const fold = byId('fold');
  const recipes = byId('recipes');
  const wide = matchMedia('(min-width: 960px)');
  const nodes = new Map();
  const normalize = s => s.toLowerCase().normalize('NFKC').replace(/[\s‐‑–_-]/g, '');
  const create = (tag, cls, text) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text) el.textContent = text;
    return el;
  };
  const link = (node, cls, label) => {
    const a = create('a', cls, label || node.title);
    a.href = '#' + node.id;
    return a;
  };

  // Copy the original text rather than the line wrapping shown on a narrow screen.
  function setupRecipe(panel) {
    const heading = panel.querySelector('h4');
    heading.tabIndex = -1;
    for (const figure of panel.querySelectorAll('figure')) {
      const label = figure.querySelector('figcaption');
      const code = figure.querySelector('pre > code');
      if (!label || !code) continue;
      const copy = create('button', 'copy', '复制代码');
      copy.type = 'button';
      copy.setAttribute('aria-label', '复制代码 · ' + label.textContent);
      label.append(copy);
      let timer;
      copy.addEventListener('click', async () => {
        clearTimeout(timer);
        try {
          await navigator.clipboard.writeText(code.textContent);
          copy.textContent = '已复制';
        } catch {
          if (!code.isConnected) return;
          const range = document.createRange();
          range.selectNodeContents(code);
          const selection = window.getSelection();
          selection.removeAllRanges();
          selection.addRange(range);
          copy.textContent = '已选中，请手动复制';
        }
        timer = setTimeout(() => { copy.textContent = '复制代码'; }, 2600);
      });
    }
  }

  // The HTML notes remain readable without JS. Derive the tree and reader from the same notes.
  function capture(source, titleEl, row, parent) {
    const node = {
      id: source.id, title: titleEl.textContent.trim(), row, parent,
      body: [...source.children].filter(el => el !== titleEl && el.tagName !== 'DETAILS'),
      anchor: null, visible: true
    };
    node.search = normalize([node.title, ...node.body.map(el => el.textContent)].join(' '));
    nodes.set(node.id, node);
    if (source.dataset.alias) nodes.set(source.dataset.alias, node);
    return node;
  }
  const journals = [...days.querySelectorAll(':scope > article')].map(article => {
    const time = article.querySelector('time');
    const day = {article, stamp: time.dateTime, rows: [],
      search: normalize(article.querySelector('header').textContent + ' ' + time.dateTime)};
    date.add(new Option(day.stamp, day.stamp));
    const dayLink = create('a', 'day-link');
    dayLink.href = '#' + article.id;
    time.replaceWith(dayLink);
    dayLink.append(time);
    article.querySelectorAll(':scope > section').forEach((section, i) => {
      const row = {day, el: section, index: i, number: String(i + 1).padStart(2, '0')};
      row.main = capture(section, section.querySelector('h3'), row, null);
      row.main.recipe = section.querySelector(':scope > .recipe');
      if (row.main.recipe && row.main.recipe.querySelector('h4')) {
        setupRecipe(row.main.recipe);
      }
      row.questions = [...section.querySelectorAll(':scope > details')].map(detail =>
        capture(detail, detail.querySelector('summary'), row, row.main));
      day.rows.push(row);
      const primary = create('div', 'primary');
      const h3 = create('h3');
      const a = link(row.main, 'trunk');
      a.prepend(create('span', 'num', row.number));
      a.append(create('span', 'tally', row.questions.length + ' 题'));
      row.main.anchor = a;
      h3.append(a);
      primary.append(h3);
      const branches = create('div', 'branches');
      for (const q of row.questions) {
        const twig = create('div', 'twig');
        const question = link(q, 'question');
        question.id = q.id;
        q.anchor = question;
        twig.append(question);
        branches.append(twig);
      }
      section.replaceChildren(primary, branches);
    });
    return day;
  });
  if (!nodes.size) return;
  // Each day owns its examples. New entries don't need a separate link list.
  if (recipes) {
    for (const day of journals) {
      const group = create('optgroup');
      group.label = day.stamp;
      for (const {main} of day.rows) {
        const title = main.recipe?.querySelector('h4');
        if (title) group.append(new Option(title.textContent, main.id));
      }
      if (group.children.length) recipes.append(group);
    }
    const total = recipes.options.length - 1;
    recipes.hidden = !total;
    recipes.options[0].text = '代码速查 · ' + total;
    recipes.addEventListener('change', () => {
      const node = nodes.get(recipes.value);
      recipes.selectedIndex = 0;
      if (!node?.recipe) return;
      const hash = '#' + node.id;
      if (location.hash !== hash) history.pushState(null, '', hash);
      go(node.id);
      showRecipe(node);
    });
  }
  document.body.classList.add('tree');
  byId('tools').hidden = byId('guide').hidden = false;
  const empty = create('p', 'empty', '没有找到相关笔记。换个关键词，或重置筛选。');
  days.append(empty);

  let selected = null;
  let first = null;
  function showRecipe(node) {
    const panel = node.recipe;
    panel.querySelector('h4')?.focus({preventScroll:true});
    if (wide.matches) {
      // At the end of a day the sticky reader can be pushed above the viewport.
      const top = reader.getBoundingClientRect().top;
      if (top < 0) window.scrollBy(0, top - 22);
      reader.scrollTop += panel.getBoundingClientRect().top - reader.getBoundingClientRect().top - 16;
    } else {
      panel.scrollIntoView({block:'start'});
    }
  }
  function render(node, navigate = false) {
    if (selected) {
      selected.anchor.removeAttribute('aria-current');
      selected.row.el.classList.remove('reading');
    }
    selected = node;
    reader.hidden = true;
    if (!node) {
      dock.append(reader);
      return;
    }
    const {row, parent, anchor} = node;
    row.el.classList.add('reading');
    anchor.setAttribute('aria-current', 'location');
    if (wide.matches) dock.append(reader);
    else if (parent) anchor.after(reader);
    else anchor.parentElement.after(reader);
    const meta = create('div', 'meta', (parent ? '旁枝问题' : '主干实验') + '  /  ' + row.number);
    if (node.recipe) {
      const jump = create('button', 'jump', '函数与代码 ↓');
      jump.type = 'button';
      jump.addEventListener('click', () => showRecipe(node));
      meta.append(jump);
    }
    const close = create('button', 'close', '×');
    close.type = 'button';
    close.setAttribute('aria-label', '收起笔记');
    close.addEventListener('click', () => {
      history.pushState(null, '', location.pathname + location.search);
      render(null);
      anchor.focus({preventScroll: true});
    });
    meta.append(close);
    const title = create('h3', '', node.title);
    reader.setAttribute('aria-label', node.title);
    reader.classList.toggle('answer', Boolean(parent));
    reader.replaceChildren(meta, title, ...node.body);
    const nav = create('nav', 'related');
    if (parent) nav.append(link(parent, 'up', '← 回到主干 · ' + parent.title));
    else {
      const next = row.day.rows.slice(row.index + 1).find(r => r.main.visible);
      if (next) nav.append(link(next.main, 'next', '下一步 · ' + next.main.title + ' →'));
    }
    if (nav.children.length) reader.append(nav);
    reader.hidden = false;
    reader.scrollTop = 0;
    if (navigate) {
      const rect = anchor.getBoundingClientRect();
      const end = wide.matches ? rect.bottom : reader.getBoundingClientRect().bottom;
      if (rect.top < 20 || end > innerHeight - 16) {
        anchor.scrollIntoView({block: wide.matches ? 'center' : 'start'});
      }
      anchor.focus({preventScroll: true});
    }
  }

  // Keep matching questions attached to their original parent, even for a search in an answer.
  function filter() {
    const term = normalize(query.value);
    // Search results must include matching branches even in overview mode.
    document.body.classList.toggle('searching', Boolean(term));
    fold.hidden = Boolean(term);
    first = null;
    let steps = 0, count = 0;
    for (const day of journals) {
      const chosen = !date.value || day.stamp === date.value;
      const showAll = !term || day.search.includes(term);
      const visible = [];
      for (const row of day.rows) {
        const match = showAll || row.main.search.includes(term);
        const found = [];
        for (const q of row.questions) {
          q.visible = chosen && (match || q.search.includes(term));
          const twig = q.anchor.parentElement;
          twig.hidden = !q.visible;
          twig.classList.remove('first', 'last');
          if (q.visible) found.push(twig);
        }
        found[0]?.classList.add('first');
        found.at(-1)?.classList.add('last');
        row.main.visible = chosen && (match || found.length > 0);
        row.el.hidden = !row.main.visible;
        row.el.classList.remove('first', 'last');
        if (row.main.visible) {
          visible.push(row);
          if (!first) first = match ? row.main : row.questions.find(q => q.visible);
          count += found.length;
        }
      }
      visible[0]?.el.classList.add('first');
      visible.at(-1)?.el.classList.add('last');
      day.article.hidden = !visible.length;
      const foot = day.article.querySelector('footer');
      if (foot) foot.hidden = Boolean(term);
      steps += visible.length;
    }
    empty.hidden = !!first;
    reset.hidden = !term && !date.value;
    byId('results').textContent = steps + ' 个主干 · ' + count + ' 个问题';
  }
  function clearFilters() {
    query.value = date.value = '';
    filter();
  }
  function go(id, navigate = true) {
    const node = nodes.get(id);
    const day = journals.find(d => d.article.id === id);
    if ((node && !node.visible) || (day && !reset.hidden)) clearFilters();
    if (node) render(node, navigate);
    else {
      render(wide.matches ? (day?.rows[0]?.main || first) : null);
      if (day) day.article.scrollIntoView({block: 'start'});
      else if (id === 'top') byId('top').scrollIntoView();
    }
  }
  function changeFilter() {
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    filter();
    render(wide.matches ? first : null);
  }
  fold.addEventListener('click', () => {
    const compact = document.body.classList.toggle('compact');
    fold.setAttribute('aria-pressed', String(compact));
    fold.textContent = compact ? '展开全部旁枝' : '只展开当前主干';
    if (compact && !selected && first) render(first);
  });
  query.addEventListener('input', changeFilter);
  date.addEventListener('change', changeFilter);
  reset.addEventListener('click', () => {
    query.value = date.value = '';
    changeFilter();
    query.focus();
  });
  document.addEventListener('click', event => {
    const a = event.target.closest('a[href^="#"]');
    if (!a || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (a.hash !== location.hash) history.pushState(null, '', a.hash);
    go(a.hash.slice(1));
  });
  window.addEventListener('hashchange', () => go(location.hash.slice(1)));
  wide.addEventListener('change', () => go(location.hash.slice(1), false));
  filter();
  go(location.hash.slice(1));
})();
