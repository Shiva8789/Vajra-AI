const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });
}

/* =====================================================
   DATA URL → BLOB
===================================================== */

function dataUrlToBlob(dataUrl) {
  if (typeof dataUrl !== "string") {
    return null;
  }

  const match = dataUrl.match(
    /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/
  );

  if (!match) {
    return null;
  }

  const contentType = match[1];
  const base64 = match[2];

  try {
    const binaryString = atob(base64);

    const bytes = Uint8Array.from(
      binaryString,
      (char) => char.charCodeAt(0)
    );

    return new Blob([bytes], {
      type: contentType,
    });
  } catch (error) {
    console.error("Image conversion error:", error);
    return null;
  }
}

/* =====================================================
   WORKER
===================================================== */

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    /* -----------------------------
       CORS
    ----------------------------- */

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: corsHeaders,
      });
    }

    /* -----------------------------
       HEALTH CHECK
    ----------------------------- */

    if (
      request.method === "GET" &&
      url.pathname === "/"
    ) {
      return jsonResponse({
        success: true,
        service: "Vajra AI Image Worker",
        ai: !!env.AI,
      });
    }

    /* -----------------------------
       IMAGE GENERATION
    ----------------------------- */

    if (
      request.method === "POST" &&
      url.pathname === "/generate-image"
    ) {
      try {
        const body = await request.json();

        const prompt =
          typeof body?.prompt === "string"
            ? body.prompt.trim()
            : "";

        const referenceImage =
          typeof body?.referenceImage === "string"
            ? body.referenceImage
            : null;

        if (!prompt) {
          return jsonResponse(
            {
              success: false,
              error: "Prompt is required.",
            },
            400
          );
        }

        if (!env.AI) {
          return jsonResponse(
            {
              success: false,
              error: "Workers AI binding is missing.",
            },
            500
          );
        }

        /* =================================================
           PROMPT
        ================================================= */

        const optimizedPrompt = `
Create the image according to the user's instructions.

USER INSTRUCTIONS:
${prompt}

IMAGE REQUIREMENTS:
- Follow the requested subject accurately.
- Follow the requested scene, composition, style, lighting, and purpose.
- Do not replace the requested subject with an unrelated subject.
- Do not add major unrelated people or objects.
- Preserve important visual relationships from the user's request.
- Follow spatial instructions such as left, right, foreground,
  background, behind, beside, and in front.
- Use realistic photography when a realistic photograph is requested.
- Use natural lighting, realistic shadows, realistic textures,
  accurate proportions, and natural colors when realism is requested.
- If the user requests a cartoon, animation, illustration, poster,
  banner, greeting design, advertisement, or another artistic format,
  follow that requested format.
- If the user explicitly requests text, reproduce the requested text
  as accurately as the model allows.
- Do not invent unrelated text.

${
  referenceImage
    ? `
REFERENCE IMAGE:
A user-provided reference image is attached.

Use the attached image as the primary visual reference.

If the user asks to transform the person or subject in the image,
preserve the relevant identity, appearance, pose, and important
visual characteristics while applying the requested transformation.

If the user asks for a new environment or scene, keep the relevant
subject from the reference image and place it into the requested scene.

If the user asks for an AI version, cartoon version, animated version,
poster, banner, greeting design, or another transformation, perform
that transformation according to the user's instructions.
`
    : ""
}

Generate the requested image now.
`;

        console.log(
          "Generating image. Reference image:",
          !!referenceImage
        );

        /* =================================================
           CREATE MULTIPART FORM
        ================================================= */

        const form = new FormData();

        form.append(
          "prompt",
          optimizedPrompt
        );

        form.append(
          "width",
          "1024"
        );

        form.append(
          "height",
          "1024"
        );

        /* =================================================
           ADD REFERENCE IMAGE
        ================================================= */

        if (referenceImage) {
          const imageBlob =
            dataUrlToBlob(referenceImage);

          if (!imageBlob) {
            return jsonResponse(
              {
                success: false,
                error:
                  "Invalid reference image. Please upload the image again.",
              },
              400
            );
          }

          /*
           * Cloudflare FLUX.2 expects:
           * input_image_0
           */

          form.append(
            "input_image_0",
            imageBlob,
            "reference-image"
          );

          console.log(
            "Reference image attached:",
            imageBlob.type,
            imageBlob.size
          );
        }

        /* =================================================
           SERIALIZE FORM DATA
        ================================================= */

        const formResponse =
          new Response(form);

        const formStream =
          formResponse.body;

        const formContentType =
          formResponse.headers.get(
            "content-type"
          );

        /* =================================================
           RUN FLUX.2 KLEIN
        ================================================= */

        const result = await env.AI.run(
          "@cf/black-forest-labs/flux-2-klein-4b",
          {
            multipart: {
              body: formStream,
              contentType: formContentType,
            },
          }
        );

        console.log(
          "Workers AI result type:",
          typeof result
        );

        /* =================================================
           IMAGE RESPONSE
        ================================================= */

        if (result?.image) {
          const binaryString =
            atob(result.image);

          const imageBytes =
            Uint8Array.from(
              binaryString,
              (char) => char.charCodeAt(0)
            );

          console.log(
            "Image bytes:",
            imageBytes.length
          );

          return new Response(
            imageBytes,
            {
              status: 200,
              headers: {
                ...corsHeaders,
                "Content-Type":
                  "image/jpeg",
                "Cache-Control":
                  "no-store",
              },
            }
          );
        }

        /* =================================================
           DEBUG RESPONSE
        ================================================= */

        let debugResult;

        try {
          debugResult =
            JSON.parse(
              JSON.stringify(result)
            );
        } catch {
          debugResult = String(result);
        }

        return jsonResponse(
          {
            success: false,
            error:
              "Workers AI did not return image data.",
            resultType: typeof result,
            result: debugResult,
          },
          500
        );

      } catch (error) {
        console.error(
          "IMAGE GENERATION ERROR:",
          error
        );

        return jsonResponse(
          {
            success: false,
            error:
              error instanceof Error
                ? error.message
                : String(error),
          },
          500
        );
      }
    }

    /* -----------------------------
       NOT FOUND
    ----------------------------- */

    return jsonResponse(
      {
        success: false,
        error: "Not Found",
      },
      404
    );
  },
};