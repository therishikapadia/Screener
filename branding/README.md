# Branding

`logo.svg` is the master app icon. Every icon in the repo comes from it:

- Android adaptive icon: `android/app/src/main/res/drawable/ic_launcher_foreground_vec.xml` (vector copy of the mark, with a themed/monochrome layer)
- Android legacy PNG mipmaps and splash screens
- Web: `src/app/icon.svg`, `src/app/apple-icon.png`, `public/icons/icon-*.png`

Regenerate the raster assets after editing the SVG (requires `sharp`):

```bash
node branding/generate-icons.mjs
```
