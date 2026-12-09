from pathlib import Path
import cv2
import numpy as np


def main() -> None:
    print(f"OpenCV version: {cv2.__version__}")
    print(f"NumPy version:  {np.__version__}")

    output_dir = Path("/data")
    output_dir.mkdir(parents=True, exist_ok=True)

    # Cria uma imagem de teste 640x360 para validar o ambiente
    img = np.zeros((360, 640, 3), dtype=np.uint8)
    img[:] = (30, 30, 30)

    cv2.rectangle(img, (40, 40), (600, 320), (0, 200, 120), 3)
    cv2.putText(
        img,
        f"OpenCV {cv2.__version__} + Docker OK",
        (75, 190),
        cv2.FONT_HERSHEY_SIMPLEX,
        1.0,
        (255, 255, 255),
        2,
        cv2.LINE_AA,
    )

    output_path = output_dir / "test_output.png"
    cv2.imwrite(str(output_path), img)
    print(f"Imagem de teste gerada em: {output_path}")


if __name__ == "__main__":
    main()
