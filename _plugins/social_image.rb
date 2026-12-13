# frozen_string_literal: true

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
