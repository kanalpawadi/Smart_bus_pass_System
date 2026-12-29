import jsQR from "jsqr";
import { ImageUp } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

function readQr(source: CanvasImageSource, width: number, height: number): string | null {
  const scale = Math.min(1, 800 / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  return jsQR(data, canvas.width, canvas.height)?.data ?? null;
}

const cameraProblem = (error: unknown) => {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError") return "Camera access is blocked. Allow it in the browser's site settings.";
  if (name === "NotFoundError") return "No camera was found on this device.";
  return "The camera could not start.";
};

export function QrScanner({ onCode }: { onCode: (code: string) => void }) {
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const fileRef = React.useRef<HTMLInputElement>(null);
  const [problem, setProblem] = React.useState<string | null>(null);
  const handler = React.useRef(onCode);
  React.useEffect(() => { handler.current = onCode; });

  React.useEffect(() => {
    let stream: MediaStream | undefined, timer = 0, stopped = false;
    const start = async () => {
      if (!navigator.mediaDevices) { setProblem("The camera only works over https."); return; }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (stopped) { stream.getTracks().forEach((t) => t.stop()); return; }
        const video = videoRef.current!;
        video.srcObject = stream;
        await video.play();
        const tick = () => {
          if (stopped) return;
          const code = video.videoWidth ? readQr(video, video.videoWidth, video.videoHeight) : null;
          if (code) handler.current(code);
          else timer = window.setTimeout(tick, 150);
        };
        tick();
      } catch (error) {
        if (!stopped) setProblem(cameraProblem(error));
      }
    };
    void start();
    return () => { stopped = true; clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()); };
  }, []);

  const readFile = async (file: File) => {
    try {
      const bitmap = await createImageBitmap(file);
      const code = readQr(bitmap, bitmap.width, bitmap.height);
      if (code) onCode(code); else toast.error("No QR code found in that picture");
    } catch { toast.error("That file is not a picture"); }
  };
  return (
    <div className="space-y-3">
      {problem ? <p role="alert" className="rounded-lg border p-6 text-center text-sm">{problem} You can still type the code below.</p>
        : <video ref={videoRef} muted playsInline aria-label="Camera view" className="aspect-square w-full rounded-lg bg-black object-cover" />}
      <input ref={fileRef} type="file" accept="image/*" className="hidden" aria-label="QR picture" onChange={(e) => { const f = e.target.files?.[0]; if (f) void readFile(f); e.target.value = ""; }} />
      <Button variant="outline" size="sm" className="w-full" onClick={() => fileRef.current?.click()}><ImageUp className="h-4 w-4" /> Read from a picture</Button>
    </div>
  );
}
