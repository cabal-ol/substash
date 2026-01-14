# SubStash

A lightweight desktop app to merge [NewPipe](https://newpipe.net/) and [FreeTube](https://freetubeapp.io/) subscriptions.

![SubStash Screenshot](screenshot.png)

## The Problem

NewPipe (Android) and FreeTube (Desktop) are excellent privacy-respecting YouTube clients, but they don't share a subscription format. If you use both, keeping your subscriptions in sync is a manual nightmare.

## The Solution

SubStash lets you:

1. **Import** subscription exports from both apps
2. **Compare** what's unique to each and what's shared
3. **Merge** into a single unified list
4. **Export** as NewPipe JSON (which FreeTube can also import)

The output file works in both apps, giving you a single source of truth.

## Usage

1. Export subscriptions from NewPipe: `Settings → Content → Export subscriptions`
2. Export subscriptions from FreeTube: `Settings → Data Settings → Export Subscriptions → FreeTube`
3. Drop both files into SubStash
4. Review the diff, merge, and export
5. Import the merged file into both apps

### Pro tip: Syncthing workflow

Keep your merged export in a [Syncthing](https://syncthing.net/) folder. After merging, the file is automatically available on all your devices for import.

## Building

### Prerequisites

- [Node.js](https://nodejs.org/) (v18+)
- [Rust](https://rustup.rs/)
- [Tauri CLI](https://tauri.app/v1/guides/getting-started/prerequisites)

### Development

```bash
npm install
npm run tauri dev
```

### Build for production

```bash
npm run tauri build
```

Binaries will be in `src-tauri/target/release/bundle/`.

## Supported Formats

| App | Import | Export |
|-----|--------|--------|
| NewPipe | ✅ JSON | ✅ JSON |
| FreeTube | ✅ NDJSON (.db) | — |

## License

MIT

## Credits

Built by [Cabal Creative](https://cabalcreative.co.uk) with assistance from Claude.
