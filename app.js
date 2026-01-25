// Signio - Mobile-First Tegnsprogsgenkendelse

// ============================================
// KONFIGURATION
// ============================================

const SUPPORTED_GESTURES = [
    { id: 'fist', label: 'Knyttet' },
    { id: 'open', label: 'Åben' },
    { id: 'thumbs_up', label: 'Godt' },
    { id: 'thumbs_down', label: 'Dårligt' },
    { id: 'peace', label: 'Fred' },
    { id: 'pointing', label: 'Op' },
    { id: 'ok', label: 'OK' },
    { id: 'rock', label: 'Rock' },
    { id: 'call', label: 'Ring' },
    { id: 'pinch', label: 'Knib' }
];

const DETECTION_COOLDOWN = 1000; // ms mellem registreringer i transcript
const MIN_CONFIDENCE = 0.7;
const HOLD_TIME_REQUIRED = 500; // ms man skal holde tegnet

// ============================================
// DOM ELEMENTER
// ============================================

const video = document.getElementById('video');
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const cameraOverlay = document.getElementById('cameraOverlay');
const startBtn = document.getElementById('startBtn');
const stopBtn = document.getElementById('stopBtn');
const switchCameraBtn = document.getElementById('switchCameraBtn');
const liveBadge = document.getElementById('liveBadge');
const subtitleContainer = document.getElementById('subtitleContainer');
const subtitleText = document.getElementById('subtitleText');
const transcriptContent = document.getElementById('transcriptContent');
const clearBtn = document.getElementById('clearBtn');

// ============================================
// STATE
// ============================================

let transcript = [];
let lastDetectionTime = 0;
let lastDetectedGesture = null;
let isRunning = false;
let camera = null;
let hands = null;
let currentFacingMode = 'user'; // 'user' = front, 'environment' = back

// Hold-time tracking
let currentHoldGesture = null;
let holdStartTime = 0;
let confirmedGesture = null;

// ============================================
// INITIALISERING
// ============================================

function init() {
    setupEventListeners();
    initMediaPipe();
}

function setupEventListeners() {
    startBtn.addEventListener('click', startCamera);
    stopBtn.addEventListener('click', stopCamera);
    switchCameraBtn.addEventListener('click', switchCamera);
    clearBtn.addEventListener('click', clearTranscript);

    // Tap on video to stop
    canvas.addEventListener('click', () => {
        if (isRunning) {
            stopCamera();
        }
    });
}

// ============================================
// MEDIAPIPE
// ============================================

function initMediaPipe() {
    hands = new Hands({
        locateFile: (file) => {
            return `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`;
        }
    });

    hands.setOptions({
        maxNumHands: 1,
        modelComplexity: 1,
        minDetectionConfidence: 0.7,
        minTrackingConfidence: 0.5
    });

    hands.onResults(onResults);
}

// ============================================
// KAMERA
// ============================================

async function startCamera() {
    try {
        const stream = await navigator.mediaDevices.getUserMedia({
            video: {
                facingMode: currentFacingMode,
                width: { ideal: 1280 },
                height: { ideal: 720 }
            }
        });

        video.srcObject = stream;
        await video.play();

        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;

        camera = new Camera(video, {
            onFrame: async () => {
                await hands.send({ image: video });
            },
            width: video.videoWidth,
            height: video.videoHeight
        });

        await camera.start();

        isRunning = true;
        cameraOverlay.classList.add('hidden');
        liveBadge.classList.add('visible');
        stopBtn.classList.add('visible');

    } catch (error) {
        console.error('Kamera fejl:', error);
        alert('Kunne ikke starte kamera. Tjek venligst tilladelser.');
    }
}

function stopCamera() {
    if (camera) {
        camera.stop();
    }

    if (video.srcObject) {
        video.srcObject.getTracks().forEach(track => track.stop());
    }

    isRunning = false;
    cameraOverlay.classList.remove('hidden');
    liveBadge.classList.remove('visible');
    stopBtn.classList.remove('visible');
    subtitleContainer.classList.remove('visible');

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    resetDetectionState();
}

async function switchCamera() {
    if (isRunning) {
        stopCamera();
    }

    // Toggle facing mode
    currentFacingMode = currentFacingMode === 'user' ? 'environment' : 'user';

    // Restart camera with new facing mode
    await startCamera();
}

