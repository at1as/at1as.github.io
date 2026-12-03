# frozen_string_literal: true

require "json"
require "set"
require "uri"

module Jekyll
  class KurzweilPredictionRedirects < Generator
    PREDICTIONS_PATH = "/sites/kurzweil/predictions/"
    EVIDENCE_PATH = "/sites/kurzweil/evidence/"
    HISTORICAL_RELEASE = "sites/kurzweil/data/releases/v0.3"
    # v0.4 consolidated these three predictions into their earlier counterparts.
    MERGED_PREDICTIONS = { "K015" => "K014", "K025" => "K034", "K077" => "K048" }.freeze

    def generate(site)
      files = site.static_files.map(&:relative_path).to_set
      canonical = load_release_file(site, "predictions.canonical.v0.3.json").fetch("records")
      intake = load_release_file(site, "legacy-reconciliation.v0.3.json").fetch("mapping")
      canonical.each { |record| add_redirect(site, files, record.fetch("id")) }
      intake.each { |record| add_redirect(site, files, record.fetch("legacy_id"), intake: true) }
    end

    private

    def load_release_file(site, name)
      JSON.parse(File.read(site.in_source_dir(HISTORICAL_RELEASE, name), encoding: "UTF-8"))
    end

    def add_redirect(site, files, old_id, intake: false)
      directory = "#{PREDICTIONS_PATH}#{old_id}/"
      target_id = MERGED_PREDICTIONS.fetch(old_id, old_id)
      return if files.include?("#{directory}index.html")
      return unless files.include?("#{EVIDENCE_PATH}#{target_id}/summary.json")

      params = { "evidence" => target_id }
      params["view"] = "intake" if intake
      page = PageWithoutAFile.new(site, site.source, directory, "index.html")
      page.data.merge!(
        "layout" => "kurzweil_prediction_redirect",
        "noindex" => true,
        "sitemap" => false,
        "redirect_to" => "#{PREDICTIONS_PATH}?#{URI.encode_www_form(params)}"
      )
      site.pages << page
    end
  end
end
