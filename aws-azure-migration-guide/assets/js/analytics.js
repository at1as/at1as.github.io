// Use the site's existing Google tag. Enhanced Measurement handles external
// links (including X), scroll depth and the newsletter form.
(() => {
  const { origin, guide } = document.currentScript.dataset;
  if (location.protocol !== 'https:' || location.origin !== origin || !window.gtag) return;

  function placement(link) {
    if (link.closest('.site-header')) return 'header';
    if (link.closest('.guide-breadcrumb')) return 'breadcrumb';
    if (link.matches('.guide-start-link')) return 'start';
    if (link.matches('.chapter-link')) return 'chapter_list';
    if (link.closest('.migration-matrix')) return 'service_matrix';
    if (link.closest('.chapter-subscribe')) return 'subscribe';
    if (link.matches('.chapter-pager-link')) {
      if (link.pathname === guide) return 'overview';
      return link.matches('.prev') ? 'previous' : 'next';
    }
    return 'content';
  }

  function trackLink(event) {
    if (event.defaultPrevented || event.button !== (event.type === 'auxclick' ? 1 : 0)) return;
    const link = event.target.closest?.('a[href]');
    if (!link || link.origin !== origin) return;

    const linkPlacement = placement(link);
    if (link.id === 'chapter-rss' || link.pathname.startsWith(guide)) {
      let type = link.pathname === guide ? 'guide_overview' : 'guide_chapter';
      let id = link.pathname;
      if (link.id === 'chapter-rss') type = 'rss';
      if (link.getAttribute('href').startsWith('#')) {
        const section = document.getElementById(link.hash.slice(1));
        if (!section) return;
        type = 'guide_section';
        id = section.id;
      }
      window.gtag('event', 'select_content', {
        content_type: type, content_id: id, link_placement: linkPlacement
      });
    } else {
      window.gtag('event', 'site_visit', {
        source_project: 'aws-azure-migration-guide',
        link_placement: linkPlacement,
        link_text: link.textContent.trim(),
        link_url: link.origin + link.pathname
      });
    }
  }

  document.addEventListener('click', trackLink);
  document.addEventListener('auxclick', trackLink);

  const cta = document.querySelector('.chapter-subscribe');
  if (cta && 'IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.intersectionRatio >= 0.5)) return;
      observer.disconnect();
      window.gtag('event', 'guide_cta_view');
    }, { threshold: 0.5 });
    observer.observe(cta);
  }
})();
