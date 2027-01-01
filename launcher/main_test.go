package main

import (
	"fmt"
	"io"
	"mime"
	"net"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strings"
	"testing"
	"testing/fstest"
)

func serve(t *testing.T) *httptest.Server {
	t.Helper()
	registerTypes()
	handler, err := gameHandler()
	if err != nil {
		t.Skipf("no game embedded (run `npm run build:launcher` first): %v", err)
	}
	return httptest.NewServer(handler)
}

func TestServesTheGamePage(t *testing.T) {
	srv := serve(t)
	defer srv.Close()
	res, err := http.Get(srv.URL + "/")
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	body, _ := io.ReadAll(res.Body)
	if res.StatusCode != 200 || !strings.Contains(string(body), "Keep Gary Alive") {
		t.Fatalf("index page: status %d, body %.80q", res.StatusCode, body)
	}
	if res.Header.Get("Cache-Control") != "no-cache" {
		t.Fatalf("the page must not be cached, got %q", res.Header.Get("Cache-Control"))
	}
}

func TestAssetMimeTypesRegistered(t *testing.T) {
	registerTypes()
	for ext, want := range map[string]string{
		".js":    "text/javascript",
		".mjs":   "text/javascript",
		".css":   "text/css",
		".mp3":   "audio/mpeg",
		".wav":   "audio/wav",
		".ogg":   "audio/ogg",
		".glb":   "model/gltf-binary",
		".woff2": "font/woff2",
		".ttf":   "font/ttf",
		".jpg":   "image/jpeg",
		".jpeg":  "image/jpeg",
		".webp":  "image/webp",
		".svg":   "image/svg+xml",
	} {
		if kind := mime.TypeByExtension(ext); !strings.HasPrefix(kind, want) {
			t.Errorf("%s served as %q, want prefix %q", ext, kind, want)
		}
	}
}

func TestCacheControlForHashedBundlesOnly(t *testing.T) {
	cases := map[string]string{
		"/":                              "no-cache",
		"/index.html":                    "no-cache",
		"/assets/index-Ab12Cd34.js":      "public, max-age=3600",
		"/assets/three-Z9y8X7w6.css":     "public, max-age=3600",
		"/assets/hero.webp":              "no-cache",
		"/assets/audio/music-climb.mp3":  "no-cache",
		"/assets/audio/roar-12345678.mp3": "no-cache",
		"/assets/models/knight.glb":      "no-cache",
	}
	for path, want := range cases {
		if got := cacheControlFor(path); got != want {
			t.Errorf("cacheControlFor(%q) = %q, want %q", path, got, want)
		}
	}
}

func TestDefensiveHeadersAndUnhashedAssetCaching(t *testing.T) {
	handler, err := newGameHandler(fstest.MapFS{
		"index.html":                  &fstest.MapFile{Data: []byte("<html>Keep Gary Alive</html>")},
		"assets/index-Ab12Cd34.js":    &fstest.MapFile{Data: []byte("console.log(1)")},
		"assets/audio/music-climb.mp3": &fstest.MapFile{Data: []byte("mp3")},
		"assets/models/hero-12345678.glb": &fstest.MapFile{Data: []byte("glb")},
	})
	if err != nil {
		t.Fatal(err)
	}
	srv := httptest.NewServer(handler)
	defer srv.Close()

	checkHeaders := func(path string) *http.Response {
		t.Helper()
		res, err := http.Get(srv.URL + path)
		if err != nil {
			t.Fatal(err)
		}
		res.Body.Close()
		if res.Header.Get("X-Content-Type-Options") != "nosniff" {
			t.Errorf("%s: X-Content-Type-Options = %q, want nosniff", path, res.Header.Get("X-Content-Type-Options"))
		}
		if res.Header.Get("X-Frame-Options") != "DENY" {
			t.Errorf("%s: X-Frame-Options = %q, want DENY", path, res.Header.Get("X-Frame-Options"))
		}
		if res.Header.Get("Referrer-Policy") != "no-referrer" {
			t.Errorf("%s: Referrer-Policy = %q, want no-referrer", path, res.Header.Get("Referrer-Policy"))
		}
		return res
	}

	if res := checkHeaders("/"); res.Header.Get("Cache-Control") != "no-cache" {
		t.Errorf("index Cache-Control = %q, want no-cache", res.Header.Get("Cache-Control"))
	}
	if res := checkHeaders("/assets/index-Ab12Cd34.js"); res.Header.Get("Cache-Control") != "public, max-age=3600" {
		t.Errorf("hashed bundle Cache-Control = %q, want public, max-age=3600", res.Header.Get("Cache-Control"))
	}
	if res := checkHeaders("/assets/audio/music-climb.mp3"); res.Header.Get("Cache-Control") != "no-cache" {
		t.Errorf("unhashed public asset Cache-Control = %q, want no-cache", res.Header.Get("Cache-Control"))
	}
	if res := checkHeaders("/assets/models/hero-12345678.glb"); res.Header.Get("Cache-Control") != "no-cache" {
		t.Errorf("nested public asset Cache-Control = %q, want no-cache", res.Header.Get("Cache-Control"))
	}
}

func TestListenRejectsInvalidPort(t *testing.T) {
	for _, port := range []int{-1, -1000, 65536, 99999} {
		listener, err := listen(port)
		if err == nil {
			listener.Close()
			t.Fatalf("listen(%d) succeeded; want an invalid port error", port)
		}
	}
	for _, port := range []int{0, 1, 65535} {
		if err := validatePort(port); err != nil {
			t.Errorf("validatePort(%d) = %v, want nil", port, err)
		}
	}
}

