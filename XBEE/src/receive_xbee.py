import serial
import time
from datetime import datetime
import csv

# Configuration
PORT = 'COM5'  # Windows - Modifiez selon votre port
# PORT = '/dev/ttyUSB0'  # Linux
# PORT = '/dev/tty.usbserial-*'  # Mac
BAUDRATE = 9600

def main():
    print("Recepteur XBee 900HP - En attente de donnees...")
    print("Appuyez sur Ctrl+C pour quitter\n")
    
    try:
        # Ouvrir port série
        ser = serial.Serial(PORT, BAUDRATE, timeout=1)
        print(f"Connecté à {PORT} à {BAUDRATE} bauds")
        
        # Créer fichier CSV
        with open('temperatures.csv', 'a', newline='', encoding='utf-8') as f:
            writer = csv.writer(f)
            # Écrire entête si fichier vide
            if f.tell() == 0:
                writer.writerow(['Date', 'Heure', 'Temperature', 'Humidite'])
            
            while True:
                # Lire une ligne
                if ser.in_waiting > 0:
                    try:
                        line = ser.readline().decode('utf-8').strip()
                        if line:
                            # Obtenir date et heure actuelles
                            now = datetime.now()
                            date_str = now.strftime("%Y-%m-%d")
                            time_str = now.strftime("%H:%M:%S")
                            
                            # Afficher
                            print(f"[{time_str}] {line}")
                            
                            # Parser et sauvegarder
                            if "Station1:" in line and "C:" in line:
                                try:
                                    # Ex: "Station1:22.5C:45%"
                                    parts = line.split(":")
                                    if len(parts) >= 3:
                                        temp_str = parts[1].replace("C", "")
                                        hum_str = parts[2].replace("%", "")
                                        
                                        temp = float(temp_str)
                                        hum = float(hum_str)
                                        
                                        # Sauvegarder dans CSV
                                        writer.writerow([date_str, time_str, temp, hum])
                                        f.flush()  # Forcer l'écriture
                                except ValueError as e:
                                    print(f"Erreur parsing: {e}")
                    
                    except UnicodeDecodeError:
                        print("Erreur decodage - donnees binaires recues")
                
                time.sleep(0.1)  # Petite pause
                    
    except serial.SerialException as e:
        print(f"ERREUR: Impossible d'ouvrir le port {PORT}")
        print(f"Detail: {e}")
        print("\nVérifiez:")
        print("1. Le XBee est-il branché?")
        print("2. Le bon port COM?")
        print("3. Un autre programme utilise-t-il le port?")
        
    except KeyboardInterrupt:
        print("\n\nReception terminee.")
        if 'ser' in locals() and ser.is_open:
            ser.close()
            print("Port serie ferme.")

if __name__ == "__main__":
    main()