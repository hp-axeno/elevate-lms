'use client';
import type { ReactNode } from 'react';
import { isNative } from '@/lib/native';
import { saveFile } from '@/lib/save-file';
import { toast } from '@/components/ui';

/** A normal link in the browser. Inside the Android app it saves the file and opens the share sheet instead. */
export function SaveLink({ href, filename, mime, className, newTab, children }: { href: string; filename: string; mime: string; className?: string; newTab?: boolean; children: ReactNode }) {
  return (
    <a href={href} className={className} {...(newTab ? { target: '_blank', rel: 'noreferrer' } : {})}
      onClick={(e) => {
        if (!isNative()) return;   // browsers keep their normal behaviour
        e.preventDefault();
        saveFile({ filename, mime, url: href }).catch((err: Error) => toast.error(err.message || 'The file could not be saved.'));
      }}>{children}</a>
  );
}
