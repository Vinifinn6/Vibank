"use client";

import { useCallback, useEffect, useState } from "react";
import Cropper, { type Area, type Point } from "react-easy-crop";
import { Check, Move, X, ZoomIn, ZoomOut } from "lucide-react";
import {
  cropAndCompressAvatar,
  type CompressedAvatarResult,
} from "@/lib/avatar-crop";

interface AvatarCropModalProps {
  imageSrc: string | null;
  isOpen: boolean;
  isUploading: boolean;
  onCancel: () => void;
  onConfirm: (result: CompressedAvatarResult) => Promise<void> | void;
}

export function AvatarCropModal({
  imageSrc,
  isOpen,
  isUploading,
  onCancel,
  onConfirm,
}: AvatarCropModalProps) {
  const [crop, setCrop] = useState<Point>({ x: 0, y: 0 });
  const [zoom, setZoom] = useState<number>(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<Area | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setCrop({ x: 0, y: 0 });
      setZoom(1);
      setCroppedAreaPixels(null);
      setLocalError(null);
      setIsProcessing(false);
    }
  }, [isOpen, imageSrc]);

  const onCropComplete = useCallback(
    (_croppedArea: Area, croppedPixels: Area) => {
      setCroppedAreaPixels(croppedPixels);
    },
    []
  );

  if (!isOpen || !imageSrc) return null;

  const busy = isProcessing || isUploading;

  async function handleConfirm() {
    if (!imageSrc || !croppedAreaPixels || busy) return;

    setLocalError(null);
    setIsProcessing(true);

    try {
      const compressed = await cropAndCompressAvatar(
        imageSrc,
        croppedAreaPixels
      );
      await onConfirm(compressed);
    } catch (err) {
      setLocalError(
        err instanceof Error
          ? err.message
          : "Não foi possível preparar a imagem. Tente outra foto."
      );
    } finally {
      setIsProcessing(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="avatar-crop-title"
      className="fixed inset-0 z-50 bg-deep-charcoal/55 backdrop-blur-[3px] flex items-end sm:items-center justify-center sm:p-gutter-lg"
      onClick={() => {
        if (!busy) onCancel();
      }}
    >
      <div
        className="w-full sm:max-w-md bg-light-surface-container-lowest dark:bg-dark-surface-container border-t sm:border border-light-outline-variant dark:border-dark-outline-variant rounded-t-xl sm:rounded-xl shadow-[var(--shadow-floating)] overflow-hidden flex flex-col sheet-safe"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecalho */}
        <div className="flex items-center justify-between gap-gutter-md px-gutter-xl py-gutter-lg border-b border-light-outline-variant dark:border-dark-outline-variant">
          <div className="flex flex-col gap-0.5">
            <h2
              id="avatar-crop-title"
              className="font-display text-headline-md leading-tight"
            >
              Ajustar Foto de Perfil
            </h2>
            <span className="inline-flex items-center gap-1 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <Move className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
              <span>Arraste para enquadrar no círculo e ajuste o zoom</span>
            </span>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            aria-label="Fechar editor de foto"
            className="w-9 h-9 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-editorial shrink-0 disabled:opacity-50"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>

        {/* Area interativa de recorte 1:1 circular */}
        <div className="relative w-full h-72 sm:h-80 bg-deep-charcoal select-none touch-none">
          <Cropper
            image={imageSrc}
            crop={crop}
            zoom={zoom}
            minZoom={1}
            maxZoom={3}
            aspect={1}
            cropShape="round"
            showGrid={false}
            onCropChange={setCrop}
            onZoomChange={setZoom}
            onCropComplete={onCropComplete}
          />
        </div>

        {/* Controles de zoom e acoes */}
        <div className="px-gutter-xl py-gutter-lg flex flex-col gap-gutter-lg">
          {localError && (
            <div
              role="alert"
              className="rounded-md px-gutter-md py-gutter-sm bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container font-body text-body-sm"
            >
              {localError}
            </div>
          )}

          {/* Controle de Zoom */}
          <div className="flex flex-col gap-gutter-xs">
            <div className="flex items-center justify-between">
              <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Zoom
              </span>
              <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                {Math.round(zoom * 100)}%
              </span>
            </div>

            <div className="flex items-center gap-gutter-md">
              <button
                type="button"
                disabled={busy || zoom <= 1}
                onClick={() => setZoom((z) => Math.max(1, Number((z - 0.2).toFixed(2))))}
                aria-label="Diminuir zoom"
                className="w-8 h-8 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high flex items-center justify-center text-light-on-surface dark:text-dark-on-surface transition-editorial hover:opacity-85 disabled:opacity-40 shrink-0"
              >
                <ZoomOut className="w-4 h-4" strokeWidth={1.5} />
              </button>

              <input
                type="range"
                aria-label="Ajustar zoom da imagem"
                min={1}
                max={3}
                step={0.02}
                value={zoom}
                disabled={busy}
                onChange={(e) => setZoom(Number(e.target.value))}
                className="flex-1 accent-[#4E6E58] dark:accent-[#91B39A] cursor-pointer"
              />

              <button
                type="button"
                disabled={busy || zoom >= 3}
                onClick={() => setZoom((z) => Math.min(3, Number((z + 0.2).toFixed(2))))}
                aria-label="Aumentar zoom"
                className="w-8 h-8 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high flex items-center justify-center text-light-on-surface dark:text-dark-on-surface transition-editorial hover:opacity-85 disabled:opacity-40 shrink-0"
              >
                <ZoomIn className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>
          </div>

          <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            A foto é otimizada automaticamente para até 400x400 px (menos de 150 KB)
            antes de salvar na sua conta.
          </p>

          <div className="flex items-center justify-end gap-gutter-sm pt-gutter-xs border-t border-light-outline-variant dark:border-dark-outline-variant">
            <button
              type="button"
              disabled={busy}
              onClick={onCancel}
              className="px-gutter-lg h-10 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface font-label text-label-lg transition-editorial hover:opacity-90 disabled:opacity-50"
            >
              Cancelar
            </button>

            <button
              type="button"
              disabled={busy || !croppedAreaPixels}
              onClick={() => void handleConfirm()}
              className="inline-flex items-center justify-center gap-gutter-xs px-gutter-xl h-10 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg transition-editorial hover:opacity-95 disabled:opacity-60"
            >
              <Check className="w-4 h-4" strokeWidth={1.5} />
              <span>{busy ? "Salvando foto..." : "Salvar foto"}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