func TestServerSetsTimeouts(t *testing.T) {
	srv := newGameServer(http.NotFoundHandler())
	if srv.ReadHeaderTimeout <= 0 {
		t.Error("ReadHeaderTimeout should be set")
	}
	if srv.WriteTimeout <= 0 {
		t.Error("WriteTimeout should be set")
	}
	if srv.IdleTimeout <= 0 {
		t.Error("IdleTimeout should be set")
	}
}

func TestAssetsAreReadOnlyAndSafe(t *testing.T) {
	handler, err := newGameHandler(fstest.MapFS{
		"index.html":                &fstest.MapFile{Data: []byte("<html>Keep Gary Alive</html>")},
		".gitkeep":                  &fstest.MapFile{Data: []byte("")},
		"assets/index-Ab12Cd34.js":  &fstest.MapFile{Data: []byte("console.log(1)")},
	})
	if err != nil {
		t.Fatal(err)
	}
	srv := httptest.NewServer(handler)
	defer srv.Close()

	res, err := http.Post(srv.URL+"/", "text/plain", strings.NewReader("x"))
	if err != nil {
		t.Fatal(err)
	}
	res.Body.Close()
	if res.StatusCode != http.StatusMethodNotAllowed {
		t.Fatalf("POST should be refused, got %d", res.StatusCode)
	}
	if allow := res.Header.Get("Allow"); allow != "GET, HEAD" {
		t.Fatalf("405 Allow header = %q, want %q", allow, "GET, HEAD")
	}

	for _, missing := range []string{"/assets/does-not-exist.js", "/assets/missing-Ab12Cd34.js"} {
		res, err = http.Get(srv.URL + missing)
		if err != nil {
			t.Fatal(err)
		}
		res.Body.Close()
		if res.StatusCode != http.StatusNotFound {
			t.Fatalf("%s should be a 404, got %d", missing, res.StatusCode)
		}
		if cc := res.Header.Get("Cache-Control"); cc != "no-cache" {
			t.Fatalf("%s Cache-Control = %q, want no-cache", missing, cc)
		}
	}

	res, err = http.Get(srv.URL + "/.gitkeep")
	if err != nil {
		t.Fatal(err)
	}
	res.Body.Close()
	if res.StatusCode != http.StatusNotFound {
		t.Fatalf("/.gitkeep should be a 404, got %d", res.StatusCode)
	}

	res, err = http.Get(srv.URL + "/../../etc/passwd")
	if err != nil {
		t.Fatal(err)
	}
	res.Body.Close()
	if res.StatusCode == http.StatusOK {
		t.Fatal("path traversal must not succeed")
	}
}

func TestListenDefaultsToStablePort(t *testing.T) {
	probe, err := net.Listen("tcp", fmt.Sprintf("127.0.0.1:%d", defaultPort))
	if err != nil {
		t.Skipf("default port %d is already in use on this machine: %v", defaultPort, err)
	}
	probe.Close()

	listener, err := listen(0)
	if err != nil {
		t.Fatal(err)
	}
	defer listener.Close()
	if got := listener.Addr().(*net.TCPAddr).Port; got != defaultPort {
		t.Fatalf("listen(0) picked port %d, want default port %d", got, defaultPort)
	}
}

func TestListenFallsBackWhenDefaultPortIsBusy(t *testing.T) {
	held, err := net.Listen("tcp", fmt.Sprintf("127.0.0.1:%d", defaultPort))
	if err != nil {
		t.Skipf("default port %d is already in use on this machine: %v", defaultPort, err)
	}
	defer held.Close()

	listener, err := listen(0)
	if err != nil {
		t.Fatalf("listen(0) should fall back to a free port, got %v", err)
	}
	defer listener.Close()
	got := listener.Addr().(*net.TCPAddr).Port
	if got == defaultPort {
		t.Fatalf("listen(0) reused the busy default port %d", defaultPort)
	}
	if got <= 0 {
		t.Fatalf("listen(0) returned an invalid port %d", got)
	}
}

func TestListenExplicitPort(t *testing.T) {
	probe, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	port := probe.Addr().(*net.TCPAddr).Port
	probe.Close()

	listener, err := listen(port)
	if err != nil {
		t.Fatalf("listen(%d): %v", port, err)
	}
	defer listener.Close()
	if got := listener.Addr().(*net.TCPAddr).Port; got != port {
		t.Fatalf("listen(%d) bound port %d", port, got)
	}

	if other, err := listen(port); err == nil {
		other.Close()
		t.Fatalf("listen(%d) succeeded while the port was occupied; want an error", port)
	}
}

func TestBrowserArgs(t *testing.T) {
	const url = "http://127.0.0.1:17770/"
	app := []string{"--app=" + url}
	plain := []string{url}
	cases := []struct {
		name         string
		browserPath  string
		autoDetected bool
		want         []string
	}{
		{"auto-detected browser gets --app", "/usr/bin/chromium", true, app},
		{"Chrome on Windows", `C:\Program Files\Google\Chrome\Application\chrome.exe`, false, app},
		{"Edge on Windows uppercase", `C:\Program Files\Microsoft\Edge\Application\MSEDGE.EXE`, false, app},
		{"Brave on Linux", "/usr/bin/brave-browser", false, app},
		{"Chrome on macOS", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", false, app},
		{"Firefox on Linux", "/usr/bin/firefox", false, plain},
		{"Safari on macOS", "/Applications/Safari.app/Contents/MacOS/Safari", false, plain},
		{"Unknown custom browser", "/opt/my-browser/run-game", false, plain},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got := browserArgs(tc.browserPath, url, tc.autoDetected)
			if !reflect.DeepEqual(got, tc.want) {
				t.Fatalf("browserArgs(%q, auto=%v) = %q, want %q", tc.browserPath, tc.autoDetected, got, tc.want)
			}
		})
	}
}
