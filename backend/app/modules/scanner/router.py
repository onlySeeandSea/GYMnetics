from dataclasses import asdict

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile

from app.modules.scanner.service import FoodRecognizer, get_recognizer

router = APIRouter(prefix="/scanner", tags=["scanner"])
MAX_BYTES = 15 * 1024 * 1024


@router.post("/recognize", summary="Identify candidate foods in a photo (no model connected yet)")
async def recognize(image: UploadFile = File(...), recognizer: FoodRecognizer = Depends(get_recognizer)):
    if not (image.content_type or "").startswith("image/"):
        raise HTTPException(415, "Upload an image file.")
    data = await image.read()
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "Image is larger than 15 MB.")
    # The image is processed in memory and not stored.
    return asdict(recognizer.recognize(data, image.content_type or ""))
