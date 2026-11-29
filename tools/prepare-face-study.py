"""Measure the actual published stills. Run with the buffalo_l model directory as the argument.

Uses InsightFace, ONNX Runtime (CPU), NumPy, Pillow, and OpenCV. The two costume
sheets each contain the same six fictional performers in row-major order.
"""
import argparse
import hashlib
import json
from pathlib import Path

import cv2
import numpy as np
import onnxruntime as ort
from insightface.app.common import Face
from insightface.model_zoo.arcface_onnx import ArcFaceONNX
from insightface.model_zoo.scrfd import SCRFD
from PIL import Image


ROOT = Path(__file__).resolve().parents[1]
DRAMA = ROOT / "drama"


def still_id(source):
    return "s" + hashlib.sha256(source.encode()).hexdigest()[:8]


def stills():
    for source in sorted((DRAMA / "portraits").glob("p[0-9][0-9][0-9].webp")):
        yield still_id(source.stem), source, source.stem
    output = DRAMA / "stills"
    output.mkdir(exist_ok=True)
    for sheet in ("drama-cast", "drama-restyled"):
        with Image.open(ROOT / "images" / (sheet + ".webp")) as image:
            width, height = image.size
            for index in range(6):
                row, col = divmod(index, 3)
                tile = image.crop((col * width // 3, row * height // 2,
                                   (col + 1) * width // 3, (row + 1) * height // 2))
                identity = f"c{index + 1:03d}"
                key = still_id(f"{sheet}/{index}")
                path = output / (key + ".webp")
                tile.save(path, format="WEBP", quality=92, method=6)
                yield key, path, identity


def session(path):
    options = ort.SessionOptions()
    options.intra_op_num_threads = 2
    options.inter_op_num_threads = 1
    return ort.InferenceSession(str(path), sess_options=options, providers=["CPUExecutionProvider"])


def build(model_dir):
    detector_path = model_dir / "det_10g.onnx"
    recognizer_path = model_dir / "w600k_r50.onnx"
    detector = SCRFD(str(detector_path), session=session(detector_path), static_shape_sessions=False)
    recognizer = ArcFaceONNX(str(recognizer_path), session=session(recognizer_path))
    records, vectors = [], []
    for key, path, identity in stills():
        image = cv2.imread(str(path))
        # The gallery contains close-ups. Leave room around the face for detection,
        # then align and encode the original image using the returned landmarks.
        border = image.shape[0] // 2
        padded = cv2.copyMakeBorder(image, border, border, border, border, cv2.BORDER_CONSTANT,
                                    value=(127, 127, 127))
        boxes, points = detector.detect(padded, input_size=(640, 640), det_thresh=0.50)
        if len(boxes) != 1:
            raise ValueError(f"{path.name} has {len(boxes)} detected faces. Expected one.")
        embedding = recognizer.get(image, Face(kps=points[0] - border))
        vectors.append(embedding / np.linalg.norm(embedding))
        records.append(dict(id=key, image="./" + str(path.relative_to(DRAMA)), identity=identity))
    if len({record["id"] for record in records}) != len(records):
        raise ValueError("Still IDs must be unique.")
    # Store just the upper triangle. A score is recovered by dividing the integer by 10000.
    normalized = np.asarray(vectors)
    similarity = normalized @ normalized.T
    scores = np.rint(np.clip(similarity, -1, 1) * 10_000).astype(int)
    result = dict(version=1, model="InsightFace buffalo_l / w600k_r50",
                  metric="cosine", scale=10000, nodes=records,
                  scores=[row[i + 1:].tolist() for i, row in enumerate(scores)])
    (DRAMA / "face-study-v1.json").write_text(json.dumps(result, separators=(",", ":")) + "\n")
    print(f"Measured {len(records)} stills and {len(records) * (len(records) - 1) // 2} pairs.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("model_dir", type=Path)
    build(parser.parse_args().model_dir)
