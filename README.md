![Sonic Robo Blast 2](./src/web-static/images/launcher/logo.png)

# Sonic Robo Blast 2 Web (SRB2web)

_**SRB2 Version: 2.2.15**_

[Sonic Robo Blast 2](https://srb2.org/) is a 3D Sonic the Hedgehog fangame based on a modified version of [Doom Legacy](http://doomlegacy.sourceforge.net/).

A port of the game for WASM (WebAssembly) using Emscripten, fully supporting LAN & online multiplayer through its [Relay Server](https://github.com/gvbvdxxalt2/SRB2Web-Relay).

Also check out my other web ports: [SRB2Kart Web](https://github.com/gvbvdxxalt2/SRB2KartWeb), [SRB2Legacy Web](https://github.com/gvbvdxxalt2/SRB2LegacyWeb)

> **AI usage is in this port:**
> This port is written with the help of AI, mostly the C side code and compiling commands, and small help with emscripten calls and API references.
> Though the JavaScript side, (the launcher page, file manager) is stylized and written by me, some bug fixes are also written by AI.
> The AI I used is mostly Google Gemini, alongside Github Copilot (in vs code), please do not let this discourage you from playing or using this port, as the C code is still written by real human developers from SRB2.

> [!IMPORTANT]
> This port may be updated in a way that makes older versions break compatibility with the relay servers,
> in that case, you should make sure you always merge your source code (and use forks instead of directly downloading and reuploading the source) when possible!

---

## Live Sites

 - [Gvbvdxx.me (My own domain)](https://srb2web.gvbvdxx.me)
 - [Vercel (May not be up)](https://gvbvdxx-srb2-web.vercel.app/)
 - [Netlify (May not be up)](https://gvbvdxx-srb2web.netlify.app/)

---

## Compilation Instructions

Below are the instructions for compiling the Sonic Robo Blast 2 (SRB2) WASM files and building the launcher website.

### Prerequisites
* **Windows**: Git for Windows, CMake, Python 3.x, and a C++ toolchain (Visual Studio).
* **Linux**: `sudo apt install git cmake build-essential python3`
* **Node.js**: Required for the launcher website.

---

### 1. Compiling the WASM Files

#### Executing on Windows

> **Note:** Windows hasn't been tested yet. If it is having issues, try using [Github codespaces](https://github.com/codespaces) or WSL to compile.

1. Open the **Command Prompt** (`cmd.exe`).
2. Navigate to your source directory:
   ```cmd
   cd path\to\srb2-source
   ```
3. Run the setup and build script:
   ```cmd
   setup-build.bat
   ```

#### Executing on Linux
1. Open your terminal.
2. Navigate to your source directory:
   ```bash
   cd path/to/srb2-source
   ```
3. Run the setup script (this handles cloning and builds the engine):
   ```bash
   chmod +x *.sh
   source ./setup-build.sh
   ```

4. To rebuild later without running the full setup:
   ```bash
   source ./load-emsdk.sh
   ./build-wasm.sh
   ```

---

### 2. Building the Launcher Website

This should work on both Windows and Linux.

1. Install Node.js dependencies:
   ```bash
   npm install
   ```
2. Build the launcher:
   ```bash
   npm run build
   ```
3. Start the dev server:
   ```bash
   npm run start
   ```

> **Note for Developers:** If you modify the **C source code**, you must re-run `setup-build.sh` (or `build-wasm.sh`) to recompile the engine. The Node server only watches frontend files.

---

## Directory Structure

| Path | Description |
| :--- | :--- |
| [`/src`](./src) | Core C code for **SRB2** and the modified engine. |
| [`/web-game-assets`](./web-game-assets) | Source files for game data (textures, sounds, etc.). |
| [`/src/web-src`](./src/web-src) | Source code for the web launcher and file manager. |
| [`/src/web-static`](./static) | Static assets, icons, and images for the launcher. |
| `/web-build` | The production-ready web build (generated via `npm run build`). |
| [`/web-emscripten-wasm/bin`](./web-emscripten-wasm/bin) | Where the web port's compiled emscripten output is (js and wasm files) |
