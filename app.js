// Signio - Tegnsprogsgenkendelse App

// ============================================
// KONFIGURATION
// ============================================

const SUPPORTED_GESTURES = [
    { id: 'fist', emoji: '✊', label: 'Knyttet hånd', danish: 'Knyttet' },
    { id: 'open', emoji: '✋', label: 'Åben hånd', danish: 'Åben' },
    { id: 'thumbs_up', emoji: '👍', label: 'Tommelfinger op', danish: 'Godt' },
    { id: 'thumbs_down', emoji: '👎', label: 'Tommelfinger ned', danish: 'Dårligt' },
    { id: 'peace', emoji: '✌️', label: 'Fredstegn', danish: 'Fred' },
    { id: 'pointing', emoji: '👆', label: 'Peger op', danish: 'Op' },
    { id: 'ok', emoji: '👌', label: 'OK tegn', danish: 'OK' },
    { id: 'rock', emoji: '🤘', label: 'Rock tegn', danish: 'Rock' },
    { id: 'call', emoji: '🤙', label: 'Ring til mig', danish: 'Ring' },
    { id: 'pinch', emoji: '🤏', label: 'Knib', danish: 'Knib' }
];

const MAX_HISTORY_DISPLAY = 5;
const DETECTION_COOLDOWN = 800;
const MIN_CONFIDENCE = 0.7;
const HOLD_TIME_REQUIRED = 400;

// ============================================
// DOM ELEMENTER
// ============================================

const video = document.getElementById('video');
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const cameraOverlay = document.getElementById('cameraOverlay');
const startBtn = document.getElementById('startBtn');
const btnIcon = document.getElementById('btnIcon');
const btnText = document.getElementById('btnText');
const liveBadge = document.getElementById('liveBadge');
const currentEmoji = document.getElementById('currentEmoji');
const currentText = document.getElementById('currentText');
const confidenceFill = document.getElementById('confidenceFill');
const confidenceLabel = document.getElementById('confidenceLabel');
const statusPill = document.getElementById('statusPill');
const historyList = document.getElementById('historyList');
const expandHistoryBtn = document.getElementById('expandHistoryBtn');
const expandBtnText = document.getElementById('expandBtnText');
const historyExpanded = document.getElementById('historyExpanded');
const expandedList = document.getElementById('expandedList');
const closeExpandedBtn = document.getElementById('closeExpandedBtn');
const clearHistoryBtn = document.getElementById('clearHistoryBtn');
const modalBackdrop = document.getElementById('modalBackdrop');
const gesturesGrid = document.getElementById('gesturesGrid');
const fpsCounter = document.getElementById('fpsCounter');
const gestureCount = document.getElementById('gestureCount');
const emojiContainer = document.querySelector('.emoji-container');
const flipCameraBtn = document.getElementById('flipCameraBtn');
const cameraSubtitle = document.getElementById('cameraSubtitle');
const subtitleEmoji = document.getElementById('subtitleEmoji');
const subtitleText = document.getElementById('subtitleText');

// ============================================
// STATE
// ============================================

let history = [];
let totalGestureCount = 0;
let lastDetectionTime = 0;
let lastDetectedGesture = null;
let isRunning = false;
let camera = null;
let hands = null;
let frameCount = 0;
let lastFpsUpdate = 0;

// Hold-time tracking
let currentHoldGesture = null;
let holdStartTime = 0;
let confirmedGesture = null;

// Camera facing mode
let facingMode = 'user'; // 'user' = front, 'environment' = back

// ============================================
// INITIALISERING
// ============================================

function init() {
    renderGesturesGrid();
    setupEventListeners();
    initMediaPipe();
}

function renderGesturesGrid() {
    gesturesGrid.innerHTML = SUPPORTED_GESTURES.map(gesture => `
        <div class="gesture-card" data-gesture="${gesture.id}">
            <span class="emoji">${gesture.emoji}</span>
            <span class="label">${gesture.label}</span>
        </div>
    `).join('');
}

