package main

import (
	"errors"
	"os"
	"os/exec"
	"path"
	"path/filepath"
	"runtime"
	"strings"
)

// appBrowserCandidates lists Chromium-family browsers that can open the game as a standalone app window
// without tabs or an address bar (--app=URL). If none is installed, the system default browser is used.
func appBrowserCandidates() []string {
	switch runtime.GOOS {
	case "windows":
		var out []string
		for _, root := range []string{os.Getenv("ProgramFiles"), os.Getenv("ProgramFiles(x86)"), os.Getenv("LocalAppData")} {
			if root == "" {
				continue
			}
			out = append(out,
				filepath.Join(root, "Google", "Chrome", "Application", "chrome.exe"),
				filepath.Join(root, "Microsoft", "Edge", "Application", "msedge.exe"),
				filepath.Join(root, "BraveSoftware", "Brave-Browser", "Application", "brave.exe"),
				filepath.Join(root, "Chromium", "Application", "chrome.exe"),
			)
		}
		return out
	case "darwin":
		return []string{
			"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
			"/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
			"/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
			"/Applications/Chromium.app/Contents/MacOS/Chromium",
		}
	default:
		return []string{"google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "microsoft-edge", "microsoft-edge-stable", "brave-browser"}
	}
}

func findAppBrowser() string {
	for _, candidate := range appBrowserCandidates() {
		if filepath.IsAbs(candidate) {
			if info, err := os.Stat(candidate); err == nil && !info.IsDir() {
				return candidate
			}
		} else if found, err := exec.LookPath(candidate); err == nil {
			return found
		}
	}
	return ""
}

var chromiumBasenames = map[string]bool{
	"chrome":                true,
	"google-chrome":         true,
	"google-chrome-stable":  true,
	"msedge":                true,
	"microsoft-edge":        true,
	"microsoft-edge-stable": true,
	"brave":                 true,
	"brave-browser":         true,
	"chromium":              true,
	"chromium-browser":      true,
	"google chrome":         true,
	"microsoft edge":        true,
	"brave browser":         true,
	"vivaldi":               true,
	"opera":                 true,
}

// browserArgs returns launch arguments for url. Auto-detected candidates are Chromium-family by construction;
// explicit --browser paths receive --app only when their executable name is Chromium-family.
func browserArgs(browserPath, url string, autoDetected bool) []string {
	if autoDetected {
		return []string{"--app=" + url}
	}
	name := strings.TrimSuffix(strings.ToLower(path.Base(strings.ReplaceAll(browserPath, "\\", "/"))), ".exe")
	if chromiumBasenames[name] {
		return []string{"--app=" + url}
	}
	return []string{url}
}

// startDetached starts cmd and reaps it in the background so short-lived launcher stubs never linger as zombies.
func startDetached(cmd *exec.Cmd) error {
	if err := cmd.Start(); err != nil {
		return err
	}
	go func() { _ = cmd.Wait() }()
	return nil
}

// openGame opens url in a dedicated app window when a Chromium browser is installed, else in the default browser.
func openGame(url, browser string) error {
	explicit := browser != ""
	autoDetected := false
	if browser == "" {
		browser = findAppBrowser()
		autoDetected = browser != ""
	}
	if browser != "" {
		err := startDetached(exec.Command(browser, browserArgs(browser, url, autoDetected)...))
		if err == nil {
			return nil
		}
		if explicit {
			return err
		}
	}
	switch runtime.GOOS {
	case "windows":
		return startDetached(exec.Command("rundll32", "url.dll,FileProtocolHandler", url))
	case "darwin":
		return startDetached(exec.Command("open", url))
	default:
		if found, err := exec.LookPath("xdg-open"); err == nil {
			return startDetached(exec.Command(found, url))
		}
		return errors.New("no browser found (install Chrome, Chromium or Firefox, or use --browser)")
	}
}
