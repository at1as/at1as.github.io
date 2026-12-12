---
layout: default
title: "Migrating Static Sites & CDN from AWS S3 to Azure Static Web Apps & Front Door"
description: "Move static sites from Amazon S3 and CloudFront to Azure, covering apex DNS constraints, Blob Storage, Azure Front Door CDN invalidation, and Static Web Apps."
guide_title: "Static sites and CDN"
guide_summary: "How DNS shaped our choice of replacements for S3 and CloudFront."
permalink: /aws-azure-migration-guide/guides/chapter4-static-sites-cdn-migration/
last_modified_at: 2026-12-12
image:
  path: /assets/images/static-site-architecture-option3.png
  alt: "Static site architecture using Azure DNS Zone and Azure Static Web Apps"
---

<nav class="guide-breadcrumb" aria-label="Breadcrumb">
  <a href="/aws-azure-migration-guide/">AWS to Azure<span class="guide-name-suffix"> Migration Guide</span></a>
  <span class="crumb-sep" aria-hidden="true">/</span>
  <span aria-current="page">Chapter 4 of 6</span>
  {% include reading_time.html %}
</nav>

# Moving Static Sites from S3 and CloudFront to Azure

<p class="chapter-intro">We moved our sites before we moved DNS. That left us with a working www subdomain and no direct route from the root domain to Azure Storage.</p>

## Overview

We used three different setups depending on where we hosted DNS and whether the site needed a CDN.

1. WordPress → Azure Storage (with an App Service redirect at the root domain)
2. Azure Storage + Front Door (CDN with external DNS constraints)
3. Azure Static Web App + Azure DNS Zone (clean apex solution)

### DNS Constraints

We could point `www.example.com` at a hostname with a CNAME. The zone apex (`example.com`) can't use a standard CNAME, and [Route 53 aliases](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/resource-record-sets-choosing-alias-non-alias.html) can't target an Azure endpoint directly.

#### Service Capability Matrix