function setupEventListeners() {
    startBtn.addEventListener('click', toggleCamera);
    cameraOverlay.addEventListener('click', toggleCamera);
    expandHistoryBtn.addEventListener('click', () => toggleModal(true));
    closeExpandedBtn.addEventListener('click', () => toggleModal(false));
    modalBackdrop.addEventListener('click', () => toggleModal(false));
    clearHistoryBtn.addEventListener('click', clearHistory);
    flipCameraBtn.addEventListener('click', flipCamera);

    // Keyboard shortcut
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && historyExpanded.classList.contains('visible')) {
            toggleModal(false);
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

async function toggleCamera() {
    if (isRunning) {
        stopCamera();
    } else {
        await startCamera();
    }
}

async function startCamera() {
    try {
        const stream = await navigator.mediaDevices.getUserMedia({
            video: {
                width: { ideal: 1280 },
                height: { ideal: 720 },
                facingMode: facingMode
            }
        });

        video.srcObject = stream;
        await video.play();

        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;

        camera = new Camera(video, {
            onFrame: async () => {
                await hands.send({ image: video });
                updateFPS();
            },
            width: video.videoWidth,
            height: video.videoHeight
        });

        await camera.start();

        isRunning = true;
        cameraOverlay.classList.add('hidden');
        liveBadge.classList.add('visible');
        flipCameraBtn.classList.add('visible');
        startBtn.classList.add('active');
        btnIcon.textContent = '⏹';
        btnText.textContent = 'Stop Kamera';

    } catch (error) {
        console.error('Kamera fejl:', error);
        alert('Kunne ikke starte kamera. Tjek venligst tilladelser.');
    }
}

async function flipCamera() {
    if (!isRunning) return;

    // Toggle facing mode
    facingMode = facingMode === 'user' ? 'environment' : 'user';

    // Stop current camera
    if (camera) {
        camera.stop();
    }
    if (video.srcObject) {
        video.srcObject.getTracks().forEach(track => track.stop());
    }

    // Restart with new facing mode
    await startCamera();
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
    flipCameraBtn.classList.remove('visible');
    startBtn.classList.remove('active');
    btnIcon.textContent = '▶';
    btnText.textContent = 'Start Kamera';

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    resetDetectionUI();
}

// ============================================
// HÅNDGENKENDELSE
// ============================================

function onResults(results) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    ctx.scale(-1, 1);
    ctx.drawImage(results.image, -canvas.width, 0, canvas.width, canvas.height);
    ctx.restore();

    if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
        const landmarks = results.multiHandLandmarks[0];
        drawHandLandmarks(landmarks);
        const gesture = recognizeGesture(landmarks);
        if (gesture) {
            updateDetection(gesture);
        } else {
            resetDetectionUI();
        }
    } else {
        resetDetectionUI();
    }
}

