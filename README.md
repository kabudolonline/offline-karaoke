# Offline Karaoke PWA prototype

This is an installable web-app prototype designed to be hosted over HTTPS and added to an iPhone Home Screen.

## Included in this prototype
- Import audio and video files from the iPhone Files picker
- Store imported media as blobs in IndexedDB on the device
- Search, filter, favorite and remove songs
- Play imported audio and video
- Cache the app shell for offline reopening after the first successful online visit

## Important limitations
- This is a PWA prototype, not a signed native iOS app.
- It contains no commercial songs or karaoke tracks.
- Timed lyrics (.LRC), microphone recording, playlists, pitch/key controls and video/audio mixing are not implemented yet.
- Browser storage can be cleared by iOS or by the user. Keep original song files backed up.
- Offline use requires the app to be deployed over HTTPS and opened once while online so the service worker can cache the app shell.

## Deploy and install
1. Upload all files in this folder to an HTTPS static host (for example, a GitHub Pages site).
2. Open the published HTTPS address in Safari on iPhone.
3. Wait for the app to load once while online.
4. Tap Share > Add to Home Screen.
5. Open the Home Screen icon. Import media using the Import button.

## Development
The source is plain HTML, CSS and JavaScript. The native iOS version can later be built in SwiftUI with AVFoundation/AVKit using the same product design and feature plan.
