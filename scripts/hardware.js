// Each article is readable without JavaScript. Only build the index and filters here.
(() => {
  const query = document.getElementById('query');
  const date = document.getElementById('date');
  const status = document.getElementById('results');
  const normalize = text => text.normalize('NFKC').toLowerCase().replace(/[\s‐‑-]/g, '');
  const days = Array.from(document.querySelectorAll('#days article'), article => {
    const stamp = article.querySelector('time').dateTime;
    date.add(new Option(stamp, stamp));
    const header = article.querySelector('header');
    const intro = normalize(stamp + ' ' + header.textContent);
    const sections = Array.from(article.querySelectorAll('section'), section => ({
      node: section, text: normalize(section.textContent)
    }));
    const toc = document.createElement('details');
    toc.className = 'toc';
    const label = document.createElement('summary');
    label.textContent = '本篇目录 · ' + sections.length + ' 节';
    const nav = document.createElement('nav');
    nav.setAttribute('aria-label', stamp + ' 章节');
    sections.forEach(({node}) => {
      const link = document.createElement('a');
      link.href = '#' + node.id;
      link.textContent = node.querySelector('h3').textContent;
      nav.append(link);
    });
    toc.append(label, nav);
    header.append(toc);
    return {article, stamp, intro, sections, toc};
  });

  function filter() {
    const term = normalize(query.value);
    let dayCount = 0;
    let sectionCount = 0;
    for (const day of days) {
      const inDate = !date.value || day.stamp === date.value;
      const wholeDay = !term || (day.intro.includes(term) && !day.sections.some(s => s.text.includes(term)));
      let shown = 0;
      for (const {node, text} of day.sections) {
        node.hidden = !inDate || (!wholeDay && !text.includes(term));
        if (!node.hidden) shown++;
      }
      day.toc.hidden = shown !== day.sections.length;
      day.article.hidden = shown === 0;
      if (shown) dayCount++;
      sectionCount += shown;
    }
    status.hidden = !term && !date.value;
    status.textContent = dayCount
      ? '显示 ' + dayCount + ' 天，共 ' + sectionCount + ' 节'
      : '没有找到匹配的笔记。换个关键词或重置筛选。';
  }

  function reset() {
    query.value = '';
    date.value = '';
    filter();
  }
  query.addEventListener('input', filter);
  date.addEventListener('change', filter);
  document.getElementById('reset').addEventListener('click', () => {
    reset();
    query.focus();
  });
  document.getElementById('tools').hidden = false;
  filter();

  // A link to a different entry should also work with a previous filter in place.
  function reveal() {
    const target = document.getElementById(location.hash.slice(1));
    if (!target || !target.closest('#days')) return;
    if (target.closest('[hidden]')) reset();
    target.scrollIntoView();
  }
  window.addEventListener('hashchange', reveal);
  if (location.hash) reveal();
})();
