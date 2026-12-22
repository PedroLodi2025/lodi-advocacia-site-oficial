import { useEffect, useState } from 'react';
import { getStoredEditorialImage, isEditorialLocalMediaSource } from '@/lib/editorialMedia';

/** Resolve imagens próprias apenas no navegador que contém o ativo de homologação. */
export const useArticleImage = (src?: string): string | undefined => {
  const [resolved, setResolved] = useState<string | undefined>(
    src && !isEditorialLocalMediaSource(src) ? src : undefined,
  );

  useEffect(() => {
    if (!src || !isEditorialLocalMediaSource(src)) {
      setResolved(src);
      return;
    }
    let active = true;
    let objectUrl: string | undefined;
    setResolved(undefined);
    void getStoredEditorialImage(src).then((blob) => {
      if (!active || !blob) return;
      objectUrl = URL.createObjectURL(blob);
      setResolved(objectUrl);
    }).catch(() => { if (active) setResolved(undefined); });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [src]);

  return resolved;
};
