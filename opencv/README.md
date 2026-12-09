# OpenCV com Docker + Docker Compose

Estrutura base para projetos com **Python + OpenCV** usando Docker e Docker Compose.

## Estrutura

```text
opencv/
├── app/
│   └── main.py          # Código-fonte montado em /app
├── data/                # Imagens/vídeos de entrada e saída (montado em /data)
├── Dockerfile
├── compose.yml
├── requirements.txt
└── .dockerignore
```

## Como usar

1. **Build e execução padrão** (roda `app/main.py` e gera `data/test_output.png`):
   ```bash
   docker compose up --build
   ```

2. **Executar um script específico:**
   ```bash
   docker compose run --rm opencv python seu_script.py
   ```

3. **Abrir um shell interativo no container:**
   ```bash
   docker compose run --rm opencv bash
   ```

## Recursos opcionais no `compose.yml`

- **Interface gráfica (`cv2.imshow`) no Linux (X11):**
  1. Libere o acesso local ao X11 no host: `xhost +local:docker`
  2. Descomente `DISPLAY=${DISPLAY}` e `/tmp/.X11-unix:/tmp/.X11-unix:rw` no `compose.yml`.
- **Webcam (`/dev/video0`):**
  Descomente a seção `devices` no `compose.yml`.
- **Modo daemon (container sempre ligado):**
  Descomente `command: tail -f /dev/null` e use `docker compose exec opencv python main.py`.