| Azure service | Root domain | HTTPS on a custom domain |
| --- | --- | --- |
| App Service | A record pointing to the app’s IP | Managed certificate |
| [Static Web Apps](https://learn.microsoft.com/en-us/azure/static-web-apps/apex-domain-external) | Alias, CNAME flattening, or a single-region A record | Managed certificate |
| [Storage static website](https://learn.microsoft.com/en-us/azure/storage/blobs/storage-custom-domain-name) | Subdomains only | Requires a separate HTTPS endpoint |
| [Front Door](https://learn.microsoft.com/en-us/azure/frontdoor/apex-domain-onboard) | Azure DNS alias or CNAME flattening | Managed certificate |


## Scenario 1: WordPress → Azure Storage (Sunrize)

### Goal

Migrate WordPress content to a static site hosted on Azure Storage to eliminate WordPress maintenance and reduce cost.

We'll gloss over the details of this as it's not relevant to the migration strategy, but with LLM coding assistants, many simple websites that were previously hosted on WordPress are actually good candidates for static websites, and the operational complexity of running them or making changes is much lower than managing a WordPress instance.

We elected to use Jekyll for the static site generator, but any static site generator would work.

### Architecture Attempted

```
Internet
    ↓
Route 53
    ↓
Azure Storage Static Website
```

### What Worked

- Converted WordPress to Jekyll
- Deployed to Azure Storage static website
- `www.example.com` → CNAME → storage endpoint
- Static hosting worked correctly
- Azure Storage allows providing additional assets used for 404 pages

### What Failed

The root domain (`example.com`) could not be moved.

Why:

- Route 53 doesn't support a CNAME at the apex
- Azure Storage static websites do not provide a static IP
- They are not valid alias targets in Route 53

Result:

- `www.example.com` worked
- Apex did not

### Workaround Implemented

We kept the existing Azure WordPress instance from a prior migration (hosted as an Azure Web App, with a static IP), downsized it, and turned it into a redirect service:

```
example.com  → 301 redirect → www.example.com
www.example.com → Azure Storage
```

This allowed us to complete the migration prior to moving DNS providers.

### Evaluated Alternative: S3 Redirect

We evaluated using an S3 bucket for apex redirect. While this works for HTTP, it does not support HTTPS without CloudFront. That reintroduced AWS infrastructure and complexity, so we abandoned it.

### Final Architecture

```
Apex → Azure redirect server
www  → Azure Storage
```

![Static Site Architecture Option 1]({{ "/assets/images/static-site-architecture-option1.png" | relative_url }})

This was functional, but inelegant, and served as a stopgap until we could move DNS providers.

### Deployment

Our static site is developed locally and deployed with a simple Makefile that uses the Azure Storage CLI to upload the new site contents:

```Makefile
deploy:
	az storage blob upload-batch --account-name "<ACCOUNT_NAME>" --destination '$$web' --source _site --overwrite
```


## Scenario 2: Azure Storage + Front Door (CDN Layer)

When DNS is migrated to Azure DNS Zones, there are several options for hosting a static site. The first of those is to continue to use Azure Storage, but to front it with a CDN, which Azure DNS Zones can alias to (even for Apex records).

This scenario can be a natural next step for the one outlined above.

### When This Applies

- Using Azure DNS Zones
- Need CDN, compression, WAF
- Hosting static content in Azure Storage

### Architecture

```
Internet
    ↓
Azure DNS Zone
    ↓
Azure Front Door
    ↓
Azure Storage Static Website
```

Azure Front Door provides:

- Global edge distribution
- HTTPS
- Compression
- Security features

#### DNS Considerations

For `www`, a CNAME to Front Door works in Route 53. For the apex, use an Azure DNS alias or a DNS provider that supports CNAME flattening.


### Real World Example: Migrating an Angular SPA from EC2 to Blob + Front Door

This did, however, serve as a strong solution for one of our static sites served under a subdomain (an Angular-based frontend that had previously been running inside a shared EC2 container alongside other services).

The objective was straightforward:

- Compile Angular assets
- Deploy to Azure Blob Storage
- Serve as a static site
- Place Azure Front Door in front
- Update Route 53 records

#### Architecture
```
Internet
    ↓
Route 53
    ↓
Azure Front Door
    ↓
Azure Storage Static Website
```

Because DNS was still in Route 53 at the time:

- We validated the domain with Front Door via TXT record
- Created a CNAME record to point to Azure Front Door endpoint
- Associated the endpoint with the static storage origin

This mirrored Scenario 2, but in a production setting.

![Static Site Architecture Option 2]({{ "/assets/images/static-site-architecture-option2.png" | relative_url }})

#### CDN Coordination Matters

Angular builds produce hashed asset filenames:
```
main.84fd31.js
runtime.aa9221.js
```

Each build's `index.html` references its own filenames. Delete the old files too soon and anyone with a cached copy of the previous page can get a 404 when the browser requests its scripts.

Our deployment utility offers three options:

1. Do not purge CDN
2. Purge Front Door cache asynchronously
3. Purge Front Door cache synchronously

A [Front Door purge](https://learn.microsoft.com/en-us/azure/frontdoor/cache-purge) can take up to ten minutes to reach every location. Browsers may also cache HTML. Keep older assets available while clients still reference them. The [example script](#appendix) leaves cleanup off by default.

#### Why Front Door Was Valuable

Beyond solving HTTPS and DNS integration, Front Door provided:

- Compression of static JS/CSS assets
- Edge caching
- WAF in observation mode
- Basic rate limiting
- TLS enforcement

Even for a fully static site, these features reduced operational overhead while providing enhanced scalability and security.


## Scenario 3: Azure Static Web App + Azure DNS Zone

This is the clean architecture we adopted for our other static site, which was not migrated, but a net new creation.

### Key Difference

We moved DNS into an Azure DNS Zone.

That unlocked alias A records to Azure services. And using a Static Web App allowed us to optionally add Front Door as a CDN, without requiring it.

### Architecture

```
Internet
    ↓
Azure DNS Zone
    ↓
Azure Static Web App
```

### Why This Works

* Azure DNS supports alias A record to Static Web App
* Static Web App supports apex domain mapping
* Managed certificates provision automatically
* No static IP required
* Azure Front Door is optional, but not required
* Supports SPA-style routing fallback (so invalid paths can be rerouted to the index page)

This eliminated the need for:

* Redirect servers
* S3 workarounds
* Dual-cloud DNS hacks

### Result

```
example.com → Azure Static Web App (alias A)
www.example.com → CNAME
```

![Static Site Architecture Option 3]({{ "/assets/images/static-site-architecture-option3.png" | relative_url }})

A simple, fully Azure-native solution.

### Deployment

As a small company we're always seeking simple solutions. For deployments we wanted something as straightforward as Azure Storage, and built a small utility using the `@azure/static-web-apps-cli` package:

```Makefile
.PHONY: deploy setup

setup:
	@if ! command -v swa >/dev/null 2>&1; then \
	        npm install -g @azure/static-web-apps-cli; \
	else \
	        echo "Azure Static Web Apps CLI is already installed"; \
	fi

deploy: setup
	swa login --subscription-id "<SUBSCRIPTION_ID>" \
	          --resource-group "<RESOURCE_GROUP>" \
	          --app-name "<APP_NAME>"
	swa deploy ./web --env production --app-name "<APP_NAME>" --resource-group "<RESOURCE_GROUP>"
```



## Implementation Details


### Azure Storage Static Website

```bash
az storage account create \
  --name "sunrizelanding" \
  --resource-group "sunrize-rg" \
  --location "centralus" \
  --sku "Standard_LRS" \
  --kind "StorageV2"
```

Enable static website in Portal:

* Index: `index.html`
* Error: `404.html`

Deploy:

```bash
az storage blob upload-batch \
  --account-name "sunrizelanding" \
  --destination '$web' \
  --source _site \
  --overwrite
```

### Azure Front Door

Create profile and configure origin to:

```
<storageaccount>.z1.web.core.windows.net
```

Add custom domain, validate via TXT record, enable managed certificate.

### Azure Static Web App

Create:

```bash
az staticwebapp create \
  --name "<STATIC_WEB_APP_NAME>" \
  --resource-group "<RESOURCE_GROUP>" \
  --location "centralus"
```

For an apex domain hosted in Azure DNS, the [portal’s Azure DNS integration](https://learn.microsoft.com/en-us/azure/static-web-apps/apex-domain-azure-dns) can create the records for you. With the [Azure CLI](https://learn.microsoft.com/en-us/cli/azure/staticwebapp/hostname), start validation and retrieve the TXT token.

```bash
az staticwebapp hostname set \
  --name "<STATIC_WEB_APP_NAME>" \
  --resource-group "<RESOURCE_GROUP>" \
  --hostname example.com --validation-method dns-txt-token --no-wait

az staticwebapp hostname show \
  --name "<STATIC_WEB_APP_NAME>" \
  --resource-group "<RESOURCE_GROUP>" \
  --hostname example.com --query validationToken -o tsv
```

Publish the token as a TXT record at the apex (`@`). Once Azure validates the domain, add the alias A record pointing to the static web app.

### Redirect Handling (Static Web App)

Add `staticwebapp.config.json`:

```json
{
  "navigationFallback": {
    "rewrite": "/index.html",
    "exclude": ["/images/*", "/css/*", "/js/*"]
  }
}
```

This enables SPA-style routing fallback.


### Performance Comparison (WordPress vs Static)

| Platform               | Desktop | Mobile |
| ---------------------- | ------- | ------ |
| WordPress (Azure P1V3) | 66      | 33     |
| Static (Azure Storage) | 88      | 56     |

Static hosting reduced cost and improved performance significantly, while significantly reducing operational complexity. The comparison above is for an unoptimized static site versus a WordPress site that utilized many extensions to improve performance.



## Lessons Learned

### Plan DNS First

DNS constraints determine viable hosting models. Static IP assumptions do not hold in Azure static services.

### External DNS Limits Apex Options

If DNS remains in Route 53:

* Azure Storage static websites cannot serve apex directly
* Redirect strategies may be required

### Azure DNS + Static Web Apps Is Cleanest

* Alias A record support
* Managed certificates
* No static IP requirement
* Minimal operational overhead

### CDN Invalidation Must Be Coordinated

Publish new assets before the HTML that references them. Allow time for older pages to expire before removing their assets.

### Azure CLI is powerful

* We over-index on simplicity, and the CLI is powerful enough to handle most of our use cases. Simple wrappers in Makefiles and shell scripts allow us to deploy with a single command.

Understanding that upfront simplifies everything that follows. Our new sites were able to use Static Web Apps directly, as they were not constrained by external DNS. Our migrated sites required a more gradual process that dealt with the tradeoffs.

## Appendix

This example assumes a dedicated storage container and an Angular build that writes `index.html` directly to `dist/<realm>`. Adjust the paths and placeholders for your project. The optional `--cleanup-resources` flag deletes every blob missing from the local build.

```python
#!/usr/bin/env python3

import json
import os
import signal
import sys
import subprocess
import argparse
import shutil
from datetime import datetime

###############################################################################
##                                 VARIABLES                                 ##
###############################################################################

AZURE_CONTAINER_NAME = {
    "stage": "$web",
    "prod":  "$web",
}
AZURE_ACCOUNT_SUFFIX =  {
    "stage": "z20.web.core.windows.net",
    "prod":  "z13.web.core.windows.net",
}
STORAGE_ACCOUNT_NAME =  {
    "stage": "<STORAGE_ACCOUNT_NAME_STG>",
    "prod":  "<STORAGE_ACCOUNT_NAME_PROD>",
}
CDN_RESOURCE_GROUP = {
    "stage": "<RESOURCE_GROUP>",
    "prod":  "<RESOURCE_GROUP>",
}
CDN_PROFILE_NAME = {
    "stage": "<CDN_PROFILE_NAME>",
    "prod":  "<CDN_PROFILE_NAME>",
}


###############################################################################
##                             HELPER FUNCTIONS                              ##
###############################################################################

def signal_handler(sig, frame) -> None:
    """ Signal handler for SIGINT (Ctrl+C) """
    print(f"\n{get_timestamp()} Deployment process interrupted. Exiting gracefully...")
    sys.exit(0)

# Register the signal handler for SIGINT
signal.signal(signal.SIGINT, signal_handler)

def get_timestamp() -> str:
    """ Log prefix timestamp in the format: 'YYYY-MM-DD HH:MM:SS' """
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S")

def colorize(text, color) -> str:
    """ Colorize text for terminal output """
    colors = {
        "red":      "\033[91m",
        "green":    "\033[92m",
        "yellow":   "\033[93m",
        "blue":     "\033[94m",
        "purple":   "\033[95m",
        "cyan":     "\033[96m",
        "white":    "\033[97m",
        "reset":    "\033[0m",
    }
    return f"{colors[color]}{text}{colors['reset']}"

def run_command(command, check=True) -> str:
    """ Run a shell command and return the output """
    result = subprocess.run(command, shell=True, capture_output=True, text=True)
    if check and result.returncode != 0:
        print(f"{get_timestamp()} Error: {result.stderr.strip()}")
        sys.exit(result.returncode)
    return result.stdout.strip()

###############################################################################
##                              AZURE FUNCTIONS                              ##
###############################################################################

def check_az_login() -> None:
    """ Check if the user is logged in to Azure CLI """
    try:
        run_command("az account show", check=True)
    except SystemExit:
        print(f"{get_timestamp()} You are not logged in to Azure. Please run 'az login' and try again.")
        sys.exit(1)

def cleanup_old_files(realm) -> None:
    """
        Cleanup old files in Azure Blob Storage.
        LEAD Web will accumulate files over time (as some files have unique names based on the build hash).
        This function will remove all files that were not part of the latest build
    """
    print(f"{get_timestamp()} Cleaning up old files in Azure Blob Storage ({realm})...")
    account_name = STORAGE_ACCOUNT_NAME[realm]
    try:
        # Get list of local files
        local_directory = f"./dist/{realm}"
        local_files = set()
        for root, _, files in os.walk(local_directory):
            for file in files:
                # Collect relative paths as they appear in remote
                relative_path = os.path.relpath(os.path.join(root, file), local_directory)
                local_files.add(relative_path.replace("\\", "/"))  # Ensure uniform path separators

        print(f"{get_timestamp()} Found {len(local_files)} files locally.")

        # Get list of remote files
        list_command = (
            f"az storage blob list "
            f"--account-name {account_name} "
            f"--container-name '{AZURE_CONTAINER_NAME[realm]}' "
            f"--query '[].name' "
            f"--output json"
        )
        remote_files = set(json.loads(run_command(list_command)))

        print(f"{get_timestamp()} Found {len(remote_files)} files in remote storage")

        # Determine files to delete
        files_to_delete = remote_files - local_files
        print(f"{get_timestamp()} Found {len(files_to_delete)} files to delete: {files_to_delete}")

        # Delete the files
        for file in files_to_delete:
            delete_command = (
                f"az storage blob delete "
                f"--account-name {account_name} "
                f"--container-name '{AZURE_CONTAINER_NAME[realm]}' "
                f"--name '{file}' "
            )
            run_command(delete_command)
        print(f"{get_timestamp()} {colorize('Cleanup complete', 'green')} - Removed {len(files_to_delete)} files.")

    except Exception as e:
        print(f"{get_timestamp()} {colorize('Error during cleanup', 'red')}: {str(e)}")
        sys.exit(1)

def purge_cache(realm: str, asyncPurge: bool ) -> None:
    """
        Purge the Azure CDN cache
        This command will take several minutes to run, but can return immediately (and continue asynchronously) with the --no-wait flag
        For sensitive deploys in which it is essential to receive confirmation of cache purge, do not use the --no-wait flag
        In all other circumstances, asyncPurge set to true will speed the deployment process up
    """
    print(f"{get_timestamp()} Purging Azure CDN cache for realm '{realm}'...")
    try:
        additional_args = " --no-wait true " if asyncPurge else ""
        # Purge the CDN cache
        purge_command = (
            f"az afd endpoint purge "
            f"--resource-group '{CDN_RESOURCE_GROUP[realm]}' "
            f"--profile-name '{CDN_PROFILE_NAME[realm]}' "
            f"--content-paths '/*' "
            f"--endpoint-name '{STORAGE_ACCOUNT_NAME[realm]}' "
            f"{additional_args} "
        )
        run_command(purge_command)
        status = "Cache purge requested" if asyncPurge else "Cache purge complete"
        print(f"{get_timestamp()} {colorize(status, 'green')}")
    except Exception as e:
        print(f"{get_timestamp()} {colorize('Error during cache purge', 'red')}: {str(e)}")
        sys.exit(1)

def deploy(realm: str, cleanup_resources: bool, purge_mode: str) -> None:
    """ Deploy the Angular app to Azure Blob Storage """
    uncommitted_changes = False

    if not realm:
        realm = "stage"
    realm = realm.lower().strip()
    print(f"{get_timestamp()} Starting deployment process for realm '{colorize(realm, 'red')}'...\n")

    # Get git details
    current_branch = run_command("git rev-parse --abbrev-ref HEAD")
    commit_hash = run_command("git rev-parse --short HEAD")
    commit_msg = run_command("git log -1 --pretty=%B")
    print(f"{get_timestamp()} Deploying branch: {current_branch} / commit: {commit_hash} / message: {commit_msg}")

    # Warning unstaged changes: press "Y" to proceed
    if run_command("git status --porcelain"):
        print(f"{get_timestamp()} Warning: There are {colorize('UNSTAGED', 'red')} or {colorize('UNTRACKED', 'red')} changes in the working directory that will be part of the upload.")
        uncommitted_changes = True
        proceed = input("Do you want to proceed with deployment? (Y/N): ")
        if proceed.lower() != "y":
            print(f"{get_timestamp()} Deployment {colorize('aborted', 'red')}.")
            sys.exit(1)

    starttime = datetime.now()

    # Build directory setup
    build_dir = f"./dist/{realm}"
    if os.path.exists(build_dir):
        print(f"{get_timestamp()} Removing old build directory: {build_dir}")
        shutil.rmtree(build_dir)

    # Build the Angular app
    print(f"{get_timestamp()} Building Angular app for realm '{realm}'...")
    build_command = f"./node_modules/@angular/cli/bin/ng build --output-path={build_dir} --configuration={realm}"
    run_command(build_command)

    # Verify the build directory exists
    if not os.path.isfile(os.path.join(build_dir, "index.html")):
        print(f"{get_timestamp()} Error: No index.html in {build_dir}. Check the Angular output path.")
        sys.exit(1)

    # Upload to Azure Blob Storage
    print(f"{get_timestamp()} Uploading files to Azure Blob Storage ({realm})...")
    upload_command = (
        f"az storage blob upload-batch "
        f"--account-name {STORAGE_ACCOUNT_NAME[realm]} "
        f"--source {build_dir} "
        f"--destination '{AZURE_CONTAINER_NAME[realm]}' "
        f"--overwrite "
    )
    run_command(upload_command)

    git_hash = f"{commit_hash}" + f"-{realm}" + f"-{datetime.now().strftime('%Y%m%d%H%M%S')}"
    if uncommitted_changes:
        git_hash += "-ALTERED"
    print(f"{get_timestamp()} Tagging deployment with commit hash: {git_hash}")

    # Tag the deployment with the commit hash
    upload_command = (
        f"az storage blob metadata update "
        f"--account-name {STORAGE_ACCOUNT_NAME[realm]} "
        f"--container-name '$web' "
        f"--name 'index.html' "
        f"--metadata version='{git_hash}' "
    )
    run_command(upload_command)

    if cleanup_resources:
        cleanup_old_files(realm)

    end_deploy_time = datetime.now()

    # Optionally invalidate cached content
    if purge_mode == "sync" or purge_mode == "async":
        purge_cache(realm, asyncPurge=(purge_mode == "async"))

    print(f"{get_timestamp()} {colorize('Deployment complete', 'green')} (deploy time taken: {end_deploy_time - starttime})\n")
    print(f"Direct access at: https://{STORAGE_ACCOUNT_NAME[realm]}.{AZURE_ACCOUNT_SUFFIX[realm]}/index.html\n")

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Deploy Angular app to Azure Blob Storage.")
    parser.add_argument("--realm", choices=("stage", "prod"), default="stage")
    parser.add_argument("--cleanup-resources", action="store_true",
                        help="Delete all blobs absent from this build. Only use after older pages have expired.")

    cdn_group = parser.add_mutually_exclusive_group()
    cdn_group.add_argument("--no-cdn-purge", action="store_true", help="Do not purge CDN (default).")
    cdn_group.add_argument("--purge-cdn-sync", action="store_true", help="Purge CDN synchronously (will be slow).")
    cdn_group.add_argument("--purge-cdn-async", action="store_true", help="Purge CDN asynchronously (returns immediately).")

    args = parser.parse_args()

    if args.purge_cdn_sync:
        purge_mode = "sync"
    elif args.purge_cdn_async:
        purge_mode = "async"
    else:
        purge_mode = "no-purge"  # Default

    # Check Azure CLI login
    check_az_login()

    # Deploy the app
    deploy(realm=args.realm, cleanup_resources=args.cleanup_resources, purge_mode=purge_mode)
```

{% include post-subscribe.html context="chapter" %}

<nav class="next-chapter-section" aria-label="Chapter navigation">
  <a href="/aws-azure-migration-guide/guides/chapter3-wordpress-bitnami-to-app-service/" class="chapter-pager-link prev">
    <span class="pager-kicker">← Previous Chapter</span>
    <span class="pager-title">WordPress on Bitnami to App Service</span>
  </a>
  <a href="/aws-azure-migration-guide/" class="chapter-pager-link overview">All Chapters</a>
  <a href="/aws-azure-migration-guide/guides/chapter5-azure-db-migration/" class="chapter-pager-link next">
    <span class="pager-kicker">Next Chapter →</span>
    <span class="pager-title">PostgreSQL Migration from RDS to Azure</span>
  </a>
</nav>
