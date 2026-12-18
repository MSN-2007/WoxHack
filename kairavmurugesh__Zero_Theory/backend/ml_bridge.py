import asyncio

from ml.inference import screen_xray as run_ml_screening


async def screen_xray(
    image_path: str,
    heatmap_output_path: str
) -> dict:
    """
    Runs Kairav's synchronous ML pipeline in a worker thread
    so FastAPI's event loop remains responsive.
    """
    return await asyncio.to_thread(
        run_ml_screening,
        image_path,
        heatmap_output_path,
    )