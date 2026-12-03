// FileShare - Simple HTTP-based file transfer
// Works on iPhone, Android, Windows, macOS, Linux - No internet required

// Configuration
const CONFIG = {
    PORT: 8080,
    CHUNK_SIZE: 64 * 1024,
};

// State
let state = {
    selectedFiles: [],
    totalSize: 0,
    isReceiving: false,
    cancelSend: false,
    cancelReceive: false,
};

// Get local IP address
function getLocalIP() {
    return new Promise((resolve) => {
        const RTCPeerConnection = window.RTCPeerConnection ||
            window.webkitRTCPeerConnection || window.mozRTCPeerConnection;

        if (!RTCPeerConnection) {
            resolve('127.0.0.1');
            return;
        }

        const pc = new RTCPeerConnection({ iceConfig: { iceServers: [] } });
        pc.createDataChannel('');
        pc.onicecandidate = e => {
            if (!e.candidate) return;
            const ipMatch = e.candidate.candidate.match(/([0-9]{1,3}(\.[0-9]{1,3}){3})/);
            if (ipMatch) {
                pc.close();
                resolve(ipMatch[1]);
            }
        };
        pc.createOffer({ offerToReceiveData: true }).then(offer => {
            return pc.setLocalDescription(offer);
        }).catch(() => {});
        setTimeout(() => {
            pc.close();
            resolve('127.0.0.1');
        }, 3000);
    });
}

// Copy IP to clipboard
function copyIP() {
    const ip = document.getElementById('local-ip').textContent;
    navigator.clipboard.writeText(ip).then(() => {
        alert('IP copied: ' + ip);
    }).catch(() => {
        const textArea = document.createElement('textarea');
        textArea.value = ip;
        document.body.appendChild(textArea);
        textArea.select();
        document.execCommand('copy');
        document.body.removeChild(textArea);
        alert('IP copied: ' + ip);
    });
}

// QR Code for local IP
function generateQRCode(ip) {
    const qrDiv = document.getElementById('qr-code');
    qrDiv.innerHTML = '';

    if (typeof QRCode !== 'undefined') {
        new QRCode(qrDiv, {
            text: ip + ':8080',
            width: 200,
            height: 200,
            colorDark: "#000000",
            colorLight: "#ffffff",
            correctLevel: QRCode.CorrectLevel.H
        });
    } else {
        qrDiv.innerHTML = `<div style="padding: 40px; text-align: center; color: #666; border: 2px dashed #ccc; border-radius: 8px; font-size: 1.2rem; word-break: break-all;">${ip}:8080</div>`;
    }
}

// Mode switching
function showReceiver() {
    document.getElementById('mode-selection').style.display = 'none';
    document.getElementById('sender-mode').style.display = 'none';
    document.getElementById('receiver-mode').style.display = 'block';

    getLocalIP().then(ip => {
        document.getElementById('local-ip').textContent = ip;
        generateQRCode(ip + ':8080');
    });
}

function showSender() {
    document.getElementById('mode-selection').style.display = 'none';
    document.getElementById('receiver-mode').style.display = 'none';
    document.getElementById('sender-mode').style.display = 'block';

    document.getElementById('target-ip').value = '';
    document.getElementById('qr-result').value = '';
}

// Load selected files
async function loadFiles(event) {
    const files = Array.from(event.target.files);
    if (files.length === 0) return;

    state.selectedFiles = files;
    state.totalSize = files.reduce((sum, f) => sum + f.size, 0);

    updateFileDisplay();
}

function updateFileDisplay() {
    const fileCount = document.getElementById('file-count');
    const filesList = document.getElementById('files-list');
    const totalSize = document.getElementById('total-size');
    const sendBtn = document.getElementById('send-files-btn');

    fileCount.textContent = state.selectedFiles.length;
    filesList.innerHTML = '';

    state.selectedFiles.forEach(file => {
        const li = document.createElement('li');
        const sizeMB = (file.size / 1024 / 1024).toFixed(2);
        li.innerHTML = `<span title="${file.name}">${file.name}</span>
            <span>${sizeMB} MB</span>`;
        filesList.appendChild(li);
    });

    totalSize.textContent = (state.totalSize / 1024 / 1024).toFixed(2) + ' MB';

    sendBtn.style.display = state.selectedFiles.length > 0 ? 'block' : 'none';
}

