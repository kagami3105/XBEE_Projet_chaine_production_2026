// Variables globales
let socket = null;
let temperatureChart = null;
let humidityChart = null;
let tempHistory = [];
let humHistory = [];
let maxHistoryLength = 20;
let isSimulating = false;
let simulationInterval = null;

// Initialisation
document.addEventListener('DOMContentLoaded', function() {
    // Initialiser Socket.IO
    initSocket();
    
    // Charger les ports disponibles
    loadSerialPorts();
    
    // Initialiser les graphiques
    initCharts();
    
    // Mettre à jour l'heure
    updateCurrentTime();
    setInterval(updateCurrentTime, 1000);
    
    // Événements
    document.getElementById('refreshPorts').addEventListener('click', loadSerialPorts);
    document.getElementById('connectBtn').addEventListener('click', connectToPort);
    document.getElementById('disconnectBtn').addEventListener('click', disconnectFromPort);
    document.getElementById('simulateBtn').addEventListener('click', toggleSimulation);
    document.getElementById('clearLog').addEventListener('click', clearLog);
    
    // Simulation initiale
    simulateData();
});

// Initialiser WebSocket
function initSocket() {
    socket = io();
    
    socket.on('connect', function() {
        addLog('WebSocket connecté au serveur');
    });
    
    socket.on('disconnect', function() {
        addLog('WebSocket déconnecté');
        updateStatus(false);
    });
    
    socket.on('new_data', function(data) {
        if (!isSimulating) {
            updateUI(data);
            addLog(`Données reçues: ${data.temperature}°C, ${data.humidity}%`);
        }
    });
    
    socket.on('connection_status', function(data) {
        updateStatus(data.connected);
    });
}

// Charger les ports série
function loadSerialPorts() {
    fetch('/api/ports')
        .then(response => response.json())
        .then(ports => {
            const select = document.getElementById('portSelect');
            select.innerHTML = '<option value="">Sélectionnez un port</option>';
            
            if (ports.length === 0) {
                select.innerHTML += '<option value="">Aucun port trouvé</option>';
                return;
            }
            
            ports.forEach(port => {
                const option = document.createElement('option');
                option.value = port.port;
                option.textContent = `${port.port} - ${port.desc}`;
                select.appendChild(option);
            });
            
            addLog(`${ports.length} port(s) série trouvé(s)`);
        })
        .catch(error => {
            addLog(`Erreur chargement ports: ${error}`);
        });
}

// Se connecter au port
function connectToPort() {
    const portSelect = document.getElementById('portSelect');
    const port = portSelect.value;
    
    if (!port) {
        alert('Veuillez sélectionner un port !');
        return;
    }
    
    fetch(`/api/connect/${port}`)
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                addLog(data.message);
                updateStatus(true);
                isSimulating = false;
                clearInterval(simulationInterval);
            } else {
                addLog(`Erreur: ${data.message}`);
                alert(`Erreur: ${data.message}`);
            }
        })
        .catch(error => {
            addLog(`Erreur connexion: ${error}`);
        });
}

// Se déconnecter
function disconnectFromPort() {
    fetch('/api/disconnect')
        .then(response => response.json())
        .then(data => {
            addLog(data.message);
            updateStatus(false);
        })
        .catch(error => {
            addLog(`Erreur déconnexion: ${error}`);
        });
}

