import { useRef } from "react";
import { ArrowLeft, ArrowRight, ImagePlus, Loader2, Star, Trash2 } from "lucide-react";
import type { EscortPhoto } from "@/api/escortEndpoints";
import { Button } from "@/components/ui/button";

export interface QueuedPhotoItem {
  id: string;
  file: File;
  previewUrl: string;
}

interface EscortPhotosTabProps {
  isEditing: boolean;
  photos: EscortPhoto[];
  queuedPhotos: QueuedPhotoItem[];
  onQueueAdd: (files: FileList | null) => void;
  onQueueRemove: (id: string) => void;
  onQueueMakeMain: (id: string) => void;
  onUpload: (files: FileList | null) => void;
  onDelete: (photoId: number) => void;
  onMakeMain: (photoId: number) => void;
  onMove: (photoId: number, direction: -1 | 1) => void;
  isBusy: boolean;
}

export function EscortPhotosTab({
  isEditing,
  photos,
  queuedPhotos,
  onQueueAdd,
  onQueueRemove,
  onQueueMakeMain,
  onUpload,
  onDelete,
  onMakeMain,
  onMove,
  isBusy,
}: EscortPhotosTabProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const currentCount = isEditing ? photos.length : queuedPhotos.length;
  const maxPhotos = 6;
  const remaining = Math.max(0, maxPhotos - currentCount);

  return (
    <div className="bg-white/5 border border-white/10 rounded-lg p-4 sm:p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-xl font-semibold text-white">Profile Photos</h3>
          <p className="text-xs text-white/55 mt-1">
            Upload up to {maxPhotos} photos ({currentCount}/{maxPhotos} used). Photos added from SharpToolz are approved immediately.
          </p>
        </div>

        <div>
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            className="hidden"
            onChange={(e) => {
              if (isEditing) onUpload(e.target.files);
              else onQueueAdd(e.target.files);
              e.target.value = "";
            }}
          />
          <Button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={isBusy || remaining === 0}
            className="rounded-full bg-primary text-black font-semibold hover:bg-primary/90"
          >
            {isBusy ? (
              <Loader2 className="size-4 mr-2 animate-spin" />
            ) : (
              <ImagePlus className="size-4 mr-2" />
            )}
            {remaining === 0 ? "Max 6 Photos Reached" : "Upload Photos"}
          </Button>
        </div>
      </div>

      {currentCount === 0 ? (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="w-full rounded-lg border border-dashed border-white/20 bg-white/5 hover:bg-white/10 hover:border-primary/50 transition-all p-10 flex flex-col items-center justify-center gap-2 text-center cursor-pointer"
        >
          <ImagePlus className="size-8 text-primary" />
          <p className="text-sm font-medium text-white">Click to select photos</p>
          <p className="text-xs text-white/45">
            JPG, PNG or WebP. First photo is shown as the main cover card.
          </p>
        </button>
      ) : isEditing ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
          {photos.map((photo, idx) => (
            <div
              key={photo.id}
              className="group relative rounded-lg overflow-hidden border border-white/15 bg-black/40 aspect-[3/4]"
            >
              <img
                src={photo.url}
                alt={`Escort photo ${idx + 1}`}
                className="w-full h-full object-cover"
              />
              {photo.is_main && (
                <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-0.5 text-[10px] font-bold text-black shadow">
                  <Star className="size-3 fill-black" />
                  Main
                </span>
              )}
              <div className="absolute inset-x-0 bottom-0 p-2.5 bg-gradient-to-t from-black/90 via-black/60 to-transparent flex items-center justify-between gap-1">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={isBusy || idx === 0}
                    onClick={() => onMove(photo.id, -1)}
                    className="p-1.5 rounded-lg bg-white/10 text-white hover:bg-white/20 disabled:opacity-30 cursor-pointer"
                    title="Move left"
                  >
                    <ArrowLeft className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={isBusy || idx === photos.length - 1}
                    onClick={() => onMove(photo.id, 1)}
                    className="p-1.5 rounded-lg bg-white/10 text-white hover:bg-white/20 disabled:opacity-30 cursor-pointer"
                    title="Move right"
                  >
                    <ArrowRight className="size-3.5" />
                  </button>
                  {!photo.is_main && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onMakeMain(photo.id)}
                      className="px-2 py-1 rounded-lg bg-white/15 text-[11px] font-medium text-white hover:bg-primary hover:text-black transition-colors cursor-pointer"
                    >
                      Set Main
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => onDelete(photo.id)}
                  className="p-1.5 rounded-lg bg-red-500/20 text-red-300 hover:bg-red-500 hover:text-white cursor-pointer"
                  title="Delete photo"
                >
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
          {queuedPhotos.map((item, idx) => (
            <div
              key={item.id}
              className="group relative rounded-lg overflow-hidden border border-white/15 bg-black/40 aspect-[3/4]"
            >
              <img
                src={item.previewUrl}
                alt={`Queued photo ${idx + 1}`}
                className="w-full h-full object-cover"
              />
              {idx === 0 && (
                <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-0.5 text-[10px] font-bold text-black shadow">
                  <Star className="size-3 fill-black" />
                  Main
                </span>
              )}
              <div className="absolute inset-x-0 bottom-0 p-2.5 bg-gradient-to-t from-black/90 via-black/60 to-transparent flex items-center justify-between gap-2">
                {idx !== 0 ? (
                  <button
                    type="button"
                    onClick={() => onQueueMakeMain(item.id)}
                    className="px-2 py-1 rounded-lg bg-white/15 text-[11px] font-medium text-white hover:bg-primary hover:text-black transition-colors cursor-pointer"
                  >
                    Set Main
                  </button>
                ) : (
                  <span className="text-[11px] text-white/70">Uploads on create</span>
                )}
                <button
                  type="button"
                  onClick={() => onQueueRemove(item.id)}
                  className="p-1.5 rounded-lg bg-red-500/20 text-red-300 hover:bg-red-500 hover:text-white cursor-pointer"
                  title="Remove photo"
                >
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
