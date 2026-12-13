# frozen_string_literal: true

require "open3"
require "set"

module PostVisibility
  def self.git_paths(source, *args)
    output, error, status = Open3.capture3("git", "-C", source, *args, "--", "_posts")
    unless status.success?
      raise Jekyll::Errors::FatalException, "Cannot verify committed blog posts: #{error.strip}"
    end

    output.split("\0").to_set
  end

  def self.committed_posts(source)
    # The index includes staged drafts. Only accept files present and unchanged in HEAD.
    paths = git_paths(source, "ls-tree", "-r", "-z", "--name-only", "HEAD")
    paths - git_paths(source, "diff", "--name-only", "-z", "HEAD")
  end
end

# Filter before pagination, the sitemap, RSS and post navigation are generated.
Jekyll::Hooks.register :site, :post_read do |site|
  committed = PostVisibility.committed_posts(site.source)
  preview = site.config["serving"] && Jekyll.env == "development"

  site.posts.docs.reject! do |post|
    unless Jekyll::Utils.has_yaml_header?(post.path)
      Jekyll.logger.warn "Skipping post without front matter:", post.relative_path
      next true
    end

    next false if committed.include?(post.relative_path) && post.data["visible"] != false && post.published?
    next true unless preview

    # Hide previews from public listings and indexing. The local blog can opt in.
    post.data["hidden"] = true
    Jekyll.logger.info "Local preview only:", post.url
    false
  end
end
