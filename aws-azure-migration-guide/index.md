---
layout: default
title: "AWS to Azure Migration Guide"
description: "A 6-chapter production case study on migrating containers, WordPress, PostgreSQL, static sites, CDN, and DNS from AWS to Azure."
permalink: /aws-azure-migration-guide/
last_modified_at: 2026-12-12
image:
  path: /assets/images/azure-typical-service-overview.png
  alt: "Post-migration Azure architecture using Container Registry, App Service deployment slots, Azure Database for PostgreSQL, and Application Insights"
---

{% assign chapters = site.pages | where_exp: "p", "p.guide_title and p.noindex != true" | sort: "url" %}
{% assign total_time = 0 %}
{% capture chapter_links %}
  {% for chapter in chapters %}
    {% capture minutes %}{% include reading_time.html chapter=chapter %}{% endcapture %}
    {% assign total_time = total_time | plus: minutes %}
    <div class="toc-chapter">
      <a href="{{ chapter.url | relative_url }}" class="chapter-link">
        <div class="chapter-number">{{ forloop.index | prepend: "0" | slice: -2, 2 }}</div>
        <div class="chapter-info">
          <div class="chapter-info-top">
            <h3>{{ chapter.guide_title | escape }}</h3>
            <span class="read-time">{{ minutes }} min</span>
          </div>
          <p class="chapter-description">{{ chapter.guide_summary | escape }}</p>
        </div>
      </a>
    </div>
  {% endfor %}
{% endcapture %}

<div class="migration-guide-container">
  <nav class="guide-breadcrumb" aria-label="Breadcrumb">
    <a href="/sites/">Projects</a>
    <span class="crumb-sep" aria-hidden="true">/</span>
    <span>AWS to Azure Migration Guide</span>
  </nav>

  <header class="migration-guide-header page-intro">
    <h1>AWS to Azure Migration Guide</h1>
    <p>In 2025, LEAD processed more than 30 million events a month. Here’s how we moved the platform to Azure without disrupting customers.</p>
  </header>

  <div class="guide-overview-meta">
    <div class="book-info">
      <span class="book-info-item">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/></svg>
        <span>{{ total_time }} min total</span>
      </span>
      <span class="book-info-item">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
        <span>{{ chapters.size }} chapters</span>
      </span>
    </div>
    <a href="{{ chapters.first.url | relative_url }}" class="guide-start-link">
      Start reading <span aria-hidden="true">→</span>
    </a>
  </div>

  <section id="chapters" class="guide-section" aria-labelledby="chapters-heading">
    <div class="guide-section-heading">
      <h2 id="chapters-heading">Chapters</h2>
      <a href="#matrix-heading">Compare services <span aria-hidden="true">↓</span></a>
    </div>

    <div class="toc-chapters-list">{{ chapter_links }}</div>
  </section>

  <section class="guide-section" aria-labelledby="matrix-heading">
    <div class="guide-section-heading">
      <h2 id="matrix-heading">Service migration matrix</h2>
    </div>

    <div class="migration-matrix">
      <table>
        <thead>
          <tr>
            <th>AWS Service</th>
            <th>Azure Service</th>
            <th>Complexity</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>ECS &amp; EC2<a href="/aws-azure-migration-guide/guides/chapter2-migrating-to-app-service/">Chapter 2</a></td>
            <td>Azure App Service</td>
            <td><span class="complexity-badge complexity-medium">Medium</span></td>
          </tr>
          <tr>
            <td>Lightsail (Bitnami WordPress)<a href="/aws-azure-migration-guide/guides/chapter3-wordpress-bitnami-to-app-service/">Chapter 3</a></td>
            <td>Azure App Service</td>
            <td><span class="complexity-badge complexity-medium">Medium</span></td>
          </tr>
          <tr>
            <td>S3 &amp; CloudFront<a href="/aws-azure-migration-guide/guides/chapter4-static-sites-cdn-migration/">Chapter 4</a></td>
            <td>Blob Storage, Front Door &amp; Static Web Apps</td>
            <td><span class="complexity-badge complexity-low">Low</span></td>
          </tr>
          <tr>
            <td>RDS PostgreSQL<a href="/aws-azure-migration-guide/guides/chapter5-azure-db-migration/">Chapter 5</a></td>
            <td>Azure Database for PostgreSQL</td>
            <td><span class="complexity-badge complexity-high">High</span></td>
          </tr>
          <tr>
            <td>Route 53<a href="/aws-azure-migration-guide/guides/chapter6-azure-dns-zones-setup/">Chapter 6</a></td>
            <td>Azure DNS Zones</td>
            <td><span class="complexity-badge complexity-medium">Medium</span></td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>

  <section class="guide-section" aria-labelledby="lessons-heading">
    <div class="guide-section-heading">
      <h2 id="lessons-heading">Key takeaways</h2>
    </div>

    <div class="lessons-grid">
      <div class="lesson-card">
        <div class="lesson-card-header">
          <span class="lesson-badge warning" aria-hidden="true">!</span>
          <h3>Outbound connections</h3>
        </div>
        <p>Our notifications went out on the hour. Testing that burst of outbound connections mattered more than testing average load.</p>
      </div>

      <div class="lesson-card">
        <div class="lesson-card-header">
          <span class="lesson-badge success" aria-hidden="true">✓</span>
          <h3>Deployment slots</h3>
        </div>
        <p>We could test each release before switching traffic and swap back if a problem surfaced.</p>
      </div>

      <div class="lesson-card">
        <div class="lesson-card-header">
          <span class="lesson-badge warning" aria-hidden="true">!</span>
          <h3>Region selection</h3>
        </div>
        <p>Check that your region supports both the app and database tiers you need. We ended up split between East US and East US 2.</p>
      </div>

      <div class="lesson-card">
        <div class="lesson-card-header">
          <span class="lesson-badge success" aria-hidden="true">✓</span>
          <h3>Monitoring</h3>
        </div>
        <p>We used Application Insights, Azure Monitor, and Microsoft Defender to bring traces, logs, and security alerts together.</p>
      </div>
    </div>
  </section>
</div>
