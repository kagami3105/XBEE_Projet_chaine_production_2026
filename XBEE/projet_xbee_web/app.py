from flask import Flask, render_template, jsonify
from flask_socketio import SocketIO, emit
import serial
import serial.tools.list_ports
import threading
import time
from datetime import datetime
import json
import re

# Configuration
app = Flask(__name__)
app.config['SECRET_KEY'] = 'xbee_secret_key_2024'
socketio = SocketIO(app, cors_allowed_origins="*", async_mode='eventlet')

# Variables globales
serial_port = None
serial_thread = None
latest_data = {
    'temperature': '--',
    'humidity': '--',
    'battery': '--',
    'last_update': 'En attente...',
    'signal_strength': '--',
    'status': 'Déconnecté',
    'message_count': 0,
    'connected': False
}

# Liste des ports disponibles
def get_serial_ports():
    ports = serial.tools.list_ports.comports()
    return [{'port': port.device, 'desc': port.description} for port in ports]

# Fonction pour parser les données XBee
def parse_xbee_data(line):
    """
    Parse différents formats de données XBee
    Formats supportés:
    1. "Station1:22.5C:45%"
    2. "T:22.5,H:45,B:3.8,ID:ESP32"
    3. "TEMP:22.5"
    4. JSON: {"temp": 22.5, "hum": 45}
    """
    data = {}
    line = line.strip()
    
    try:
        # Format 1: Station1:22.5C:45%
        if "Station1:" in line:
            parts = line.split(":")
            if len(parts) >= 3:
                temp_str = parts[1].replace("C", "")
                hum_str = parts[2].replace("%", "")
                data['temperature'] = float(temp_str)
                data['humidity'] = float(hum_str)
        
        # Format 2: T:22.5,H:45,B:3.8,ID:ESP32
        elif line.startswith("T:"):
            # Extraction des valeurs avec regex
            temp_match = re.search(r'T:([\d\.]+)', line)
            hum_match = re.search(r'H:([\d\.]+)', line)
            batt_match = re.search(r'B:([\d\.]+)', line)
            
            if temp_match:
                data['temperature'] = float(temp_match.group(1))
            if hum_match:
                data['humidity'] = float(hum_match.group(1))
            if batt_match:
                data['battery'] = float(batt_match.group(1))
        
        # Format 3: TEMP:22.5
        elif line.startswith("TEMP:"):
            temp_str = line.replace("TEMP:", "")
            data['temperature'] = float(temp_str)
        
        # Format 4: JSON
        elif line.startswith("{"):
            json_data = json.loads(line)
            data.update(json_data)
        
        # Format générique: recherche de nombres
        else:
            numbers = re.findall(r'[\d\.]+', line)
            if len(numbers) >= 2:
                data['temperature'] = float(numbers[0])
                data['humidity'] = float(numbers[1])
    
    except Exception as e:
        print(f"Erreur parsing: {e}")
    
    return data

# Thread pour lire le port série
def serial_reader():
    global serial_port, latest_data
    
    while serial_port and serial_port.is_open:
        try:
            if serial_port.in_waiting > 0:
                # Lire une ligne
                line = serial_port.readline().decode('utf-8', errors='ignore').strip()
                
                if line:
                    print(f"Données brutes reçues: {line}")
                    
                    # Parser les données
                    parsed_data = parse_xbee_data(line)
                    
                    # Mettre à jour les données
                    if parsed_data:
                        latest_data.update(parsed_data)
                        latest_data['last_update'] = datetime.now().strftime("%H:%M:%S")
                        latest_data['message_count'] += 1
                        latest_data['connected'] = True
                        
                        # Envoyer aux clients WebSocket
                        socketio.emit('new_data', latest_data)
                        print(f"Données envoyées aux clients: {latest_data}")
        
        except Exception as e:
            print(f"Erreur lecture série: {e}")
            time.sleep(1)
    
    time.sleep(0.1)

# Routes Flask
@app.route('/')
def index():
    """Page principale"""
    return render_template('index.html')

@app.route('/api/data')
def get_data():
    """API pour récupérer les données"""
    return jsonify(latest_data)

@app.route('/api/ports')
def get_ports():
    """API pour lister les ports série disponibles"""
    ports = get_serial_ports()
    return jsonify(ports)

@app.route('/api/connect/<port_name>')
def connect_serial(port_name):
    """API pour connecter au port série"""
    global serial_port, serial_thread
    
    try:
        # Fermer la connexion existante
        if serial_port and serial_port.is_open:
            serial_port.close()
        
        # Ouvrir la nouvelle connexion
        serial_port = serial.Serial(
            port=port_name,
            baudrate=9600,
            timeout=1,
            write_timeout=1
        )
        
        # Démarrer le thread de lecture
        if not serial_thread or not serial_thread.is_alive():
            serial_thread = threading.Thread(target=serial_reader, daemon=True)
            serial_thread.start()
        
        latest_data['status'] = f'Connecté à {port_name}'
        latest_data['connected'] = True
        
        return jsonify({'success': True, 'message': f'Connecté à {port_name}'})
    
    except Exception as e:
        return jsonify({'success': False, 'message': str(e)}), 500

@app.route('/api/disconnect')
def disconnect_serial():
    """API pour déconnecter le port série"""
    global serial_port
    
    if serial_port and serial_port.is_open:
        serial_port.close()
    
    latest_data['status'] = 'Déconnecté'
    latest_data['connected'] = False
    
    return jsonify({'success': True, 'message': 'Déconnecté'})

# Événements SocketIO
@socketio.on('connect')
def handle_connect():
    print('Client WebSocket connecté')
    emit('connection_status', {'connected': latest_data['connected']})

@socketio.on('disconnect')
def handle_disconnect():
    print('Client WebSocket déconnecté')

# Point d'entrée
if __name__ == '__main__':
    print("""
    ============================================
    🌡️  Station Météo XBee - Interface Web
    ============================================
    
    Instructions:
    1. Ouvrez votre navigateur à: http://localhost:5000
    2. Sélectionnez le port COM de votre XBee
    3. Cliquez sur "Se connecter"
    4. Les données apparaîtront automatiquement
    
    """)
    
    socketio.run(app, host='0.0.0.0', port=5000, debug=True, allow_unsafe_werkzeug=True)