// Keep Gary Alive launcher: one self-contained program that embeds the Vite build in game/ and runs it locally.
// It serves the game from this computer only (127.0.0.1, a stable port) and opens it in a browser window:
// nothing to install, no internet needed. Build it with `npm run build:launcher` (scripts/build-launcher.mjs).
package main

import (
	"context"
	"embed"
	"errors"
	"flag"
	"fmt"
	"io/fs"
	"log"
	"mime"
	"net"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"
)

//go:embed all:game
var gameFiles embed.FS

// Version is stamped at build time: go build -ldflags "-X main.Version=v0.5.0-beta.1".
var Version = "dev"

// defaultPort is fixed so browser localStorage (Locker unlocks, Sprint PBs, ghosts, settings) keeps the same
// origin between launches: localStorage is scoped to scheme + host + port.
const defaultPort = 17770

// Windows reads MIME types from the registry, where .js is sometimes text/plain and browsers refuse module scripts.
// Every media/asset type the game uses is registered explicitly here instead of relying on OS defaults.
func registerTypes() {
	for ext, kind := range map[string]string{
		".html":  "text/html; charset=utf-8",
		".js":    "text/javascript; charset=utf-8",
		".mjs":   "text/javascript; charset=utf-8",
		".css":   "text/css; charset=utf-8",
		".json":  "application/json",
		".mp3":   "audio/mpeg",
		".wav":   "audio/wav",
		".glb":   "model/gltf-binary",
		".woff2": "font/woff2",
		".ttf":   "font/ttf",
		".png":   "image/png",
		".ico":   "image/x-icon",
		".svg":   "image/svg+xml",
		".wasm":  "application/wasm",
		".txt":   "text/plain; charset=utf-8",
	} {
		_ = mime.AddExtensionType(ext, kind)
	}
}

// gameHandler serves the embedded build. Assets are fingerprinted or static so they may be cached for the session;
// index.html itself is never cached so a new release is never hidden behind an old page.
func gameHandler() (http.Handler, error) {
	root, err := fs.Sub(gameFiles, "game")
	if err != nil {
		return nil, err
	}
	if _, err := fs.Stat(root, "index.html"); err != nil {
		return nil, errors.New("this build has no game inside it (launcher/game/index.html is missing): run `npm run build:launcher`")
	}
	files := http.FileServer(http.FS(root))
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		if len(r.URL.Path) > len("/assets/") && r.URL.Path[:len("/assets/")] == "/assets/" {
			w.Header().Set("Cache-Control", "public, max-age=3600")
		} else {
			w.Header().Set("Cache-Control", "no-cache")
		}
		files.ServeHTTP(w, r)
	}), nil
}

// listen binds the game server on 127.0.0.1. Port 0 tries defaultPort first so saves survive restarts,
// falling back to any free port only if defaultPort is already busy. An explicit port must bind exactly or fail.
func listen(port int) (net.Listener, error) {
	if port > 0 {
		return net.Listen("tcp", fmt.Sprintf("127.0.0.1:%d", port))
	}
	listener, err := net.Listen("tcp", fmt.Sprintf("127.0.0.1:%d", defaultPort))
	if err == nil {
		return listener, nil
	}
	listener, fallbackErr := net.Listen("tcp", "127.0.0.1:0")
	if fallbackErr != nil {
		return nil, fmt.Errorf("default port %d is busy (%v) and no free port could be found: %w", defaultPort, err, fallbackErr)
	}
	fmt.Printf("Port %d is busy; using %s instead. Saves live on port %d, so existing saves will not appear in this session.\n",
		defaultPort, listener.Addr(), defaultPort)
	return listener, nil
}

func main() {
	port := flag.Int("port", 0, "port to listen on (default: 17770, or any free port if 17770 is busy)")
	noBrowser := flag.Bool("no-browser", false, "start the server only; do not open a window")
	browser := flag.String("browser", "", "path of the browser to open (default: Chrome, Edge, Brave or Chromium as an app window, else your default browser)")
	version := flag.Bool("version", false, "print the version and exit")
	flag.Parse()
	if *version {
		fmt.Println("Keep Gary Alive launcher", Version)
		return
	}

	registerTypes()
	handler, err := gameHandler()
	if err != nil {
		log.Fatal(err)
	}
	listener, err := listen(*port)
	if err != nil {
		log.Fatalf("could not start the game server: %v", err)
	}
	url := fmt.Sprintf("http://%s/", listener.Addr().String())
	server := &http.Server{Handler: handler, ReadHeaderTimeout: 10 * time.Second}
	go func() {
		if err := server.Serve(listener); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Fatal(err)
		}
	}()

	fmt.Printf("Keep Gary Alive %s is running at %s\n", Version, url)
	if !*noBrowser {
		if err := openGame(url, *browser); err != nil {
			fmt.Printf("Could not open a browser automatically (%v).\nOpen %s yourself.\n", err, url)
		}
	}
	fmt.Println("Leave this window open while you play. Close it (or press Ctrl+C) to quit.")

	stop := make(chan os.Signal, 1)
	signal.Notify(stop, os.Interrupt, syscall.SIGTERM)
	<-stop
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	_ = server.Shutdown(ctx)
}