// Mettre à jour l'interface
function updateUI(data) {
    // Température
    const tempElement = document.getElementById('temperatureValue');
    const tempTimeElement = document.getElementById('tempTime');
    
    if (data.temperature !== undefined && data.temperature !== '--') {
        const temp = parseFloat(data.temperature);
        tempElement.textContent = temp.toFixed(1);
        tempTimeElement.textContent = `Mise à jour: ${data.last_update}`;
        
        // Ajouter à l'historique
        addToHistory('temperature', temp);
        
        // Mettre à jour la tendance
        updateTrend('temperature', temp);
        
        // Mettre à jour la couleur selon la température
        updateTemperatureColor(temp);
    }
    
    // Humidité
    const humElement = document.getElementById('humidityValue');
    const humTimeElement = document.getElementById('humTime');
    
    if (data.humidity !== undefined && data.humidity !== '--') {
        const hum = parseFloat(data.humidity);
        humElement.textContent = hum.toFixed(0);
        humTimeElement.textContent = `Mise à jour: ${data.last_update}`;
        
        // Ajouter à l'historique
        addToHistory('humidity', hum);
        
        // Mettre à jour la tendance
        updateTrend('humidity', hum);
    }
    
    // Batterie
    const battElement = document.getElementById('batteryValue');
    const battProgress = document.getElementById('batteryProgress');
    const battStatus = document.getElementById('batteryStatus');
    
    if (data.battery !== undefined && data.battery !== '--') {
        const batt = parseFloat(data.battery);
        battElement.textContent = batt.toFixed(2);
        
        // Calculer le pourcentage (supposant 3.3V max)
        const percentage = Math.min(100, Math.max(0, (batt / 3.3) * 100));
        battProgress.style.width = `${percentage}%`;
        
        // Mettre à jour le statut
        if (percentage > 70) battStatus.textContent = 'Élevée';
        else if (percentage > 30) battStatus.textContent = 'Moyenne';
        else battStatus.textContent = 'Faible';
        
        // Couleur de la barre
        battProgress.style.background = percentage > 30 ? '#2ecc71' : '#e74c3c';
    }
    
    // Signal
    const signalElement = document.getElementById('signalValue');
    if (data.signal_strength && data.signal_strength !== '--') {
        signalElement.textContent = data.signal_strength;
        
        // Mettre à jour les barres de signal
        updateSignalBars(data.signal_strength);
    }
    
    // Compteur de messages
    const msgCountElement = document.getElementById('messageCount');
    if (data.message_count !== undefined) {
        msgCountElement.textContent = data.message_count;
    }
    
    // Mettre à jour les graphiques
    updateCharts();
}

// Mettre à jour le statut de connexion
function updateStatus(connected) {
    const statusDot = document.querySelector('.status-dot');
    const statusText = document.getElementById('statusText');
    const connectBtn = document.getElementById('connectBtn');
    const disconnectBtn = document.getElementById('disconnectBtn');
    
    if (connected) {
        statusDot.style.background = '#2ecc71';
        statusDot.style.animation = 'none';
        statusText.textContent = 'Connecté';
        connectBtn.disabled = true;
        disconnectBtn.disabled = false;
    } else {
        statusDot.style.background = '#e74c3c';
        statusDot.style.animation = 'pulse 2s infinite';
        statusText.textContent = 'Déconnecté';
        connectBtn.disabled = false;
        disconnectBtn.disabled = true;
    }
}

// Initialiser les graphiques
function initCharts() {
    const tempCtx = document.getElementById('temperatureChart').getContext('2d');
    const humCtx = document.getElementById('humidityChart').getContext('2d');
    
    temperatureChart = new Chart(tempCtx, {
        type: 'line',
        data: {
            labels: [],
            datasets: [{
                label: 'Température (°C)',
                data: [],
                borderColor: '#e74c3c',
                backgroundColor: 'rgba(231, 76, 60, 0.1)',
                borderWidth: 2,
                fill: true,
                tension: 0.4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: true
                }
            },
            scales: {
                y: {
                    beginAtZero: false
                }
            }
        }
    });
    
    humidityChart = new Chart(humCtx, {
        type: 'line',
        data: {
            labels: [],
            datasets: [{
                label: 'Humidité (%)',
                data: [],
                borderColor: '#3498db',
                backgroundColor: 'rgba(52, 152, 219, 0.1)',
                borderWidth: 2,
                fill: true,
                tension: 0.4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: true
                }
            },
            scales: {
                y: {
                    beginAtZero: false,
                    max: 100
                }
            }
        }
    });
}

// Mettre à jour les graphiques
function updateCharts() {
    if (tempHistory.length > 0) {
        const labels = Array.from({length: tempHistory.length}, (_, i) => i + 1);
        
        temperatureChart.data.labels = labels;
        temperatureChart.data.datasets[0].data = tempHistory;
        temperatureChart.update();
        
        humidityChart.data.labels = labels;
        humidityChart.data.datasets[0].data = humHistory;
        humidityChart.update();
    }
}

// Ajouter à l'historique
function addToHistory(type, value) {
    if (type === 'temperature') {
        tempHistory.push(value);
        if (tempHistory.length > maxHistoryLength) {
            tempHistory.shift();
        }
    } else if (type === 'humidity') {
        humHistory.push(value);
        if (humHistory.length > maxHistoryLength) {
            humHistory.shift();
        }
    }
}

