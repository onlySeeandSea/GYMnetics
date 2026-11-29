/**
 * Food recognition service interface.
 *
 * Computer vision (what food is in the image) is kept separate from nutrition (what that food
 * contains). A recognizer only returns candidate food IDs with confidence; nutrient values always
 * come from food records in the nutrition service.
 *
 * STATUS: No recognition model is connected. `NoModelRecognizer` returns zero candidates and says
 * so — the UI then asks the user to identify foods manually. To plug in a real model, implement
 * `FoodRecognizer` (e.g. backend /api/scanner/recognize running a PyTorch classifier).
 */

export interface RecognitionCandidate {
  foodId: string
  label: string
  confidence: number // 0–1
  estimatedGrams?: number
}

export interface RecognitionResult {
  modelName: string | null
  modelConnected: boolean
  candidates: RecognitionCandidate[]
  message: string
}

export interface FoodRecognizer {
  recognize(image: Blob): Promise<RecognitionResult>
}

export class NoModelRecognizer implements FoodRecognizer {
  async recognize(_image: Blob): Promise<RecognitionResult> {
    void _image
    return {
      modelName: null,
      modelConnected: false,
      candidates: [],
      message: 'No food recognition model is connected yet. Identify the foods in your photo manually below.',
    }
  }
}

/** Calls the backend scanner endpoint; falls back to NoModelRecognizer if the backend is offline. */
export class BackendRecognizer implements FoodRecognizer {
  private baseUrl: string
  constructor(baseUrl = '/api') {
    this.baseUrl = baseUrl
  }
  async recognize(image: Blob): Promise<RecognitionResult> {
    try {
      const body = new FormData()
      body.append('image', image)
      const res = await fetch(`${this.baseUrl}/scanner/recognize`, { method: 'POST', body })
      if (!res.ok) throw new Error(String(res.status))
      const j = await res.json()
      return { modelName: j.model_name, modelConnected: j.model_connected, candidates: j.candidates ?? [], message: j.message }
    } catch {
      return new NoModelRecognizer().recognize(image)
    }
  }
}

export const recognizer: FoodRecognizer = new BackendRecognizer()
