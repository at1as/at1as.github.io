# frozen_string_literal: true

# Keep the original source for both the guide index and the chapter. Jekyll
# replaces page.content with HTML as it renders, in filesystem-dependent order.
Jekyll::Hooks.register :pages, :post_init do |page|
  next unless page.relative_path.start_with?("aws-azure-migration-guide/guides/chapter")

  page.data["guide_markdown"] = page.content
end
