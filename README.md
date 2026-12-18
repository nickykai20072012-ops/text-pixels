# Nickolas Heise · Tools

**Live site:** https://nickykai20072012-ops.github.io/text-pixels/

The home page is a menu linking to two tools.

## Text Pixels (`/pixels/`)
Turn any video into coloured random characters, on the whole frame, only on the person, or on everything except the person.
- Each block of pixels becomes a random character in that block's colour.
- Sliders for character size, brightness, shuffle speed, background and character set.
- Person modes use on-device models (Robust Video Matting for the body, MoveNet for arms, hands and feet).
- Export: whole-frame mode records in real time with audio; person modes render frame by frame (silent MP4, line it up with the original audio in your editor).

Everything runs in the browser. Videos are never uploaded.

## Cricut Sticker Maker (`/stickers/`)
A chat helper draws vinyl stickers onto a Cricut mat. Drag, resize, turn and recolour them, edit the words, then **Save for Cricut** to get an SVG with one layer per vinyl colour.

The chat helper runs through a Cloudflare Worker (`cloudflare-worker/sticker-helper.js`) that keeps the Anthropic API key secret and asks for a family password. Its address goes in `stickers/config.js`.