function drawHandLandmarks(landmarks) {
    const mirroredLandmarks = landmarks.map(lm => ({
        x: 1 - lm.x,
        y: lm.y,
        z: lm.z
    }));

    const connections = [
        [0, 1], [1, 2], [2, 3], [3, 4],
        [0, 5], [5, 6], [6, 7], [7, 8],
        [0, 9], [9, 10], [10, 11], [11, 12],
        [0, 13], [13, 14], [14, 15], [15, 16],
        [0, 17], [17, 18], [18, 19], [19, 20],
        [5, 9], [9, 13], [13, 17]
    ];

    // Draw connections
    ctx.strokeStyle = 'rgba(37, 99, 235, 0.8)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';

    connections.forEach(([start, end]) => {
        const startPoint = mirroredLandmarks[start];
        const endPoint = mirroredLandmarks[end];

        ctx.beginPath();
        ctx.moveTo(startPoint.x * canvas.width, startPoint.y * canvas.height);
        ctx.lineTo(endPoint.x * canvas.width, endPoint.y * canvas.height);
        ctx.stroke();
    });

    // Draw points
    mirroredLandmarks.forEach((landmark, index) => {
        const x = landmark.x * canvas.width;
        const y = landmark.y * canvas.height;

        ctx.beginPath();
        ctx.arc(x, y, 5, 0, 2 * Math.PI);
        ctx.fillStyle = index === 0 ? '#EF4444' : '#2563EB';
        ctx.fill();

        // White border
        ctx.strokeStyle = 'white';
        ctx.lineWidth = 2;
        ctx.stroke();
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
        const holdProgress = Math.min(holdDuration / HOLD_TIME_REQUIRED, 1);

        if (holdDuration < HOLD_TIME_REQUIRED) {
            // Detecting state
            setDetectionState('detecting', gestureInfo, holdProgress);
        } else {
            // Confirmed state
            if (confirmedGesture !== gesture.id) {
                confirmedGesture = gesture.id;

                // Pulse animation
                currentEmoji.classList.add('pulse');
                setTimeout(() => currentEmoji.classList.remove('pulse'), 400);

                // Add to history
                if (now - lastDetectionTime > DETECTION_COOLDOWN &&
                    gesture.id !== lastDetectedGesture) {
                    addToHistory(gestureInfo);
                    lastDetectionTime = now;
                    lastDetectedGesture = gesture.id;
                    totalGestureCount++;
                    gestureCount.textContent = totalGestureCount;
                }
            }
            setDetectionState('confirmed', gestureInfo, gesture.confidence);
        }
    } else {
        // New gesture
        currentHoldGesture = gesture.id;
        holdStartTime = now;
        confirmedGesture = null;
        setDetectionState('detecting', gestureInfo, 0);
    }
}

function setDetectionState(state, gestureInfo, value) {
    currentEmoji.textContent = gestureInfo.emoji;
    currentText.textContent = gestureInfo.danish;

    // Status pill
    const statusText = statusPill.querySelector('.status-text');
    statusPill.className = 'status-pill ' + state;

    // Emoji container
    emojiContainer.className = 'emoji-container ' + state;

    // Progress bar
    confidenceFill.className = 'progress-fill ' + state;

    // Camera subtitle
    subtitleEmoji.textContent = gestureInfo.emoji;
    subtitleText.textContent = gestureInfo.danish;
    cameraSubtitle.className = 'camera-subtitle visible ' + state;

    if (state === 'detecting') {
        const percent = Math.round(value * 100);
        confidenceFill.style.width = `${percent}%`;
        confidenceLabel.textContent = `Holder tegn... ${percent}%`;
        statusText.textContent = 'Detekterer';
    } else {
        const percent = Math.round(value * 100);
        confidenceFill.style.width = `${percent}%`;
        confidenceLabel.textContent = `Sikkerhed: ${percent}%`;
        statusText.textContent = 'Bekræftet';
    }

    highlightActiveGesture(gestureInfo.id, state === 'confirmed');
}

function resetDetectionUI() {
    currentEmoji.textContent = '👋';
    currentText.textContent = 'Klar til scanning';

    confidenceFill.style.width = '0%';
    confidenceFill.className = 'progress-fill';
    confidenceLabel.textContent = 'Hold tegnet stabilt';

    statusPill.className = 'status-pill';
    statusPill.querySelector('.status-text').textContent = 'Venter';

    emojiContainer.className = 'emoji-container';

    // Hide camera subtitle
    cameraSubtitle.className = 'camera-subtitle';

    highlightActiveGesture(null);

    currentHoldGesture = null;
    holdStartTime = 0;
    confirmedGesture = null;
    lastDetectedGesture = null;
}

function highlightActiveGesture(gestureId, confirmed = true) {
    document.querySelectorAll('.gesture-card').forEach(card => {
        const isMatch = card.dataset.gesture === gestureId;
        card.classList.toggle('active', isMatch && confirmed);
        card.classList.toggle('pending', isMatch && !confirmed);
    });
}

// ============================================
// HISTORIK
// ============================================

function addToHistory(gestureInfo) {
    const entry = {
        ...gestureInfo,
        timestamp: new Date()
    };

    history.unshift(entry);
    renderHistory();
}

function renderHistory() {
    const shortHistory = history.slice(0, MAX_HISTORY_DISPLAY);

    if (shortHistory.length === 0) {
        historyList.innerHTML = `
            <div class="history-empty">
                <span class="empty-icon">📝</span>
                <span>Ingen tegn registreret endnu</span>
            </div>
        `;
    } else {
        historyList.innerHTML = shortHistory.map(entry => createHistoryItemHTML(entry)).join('');
    }

    if (history.length === 0) {
        expandedList.innerHTML = `
            <div class="history-empty">
                <span class="empty-icon">📝</span>
                <span>Ingen tegn registreret endnu</span>
            </div>
        `;
    } else {
        expandedList.innerHTML = history.map(entry => createHistoryItemHTML(entry)).join('');
    }

    expandBtnText.textContent = history.length > MAX_HISTORY_DISPLAY
        ? `Vis alle (${history.length})`
        : 'Vis alle';
}

function createHistoryItemHTML(entry) {
    const timeStr = entry.timestamp.toLocaleTimeString('da-DK', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
    });

    return `
        <div class="history-item">
            <span class="emoji">${entry.emoji}</span>
            <span class="text">${entry.danish}</span>
            <span class="time">${timeStr}</span>
        </div>
    `;
}

function toggleModal(show) {
    historyExpanded.classList.toggle('visible', show);
    modalBackdrop.classList.toggle('visible', show);

    if (show) {
        document.body.style.overflow = 'hidden';
    } else {
        document.body.style.overflow = '';
    }
}

function clearHistory() {
    history = [];
    totalGestureCount = 0;
    gestureCount.textContent = '0';
    renderHistory();
    toggleModal(false);
}

// ============================================
// FPS
// ============================================

function updateFPS() {
    frameCount++;
    const now = Date.now();

    if (now - lastFpsUpdate >= 1000) {
        fpsCounter.textContent = frameCount;
        frameCount = 0;
        lastFpsUpdate = now;
    }
}

// ============================================
// START
// ============================================

document.addEventListener('DOMContentLoaded', init);
