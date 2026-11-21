# Dogear recommendations

The authenticated recommendation shelf reads `public/recommendations.json`. An empty array hides the shelf. Add only titles and covers Dogear has permission to distribute. Files under `public/recommendations/` are publicly downloadable static assets, so keep private EPUBs out of that directory.

For each entry, use the display title and author, a root-relative EPUB path, the lowercase SHA-256 of the exact published EPUB bytes, and an optional cover path. Use URL-safe filenames and change the filename when replacing a file with different bytes. For example:

```json
[
  {
    "title": "Example title",
    "author": "Example author",
    "epub": "/recommendations/example.epub",
    "sha256": "<64 lowercase hexadecimal characters from sha256sum>",
    "cover": "/recommendations/example.webp"
  }
]
```

Opening a recommendation adds a private copy to the reader's library through the normal EPUB import and upload path. The copy counts toward their cloud allowance. Readers who have already added that exact EPUB reopen their existing book.
