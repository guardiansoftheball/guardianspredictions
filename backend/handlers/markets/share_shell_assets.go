package marketshandlers

import (
	"html/template"
	"io"
	"net/http"
	"os"
	"regexp"
	"strings"
	"sync"
	"time"
)

// Fallback used when the frontend index.html cannot be read (tests, frontend down).
const defaultShareShellAssetTags = `<script type="module" crossorigin src="/assets/index.js"></script>
  <link rel="stylesheet" crossorigin href="/assets/index.css" />`

const shareShellAssetsTTL = time.Minute

var (
	// Script tags (with or without inline body) and stylesheet / modulepreload links.
	shareShellScriptRe = regexp.MustCompile(`(?is)<script\b[^>]*>.*?</script>`)
	shareShellLinkRe   = regexp.MustCompile(`(?i)<link\b[^>]*rel=["']?(stylesheet|modulepreload)["']?[^>]*>`)

	shareShellAssetsMu      sync.Mutex
	shareShellAssetsCached  template.HTML
	shareShellAssetsExpires time.Time
	shareShellHTTPClient    = &http.Client{Timeout: 2 * time.Second}
)

// shareShellFrontendURLs lists where the SPA index.html can be fetched from inside
// the compose network: the built nginx image (prod) and the Vite dev server (dev).
func shareShellFrontendURLs() []string {
	if v := strings.TrimSpace(os.Getenv("SHARE_SHELL_FRONTEND_URL")); v != "" {
		return []string{strings.TrimRight(v, "/") + "/index.html"}
	}
	return []string{"http://frontend:80/index.html", "http://frontend:5173/"}
}

// shareShellAssetTags returns the SPA's current script/style tags so the share
// shell loads the same hashed bundles as the real index.html.
func shareShellAssetTags() template.HTML {
	shareShellAssetsMu.Lock()
	defer shareShellAssetsMu.Unlock()

	if shareShellAssetsCached != "" && time.Now().Before(shareShellAssetsExpires) {
		return shareShellAssetsCached
	}

	tags := template.HTML(defaultShareShellAssetTags)
	for _, url := range shareShellFrontendURLs() {
		if found, ok := fetchShareShellAssetTags(url); ok {
			tags = found
			break
		}
	}
	shareShellAssetsCached = tags
	shareShellAssetsExpires = time.Now().Add(shareShellAssetsTTL)
	return tags
}

func fetchShareShellAssetTags(url string) (template.HTML, bool) {
	resp, err := shareShellHTTPClient.Get(url)
	if err != nil {
		return "", false
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return "", false
	}
	body, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return "", false
	}
	return extractShareShellAssetTags(string(body))
}

// extractShareShellAssetTags keeps every <script> and stylesheet/modulepreload
// <link> from the SPA index.html, except env-config.js which the shell already loads.
func extractShareShellAssetTags(html string) (template.HTML, bool) {
	var tags []string
	for _, tag := range shareShellLinkRe.FindAllString(html, -1) {
		tags = append(tags, tag)
	}
	hasModule := false
	for _, tag := range shareShellScriptRe.FindAllString(html, -1) {
		if strings.Contains(tag, "env-config.js") {
			continue
		}
		if strings.Contains(strings.ToLower(tag), `type="module"`) {
			hasModule = true
		}
		tags = append(tags, tag)
	}
	if !hasModule {
		return "", false
	}
	// The shell is served under /markets/{id}, so relative asset paths must be rooted.
	joined := strings.Join(tags, "\n  ")
	joined = strings.NewReplacer(`src="./`, `src="/`, `href="./`, `href="/`).Replace(joined)
	return template.HTML(joined), true
}
