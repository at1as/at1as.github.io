# frozen_string_literal: true

require "digest"
require "json"
require "open3"

module Jekyll
  class KurzweilRedirects < Generator
    OLD_ROOT = "/sites/kurzweil/"
    NEW_ROOT = "/kurzweil-scorecard/"
    PAGES = ["", "predictions/", "methodology/", "sources/", "categories/"].freeze
    # Last export before the move. Never read a draft, another repo, or the network.
    EXPORT = "260559f711bbb84bd26d620dc3f654ec58823597:sites/kurzweil"

    # The retired v0.3 URLs are a fixed set. No Scorecard checkout is needed.
    MERGED = { "K015" => "K014", "K025" => "K034", "K077" => "K048" }.freeze
    INTAKE = {
      "AUD" => 1..30, "DEC" => 1..32,
      "EXE" => (1..30).to_a - [7, 16, 24, 27]
    }.freeze

    def generate(site)
      PAGES.each do |path|
        redirect(site, path, path)
      end
      (1..84).each do |n|
        id = format("K%03d", n)
        redirect(site, "predictions/#{id}/", "predictions/?evidence=#{MERGED.fetch(id, id)}")
      end
      INTAKE.each do |prefix, numbers|
        numbers.each do |n|
          id = format("%s-%03d", prefix, n)
          redirect(site, "predictions/#{id}/", "predictions/?evidence=#{id}&view=intake")
        end
      end
    end

    # Restore public files for shared links and tabs opened before the move.
    # Only the five old entry pages change, so hash their actual redirect HTML.
    def self.restore_assets(site)
      dir = site.in_dest_dir("sites", "kurzweil")
      pages = PAGES.map { |path| "#{path}index.html" }
      archive = ["git", "-C", site.source, "archive", EXPORT, *pages.map { |p| ":(exclude)#{p}" }]
      results = Open3.pipeline(archive, ["tar", "-xf", "-", "-C", dir])
      unless results.all?(&:success?)
        raise Errors::FatalException, "Cannot restore the public Scorecard export. Use a full Git checkout."
      end

      manifest = File.join(dir, "export-manifest.json")
      data = JSON.parse(File.read(manifest))
      pages.each do |path|
        data.fetch("files")[path] = Digest::SHA256.file(File.join(dir, path)).hexdigest
      end
      File.write(manifest, JSON.pretty_generate(data) + "\n")
    end

    private

    def redirect(site, path, target)
      page = PageWithoutAFile.new(site, site.source, OLD_ROOT + path, "index.html")
      page.data.merge!(
        "layout" => "kurzweil_redirect", "noindex" => true, "sitemap" => false,
        "redirect_to" => NEW_ROOT + target
      )
      site.pages << page
    end
  end
end

Jekyll::Hooks.register :site, :post_write do |site|
  Jekyll::KurzweilRedirects.restore_assets(site)
end
