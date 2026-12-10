import {
  fileOpen as _fileOpen,
  fileSave as _fileSave,
  supported as nativeFileSystemSupported,
} from "browser-fs-access";

import { MIME_TYPES } from "@excalidraw/common";

import { normalizeFile } from "./blob";

type FILE_EXTENSION = Exclude<keyof typeof MIME_TYPES, "binary">;

type TauriInvoke = (
  command: string,
  args?: Record<string, unknown>,
) => Promise<unknown>;

/**
 * WebKitGTK has no File System Access API, so the desktop build can't use a
 * real FileSystemFileHandle. This stand-in carries the path chosen in the
 * native save dialog so subsequent `Save` actions overwrite the same file.
 */
type DesktopFileHandle = FileSystemFileHandle & {
  /** path chosen in the native dialog; also acts as the desktop-only marker */
  desktopPath: string;
};

const isDesktopFileHandle = (
  handle: FileSystemFileHandle | null | undefined,
): handle is DesktopFileHandle =>
  typeof (handle as DesktopFileHandle | null | undefined)?.desktopPath ===
  "string";

const getTauriInvoke = (): TauriInvoke | null => {
  const internals = (
    globalThis as typeof globalThis & {
      __TAURI_INTERNALS__?: { invoke?: TauriInvoke };
    }
  ).__TAURI_INTERNALS__;

  return typeof internals?.invoke === "function"
    ? internals.invoke.bind(internals)
    : null;
};

const saveViaDesktop = async (
  invoke: TauriInvoke,
  blob: Blob | Promise<Blob>,
  opts: {
    name: string;
    extension: FILE_EXTENSION;
    description: string;
    fileHandle?: FileSystemFileHandle | null;
  },
): Promise<FileSystemFileHandle> => {
  const bytes = new Uint8Array(await (await blob).arrayBuffer());

  let handle = isDesktopFileHandle(opts.fileHandle) ? opts.fileHandle : null;

  if (!handle) {
    const picked = (await invoke("pick_save_file", {
      suggestedName: `${opts.name}.${opts.extension}`,
      extension: opts.extension,
      description: opts.description,
    })) as { name: string; path: string } | null;

    // A cancelled dialog must look the same as a cancelled browser picker,
    // otherwise the caller would surface a misleading error toast.
    if (!picked) {
      throw new DOMException("The user aborted a request.", "AbortError");
    }

    handle = {
      kind: "file",
      name: picked.name,
      desktopPath: picked.path,
    } as DesktopFileHandle;
  }

  await invoke("write_desktop_file", {
    path: handle.desktopPath,
    bytes: Array.from(bytes),
  });

  return handle as unknown as FileSystemFileHandle;
};

export const fileOpen = async <M extends boolean | undefined = false>(opts: {
  extensions?: FILE_EXTENSION[];
  description: string;
  multiple?: M;
}): Promise<M extends false | undefined ? File : File[]> => {
  // an unsafe TS hack, alas not much we can do AFAIK
  type RetType = M extends false | undefined ? File : File[];

  const mimeTypes = opts.extensions?.reduce((mimeTypes, type) => {
    mimeTypes.push(MIME_TYPES[type]);

    return mimeTypes;
  }, [] as string[]);

  const extensions = opts.extensions?.reduce((acc, ext) => {
    if (ext === "jpg") {
      return acc.concat(".jpg", ".jpeg");
    }
    return acc.concat(`.${ext}`);
  }, [] as string[]);

  const files = await _fileOpen({
    description: opts.description,
    extensions,
    mimeTypes,
    multiple: opts.multiple ?? false,
  });

  if (Array.isArray(files)) {
    return (await Promise.all(
      files.map((file) => normalizeFile(file)),
    )) as RetType;
  }
  return (await normalizeFile(files)) as RetType;
};

export const fileSave = async (
  blob: Blob | Promise<Blob>,
  opts: {
    /** supply without the extension */
    name: string;
    /** file extension */
    extension: FILE_EXTENSION;
    mimeTypes?: string[];
    description: string;
    /** existing FileSystemFileHandle */
    fileHandle?: FileSystemFileHandle | null;
  },
) => {
  const invoke = getTauriInvoke();
  if (invoke) {
    return saveViaDesktop(invoke, blob, opts);
  }

  return _fileSave(
    blob,
    {
      fileName: `${opts.name}.${opts.extension}`,
      description: opts.description,
      extensions: [`.${opts.extension}`],
      mimeTypes: opts.mimeTypes,
    },
    opts.fileHandle,
    false,
  );
};

export { nativeFileSystemSupported };
