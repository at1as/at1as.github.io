---
layout: default
title: "Migrating DNS from AWS Route 53 to Azure DNS Zones"
description: "Move DNS management from Amazon Route 53 to Azure DNS Zones, with guidance on name server delegation, record import, and alias A records."
guide_title: "Route 53 to Azure DNS"
guide_summary: "Verifying records, switching name servers, and routing the root domain."
permalink: /aws-azure-migration-guide/guides/chapter6-azure-dns-zones-setup/
last_modified_at: 2026-12-12
image:
  path: /assets/images/dns-domains-configuration.jpg
  alt: "Updating registrar name servers to delegate DNS to Azure DNS Zones"
---

<nav class="guide-breadcrumb" aria-label="Breadcrumb">
  <a href="/aws-azure-migration-guide/">AWS to Azure<span class="guide-name-suffix"> Migration Guide</span></a>
  <span class="crumb-sep" aria-hidden="true">/</span>
  <span aria-current="page">Chapter 6 of 6</span>
  {% include reading_time.html %}
</nav>

# Moving DNS from Route 53 to Azure DNS

<p class="chapter-intro">Moving DNS hosting to Azure let us point root domains at Front Door and Static Web Apps without transferring the domain registrations.</p>

## Step 1: Purchase or Keep Your Domain with a Registrar

Azure DNS hosts your records. Your registrar still handles the domain registration.

For new domains, purchase from a registrar (e.g., Namecheap, Route 53, GoDaddy, etc.). For existing domains, they can stay with their current registrar.

The only requirement is:

> You must control the domain and be able to modify its name servers.


## Step 2: Create an Azure DNS Zone

Inside Microsoft Azure:

1. Create a new **DNS Zone**
2. Name it exactly your domain (e.g., `example.com`)
3. Deploy it to your resource group

![Creating a public DNS zone in Azure]({{ "/assets/images/create-dns-zone-1.png" | relative_url }}){: .width-constrained-500 }

If your current DNS provider offers a compatible zone file, you can [import the records into Azure DNS](https://learn.microsoft.com/en-us/azure/dns/dns-import-export). Check provider-specific aliases separately.

![Importing a zone file into Azure DNS]({{ "/assets/images/create-dns-zone-2.png" | relative_url }}){: .width-constrained-500 }

In this case, we'll skip this as we're using a brand new domain and will add additional routes progressively.

Once created, Azure will assign a set of **Name Server (NS) records** to that DNS Zone.

These look something like:

```
ns1-xx.azure-dns.com
ns2-xx.azure-dns.net
ns3-xx.azure-dns.org
ns4-xx.azure-dns.info
```

These are critical for the next step.


## Pre-Cutover Checklist (Existing Domains)

Before changing name servers, check the existing delegation and the records in both zones.

1. **Check cache lifetimes.** Lower the TTLs of records you plan to change at least one old TTL in advance. The [name server delegation has its own cache lifetime](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/migrate-dns-domain-in-use.html).
2. **Audit non-web records.** Check the MX records, SPF, DKIM, DMARC, and third-party verification records. Broken email delivery is easy to miss during a DNS move.
3. **Query each Azure name server directly.** Replace the sample host below with each assigned server and compare the answers with Route 53.

```bash
dig @ns1-xx.azure-dns.com example.com A +short
dig @ns1-xx.azure-dns.com example.com MX +short
dig @ns1-xx.azure-dns.com example.com TXT +short
```

Expect the NS and SOA records to differ. If the domain uses DNSSEC, coordinate the [DS record change](https://learn.microsoft.com/en-us/azure/dns/dnssec-how-to) with your registrar before switching. A DS record that only matches the old provider’s keys can break resolution.


## Step 3: Point Your Domain to Azure

Now go back to your registrar (e.g., Namecheap, GoDaddy, etc.).

Replace the existing name servers with the Azure-provided NS records.

![Update Name Servers]({{ "/assets/images/dns-domains-configuration.jpg" | relative_url }})

This effectively tells the internet:

> “Azure is now the authoritative DNS provider for this domain.”

DNS propagation may take anywhere from minutes to 24–48 hours depending on TTL and registrar behavior.

Keep the Route 53 zone active and both sets of records in sync until cached delegations expire. Verify public DNS responses before retiring the old zone.


## What Azure DNS Actually Gives You

After delegation:

* You manage **A, AAAA, CNAME, TXT, MX, and other records directly inside Azure**
* Azure services can automatically validate and attach custom domains
* You can manage DNS records alongside your Azure infrastructure
* Infrastructure-as-code becomes easier (Bicep/Terraform)

Azure DNS does not host your site — it only resolves domain names to services.

## How This Fits Into the Migration

Each of the service migrations covered in earlier chapters — [Azure App Service](/aws-azure-migration-guide/guides/chapter2-migrating-to-app-service/), [WordPress](/aws-azure-migration-guide/guides/chapter3-wordpress-bitnami-to-app-service/), and [Static Web Apps / Front Door](/aws-azure-migration-guide/guides/chapter4-static-sites-cdn-migration/) — eventually comes down to custom domain validation and routing:

* Adding a TXT record for domain ownership verification
* Adding an alias A record (for apex domains) or CNAME record for traffic routing
* Keeping email records (MX, SPF, DKIM, DMARC) intact during cutover

Because your domain is delegated to Azure DNS, those records can be managed centrally alongside the rest of your Azure environment — and you no longer need the apex redirect workarounds required when DNS lived in Route 53.

## AWS vs Azure DNS at a Glance

| Capability                | Route 53 (AWS) | Azure DNS |
| ------------------------- | -------------- | --------- |
| Domain registration       | Yes            | No        |
| DNS hosting               | Yes            | Yes       |
| Deep platform integration | Yes            | Yes       |
| Managed in cloud console  | Yes            | Yes       |

## Final Takeaway

DNS migration is straightforward (but high risk, so it needs to be executed carefully):

1. Keep your domain at a registrar
2. Create an Azure DNS Zone and import existing records
3. Delegate your domain's name servers to Azure
4. Manage all records — including apex aliases to Azure services — inside Azure going forward

After the switch, we could manage DNS alongside our applications, databases, and static sites in Azure.

{% include post-subscribe.html context="chapter" %}

<nav class="next-chapter-section two-col" aria-label="Chapter navigation">
  <a href="/aws-azure-migration-guide/guides/chapter5-azure-db-migration/" class="chapter-pager-link prev">
    <span class="pager-kicker">← Previous Chapter</span>
    <span class="pager-title">PostgreSQL Migration from RDS to Azure</span>
  </a>
  <a href="/aws-azure-migration-guide/" class="chapter-pager-link next">
    <span class="pager-kicker">Back to Guide →</span>
    <span class="pager-title">All Chapters &amp; Service Matrix</span>
  </a>
</nav>
