(() => {
  const { origin, measurementId } = document.currentScript.dataset;
  if (location.origin !== origin || location.protocol !== 'https:' || !measurementId) return;

  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
  window.gtag('js', new Date());
  window.gtag('config', measurementId);

  const tag = document.createElement('script');
  tag.async = true;
  tag.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(measurementId);
  document.head.append(tag);

  // Enhanced Measurement already covers outbound links and form submissions.
  document.addEventListener('click', event => {
    const link = event.target.closest('a[data-content-type]');
    if (!link || link.origin !== location.origin || event.defaultPrevented) return;
    window.gtag('event', 'select_content', {
      content_type: link.dataset.contentType,
      content_id: link.pathname
    });
  });

  function trackShare(method) {
    window.gtag('event', 'share', {
      method,
      content_type: 'article',
      item_id: location.pathname
    });
  }

  document.querySelectorAll('.post-share a[data-share-method]').forEach(link => {
    link.addEventListener('click', () => trackShare(link.dataset.shareMethod));
  });

  // A clipboard request can be denied, so wait for a successful write.
  document.querySelector('.post-share [data-copy-url]')?.addEventListener(
    'post-link-copied', () => trackShare('copy_link')
  );

  const cta = document.querySelector('.post-subscribe');
  if (cta && 'IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.intersectionRatio >= 0.5)) return;
      observer.disconnect();
      window.gtag('event', 'post_cta_view');
    }, { threshold: 0.5 });
    observer.observe(cta);
  }
})();
