export type StructuredImagePrompt = {
  originalPrompt: string;
  subject: string;
  environment: string;
  composition: string;
  lighting: string;
  style: string;
  camera: string;
  colors: string;
  details: string;
  finalPrompt: string;
};

export function createStructuredImagePrompt(
  prompt: string
): StructuredImagePrompt {
  const originalPrompt = prompt.trim();

  if (!originalPrompt) {
    return {
      originalPrompt: "",
      subject: "",
      environment: "",
      composition: "",
      lighting: "",
      style: "",
      camera: "",
      colors: "",
      details: "",
      finalPrompt: "",
    };
  }

  /*
   * IMPORTANT:
   * This first version does NOT call another AI API.
   * It only structures the user's existing prompt.
   *
   * This keeps the existing image-generation system safe
   * and avoids adding another API dependency.
   */

  const subject = originalPrompt;

  const environment = "Use the environment described by the user.";

  const composition =
    "Create a clear, well-composed image with the main subject properly framed.";

  const lighting =
    "Use lighting appropriate to the requested scene and subject.";

  const style =
    "Follow the visual style explicitly requested by the user.";

  const camera =
    "Use a natural, high-quality camera perspective appropriate for the scene.";

  const colors =
    "Preserve the colors requested by the user and maintain natural color balance.";

  const details =
    "Preserve important objects, facial features, textures, proportions, and scene details described by the user.";

  const finalPrompt = `
Original user request:
${originalPrompt}

Image generation instructions:

Subject:
${subject}

Environment:
${environment}

Composition:
${composition}

Lighting:
${lighting}

Style:
${style}

Camera:
${camera}

Colors:
${colors}

Details:
${details}

Generate the image according to the original user request.
Do not add unrelated objects or change the user's intended subject.
`;

  return {
    originalPrompt,
    subject,
    environment,
    composition,
    lighting,
    style,
    camera,
    colors,
    details,
    finalPrompt: finalPrompt.trim(),
  };
}