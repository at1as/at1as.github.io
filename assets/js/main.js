document.addEventListener('DOMContentLoaded', function() {
  // Mobile menu toggle
  const mobileMenuToggle = document.querySelector('.mobile-menu-toggle');
  const siteNav = document.querySelector('.site-nav');
  const mobileNav = window.matchMedia('(max-width: 768px), (max-width: 48rem)');

  function setMobileMenuOpen(open) {
    if (!mobileMenuToggle || !siteNav) return;
    mobileMenuToggle.classList.toggle('active', open);
    mobileMenuToggle.setAttribute('aria-expanded', String(open));
    siteNav.classList.toggle('active', open);
  }

  if (mobileMenuToggle && siteNav) {
    mobileMenuToggle.addEventListener('click', function() {
      setMobileMenuOpen(this.getAttribute('aria-expanded') !== 'true');
    });
  }

  function closeMenuIfOutside(event) {
    if (siteNav && siteNav.classList.contains('active') &&
        !event.target.closest('.site-nav') &&
        !event.target.closest('.mobile-menu-toggle')) {
      setMobileMenuOpen(false);
    }
  }

  document.addEventListener('click', closeMenuIfOutside);
  document.addEventListener('focusin', closeMenuIfOutside);

  document.addEventListener('keydown', function(event) {
    if (event.key === 'Escape' && siteNav && siteNav.classList.contains('active')) {
      setMobileMenuOpen(false);
      mobileMenuToggle.focus();
    }
  });

  // Clear the open state when the full navigation returns.
  mobileNav.addEventListener('change', function(event) {
    if (!event.matches) setMobileMenuOpen(false);
  });

  // Only add a keyboard stop when a guide example needs horizontal scrolling.
  if (document.body.classList.contains('migration-guide') && 'ResizeObserver' in window) {
    const codeObserver = new ResizeObserver(entries => {
      for (const { target } of entries) {
        if (target.scrollWidth > target.clientWidth) target.tabIndex = 0;
        else target.removeAttribute('tabindex');
      }
    });
    document.querySelectorAll('main pre').forEach(block => codeObserver.observe(block));
  }
});
