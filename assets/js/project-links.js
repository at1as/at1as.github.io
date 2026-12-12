// The project's existing Google tag owns consent, configuration and page views.
const production = /^https:\/\/(?:www\.)?jasonwillems\.com$/;
const project = location.pathname.match(/^\/sites\/([a-z0-9-]+)\//)?.[1];

function trackSiteLink(event) {
  if (event.defaultPrevented || event.button !== (event.type === 'auxclick' ? 1 : 0)) return;
  const link = event.target.closest?.('a[data-site-link][href]');
  if (!link || !production.test(link.origin)) return;
  if (link.pathname.startsWith('/sites/') && link.pathname !== '/sites/') return;

  const label = link.cloneNode(true);
  label.querySelectorAll('[aria-hidden="true"]').forEach(icon => icon.replaceWith(' '));
  const placement = link.dataset.siteLink;
  window.gtag?.('event', 'site_visit', {
    source_project: project,
    link_placement: placement.split('-')[0],
    link_location: placement, // Preserve existing Erdős reports, including header-blog.
    link_text: label.textContent.trim().replace(/\s*[↗→]$/, '').replace(/\s+/g, ' '),
    link_url: link.origin + link.pathname
  });
}

if (project && production.test(location.origin)) {
  document.addEventListener('click', trackSiteLink);
  document.addEventListener('auxclick', trackSiteLink);
}