// ============================================
// HÅNDGENKENDELSE
// ============================================

function onResults(results) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Mirror for front camera
    const shouldMirror = currentFacingMode === 'user';

    ctx.save();
    if (shouldMirror) {
        ctx.scale(-1, 1);
        ctx.drawImage(results.image, -canvas.width, 0, canvas.width, canvas.height);
    } else {
        ctx.drawImage(results.image, 0, 0, canvas.width, canvas.height);
    }
    ctx.restore();

    if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
        const landmarks = results.multiHandLandmarks[0];
        drawHandLandmarks(landmarks, shouldMirror);
        const gesture = recognizeGesture(landmarks);
        if (gesture) {
            updateDetection(gesture);
        } else {
            hideSubtitle();
        }
    } else {
        hideSubtitle();
        resetDetectionState();
    }
}

function drawHandLandmarks(landmarks, shouldMirror) {
    const processedLandmarks = shouldMirror
        ? landmarks.map(lm => ({ x: 1 - lm.x, y: lm.y, z: lm.z }))
        : landmarks;

    const connections = [
        [0, 1], [1, 2], [2, 3], [3, 4],
        [0, 5], [5, 6], [6, 7], [7, 8],
        [0, 9], [9, 10], [10, 11], [11, 12],
        [0, 13], [13, 14], [14, 15], [15, 16],
        [0, 17], [17, 18], [18, 19], [19, 20],
        [5, 9], [9, 13], [13, 17]
    ];

    // Draw connections
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';

    connections.forEach(([start, end]) => {
        const startPoint = processedLandmarks[start];
        const endPoint = processedLandmarks[end];

        ctx.beginPath();
        ctx.moveTo(startPoint.x * canvas.width, startPoint.y * canvas.height);
        ctx.lineTo(endPoint.x * canvas.width, endPoint.y * canvas.height);
        ctx.stroke();
    });

    // Draw points
    processedLandmarks.forEach((landmark, index) => {
        const x = landmark.x * canvas.width;
        const y = landmark.y * canvas.height;

        ctx.beginPath();
        ctx.arc(x, y, 4, 0, 2 * Math.PI);
        ctx.fillStyle = index === 0 ? '#EF4444' : '#FFFFFF';
        ctx.fill();
    });
}

// ============================================
// GESTUS GENKENDELSE
// ============================================

function recognizeGesture(landmarks) {
    const fingers = getFingerStates(landmarks);
    const thumbIndexDistance = getDistance(landmarks[4], landmarks[8]);

    let gesture = null;
    let confidence = 0;

    if (!fingers.thumb && !fingers.index && !fingers.middle &&
        !fingers.ring && !fingers.pinky) {
        gesture = 'fist';
        confidence = 0.9;
    }
    else if (fingers.thumb && fingers.index && fingers.middle &&
             fingers.ring && fingers.pinky) {
        gesture = 'open';
        confidence = 0.95;
    }
    else if (fingers.thumb && !fingers.index && !fingers.middle &&
             !fingers.ring && !fingers.pinky && landmarks[4].y < landmarks[3].y) {
        gesture = 'thumbs_up';
        confidence = 0.85;
    }
    else if (fingers.thumb && !fingers.index && !fingers.middle &&
             !fingers.ring && !fingers.pinky && landmarks[4].y > landmarks[3].y) {
        gesture = 'thumbs_down';
        confidence = 0.85;
    }
    else if (!fingers.thumb && fingers.index && fingers.middle &&
             !fingers.ring && !fingers.pinky) {
        gesture = 'peace';
        confidence = 0.9;
    }
    else if (!fingers.thumb && fingers.index && !fingers.middle &&
             !fingers.ring && !fingers.pinky) {
        gesture = 'pointing';
        confidence = 0.85;
    }
    else if (thumbIndexDistance < 0.05 && fingers.middle &&
             fingers.ring && fingers.pinky) {
        gesture = 'ok';
        confidence = 0.8;
    }
    else if (!fingers.thumb && fingers.index && !fingers.middle &&
             !fingers.ring && fingers.pinky) {
        gesture = 'rock';
        confidence = 0.85;
    }
    else if (fingers.thumb && !fingers.index && !fingers.middle &&
             !fingers.ring && fingers.pinky) {
        gesture = 'call';
        confidence = 0.85;
    }
    else if (thumbIndexDistance < 0.04 && !fingers.middle &&
             !fingers.ring && !fingers.pinky) {
        gesture = 'pinch';
        confidence = 0.75;
    }

    if (gesture && confidence >= MIN_CONFIDENCE) {
        return { id: gesture, confidence };
    }

    return null;
}

