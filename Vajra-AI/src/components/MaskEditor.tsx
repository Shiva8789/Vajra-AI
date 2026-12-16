import { useEffect, useRef, useState } from "react";

type MaskEditorProps = {
  image: string;
  onSave: (mask: string) => void;
  onCancel: () => void;
};

export default function MaskEditor({
  image,
  onSave,
  onCancel,
}: MaskEditorProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const [brushSize, setBrushSize] = useState(35);

  useEffect(() => {
    const canvas = canvasRef.current;

    if (!canvas) return;

    const context = canvas.getContext("2d");

    if (!context) return;

    const img = new Image();

    img.onload = () => {
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;

      context.clearRect(
        0,
        0,
        canvas.width,
        canvas.height
      );

      context.drawImage(
        img,
        0,
        0,
        canvas.width,
        canvas.height
      );

      context.fillStyle = "rgba(255, 0, 0, 0.45)";
    };

    img.src = image;
  }, [image]);

  const getPosition = (
    event: React.PointerEvent<HTMLCanvasElement>
  ) => {
    const canvas = canvasRef.current;

    if (!canvas) {
      return null;
    }

    const rect = canvas.getBoundingClientRect();

    return {
      x:
        (event.clientX - rect.left) *
        (canvas.width / rect.width),

      y:
        (event.clientY - rect.top) *
        (canvas.height / rect.height),
    };
  };

  const startDrawing = (
    event: React.PointerEvent<HTMLCanvasElement>
  ) => {
    const canvas = canvasRef.current;

    if (!canvas) return;

    const context = canvas.getContext("2d");

    if (!context) return;

    const position = getPosition(event);

    if (!position) return;

    drawingRef.current = true;

    context.fillStyle = "rgba(255, 0, 0, 0.45)";

    context.beginPath();

    context.arc(
      position.x,
      position.y,
      brushSize / 2,
      0,
      Math.PI * 2
    );

    context.fill();
  };

  const draw = (
    event: React.PointerEvent<HTMLCanvasElement>
  ) => {
    if (!drawingRef.current) return;

    const canvas = canvasRef.current;

    if (!canvas) return;

    const context = canvas.getContext("2d");

    if (!context) return;

    const position = getPosition(event);

    if (!position) return;

    context.fillStyle = "rgba(255, 0, 0, 0.45)";

    context.beginPath();

    context.arc(
      position.x,
      position.y,
      brushSize / 2,
      0,
      Math.PI * 2
    );

    context.fill();
  };

  const stopDrawing = () => {
    drawingRef.current = false;
  };

  const saveMask = () => {
    const canvas = canvasRef.current;

    if (!canvas) return;

    onSave(canvas.toDataURL("image/png"));
  };

  return (
    <div className="mask-editor">

      <p className="mask-editor-title">
        Paint over the area you want Vedant AI to change.
      </p>

      <canvas
        ref={canvasRef}
        className="mask-canvas"
        onPointerDown={startDrawing}
        onPointerMove={draw}
        onPointerUp={stopDrawing}
        onPointerLeave={stopDrawing}
      />

      <div className="mask-editor-controls">

        <label>
          Brush size
        </label>

        <input
          type="range"
          min="10"
          max="120"
          value={brushSize}
          onChange={(event) =>
            setBrushSize(Number(event.target.value))
          }
        />

        <button
          type="button"
          onClick={saveMask}
        >
          ✓ Save Mask
        </button>

        <button
          type="button"
          onClick={onCancel}
        >
          Cancel
        </button>

      </div>

    </div>
  );
}