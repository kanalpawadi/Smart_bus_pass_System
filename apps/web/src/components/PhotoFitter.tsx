import { ZoomIn, ZoomOut } from "lucide-react";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { clampFit, drawFit, fill, type Fit, MAX_ZOOM, minZoom, toPassPhoto, wholeZoom, zoomTo } from "@/lib/photo-fit";

type Props = { picture: ImageBitmap; saving: boolean; onSave: (photo: string) => void; onCancel: () => void };

export function PhotoFitter(props: Props) {
  return (
    <Dialog open onOpenChange={(open) => { if (!open && !props.saving) props.onCancel(); }}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Fit your photo</DialogTitle>
          <DialogDescription>Drag to move it. The circle is your profile picture; your pass shows the whole square.</DialogDescription>
        </DialogHeader>
        <Fitter {...props} />
      </DialogContent>
    </Dialog>
  );
}

const arrows: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

function Fitter({ picture, saving, onSave, onCancel }: Props) {
  const [fit, setFit] = React.useState<Fit>(fill);
  const canvas = React.useRef<HTMLCanvasElement>(null);
  const fingers = React.useRef(new Map<number, { x: number; y: number }>());
  React.useEffect(() => { if (canvas.current) drawFit(canvas.current, picture, fit); }, [picture, fit]);

  const spread = () => { const [a, b] = [...fingers.current.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  const move = (dx: number, dy: number) => setFit((f) => clampFit({ ...f, x: f.x + dx, y: f.y + dy }, picture));
  const onPointerMove = (e: React.PointerEvent) => {
    const last = fingers.current.get(e.pointerId);
    if (!last) return;
    const pinching = fingers.current.size === 2, before = pinching ? spread() : 0;
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinching) {
      const ratio = spread() / Math.max(1, before);
      setFit((f) => zoomTo(f, f.zoom * ratio, picture));
    } else {
      const width = e.currentTarget.getBoundingClientRect().width;
      move((e.clientX - last.x) / width, (e.clientY - last.y) / width);
    }
  };
  const release = (e: React.PointerEvent) => { fingers.current.delete(e.pointerId); };

  return (
    <>
      <div
        role="group" tabIndex={0} aria-label="Photo position. Use the arrow keys to move it."
        className="relative mx-auto aspect-square w-full max-w-72 cursor-grab touch-none select-none overflow-hidden rounded-lg border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); }}
        onPointerMove={onPointerMove} onPointerUp={release} onPointerCancel={release}
        onKeyDown={(e) => { const by = arrows[e.key]; if (by) { e.preventDefault(); move(by[0] * 0.02, by[1] * 0.02); } }}
      >
        <canvas ref={canvas} width={576} height={576} className="h-full w-full" />
        <span aria-hidden className="pointer-events-none absolute inset-0 rounded-full border-2 border-highlight shadow-[0_0_0_999px_rgb(0_0_0/0.35)]" />
      </div>
      <div className="flex items-center gap-3 text-muted-foreground">
        <ZoomOut className="h-4 w-4" />
        <input type="range" aria-label="Zoom" className="w-full accent-primary" min={minZoom(picture)} max={MAX_ZOOM} step="any" value={fit.zoom} onChange={(e) => { const zoom = Number(e.target.value); setFit((f) => zoomTo(f, zoom, picture)); }} />
        <ZoomIn className="h-4 w-4" />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" size="sm" onClick={() => setFit({ ...fill, zoom: wholeZoom(picture) })}>Whole photo</Button>
        <Button variant="outline" size="sm" onClick={() => setFit(fill)}>Fill frame</Button>
      </div>
      <DialogFooter>
        <Button variant="outline" disabled={saving} onClick={onCancel}>Cancel</Button>
        <Button disabled={saving} onClick={() => onSave(toPassPhoto(picture, fit))}>{saving ? "Saving…" : "Save photo"}</Button>
      </DialogFooter>
    </>
  );
}