function getFingerStates(landmarks) {
    return {
        thumb: isThumbExtended(landmarks),
        index: isFingerExtended(landmarks, 5, 6, 7, 8),
        middle: isFingerExtended(landmarks, 9, 10, 11, 12),
        ring: isFingerExtended(landmarks, 13, 14, 15, 16),
        pinky: isFingerExtended(landmarks, 17, 18, 19, 20)
    };
}

function isFingerExtended(landmarks, mcp, pip, dip, tip) {
    const tipToWrist = getDistance(landmarks[tip], landmarks[0]);
    const pipToWrist = getDistance(landmarks[pip], landmarks[0]);
    const mcpToWrist = getDistance(landmarks[mcp], landmarks[0]);
    return tipToWrist > pipToWrist && tipToWrist > mcpToWrist * 1.2;
}

function isThumbExtended(landmarks) {
    const thumbTip = landmarks[4];
    const indexBase = landmarks[5];
    const thumbToIndex = getDistance(thumbTip, indexBase);
    return thumbToIndex > 0.1;
}

function getDistance(point1, point2) {
    return Math.sqrt(
        Math.pow(point1.x - point2.x, 2) +
        Math.pow(point1.y - point2.y, 2) +
        Math.pow((point1.z || 0) - (point2.z || 0), 2)
    );
}

// ============================================
// UI OPDATERINGER
// ============================================

function updateDetection(gesture) {
    const now = Date.now();
    const gestureInfo = SUPPORTED_GESTURES.find(g => g.id === gesture.id);

    if (!gestureInfo) return;

    if (currentHoldGesture === gesture.id) {
        const holdDuration = now - holdStartTime;

        if (holdDuration < HOLD_TIME_REQUIRED) {
            // Still detecting - show with reduced opacity
            showSubtitle(gestureInfo.label, 'detecting');
        } else {
            // Confirmed!
            if (confirmedGesture !== gesture.id) {
                confirmedGesture = gesture.id;
                showSubtitle(gestureInfo.label, 'confirmed');

                // Add to transcript
                if (now - lastDetectionTime > DETECTION_COOLDOWN &&
                    gesture.id !== lastDetectedGesture) {
                    addToTranscript(gestureInfo.label);
                    lastDetectionTime = now;
                    lastDetectedGesture = gesture.id;
                }
            } else {
                showSubtitle(gestureInfo.label, 'confirmed');
            }
        }
    } else {
        // New gesture detected
        currentHoldGesture = gesture.id;
        holdStartTime = now;
        confirmedGesture = null;
        showSubtitle(gestureInfo.label, 'detecting');
    }
}

function showSubtitle(text, state) {
    subtitleText.textContent = text;
    subtitleText.className = 'subtitle-text ' + state;
    subtitleContainer.classList.add('visible');
}

function hideSubtitle() {
    subtitleContainer.classList.remove('visible');
    resetDetectionState();
}

function resetDetectionState() {
    currentHoldGesture = null;
    holdStartTime = 0;
    confirmedGesture = null;
}

// ============================================
// TRANSCRIPT
// ============================================

function addToTranscript(word) {
    transcript.push(word);
    renderTranscript();
}

function renderTranscript() {
    if (transcript.length === 0) {
        transcriptContent.innerHTML = '<span class="transcript-placeholder">Tegnene vises her som tekst...</span>';
        return;
    }

    transcriptContent.innerHTML = transcript
        .map((word, index) => {
            const isNew = index === transcript.length - 1;
            return `<span class="transcript-word${isNew ? ' new' : ''}">${word}</span>`;
        })
        .join('');

    // Scroll to bottom
    transcriptContent.scrollTop = transcriptContent.scrollHeight;
}

function clearTranscript() {
    transcript = [];
    lastDetectedGesture = null;
    renderTranscript();
}

// ============================================
// START
// ============================================

document.addEventListener('DOMContentLoaded', init);
