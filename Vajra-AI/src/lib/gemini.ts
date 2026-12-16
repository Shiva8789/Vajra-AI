export async function generateImage(
  prompt: string,
  referenceImage?: string,
  referenceImageType?: string,
): Promise<string> {
  if (!prompt.trim()) throw new Error("Please enter an image description.");

  const blockedTerms = ["porn", "pornography", "sexual", "sexually explicit", "nude", "nudity", "naked", "erotic", "explicit sexual content", "adult sexual content"];
  if (blockedTerms.some((term) => prompt.toLowerCase().includes(term))) {
    throw new Error("This image request cannot be generated.");
  }

  const enhancedPrompt = `
Create the image according to the user's instructions.

USER REQUEST:
${prompt}

${referenceImage ? "A user-provided reference image is attached. Use it as the primary visual reference and follow the requested transformation." : ""}

Follow the requested subject, scene, style, composition, lighting, and purpose. Do not add unrelated objects or text. Use realistic photography only when realism is requested.
`;

  const workerUrl = import.meta.env.VITE_IMAGE_WORKER_URL || "https://vedant-image-worker.shivac917067.workers.dev/generate-image";
  const response = await fetch(workerUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      prompt: enhancedPrompt.slice(0, 2048),
      referenceImage: referenceImage || null,
      referenceImageType: referenceImageType || null,
    }),
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || `Image generation failed (${response.status}).`);
  }

  const blob = await response.blob();
  if (!blob.size) throw new Error("Image service returned an empty image.");
  return URL.createObjectURL(blob);
}
