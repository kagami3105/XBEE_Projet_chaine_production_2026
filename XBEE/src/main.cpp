#include <Arduino.h>
#include <DHT.h>

// ======================
// Configuration DHT22
// ======================
#define DHTPIN 4
#define DHTTYPE DHT11
DHT dht(DHTPIN, DHTTYPE);

// ======================
// Configuration XBee (UART2)
// ======================
HardwareSerial SerialXBee(2);

// ======================
// Prototypes (IMPORTANT pour PlatformIO)
// ======================
void sendDataViaXBee();
void receiveDataFromXBee();
void processCommand(const String& command);

// ======================
// Variables
// ======================
float temperature = NAN, humidity = NAN;
unsigned long lastSendTime = 0;
const unsigned long sendInterval = 10000; // 10 secondes

void setup() {
  // USB Serial (debug)
  Serial.begin(9600);
  delay(300);

  // XBee UART2 : RX=16, TX=17
  SerialXBee.begin(9600, SERIAL_8N1, 16, 17);

  // DHT22
  dht.begin();

  Serial.println("Systeme de surveillance temperature avec XBee 900HP");
  Serial.println("Initialisation terminee");
  delay(1000);
}

void loop() {
  // Lecture capteur
  temperature = dht.readTemperature();
  humidity = dht.readHumidity();

  if (isnan(temperature) || isnan(humidity)) {
    Serial.println("Erreur lecture DHT22");
    delay(2000);
    return;
  }

  // Affichage debug
  Serial.print("Temperature: ");
  Serial.print(temperature, 1);
  Serial.print("°C | Humidite: ");
  Serial.print(humidity, 0);
  Serial.println("%");

  // Envoi périodique
  if (millis() - lastSendTime >= sendInterval) {
    sendDataViaXBee();
    lastSendTime = millis();
  }

  // Réception éventuelle
  receiveDataFromXBee();

  delay(2000);
}

void sendDataViaXBee() {
  // Lecture batterie (si GPIO36 est câblé pour ça, sinon ça donnera une valeur arbitraire)
  float vbat = analogRead(36) * 3.3f / 4095.0f;

  String data = "T:" + String(temperature, 1) +
                ",H:" + String(humidity, 0) +
                ",B:" + String(vbat, 2) +
                ",ID:ESP32";

  SerialXBee.println(data);

  Serial.print("Donnees envoyees: ");
  Serial.println(data);
}

void receiveDataFromXBee() {
  if (SerialXBee.available()) {
    String received = SerialXBee.readStringUntil('\n');
    received.trim();

    if (received.length() > 0) {
      Serial.print("Recu de XBee: ");
      Serial.println(received);
      processCommand(received);
    }
  }
}

void processCommand(const String& command) {
  if (command == "GET_TEMP") {
    String response = "TEMP:" + String(temperature, 1);
    SerialXBee.println(response);
  } else if (command == "GET_STATUS") {
    String response = "OK,T:" + String(temperature, 1) + ",H:" + String(humidity, 0);
    SerialXBee.println(response);
  }
}