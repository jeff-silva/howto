import sys
import cv2


def main() -> None:
    cap = cv2.VideoCapture(0)

    if not cap.isOpened():
        print("Erro: não foi possível abrir a webcam (/dev/video0).", file=sys.stderr)
        sys.exit(1)

    print("Webcam aberta! Pressione 'q' ou 'ESC' na janela para sair.")

    try:
        while True:
            ret, frame = cap.read()
            if not ret:
                print("Erro: falha ao capturar frame da webcam.", file=sys.stderr)
                break

            cv2.imshow("Webcam - OpenCV", frame)

            key = cv2.waitKey(1) & 0xFF
            if key in (ord("q"), 27):
                break
    finally:
        cap.release()
        cv2.destroyAllWindows()


if __name__ == "__main__":
    main()
