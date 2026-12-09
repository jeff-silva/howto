# Laboratório SmartHome (Docker)

Ambiente local para testar **Home Assistant**, **MQTT (Mosquitto)**, **dispositivos Zigbee simulados** e **câmera RTSP simulada** sem precisar de hardware físico.

## Serviços

- **Home Assistant:** `http://localhost:8123`
- **Painel Simulador (Zigbee + Câmera):** `http://localhost:8090`
- **Broker MQTT (Mosquitto):** `localhost:1883`
- **Câmera RTSP simulada:** `rtsp://localhost:8554/portao`

## Como iniciar

```bash
cd smarthome
npm run dev
```

## Primeiros passos no Home Assistant

1. Acesse `http://localhost:8123` e crie seu usuário inicial do laboratório.
2. Vá em **Configurações → Dispositivos e Serviços → Adicionar Integração → MQTT**:
   - **Broker:** `mosquitto`
   - **Porta:** `1883`
3. Os 4 dispositivos simulados (**Sensor Portão**, **Movimento Câmera Portão**, **Sirene Portão**, **Luz Garagem**) vão aparecer automaticamente.
4. Abra `http://localhost:8090` para simular aberturas/movimentos e veja tudo refletir em tempo real no Home Assistant!
