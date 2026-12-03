// FileShare - Platform-independent file transfer with optimized speed
// Works on iPhone, Android, Windows, macOS, Linux - No internet required

// Configuration - Optimized for speed
const CONFIG = {
    PORT: 8080,
    CHUNK_SIZE: 64 * 1024, // 64KB chunks for faster transfer
    MAX_CONCURRENT_CHUNKS: 4,
};

// State
let state = {
    selectedFiles: [],
    totalSize: 0,
    ws: null,
    peerConnection: null,
    isReceiving: false,
    cancelSend: false,
    cancelReceive: false,
    receivedFiles: [],
    fileBuffers: {},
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

// QR Code for local IP
function generateQRCode(ip) {
    const qrDiv = document.getElementById('qr-code');
    qrDiv.innerHTML = ''; // Clear previous

    // Use QRCode library if available
    if (typeof QRCode !== 'undefined') {
        new QRCode(qrDiv, {
            text: ip,
            width: 200,
            height: 200,
            colorDark: "#000000",
            colorLight: "#ffffff",
            correctLevel: QRCode.CorrectLevel.H
        });
    } else {
        // Fallback: display IP as text with styling
        qrDiv.innerHTML = `<div style="padding: 20px; text-align: center; color: #666; border: 2px dashed #ccc; border-radius: 8px; font-size: 1.2rem; word-break: break-all;">${ip}</div>`;
    }
}

// Mode switching
function showReceiver() {
    document.getElementById('mode-selection').style.display = 'none';
    document.getElementById('sender-mode').style.display = 'none';
    document.getElementById('receiver-mode').style.display = 'block';

    // Get IP and display
    getLocalIP().then(ip => {
        document.getElementById('local-ip').textContent = ip;
        generateQRCode(ip);
    });
}

function showSender() {
    document.getElementById('mode-selection').style.display = 'none';
    document.getElementById('receiver-mode').style.display = 'none';
    document.getElementById('sender-mode').style.display = 'block';

    getLocalIP().then(ip => {
        document.getElementById('target-ip').value = '';
        document.getElementById('qr-result').value = '';
    });
}

// QR Code Scanner using device camera
async function scanQRCode() {
    const_qrInput = document.getElementById('target-ip');
    const resultInput = document.getElementById('qr-result');

    // Check for QR scanning library (jsQR)
    if (!window.jsQR) {
        alert('QR scanning requires the jsQR library.\n\nFor now, please:\n1. On the receiving device, open FileShare\n2. Show the QR code displayed\n3. Type or copy the IP shown below the QR code\n4. Enter it in the IP field above');
        return;
    }

    try {
        const stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'environment' }
        });

        const video = document.createElement('video');
        video.srcObject = stream;
        video.play();

        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');

        resultInput.placeholder = 'Scanning...';

        const scanLoop = () => {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            ctx.drawImage(video, 0, 0);

            const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const code = jsQR(imageData.data, imageData.width, imageData.height);

            if (code) {
                // Found QR code - extract IP
                const ip = code.data.trim();
                if (ip.match(/^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/)) {
                    resultInput.value = ip;
                    _qrInput.value = ip; // Auto-fill the IP field
                    alert('IP scanned: ' + ip + '\nYou can now click Connect to start sending files.');
                }
            }

            if (!state.cancelReceive) {
                requestAnimationFrame(scanLoop);
            }
        };

        scanLoop();

        // Stop scanning after 30 seconds
        setTimeout(() => {
            stream.getTracks().forEach(track => track.stop());
            video.pause();
            resultInput.placeholder = 'Scanned IP will appear here';
        }, 30000);

    } catch (err) {
        alert('Camera access needed: Please allow camera access in your browser.\n\nWorkaround: Type the IP manually from the receiver device.');
    }
}

// WebSocket-based file transfer with optimized chunks
function createWebSocket(ip, port = 8080) {
    const ws = new WebSocket(`ws://${ip}:${port}/ws`);
    ws.binaryType = 'arraybuffer';
    return ws;
}

// Send files via WebSocket - OPTIMIZED FOR SPEED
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

    state.cancelSend = false;
    document.getElementById('send-title').textContent = 'Sending...';
    document.getElementById('send-status').textContent = 'Connecting...';
    document.getElementById('send-progress').style.display = 'block';

    return new Promise((resolve, reject) => {
        const ws = createWebSocket(targetIp);
        let currentFileIndex = 0;

        ws.onopen = async () => {
            try {
                // Send file list FIRST
                const fileInfo = Array.from(state.selectedFiles).map((f, i) => ({
                    name: f.name,
                    size: f.size,
                    type: f.type,
                    index: i
                }));

                ws.send(JSON.stringify({ type: 'files', files: fileInfo }));

                // Send each file with optimized chunking
                for (let i = 0; i < state.selectedFiles.length; i++) {
                    if (state.cancelSend) {
                        ws.close();
                        resolve('cancelled');
                        return;
                    }

                    const file = state.selectedFiles[i];

                    // Update progress
                    const progress = ((i) / state.selectedFiles.length) * 100;
                    document.getElementById('send-progress-fill').style.width = `${progress}%`;
                    document.getElementById('send-status').textContent = `Sending ${file.name}...`;

                    // Send file start signal
                    ws.send(JSON.stringify({
                        type: 'file-start',
                        name: file.name,
                        size: file.size,
                        index: i
                    }));

                    // OPTIMIZED: Use fetch API for better streaming
                    const response = await fetch(file);
                    const reader = response.body.getReader();
                    const chunkSize = CONFIG.CHUNK_SIZE;
                    let totalReceived = 0;

                    while (true) {
                        if (state.cancelSend) {
                            ws.close();
                            resolve('cancelled');
                            return;
                        }

                        const { done, value } = await reader.read();

                        if (done) break;

                        // Send chunk directly - faster than array buffer slicing
                        ws.send(value);
                        totalReceived += value.byteLength;

                        // Update progress in real-time
                        const fileProgress = (totalReceived / file.size) * 100;
                        const overallProgress = ((i + fileProgress / 100) / state.selectedFiles.length) * 100;
                        document.getElementById('send-progress-fill').style.width = `${overallProgress}%`;
                    }

                    // Send file end signal
                    ws.send(JSON.stringify({ type: 'file-end', name: file.name, index: i }));
                }

                // Send complete signal
                ws.send(JSON.stringify({ type: 'transfer-complete' }));

                document.getElementById('send-progress-fill').classList.add('success');
                document.getElementById('send-status').textContent = 'Transfer complete!';
                document.getElementById('send-title').textContent = 'Complete';

                ws.close();
                resolve('success');
            } catch (e) {
                reject(e);
            }
        };

        ws.onerror = (e) => {
            reject(new Error('Connection failed: ' + e.message));
        };

        ws.onclose = () => {
            if (!state.cancelSend) {
                // Connection closed successfully
            }
        };
    });
}

