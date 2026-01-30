# Fichier web_dashboard.py
from flask import Flask, render_template_string
import threading
from datetime import datetime

app = Flask(__name__)
latest_data = {"temp": "N/A", "hum": "N/A", "time": "N/A"}

HTML_TEMPLATE = """
<!DOCTYPE html>
<html>
<head>
    <title>Station Météo XBee</title>
    <meta http-equiv="refresh" content="5">
    <style>
        body { font-family: Arial; text-align: center; padding: 50px; }
        .data { font-size: 48px; margin: 20px; }
        .temp { color: #e74c3c; }
        .hum { color: #3498db; }
        .time { color: #7f8c8d; font-size: 18px; }
    </style>
</head>
<body>
    <h1>📡 Station Météo XBee 900HP</h1>
    <div class="data temp">🌡️ {{ temp }} °C</div>
    <div class="data hum">💧 {{ hum }} %</div>
    <div class="time">🕒 {{ time }}</div>
</body>
</html>
"""

@app.route('/')
def index():
    return render_template_string(HTML_TEMPLATE, 
                                 temp=latest_data["temp"],
                                 hum=latest_data["hum"],
                                 time=latest_data["time"])

def update_data(temp, hum):
    latest_data["temp"] = temp
    latest_data["hum"] = hum
    latest_data["time"] = datetime.now().strftime("%H:%M:%S")

# Lancer avec: python web_dashboard.py