// Mettre à jour la tendance
function updateTrend(type, currentValue) {
    const trendElement = type === 'temperature' ? 
        document.getElementById('tempTrend') : 
        document.getElementById('humTrend');
    
    const history = type === 'temperature' ? tempHistory : humHistory;
    
    if (history.length >= 2) {
        const previousValue = history[history.length - 2];
        const diff = currentValue - previousValue;
        
        let icon, text;
        if (diff > 0.5) {
            icon = 'fas fa-arrow-up';
            text = 'En hausse';
        } else if (diff < -0.5) {
            icon = 'fas fa-arrow-down';
            text = 'En baisse';
        } else {
            icon = 'fas fa-arrow-right';
            text = 'Stable';
        }
        
        trendElement.innerHTML = `<i class="${icon}"></i> ${text}`;
    }
}

// Mettre à jour la couleur de la température
function updateTemperatureColor(temp) {
    const tempCard = document.querySelector('.temperature-card');
    let color;
    
    if (temp < 10) color = '#3498db';      // Froid
    else if (temp < 25) color = '#2ecc71'; // Normal
    else if (temp < 30) color = '#f39c12'; // Chaud
    else color = '#e74c3c';               // Très chaud
    
    tempCard.style.borderTopColor = color;
    document.querySelector('.temperature-card .card-header i').style.color = color;
}

// Mettre à jour les barres de signal
function updateSignalBars(signalStr) {
    const bars = document.querySelectorAll('.signal-bars .bar');
    let signalValue = parseInt(signalStr.replace('dBm', ''));
    
    // Convertir en qualité 0-5 (plus la valeur est proche de 0, meilleur est le signal)
    let quality = 5;
    if (signalValue <= -90) quality = 1;
    else if (signalValue <= -80) quality = 2;
    else if (signalValue <= -70) quality = 3;
    else if (signalValue <= -60) quality = 4;
    
    bars.forEach((bar, index) => {
        if (index < quality) {
            bar.style.background = index < 2 ? '#e74c3c' : 
                                   index < 4 ? '#f39c12' : '#2ecc71';
            bar.style.height = `${(index + 1) * 20}%`;
        } else {
            bar.style.background = '#ddd';
            bar.style.height = '10%';
        }
    });
}

// Mode simulation
function toggleSimulation() {
    isSimulating = !isSimulating;
    const btn = document.getElementById('simulateBtn');
    
    if (isSimulating) {
        btn.innerHTML = '<i class="fas fa-stop"></i> Arrêter simulation';
        btn.classList.remove('btn-warning');
        btn.classList.add('btn-danger');
        addLog('Mode simulation activé');
        simulateData();
        simulationInterval = setInterval(simulateData, 3000);
    } else {
        btn.innerHTML = '<i class="fas fa-vial"></i> Mode simulation';
        btn.classList.remove('btn-danger');
        btn.classList.add('btn-warning');
        addLog('Mode simulation désactivé');
        clearInterval(simulationInterval);
    }
}

// Simuler des données
function simulateData() {
    if (!isSimulating) return;
    
    const simulatedData = {
        temperature: (Math.random() * 15 + 15).toFixed(1), // 15-30°C
        humidity: (Math.random() * 30 + 40).toFixed(0),    // 40-70%
        battery: (Math.random() * 0.5 + 3.0).toFixed(2),   // 3.0-3.5V
        signal_strength: `-${Math.floor(Math.random() * 30 + 50)}dBm`,
        last_update: new Date().toLocaleTimeString(),
        message_count: parseInt(document.getElementById('messageCount').textContent) + 1
    };
    
    updateUI(simulatedData);
    addLog(`Simulation: ${simulatedData.temperature}°C, ${simulatedData.humidity}%`);
}

// Ajouter un message au log
function addLog(message) {
    const logContent = document.getElementById('dataLog');
    const time = new Date().toLocaleTimeString();
    
    const logEntry = document.createElement('div');
    logEntry.className = 'log-entry';
    logEntry.innerHTML = `
        <span class="log-time">[${time}]</span>
        <span class="log-message">${message}</span>
    `;
    
    logContent.appendChild(logEntry);
    logContent.scrollTop = logContent.scrollHeight;
}

// Effacer le log
function clearLog() {
    const logContent = document.getElementById('dataLog');
    logContent.innerHTML = `
        <div class="log-entry">
            <span class="log-time">[${new Date().toLocaleTimeString()}]</span>
            <span class="log-message">Log effacé</span>
        </div>
    `;
}

// Mettre à jour l'heure actuelle
function updateCurrentTime() {
    const now = new Date();
    const timeString = now.toLocaleTimeString();
    const dateString = now.toLocaleDateString('fr-FR', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric'
    });
    
    document.getElementById('currentTime').textContent = 
        `${dateString} - ${timeString}`;
}