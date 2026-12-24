# frozen_string_literal: true

require "jekyll-seo-tag"

# jekyll-seo-tag 2.9.1 copies social image fields into JSON-LD. Adapt only
# the schema image, keeping the original alt text for Open Graph and Twitter.
module SchemaImage
  def image
    data = super
    return data unless data.is_a?(Hash)

    image = data.merge("@type" => "ImageObject")
    alt = image.delete("alt")
    image["description"] ||= alt if alt
    image
  end
end

Jekyll::SeoTag::JSONLDDrop.prepend(SchemaImage)

# Front matter defaults deep-merge hashes, which would give a custom image
# the portrait's dimensions and alt text. Apply the whole fallback only when
# no image was supplied, including on generated blog archive pages.
Jekyll::Hooks.register :site, :pre_render do |site|
  (site.pages + site.posts.docs).each do |page|
    next unless page.data["layout"] && !page.data["image"]

    page.data["image"] = site.config.fetch("profile_image")
    page.data["twitter"] ||= { "card" => "summary" }
  end
end
