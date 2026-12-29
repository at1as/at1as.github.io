# frozen_string_literal: true

module Jekyll
  class KurzweilRedirects < Generator
    OLD_ROOT = "/sites/kurzweil/"
    NEW_ROOT = "/kurzweil-scorecard/"

    # The retired v0.3 URLs are a fixed set. No Scorecard checkout is needed.
    MERGED = { "K015" => "K014", "K025" => "K034", "K077" => "K048" }.freeze
    INTAKE = {
      "AUD" => 1..30, "DEC" => 1..32,
      "EXE" => (1..30).to_a - [7, 16, 24, 27]
    }.freeze

    def generate(site)
      ["", "predictions/", "methodology/", "sources/", "categories/"].each do |path|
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