// Send files via HTTP POST
async function sendFiles() {
    if (state.selectedFiles.length === 0) {
        alert('No files selected');
        return;
    }

    const targetIp = document.getElementById('target-ip').value.trim();
    if (!targetIp) {
        alert('Please enter a target IP address');
        return;
    }

    // Parse IP:port format
    let host = targetIp;
    let port = CONFIG.PORT;

    if (targetIp.includes(':')) {
        const parts = targetIp.split(':');
        host = parts[0];
        port = parseInt(parts[1]) || CONFIG.PORT;
    }

    state.cancelSend = false;
    document.getElementById('send-title').textContent = 'Sending...';
    document.getElementById('send-status').textContent = 'Connecting...';
    document.getElementById('send-progress').style.display = 'block';

    try {
        const baseUrl = `http://${host}:${port}`;

        for (let i = 0; i < state.selectedFiles.length; i++) {
            if (state.cancelSend) break;

            const file = state.selectedFiles[i];
            document.getElementById('send-status').textContent = `Sending ${file.name}...`;

            const progress = ((i) / state.selectedFiles.length) * 100;
            document.getElementById('send-progress-fill').style.width = `${progress}%`;

            const formData = new FormData();
            formData.append('file', file);

            const response = await fetch(`${baseUrl}/upload`, {
                method: 'POST',
                body: formData
            });

            if (!response.ok) {
                throw new Error('Upload failed: ' + response.statusText);
            }

            const result = await response.json();
            console.log('Uploaded:', result);

            const progress2 = ((i + 1) / state.selectedFiles.length) * 100;
            document.getElementById('send-progress-fill').style.width = `${progress2}%`;
        }

        document.getElementById('send-progress-fill').classList.add('success');
        document.getElementById('send-status').textContent = 'Transfer complete!';
        document.getElementById('send-title').textContent = 'Complete';

    } catch (error) {
        console.error('Send error details:', error);
        console.error('Error type:', error.type);
        console.error('Error message:', error.message);
        console.error('Error name:', error.name);

        let errorMsg = 'Error sending files: ' + error.message;
        if (error.type === 'failed-to-fetch') {
            errorMsg += '\n\nCannot connect to server. Please check:\n';
            errorMsg += '1. Server is running: python3 server.py\n';
            errorMsg += '2. IP address is correct: ' + host + ':' + port + '\n';
            errorMsg += '3. Same WiFi network on all devices\n';
            errorMsg += '4. Firewall allows port ' + port + '\n';
            errorMsg += '5. Use http:// not https://';
        }
        alert(errorMsg);
    }
}

// Receive files - just wait for uploads
async function startReceiving() {
    state.isReceiving = true;
    document.getElementById('receive-progress').style.display = 'block';
    document.getElementById('start-receive').style.display = 'none';
    document.getElementById('file-info').textContent = 'Waiting for files...';
    document.getElementById('receive-progress').querySelector('h3').textContent = 'Waiting for sender...';
}

function cancelSend() {
    state.cancelSend = true;
    document.getElementById('send-progress').style.display = 'none';
    document.getElementById('sender-mode').style.display = 'block';
}

function cancelReceive() {
    state.cancelReceive = true;
    document.getElementById('receive-progress').style.display = 'none';
    document.getElementById('start-receive').style.display = 'block';
}

// QR Scanner Functions
async function startQRScanner() {
    try {
        const stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'environment' }
        });

        const video = document.createElement('video');
        video.srcObject = stream;
        video.play();

        const canvas = document.getElementById('scanner-canvas');
        const canvasCtx = canvas.getContext('2d');

        const videoElement = document.getElementById('scanner-video');
        videoElement.srcObject = stream;
        videoElement.play();

        document.getElementById('qr-scanner-view').style.display = 'block';
        document.getElementById('qr-result').placeholder = 'Scanning...';

        scannerActive = true;

        const scan = () => {
            if (!scannerActive) return;

            const width = videoElement.videoWidth || videoElement.videoHeight > 0 ? videoElement.videoHeight : 640;
            const height = videoElement.videoHeight > 0 ? videoElement.videoHeight : 480;

            canvas.width = width;
            canvas.height = height;
            canvasCtx.drawImage(videoElement, 0, 0, width, height);

            try {
                const imageData = canvasCtx.getImageData(0, 0, width, height);
                const code = jsQR(imageData.data, width, height);

                if (code) {
                    const ip = code.data.trim();
                    document.getElementById('qr-result').value = ip;
                    stopQRScanner();
                    alert('IP scanned: ' + ip + '\nYou can now click Connect to start sending files.');
                } else {
                    requestAnimationFrame(scan);
                }
            } catch (e) {
                requestAnimationFrame(scan);
            }
        };

        // Wait for video to be ready
        videoElement.onloadedmetadata = () => {
            scan();
        };

    } catch (err) {
        alert('Camera access needed: Please allow camera access in your browser.\n\nWorkaround: Type the IP manually from the receiver device.');
    }
}

function stopQRScanner() {
    scannerActive = false;
    const videoElement = document.getElementById('scanner-video');
    if (videoElement.srcObject) {
        const tracks = videoElement.srcObject.getTracks();
        tracks.forEach(track => track.stop());
    }
    document.getElementById('qr-scanner-view').style.display = 'none';
    document.getElementById('qr-result').placeholder = 'Scanned IP will appear here';
}

// Initialize
document.addEventListener('DOMContentLoaded', async () => {
    const ip = await getLocalIP();
    console.log('FileShare ready. Your local IP:', ip);
});

// File input handlers - robust for iOS/Android
const fileInput = document.getElementById('file-input');
fileInput.addEventListener('change', loadFiles);

// Also handle click on the Choose Files button
document.getElementById('select-files-btn').addEventListener('click', function(e) {
    e.preventDefault();
    fileInput.click();
});

// Service worker registration
if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(err => console.log('SW registration failed:', err));
}

console.log('FileShare v3 - Simple HTTP file transfer');

// Export functions
window.showSender = showSender;
window.showReceiver = showReceiver;
window.sendFiles = sendFiles;
window.startReceiving = startReceiving;
window.cancelSend = cancelSend;
window.cancelReceive = cancelReceive;
window.connectAndSend = function() {
    sendFiles();
}
window.copyIP = copyIP;
window.startQRScanner = startQRScanner;
window.stopQRScanner = stopQRScanner;