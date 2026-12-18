"""DenseNet-121 screening and Grad-CAM++ generation for Triax."""

from pathlib import Path
from threading import Lock

import cv2
import numpy as np
import torch
import torchvision
import torchxrayvision as xrv
from PIL import Image
from pytorch_grad_cam import GradCAMPlusPlus
from pytorch_grad_cam.utils.model_targets import ClassifierOutputTarget

from ml.scoring import FINDING_POLICIES, score_predictions


MODEL_WEIGHTS = "densenet121-res224-all"

_MODEL = None
_CAM_GENERATOR = None
_INFERENCE_LOCK = Lock()


def _get_model():
    """Load the model once and reuse it."""

    global _MODEL, _CAM_GENERATOR

    if _MODEL is None:
        model = xrv.models.DenseNet(weights=MODEL_WEIGHTS)
        model = model.to("cpu")
        model.eval()

        _MODEL = model
        _CAM_GENERATOR = GradCAMPlusPlus(
            model=model,
            target_layers=[model.features[-1]],
        )

    return _MODEL, _CAM_GENERATOR


def _load_xray(image_path: str):
    """Load and preprocess PNG, JPEG or DICOM."""

    path = Path(image_path)

    if not path.exists():
        raise FileNotFoundError(f"X-ray not found: {image_path}")

    valid_extensions = {".png", ".jpg", ".jpeg", ".dcm", ".dicom"}

    if path.suffix.lower() not in valid_extensions:
        raise ValueError("Only PNG, JPEG and DICOM files are supported.")

    try:
        image = xrv.utils.load_image(str(path))
    except Exception as error:
        raise ValueError(f"Unable to read X-ray: {error}") from error

    if image.ndim != 3 or image.shape[0] != 1:
        raise ValueError(
            f"Expected one grayscale X-ray, received {image.shape}"
        )

    original_shape = (int(image.shape[1]), int(image.shape[2]))

    transform = torchvision.transforms.Compose([
        xrv.datasets.XRayCenterCrop(),
        xrv.datasets.XRayResizer(224),
    ])

    processed = transform(image)
    input_tensor = torch.from_numpy(processed).float().unsqueeze(0)

    return input_tensor, original_shape


def _save_blank_heatmap(
    original_shape: tuple[int, int],
    output_path: str,
):
    height, width = original_shape
    overlay = np.zeros((height, width, 4), dtype=np.uint8)

    destination = Path(output_path)
    destination.parent.mkdir(parents=True, exist_ok=True)

    Image.fromarray(overlay).save(destination)


def _save_heatmap(
    cam_map: np.ndarray,
    original_shape: tuple[int, int],
    output_path: str,
):
    """Save a transparent Grad-CAM++ PNG."""

    destination = Path(output_path)

    if destination.suffix.lower() != ".png":
        raise ValueError("Heatmap path must end with .png")

    height, width = original_shape
    crop_size = min(height, width)

    resized_cam = cv2.resize(
        cam_map,
        (crop_size, crop_size),
        interpolation=cv2.INTER_CUBIC,
    )
    resized_cam = np.clip(resized_cam, 0.0, 1.0)

    colour = cv2.applyColorMap(
        np.uint8(resized_cam * 255),
        cv2.COLORMAP_JET,
    )
    colour = cv2.cvtColor(colour, cv2.COLOR_BGR2RGB)

    alpha = np.uint8(
        np.clip((resized_cam - 0.15) / 0.85, 0.0, 1.0) * 190
    )

    rgba_crop = np.dstack((colour, alpha))
    full_overlay = np.zeros((height, width, 4), dtype=np.uint8)

    y_start = (height - crop_size) // 2
    x_start = (width - crop_size) // 2

    full_overlay[
        y_start:y_start + crop_size,
        x_start:x_start + crop_size,
    ] = rgba_crop

    destination.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(full_overlay).save(destination)


def screen_xray(
    image_path: str,
    heatmap_output_path: str,
) -> dict:
    """Screen one X-ray and return the backend contract."""

    input_tensor, original_shape = _load_xray(image_path)

    with _INFERENCE_LOCK:
        model, cam_generator = _get_model()

        with torch.no_grad():
            outputs = model(input_tensor)[0]

        model_scores = {
            finding: float(outputs[index].item())
            for index, finding in enumerate(model.pathologies)
        }

        priority_scores = {
            finding: model_scores.get(finding, 0.0)
            for finding in FINDING_POLICIES
        }

        result = score_predictions(priority_scores)

        all_findings = [
            {
                "finding": finding,
                "confidence": round(score, 4),
            }
            for finding, score in sorted(
                model_scores.items(),
                key=lambda item: item[1],
                reverse=True,
            )
        ]

        if result["top_finding"] == "No prioritized finding":
            _save_blank_heatmap(
                original_shape,
                heatmap_output_path,
            )
        else:
            target_index = model.pathologies.index(
                result["top_finding"]
            )

            cam_map = cam_generator(
                input_tensor=input_tensor,
                targets=[ClassifierOutputTarget(target_index)],
            )[0]

            _save_heatmap(
                cam_map,
                original_shape,
                heatmap_output_path,
            )

    return {
        "top_finding": result["top_finding"],
        "confidence": result["confidence"],
        "all_findings": all_findings,
        "urgency_score": result["urgency_score"],
        "priority_tier": result["priority_tier"],
        "ai_summary": result["ai_summary"],
        "heatmap_path": heatmap_output_path,
    }