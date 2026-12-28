# ImageCut

A fast image editor for Windows that works with layers. Use it to crop and resize photos, correct light and color, cut out objects, retouch, add text and shapes, and combine several images into one.

It is a single portable folder: no installer, no account, and your images stay on your computer.

## Download and run

1. Download `ImageCut-…-win-x64.zip` from the [latest release](https://github.com/Exoriem/ImageCut/releases/latest).
2. Unpack it anywhere, for example to `C:\Programs\ImageCut`.
3. Run `ImageCut.exe`.

Requires 64-bit Windows 10 or 11. The program is not digitally signed, so Windows may show a warning on the first start. Choose **More info → Run anyway**.

## First steps

1. **Open an image**: drag it onto the window or press **Ctrl+O**.
2. **Edit it**: pick a tool on the left, set its options in the bar at the top, and use the panels on the right for layers, colors and history.
3. **Export it** with **File → Export** (**Ctrl+Alt+Shift+W**) as PNG, JPG, WEBP or another format.
4. **Save the project** with **Ctrl+S**. An `.icut` file keeps all layers, so you can come back to the work later.

The mouse wheel scrolls the image, **Ctrl + wheel** zooms and **Shift + wheel** moves sideways. Press **F1** for the full list of shortcuts and **Ctrl+,** for settings: English or Polish interface, themes, accent color, mouse wheel, grid, history and backups.

## Features

- **Layers**: groups, masks, clipping masks, blend modes, opacity and fill, locks, aligning and distributing, layer styles such as shadow, glow and stroke, adjustment layers, fill layers and smart objects
- **Selections**: rectangle, ellipse, lassos, quick and object selection, color range, edge refinement, quick mask, alpha channels and paths
- **Drawing and retouching**: brushes, erasers, gradients, clone stamp, healing tools, patch, history brush, blur, dodge and burn
- **Text and shapes**: point and paragraph text, vector shapes and a pen tool
- **Transforming**: crop, perspective crop, scale, rotate, skew, distort and perspective
- **Corrections and filters**: levels, curves, color lookup tables (`.cube`), a photo correction window for light, color and detail, a warp brush, a fill that matches the surroundings and more than 40 filters
- **Files**: opens and saves PNG, JPG, WEBP, BMP, TIFF, ICO and layered PSD files, and also opens GIF, SVG and AVIF
- **Safety**: undo history with snapshots, and automatic backups of unsaved documents
- **File Explorer**: an optional **Open in ImageCut** entry in the right-click menu (Settings → Performance and files)

## Good to know

- Saving to PSD turns text, shapes and styles into pixels and skips most adjustment layers. Use `.icut` for work you want to continue.
- Images are edited in RGB with 8 bits per channel.
- Projects saved in version 2 cannot be opened in version 1. Older projects open normally.
- Not included: AI features, artboards, macros, smart filters, mesh warp, formatting of single letters and PSB files.

## Build from source

Requires Node.js.

```powershell
npm install
npm start
npm run build
```

`npm start` runs the program and `npm run build` creates it in `dist\ImageCut-win32-x64`.

---

Made by [Exoriem](https://github.com/Exoriem)
