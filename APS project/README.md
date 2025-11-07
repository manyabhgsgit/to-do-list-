## Java To‑Do Website (Beginner Friendly)

This project combines Java basics with a small, aesthetic To‑Do website:

- Minimal Java HTTP server (no frameworks, no build tools)
- Serves a pretty frontend (HTML/CSS/JS with Tailwind CDN)
- JSON API for todos (list, add, toggle, delete)

### Prerequisites

- Java (JDK 8 or newer) installed and available on PATH

### Run (Windows)

- PowerShell:
  ```powershell
  ./run.ps1
  ```

- Command Prompt:
  ```bat
  run.bat
  ```

Open `http://localhost:8080` in your browser.

### Project Structure

```
APS project/
  README.md
  run.ps1
  run.bat
  src/
    Main.java          # tiny server + JSON API
  public/
    index.html         # UI
    style.css          # extra styles (on top of Tailwind)
    app.js             # frontend logic
```

### What you’ll learn

- Handling HTTP in Java with a tiny built-in server
- Serving static files
- Making fetch calls from JS to Java endpoints
- Simple JSON handling without external libraries



