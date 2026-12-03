# FileShare - Direct Device-to-Device File Transfer

A platform-independent file sharing website that works on iPhone, Android, Windows, macOS, and Linux without requiring internet.

## Features

- **No Internet Required**: Uses local network (WiFi) only
- **Platform Independent**: Works on iOS Safari, Android Chrome, all desktop browsers
- **No App Installation**: Pure web-based solution
- **Large File Support**: Send files up to 100MB
- **QR Code Display**: Easy IP sharing
- **Multiple File Selection**: Send multiple files at once

## How to Use

### On the Receiving Device

1. Open the FileShare website
2. Tap "Receive Files"
3. Show the QR code or IP address to the sender

### On the Sending Device

1. Open the FileShare website
2. Tap "Send Files"
3. Enter the receiving device's IP address
4. Select files to send
5. Tap "Send Files"

## Requirements

Both devices must be:
- Connected to the same WiFi network
- Running a modern browser (Chrome, Safari, Firefox, Edge)
- On the same local network segment

## Technical Details

- Uses WebSocket for communication
- Files sent in chunks for reliability
- WebRTC used to detect local IP addresses
- Service worker for offline capability

## Hosting

To host this file share website:

1. Run the Python server:
   ```bash
   python3 server.py
   ```

2. Or any static file server on port 8080

3. Access from any device on the same network

## Files Included

- `index.html` - Main website
- `style.css` - Styling
- `script.js` - JavaScript logic
- `server.py` - Python HTTP server
- `sw.js` - Service worker for offline support

## Demo

Live demo available at: https://YOUR_USERNAME.github.io/fileshare/

## Installation

```bash
git clone https://github.com/YOUR_USERNAME/fileshare.git
cd fileshare
python3 -m http.server 8080
# Open http://localhost:8080 on any device
```

## License

Free to use and modify - MIT License