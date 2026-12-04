package marketshandlers

import (
	"strings"
	"testing"
)

func TestExtractShareShellAssetTagsUsesHashedBundles(t *testing.T) {
	html := `<head><script src="/env-config.js"></script>
<script type="module" crossorigin src="/assets/index-AbC123.js"></script>
<link rel="stylesheet" crossorigin href="/assets/index-XyZ789.css">
<link rel="icon" href="/favicon.ico"></head>`

	tags, ok := extractShareShellAssetTags(html)
	if !ok {
		t.Fatal("expected tags to be extracted")
	}
	got := string(tags)
	for _, want := range []string{"/assets/index-AbC123.js", "/assets/index-XyZ789.css"} {
		if !strings.Contains(got, want) {
			t.Errorf("missing %q in %s", want, got)
		}
	}
	for _, unwanted := range []string{"env-config.js", "favicon.ico"} {
		if strings.Contains(got, unwanted) {
			t.Errorf("unexpected %q in %s", unwanted, got)
		}
	}
}

func TestExtractShareShellAssetTagsRejectsHTMLWithoutModule(t *testing.T) {
	if _, ok := extractShareShellAssetTags("<html><body>not found</body></html>"); ok {
		t.Fatal("expected no tags without a module script")
	}
}

func TestExtractShareShellAssetTagsRootsRelativePaths(t *testing.T) {
	tags, ok := extractShareShellAssetTags(`<script type="module" src="./src/main.jsx"></script>`)
	if !ok || !strings.Contains(string(tags), `src="/src/main.jsx"`) {
		t.Fatalf("expected rooted path, got %s", tags)
	}
}