// Receive files via WebSocket
async function startReceiving() {
    state.isReceiving = true;
    document.getElementById('receive-progress').style.display = 'block';
    document.getElementById('start-receive').style.display = 'none';
    document.getElementById('file-info').textContent = 'Waiting for connection...';

    // Use a simple WebSocket server approach
    // On mobile browsers, we need to wait for the sender to connect
    document.getElementById('receive-progress').querySelector('h3').textContent = 'Waiting for sender...';

    alert('Waiting for sender to connect. Share this page link via QR code or manually enter the sender IP below.');

    // Provide input for manual connection
    const manualDiv = document.createElement('div');
    manualDiv.innerHTML = `
        <div style="margin-top: 16px; padding: 12px; background: #f5f5f5; border-radius: 8px; text-align: center;">
            <p><strong>Need to connect manually?</strong></p>
            <input type="text" id="manual-ip" placeholder="Sender IP Address" style="width: 100%; padding: 8px; margin-bottom: 8px;">
            <button onclick="startManualReceive()" class="btn btn-info" style="width: 100%;">Connect to Sender</button>
        </div>
    `;
    document.getElementById('receive-progress').appendChild(manualDiv);
}

async function startManualReceive() {
    const ip = document.getElementById('manual-ip').value.trim();
    if (!ip) {
        alert('Please enter sender IP address');
        return;
    }

    const ws = createWebSocket(ip);
    state.fileBuffers = {};

    ws.onopen = () => {
        document.getElementById('receive-progress').querySelector('h3').textContent = 'Connected! Waiting for files...';
    };

    ws.onmessage = (event) => {
        if (typeof event.data === 'string') {
            const data = JSON.parse(event.data);

            switch (data.type) {
                case 'files':
                    // Receive file list
                    state.receivedFiles = data.files;
                    document.getElementById('receive-progress').querySelector('h3').textContent = `Receiving ${data.files.length} file(s)...`;
                    break;

                case 'file-start':
                    // Start receiving file
                    state.fileBuffers[data.index] = {
                        name: data.name,
                        size: data.size,
                        chunks: []
                    };
                    document.getElementById('receive-progress').querySelector('h3').textContent = `Receiving: ${data.name}`;
                    break;

                case 'file-end':
                    // File complete
                    saveReceiverFile(data.name, data.index);
                    break;

                case 'transfer-complete':
                    // All files complete
                    document.getElementById('receive-progress').querySelector('h3').textContent = 'Transfer Complete!';
                    document.getElementById('file-info').textContent = `${state.receivedFiles.length} file(s) received`;
                    break;
            }
        } else {
            // Binary chunk data - optimized for speed
            for (const idx in state.fileBuffers) {
                const file = state.fileBuffers[idx];
                file.chunks.push(event.data);

                const receivedSize = file.chunks.reduce((sum, c) => sum + c.byteLength, 0);
                const progress = (receivedSize / file.size) * 100;
                document.getElementById('receive-progress').querySelector('.progress-fill').style.width = `${progress}%`;

                if (receivedSize >= file.size) {
                    saveReceiverFile(file.name, parseInt(idx));
                }
                break;
            }
        }
    };

    ws.onerror = (e) => {
        alert('Connection error. Please check the IP address and try again.');
    };

    ws.onclose = () => {
        if (!state.cancelReceive) {
            document.getElementById('receive-progress').querySelector('h3').textContent = 'Waiting for connection...';
        }
    };
}

async function saveReceiverFile(filename, index) {
    const fileBuffer = state.fileBuffers[index];
    if (!fileBuffer || fileBuffer.chunks.length === 0) return;

    const blob = new Blob(fileBuffer.chunks, { type: 'application/octet-stream' });
    const url = URL.createObjectURL(blob);

    // Create download link
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    delete state.fileBuffers[index];
}

// Cancel functions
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

// Initialize
document.addEventListener('DOMContentLoaded', async () => {
    const ip = await getLocalIP();
    console.log('FileShare ready. Your local IP:', ip);
});

// File input handlers
document.getElementById('file-input').addEventListener('change', loadFiles);

// Service worker registration
if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(err => console.log('SW registration failed:', err));
}

console.log('FileShare v2 - Optimized speed transfers');

// Export functions for global access
window.showSender = showSender;
window.showReceiver = showReceiver;
window.sendFiles = sendFiles;
window.startReceiving = startReceiving;
window.startManualReceive = startManualReceive;
window.cancelSend = cancelSend;
window.cancelReceive = cancelReceive;
window.connectAndSend = function() {
    sendFiles();
};